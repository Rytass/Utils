/**
 * @jest-environment node
 */

/**
 * 退款金流安全：
 * 1. 尚未請款完成時銀行端只有「整筆取消」，部分退款不可被靜默升級成全額取消
 * 2. 查詢結果無法證明款項已取消時，不可將訂單標為 REFUNDED
 */

import { createDecipheriv } from 'node:crypto';
import { CardType, Channel, OrderState, PaymentItem } from '@rytass/payments';
import * as soap from 'soap';
import { CTBCAlreadyRefundedError, CTBCOrder, CTBCPayment, CTBCRefundNotExecutedError } from '../src';
import { desMac, getSSLAuthIV } from '../src/ctbc-crypto-core';
import { redactCardData } from '../src/ctbc-redact';

jest.mock('soap');

const mockedSoap = soap as jest.Mocked<typeof soap>;
const TXN_KEY = '123456789012345678901234';
const ITEMS: PaymentItem[] = [{ name: 'item', unitPrice: 1000, quantity: 1 }];

function createCommittedOrder(cardType: CardType): CTBCOrder {
  const gateway = new CTBCPayment({
    merchantId: '1234567890123',
    merId: '12345',
    txnKey: TXN_KEY,
    terminalId: '12345678',
    baseUrl: 'https://ctbc.example.com',
    sslAuthIV: 'test8iv!',
    isAmex: cardType === CardType.AE,
  });

  return new CTBCOrder({
    id: 'ORDER1',
    items: ITEMS,
    gateway,
    cardType,
    committedAt: new Date(),
    additionalInfo: {
      channel: Channel.CREDIT_CARD,
      processDate: new Date(),
      amount: 1000,
      eci: '5',
      authCode: 'A1B2C3',
      card6Number: '400361',
      card4Number: '7729',
      xid: 'XID1',
    },
  } as ConstructorParameters<typeof CTBCOrder>[0]);
}

describe('CTBC refund safety', () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    jest.resetAllMocks();
  });

  describe('POS (VISA / Master / JCB)', () => {
    let requests: { path: string; body: Record<string, string> }[];

    function mockBank(currentState?: string): void {
      requests = [];

      global.fetch = jest.fn(async (url: string, init: RequestInit) => {
        const decipher = createDecipheriv('des-ede3-cbc', Buffer.from(TXN_KEY), getSSLAuthIV());

        decipher.setAutoPadding(false);

        const plain = Buffer.concat([
          decipher.update(Buffer.from(new URLSearchParams(init.body as string).get('ApiEnc') as string, 'hex')),
          decipher.final(),
        ]).toString();

        const path = url.replace('https://ctbc.example.com', '');

        requests.push({ path, body: JSON.parse(plain.slice(0, plain.indexOf('}') + 1)) });

        const response = {
          RespCode: '0',
          ErrCode: '00',
          ...(path === '/NewQuery/InquiryByLidm' && currentState !== undefined ? { CurrentState: currentState } : {}),
        };

        return new Response(`merID=12345&ApiResEnc=${desMac(Buffer.from(JSON.stringify(response)), TXN_KEY)}`);
      }) as unknown as typeof fetch;
    }

    it.each([
      ['authorized', '1'],
      ['waiting for capture settlement', '10'],
    ])('should refuse a partial refund while the order is %s', async (_label, currentState) => {
      mockBank(currentState);

      const order = createCommittedOrder(CardType.VMJ);

      await expect(order.refund(100)).rejects.toThrow(CTBCRefundNotExecutedError);

      expect(requests.map(({ path }) => path)).toEqual(['/NewQuery/InquiryByLidm']);
      expect(order.state).toBe(OrderState.COMMITTED);
      expect(order.refundedAt).toBeNull();
    });

    it.each([
      ['1', ['/NewPos/Reversal']],
      ['10', ['/NewPos/CapRev', '/NewPos/Reversal']],
    ])('should still cancel the whole order on a full refund in state %s', async (currentState, paths) => {
      mockBank(currentState);

      const order = createCommittedOrder(CardType.VMJ);

      await order.refund();

      expect(requests.map(({ path }) => path)).toEqual(['/NewQuery/InquiryByLidm', ...paths]);
      expect(order.state).toBe(OrderState.REFUNDED);
    });

    it('should send the partial amount once the capture is settled', async () => {
      mockBank('12');

      const order = createCommittedOrder(CardType.VMJ);

      await order.refund(100);

      expect(requests[1].path).toBe('/NewPos/Refund');
      expect(requests[1].body.CredAmt).toBe('901 100 0');
      expect(order.state).toBe(OrderState.REFUNDED);
    });

    it.each([
      ['missing', undefined],
      ['empty', ''],
      ['unknown', '99'],
    ])('should not report a refund when CurrentState is %s', async (_label, currentState) => {
      mockBank(currentState);

      const order = createCommittedOrder(CardType.VMJ);

      await expect(order.refund()).rejects.toThrow(CTBCRefundNotExecutedError);

      expect(requests).toHaveLength(1);
      expect(order.state).toBe(OrderState.COMMITTED);
    });

    it('should treat an order the bank already cancelled as refunded', async () => {
      mockBank('0');

      const order = createCommittedOrder(CardType.VMJ);

      await order.refund();

      expect(requests).toHaveLength(1);
      expect(order.state).toBe(OrderState.REFUNDED);
    });

    it('should allow a full refund after a refused partial refund', async () => {
      mockBank('1');

      const order = createCommittedOrder(CardType.VMJ);

      await expect(order.refund(100)).rejects.toThrow(CTBCRefundNotExecutedError);
      await order.refund();

      expect(order.state).toBe(OrderState.REFUNDED);
    });
  });

  describe('AMEX', () => {
    let methods: string[];

    function mockBank(txnType?: string, status?: string): void {
      methods = [];

      const respond =
        (name: string, result: object) =>
        (_args: unknown, callback: (error: unknown, result: unknown) => void): void => {
          methods.push(name);
          callback(null, { errCode: 'A000', ...result });
        };

      mockedSoap.createClientAsync.mockResolvedValue({
        Inquiry: respond('Inquiry', { count: 1, poDetails: [{ txnType, status }] }),
        AuthRev: respond('AuthRev', {}),
        CapRev: respond('CapRev', {}),
        Cred: respond('Cred', {}),
      } as unknown as soap.Client);
    }

    it.each([
      ['authorized', 'AP'],
      ['waiting for capture settlement', 'B1'],
    ])('should refuse a partial refund while the order is %s', async (_label, status) => {
      mockBank('AU', status);

      const order = createCommittedOrder(CardType.AE);

      await expect(order.refund(100)).rejects.toThrow(CTBCRefundNotExecutedError);

      expect(methods).toEqual(['Inquiry']);
      expect(order.state).toBe(OrderState.COMMITTED);
    });

    it.each([
      ['AP', ['AuthRev']],
      ['B1', ['CapRev', 'AuthRev']],
    ])('should still cancel the whole order on a full refund in status %s', async (status, calls) => {
      mockBank('AU', status);

      const order = createCommittedOrder(CardType.AE);

      await order.refund();

      expect(methods).toEqual(['Inquiry', ...calls]);
      expect(order.state).toBe(OrderState.REFUNDED);
    });

    it.each([
      ['the refund was cancelled', 'RV', 'AP'],
      ['only the capture was cancelled', 'BV', 'AP'],
      ['the transaction type is unknown', undefined, undefined],
      ['the status is unknown', 'AU', '??'],
    ])('should not report a refund when %s', async (_label, txnType, status) => {
      mockBank(txnType, status);

      const order = createCommittedOrder(CardType.AE);

      await expect(order.refund()).rejects.toThrow(CTBCRefundNotExecutedError);

      expect(methods).toEqual(['Inquiry']);
      expect(order.state).toBe(OrderState.COMMITTED);
    });

    it.each([
      ['VD', undefined],
      ['AU', 'VD'],
    ])('should treat a voided authorization (%s / %s) as refunded', async (txnType, status) => {
      mockBank(txnType, status);

      const order = createCommittedOrder(CardType.AE);

      await order.refund();

      expect(methods).toEqual(['Inquiry']);
      expect(order.state).toBe(OrderState.REFUNDED);
    });
  });
});

describe('CTBC refund input and order state', () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
    jest.resetAllMocks();
  });

  const createGateway = (isAmex = false): CTBCPayment =>
    new CTBCPayment({
      merchantId: '1234567890123',
      merId: '12345',
      txnKey: TXN_KEY,
      terminalId: '12345678',
      baseUrl: 'https://ctbc.example.com',
      sslAuthIV: 'test8iv!',
      isAmex,
    });

  const mockPosResponses = (...responses: Record<string, string>[]): jest.Mock => {
    const mock = jest.fn();

    responses.forEach(response =>
      mock.mockResolvedValueOnce(
        new Response(
          `merID=12345&ApiResEnc=${desMac(Buffer.from(JSON.stringify({ RespCode: '0', ErrCode: '00', ...response })), TXN_KEY)}`,
        ),
      ),
    );

    global.fetch = mock as unknown as typeof fetch;

    return mock;
  };

  const mockAmexInquiry = (detail: Record<string, unknown>): void => {
    mockedSoap.createClientAsync.mockResolvedValue({
      Inquiry: (_args: unknown, callback: (error: unknown, result: unknown) => void): void =>
        callback(null, { errCode: 'A000', count: 1, poDetails: [{ purchAmt: '1000', xid: 'XID1', ...detail }] }),
    } as unknown as soap.Client);
  };

  it.each([0, -100, 0.5, NaN])('should not send a refund of %s', async amount => {
    const fetchMock = mockPosResponses();
    const order = createCommittedOrder(CardType.VMJ);

    await expect(order.refund(amount)).rejects.toThrow('must be a positive integer');
    await expect(order.cancelRefund(amount)).rejects.toThrow('must be a positive integer');

    expect(fetchMock).not.toHaveBeenCalled();
    expect(order.state).toBe(OrderState.COMMITTED);
  });

  it.each(['11', '-1'])('should keep the order paid when the bank refuses to refund in state %s', async state => {
    mockPosResponses({ CurrentState: state });

    const order = createCommittedOrder(CardType.VMJ);

    await expect(order.refund()).rejects.toThrow(CTBCRefundNotExecutedError);

    expect(order.state).toBe(OrderState.COMMITTED);
  });

  it.each(['20', '21', '22'])('should follow the bank when it already refunded the order (%s)', async state => {
    const fetchMock = mockPosResponses({ CurrentState: state });
    const order = createCommittedOrder(CardType.VMJ);

    await expect(order.refund()).rejects.toThrow(CTBCAlreadyRefundedError);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(order.state).toBe(OrderState.REFUNDED);
    expect(order.refundedAt).toBeInstanceOf(Date);
  });

  it('should follow the bank when it already refunded the AMEX order', async () => {
    mockAmexInquiry({ txnType: 'RF', status: 'B5' });

    const order = createCommittedOrder(CardType.AE);

    await expect(order.refund()).rejects.toThrow(CTBCAlreadyRefundedError);

    expect(order.state).toBe(OrderState.REFUNDED);
    expect(order.refundedAt).toBeInstanceOf(Date);
  });

  it.each([undefined, ' ', '??', 'DC', 'TO', 'B6', 'RV'])(
    'should keep the AMEX order paid when its refund status is %s',
    async status => {
      mockAmexInquiry({ txnType: 'RF', status });

      const order = createCommittedOrder(CardType.AE);

      await expect(order.refund()).rejects.toThrow('forbidden state');

      expect(order.state).toBe(OrderState.COMMITTED);
    },
  );

  describe('failed inquiry before a refund', () => {
    it.each([
      ['the bank is unreachable', (): Promise<Response> => Promise.reject(new Error('socket hang up'))],
      ['the bank answers with 500', (): Promise<Response> => Promise.resolve(new Response('error', { status: 500 }))],
      [
        'the bank is under maintenance',
        (): Promise<Response> => Promise.resolve(new Response('<!DOCTYPE html><html></html>', { status: 503 })),
      ],
      [
        'the bank rejects the inquiry',
        (): Promise<Response> =>
          Promise.resolve(
            new Response(
              `merID=12345&ApiResEnc=${desMac(Buffer.from('{"RespCode":"9","ErrCode":"p3","CurrentState":"12"}'), TXN_KEY)}`,
            ),
          ),
      ],
    ])('should keep the order paid and refundable when %s', async (_label, respond) => {
      const fetchMock = jest.fn(respond);

      global.fetch = fetchMock as unknown as typeof fetch;

      const order = createCommittedOrder(CardType.VMJ);

      await expect(order.refund()).rejects.toThrow(CTBCRefundNotExecutedError);

      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(order.state).toBe(OrderState.COMMITTED);

      mockPosResponses({ CurrentState: '12' }, {});
      await order.refund();

      expect(order.state).toBe(OrderState.REFUNDED);
    });

    it('should keep the AMEX order paid when the inquiry fails', async () => {
      jest.spyOn(console, 'error').mockImplementation(() => undefined);
      mockedSoap.createClientAsync.mockRejectedValue(new Error('socket hang up'));

      const order = createCommittedOrder(CardType.AE);

      await expect(order.refund()).rejects.toThrow(CTBCRefundNotExecutedError);

      expect(order.state).toBe(OrderState.COMMITTED);
    });
  });

  describe('requests the bank would never receive', () => {
    const createOrder = (cardType: CardType, unitPrice: number, info: Record<string, unknown>): CTBCOrder =>
      new CTBCOrder({
        id: 'ORDER1',
        items: [{ name: 'item', unitPrice, quantity: 1 }],
        gateway: createGateway(cardType === CardType.AE),
        cardType,
        committedAt: new Date(),
        additionalInfo: { channel: Channel.CREDIT_CARD, processDate: new Date(), amount: unitPrice, ...info },
      } as unknown as ConstructorParameters<typeof CTBCOrder>[0]);

    const mockAmex = (xid?: string): { cred: jest.Mock; inquiry: jest.Mock } => {
      const cred = jest.fn((_args, callback) =>
        callback(null, { errCode: 'A000', capBatchId: '12345678', capBatchSeq: '123456789012' }),
      );

      const inquiry = jest.fn((_args, callback) =>
        callback(null, { errCode: 'A000', count: 1, poDetails: [{ txnType: 'AU', status: 'B5', xid }] }),
      );

      mockedSoap.createClientAsync.mockResolvedValue({ Inquiry: inquiry, Cred: cred } as unknown as soap.Client);

      return { cred, inquiry };
    };

    it('should keep the AMEX order paid when the refund amount is over the limit', async () => {
      const { cred } = mockAmex('XID1');
      const order = createOrder(CardType.AE, 1000000, { xid: 'XID1' });

      await expect(order.refund()).rejects.toThrow(CTBCRefundNotExecutedError);

      expect(cred).not.toHaveBeenCalled();
      expect(order.state).toBe(OrderState.COMMITTED);

      await order.refund(999999);

      expect(cred).toHaveBeenCalledTimes(1);
      expect(order.state).toBe(OrderState.REFUNDED);
    });

    it('should refund with the XID of the inquiry when the AMEX order has none', async () => {
      const { cred } = mockAmex('XID9 ');
      const order = new CTBCOrder({
        id: 'ORDER1',
        items: ITEMS,
        gateway: createGateway(true),
        cardType: CardType.AE,
        committedAt: new Date(),
      } as unknown as ConstructorParameters<typeof CTBCOrder>[0]);

      await order.refund();

      expect(cred.mock.calls[0][0].request.xid).toBe('XID9');

      // cancelRefund() needs all three
      expect(order.additionalInfo).toMatchObject({
        xid: 'XID9',
        capBatchId: '12345678',
        capBatchSeq: '123456789012',
      });

      expect(order.state).toBe(OrderState.REFUNDED);
    });

    it('should keep the AMEX order paid when no XID is available', async () => {
      const { cred } = mockAmex();
      const order = createOrder(CardType.AE, 1000, {});

      await expect(order.refund()).rejects.toThrow('XID is missing');

      expect(cred).not.toHaveBeenCalled();
      expect(order.state).toBe(OrderState.COMMITTED);
    });

    it('should keep the order paid when the authorization code is invalid', async () => {
      const fetchMock = mockPosResponses({ CurrentState: '12' });
      const order = createOrder(CardType.VMJ, 1000, { xid: 'XID1', authCode: 'TOO-LONG' });

      await expect(order.refund()).rejects.toThrow(CTBCRefundNotExecutedError);

      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(order.state).toBe(OrderState.COMMITTED);
    });
  });

  describe('bound card orders', () => {
    const createBoundCardOrder = (): CTBCOrder => {
      const order = new CTBCOrder({
        id: 'BOUND1',
        items: ITEMS,
        gateway: createGateway(),
        checkoutCardId: 'card',
        checkoutMemberId: 'member',
      });

      order.commit({ id: 'BOUND1', totalPrice: 1000, committedAt: new Date() });

      return order;
    };

    it('should look up the authorization before refunding', async () => {
      const fetchMock = mockPosResponses(
        { CurrentState: '12', XID: 'XID9 ', AuthCode: 'A1B2C3' },
        { CurrentState: '12' },
        {},
      );

      const order = createBoundCardOrder();

      await order.refund(100);

      expect(fetchMock).toHaveBeenCalledTimes(3);
      expect(fetchMock.mock.calls[2][0]).toBe('https://ctbc.example.com/NewPos/Refund');
      expect(order.additionalInfo).toMatchObject({ xid: 'XID9', authCode: 'A1B2C3' });
      expect(order.state).toBe(OrderState.REFUNDED);
    });

    it('should stay paid when the bank is under maintenance', async () => {
      global.fetch = jest.fn().mockResolvedValue(new Response('<!DOCTYPE html><html></html>', { status: 503 }));

      const order = createBoundCardOrder();

      await expect(order.refund()).rejects.toThrow(CTBCRefundNotExecutedError);

      expect(order.state).toBe(OrderState.COMMITTED);
    });

    it('should stay paid when the authorization cannot be found', async () => {
      mockPosResponses({ RespCode: '9', ErrCode: 'p3' });

      const order = createBoundCardOrder();

      await expect(order.refund()).rejects.toThrow(CTBCRefundNotExecutedError);

      expect(order.state).toBe(OrderState.COMMITTED);
    });
  });

  describe('query', () => {
    it.each([
      ['declined', 'DC', OrderState.FAILED],
      ['timed out', 'TO', OrderState.FAILED],
      ['voided', 'VD', OrderState.REFUNDED],
      ['approved', 'AP', OrderState.COMMITTED],
      ['captured', 'B5', OrderState.COMMITTED],
    ])('should map a %s AMEX authorization (%s) to %s', async (_label, status, state) => {
      mockAmexInquiry({ txnType: 'AU', status });

      const order = await createGateway(true).query('ORDER1');

      expect(order.state).toBe(state);
      expect(order.committable).toBe(false);
    });

    it.each([
      ['AP', OrderState.REFUNDED],
      ['B5', OrderState.REFUNDED],
      ['DC', OrderState.COMMITTED],
      ['TO', OrderState.COMMITTED],
      ['B6', OrderState.COMMITTED],
      ['RV', OrderState.COMMITTED],
    ])('should map an AMEX refund (%s) to %s', async (status, state) => {
      mockAmexInquiry({ txnType: 'RF', status });

      expect((await createGateway(true).query('ORDER1')).state).toBe(state);
    });

    it.each([undefined, ' ', '??'])('should not guess the result of an AMEX refund with status %s', async status => {
      mockAmexInquiry({ txnType: 'RF', status });

      await expect(createGateway(true).query('ORDER1')).rejects.toThrow('refund result is not available yet');
    });

    it.each([
      ['blank', '  '],
      ['missing', undefined],
      ['null', null],
      ['nil element', { attributes: { 'xsi:nil': 'true' } }],
    ])('should not report an AMEX authorization with a %s status', async (_label, status) => {
      mockAmexInquiry({ txnType: 'AU', status });

      await expect(createGateway(true).query('ORDER1')).rejects.toThrow('still waiting');
    });

    it('should read an AMEX status from an element with attributes', async () => {
      mockAmexInquiry({ txnType: 'AU', status: { attributes: { 'xsi:type': 'string' }, $value: 'AP' } });

      expect((await createGateway(true).query('ORDER1')).state).toBe(OrderState.COMMITTED);
    });

    it('should not guess the state of an unknown AMEX status', async () => {
      mockAmexInquiry({ txnType: 'AU', status: '??' });

      await expect(createGateway(true).query('ORDER1')).rejects.toThrow('Unexpected AMEX authorization status');
    });

    it('should keep an order paid when its refund failed at the bank', async () => {
      mockPosResponses({ CurrentState: '23', QueryCode: '1', AuthAmt: '901 1000 0' });

      expect((await createGateway().query('ORDER1')).state).toBe(OrderState.COMMITTED);
    });

    it('should tell a failed capture from an unpaid order', async () => {
      mockPosResponses({ CurrentState: '13', QueryCode: '1', AuthAmt: '901 1000 0' });

      const order = await createGateway().query('ORDER1');

      expect(order.state).toBe(OrderState.FAILED);
      expect(order.failedMessage?.message).toBe('Capture failed');
    });

    it('should not turn a failed POS transaction into a committable order', async () => {
      mockPosResponses({ CurrentState: '-1', QueryCode: '1', AuthAmt: '901 1000 0' });

      const order = await createGateway().query('ORDER1');

      expect(order.state).toBe(OrderState.FAILED);
      expect(order.committable).toBe(false);
      expect(order.failedMessage?.code).toBe('-1');
    });
  });

  it('should reject AMEX order IDs the refund API cannot handle', async () => {
    await expect(createGateway(true).prepare({ id: 'ORDER_1', items: ITEMS, cardType: CardType.AE })).rejects.toThrow(
      'AMEX order ID',
    );
  });

  describe('logging', () => {
    it('should not log card holder data', () => {
      expect(redactCardData({ poDetails: [{ pan: '371234567890123', expDate: '3012', xid: 'X' }] })).toBe(
        '{"poDetails":[{"pan":"[REDACTED]","expDate":"[REDACTED]","xid":"X"}]}',
      );
    });

    it('should not log the SOAP request attached to an error', async () => {
      const consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);

      mockedSoap.createClientAsync.mockRejectedValue(
        Object.assign(new Error('socket hang up'), { config: { data: '<mac>SECRET-MAC</mac>' } }),
      );

      await expect(createGateway(true).query('ORDER1')).rejects.toThrow('AMEX Query failed');

      expect(consoleError).toHaveBeenCalledWith('AMEX SOAP Inquiry failed:', 'socket hang up');
    });
  });
});
