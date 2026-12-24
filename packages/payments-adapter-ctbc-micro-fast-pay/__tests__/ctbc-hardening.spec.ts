/**
 * @jest-environment node
 */

import { CardType, OrderState } from '@rytass/payments';
import { createCipheriv, createDecipheriv } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { IncomingMessage, ServerResponse } from 'node:http';
import { format } from 'node:util';
import * as soap from 'soap';
import { amexSmartCancelOrRefund } from '../src/ctbc-amex-api-utils';
import { CTBCOrder } from '../src/ctbc-order';
import { CTBCPayment, debugPayment, debugPaymentServer } from '../src/ctbc-payment';
import * as posApi from '../src/ctbc-pos-api-utils';
import { CTBCPaymentOptions } from '../src/typings';

jest.mock('soap');

const TXN_KEY = 'abcdefghijklmnopqrstuvwx';
const IV = '12345678';
const items = [{ name: 'Item', unitPrice: 100, quantity: 1 }];

const createPayment = (overrides: Partial<CTBCPaymentOptions> = {}): CTBCPayment =>
  new CTBCPayment({
    merchantId: 'merchant',
    merId: '123',
    txnKey: TXN_KEY,
    terminalId: 'terminal',
    sslAuthIV: IV,
    baseUrl: 'https://ctbc.example',
    ...overrides,
  });

const createResponse = (): { writeHead: jest.Mock; end: jest.Mock } => ({ writeHead: jest.fn(), end: jest.fn() });

const get = async (payment: CTBCPayment, url: string): Promise<{ writeHead: jest.Mock; end: jest.Mock }> => {
  const res = createResponse();

  await payment.defaultServerListener(
    { method: 'GET', url, on: jest.fn() } as unknown as IncomingMessage,
    res as unknown as ServerResponse,
  );

  return res;
};

const committedOrder = (payment: CTBCPayment): CTBCOrder =>
  new CTBCOrder({
    id: 'order1',
    items,
    gateway: payment,
    committedAt: new Date(),
    additionalInfo: { xid: 'XID1', authCode: 'A1' } as never,
    cardType: CardType.VMJ,
  });

const captureLog = (instance: typeof debugPayment): { output: () => string; restore: () => void } => {
  const lines: string[] = [];
  const { enabled, log } = instance;

  instance.enabled = true;
  instance.log = (...args: unknown[]): void => {
    lines.push(format(...args));
  };

  return {
    output: (): string => lines.join('\n'),
    restore: (): void => {
      instance.enabled = enabled;
      instance.log = log;
    },
  };
};

describe('CTBC hardening', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('built-in server', () => {
    it('should answer 404 instead of rejecting for the checkout page of a finished order', async () => {
      const payment = createPayment();
      const order = (await payment.prepare({ id: 'done1', items })) as CTBCOrder;

      order.fail('01', 'declined');

      const res = await get(payment, '/payments/ctbc/checkout/done1');

      expect(res.writeHead).toHaveBeenCalledWith(404);
    });

    it('should answer 404 when the bind card page is reloaded', async () => {
      const payment = createPayment();

      await payment.prepareBindCard('member', { requestId: 'req1' });

      expect((await get(payment, '/payments/ctbc/bind-card/req1')).writeHead).toHaveBeenCalledWith(
        200,
        expect.anything(),
      );

      expect((await get(payment, '/payments/ctbc/bind-card/req1')).writeHead).toHaveBeenCalledWith(404);
    });

    it('should reject oversized callback bodies without handling them', async () => {
      const payment = createPayment();
      const handle = jest.spyOn(payment, 'handleCallbackTextBodyByURLPath');
      const req = Object.assign(new EventEmitter(), { method: 'POST', url: '/payments/ctbc/callback' });
      const res = createResponse();

      await payment.defaultServerListener(req as unknown as IncomingMessage, res as unknown as ServerResponse);

      req.emit('data', Buffer.alloc(1024 * 1024 + 1));
      req.emit('data', Buffer.alloc(16));
      req.emit('end');

      expect(res.writeHead).toHaveBeenCalledTimes(1);
      expect(res.writeHead).toHaveBeenCalledWith(413, expect.anything());
      expect(handle).not.toHaveBeenCalled();
    });

    it('should not dump the bind card request cache into the debug log', async () => {
      const payment = createPayment({
        bindCardRequestsCache: Object.assign(
          { get: async (): Promise<undefined> => undefined, set: async (): Promise<void> => {} },
          { holder: 'A123456789' },
        ),
      });

      const captured = captureLog(debugPaymentServer);

      await get(payment, '/nothing');
      captured.restore();

      expect(captured.output()).toContain('/nothing');
      expect(captured.output()).not.toContain('A123456789');
    });
  });

  it('should name the unknown order in the callback error', async () => {
    const payment = createPayment();
    const cipher = createCipheriv('des-ede3-cbc', Buffer.from(TXN_KEY), Buffer.from(IV));

    cipher.setAutoPadding(false);

    const plain = 'lidm=ghost&errcode=00'.padEnd(24, ' ');
    const encrypted = Buffer.concat([cipher.update(plain), cipher.final()]).toString('hex');

    await expect(
      payment.handleCallbackTextBodyByURLPath('/payments/ctbc/callback', `URLResEnc=${encrypted}`),
    ).rejects.toThrow('Unknown callback checkout order: ghost');
  });

  it('should reject prepare when the order cache cannot store the order', async () => {
    const payment = createPayment({
      orderCache: {
        get: async (): Promise<undefined> => undefined,
        set: (): Promise<void> => Promise.reject(new Error('cache down')),
      },
    });

    await expect(payment.prepare({ items })).rejects.toThrow('cache down');
  });

  it('should release the unread response body after a bound card checkout', async () => {
    const cancel = jest.fn().mockResolvedValue(undefined);

    jest.spyOn(global, 'fetch').mockResolvedValue({ body: { cancel } } as unknown as Response);

    await createPayment().checkoutWithBoundCard({ cardId: 'card', memberId: 'member', items });

    expect(cancel).toHaveBeenCalled();
  });

  it('should send one refund for overlapping refund calls', async () => {
    const refund = jest.spyOn(posApi, 'posApiSmartCancelOrRefund').mockResolvedValue({
      action: 'Refund',
      response: { RespCode: '0', CurrentState: '22' },
      inquiry: { RespCode: '0', CurrentState: '12' },
    });

    const order = committedOrder(createPayment());
    const first = order.refund(50);

    await expect(order.refund(50)).rejects.toThrow('Only committed orders can be refunded');
    await first;

    expect(refund).toHaveBeenCalledTimes(1);
  });

  it('should send one request for overlapping cancelRefund calls', async () => {
    const cancel = jest.spyOn(posApi, 'posApiCancelRefund').mockResolvedValue({ RespCode: '0', CurrentState: '12' });
    const order = committedOrder(createPayment());
    const first = order.cancelRefund(50);

    await expect(order.cancelRefund(50)).rejects.toThrow('can have their refund cancelled');
    await first;

    expect(cancel).toHaveBeenCalledTimes(1);
  });

  it('should not let a quote in a POS API value add JSON fields', async () => {
    const fetchSpy = jest.spyOn(global, 'fetch').mockRejectedValue(new Error('offline'));

    createPayment();

    await posApi.posApiQuery(
      { URL: 'https://ctbc.example', MacKey: TXN_KEY },
      { MERID: '123', 'LID-M': 'order1', TxID: 'a","MERID":"999' },
    );

    const apiEnc = new URLSearchParams(fetchSpy.mock.calls[0][1]?.body as string).get('ApiEnc') as string;
    const decipher = createDecipheriv('des-ede3-cbc', Buffer.from(TXN_KEY), Buffer.from(IV));

    decipher.setAutoPadding(false);

    const plain = Buffer.concat([decipher.update(Buffer.from(apiEnc, 'hex')), decipher.final()]).toString('utf8');
    const payload = JSON.parse(plain.slice(0, plain.lastIndexOf('}') + 1));

    expect(payload.MERID).toBe('123');
    expect(payload.TxID).toBe('a","MERID":"999');
  });

  it('should not write the MAC key to the AMEX debug log', async () => {
    jest.mocked(soap.createClientAsync).mockResolvedValue({
      Inquiry: (_: unknown, callback: (err: unknown, result: unknown) => void): void =>
        callback(null, { inquiryReturn: { errCode: '00', count: 1, poDetails: [{ txnType: 'VD' }] } }),
    } as never);

    const captured = captureLog(debugPayment);

    await amexSmartCancelOrRefund(
      { wsdlUrl: 'https://ctbc.example/wsdl' },
      { merId: '123', xid: 'XID1', lidm: 'order1', purchAmt: 1, orgAmt: 1, IN_MAC_KEY: TXN_KEY },
    );

    captured.restore();

    expect(captured.output()).toContain('Determined AMEX action');
    expect(captured.output()).not.toContain(TXN_KEY);
  });

  it('should keep a committed order when a failure notice arrives late', async () => {
    const payment = createPayment({
      orderCache: { get: async (): Promise<CTBCOrder> => order, set: async (): Promise<void> => undefined },
    });

    const order = committedOrder(payment);
    const cipher = createCipheriv('des-ede3-cbc', Buffer.from(TXN_KEY), Buffer.from(IV));

    cipher.setAutoPadding(false);

    const encrypted = Buffer.concat([cipher.update('lidm=order1&errcode=05'.padEnd(24, ' ')), cipher.final()]);

    await payment
      .handleCallbackTextBodyByURLPath('/payments/ctbc/callback', `URLResEnc=${encrypted.toString('hex')}`)
      .catch(() => undefined);

    expect(order.state).toBe(OrderState.COMMITTED);
  });

  it('should not make a refunded order committable by reading its form', async () => {
    const order = Object.assign((await createPayment().prepare({ id: 'order1', items })) as CTBCOrder, {
      _state: OrderState.REFUNDED,
    });

    expect(order.formHTML).toContain('<form');
    expect(order.state).toBe(OrderState.REFUNDED);
    expect(order.committable).toBe(false);
  });

  it('should return the order even when the response body cannot be released', async () => {
    const cancel = jest.fn().mockRejectedValue(new Error('stream errored'));

    jest.spyOn(global, 'fetch').mockResolvedValue({ body: { cancel } } as unknown as Response);

    await expect(
      createPayment().checkoutWithBoundCard({ cardId: 'card', memberId: 'member', items }),
    ).resolves.toBeInstanceOf(CTBCOrder);
  });
});
