/**
 * @jest-environment node
 */

import axios from 'axios';
import { EventEmitter } from 'events';
import type { IncomingMessage, ServerResponse } from 'http';
import {
  Channel,
  ECPayCallbackPaymentType,
  ECPayCreditCardOrderStatus,
  ECPayIssueType,
  ECPayOrder,
  ECPayPayment,
  ECPayQueryResultStatus,
  ECPayTicketGateway,
  OrderState,
} from '../src';
import { getAddMac } from '../__utils__/add-mac';
import { buildTicketResponseEnvelope } from '../__utils__/ticket-envelope';

interface FakeResponse {
  res: ServerResponse;
  writeHead: jest.Mock;
  end: jest.Mock;
}

const fakeResponse = (): FakeResponse => {
  const writeHead = jest.fn();
  const end = jest.fn();

  return { res: { writeHead, end } as unknown as ServerResponse, writeHead, end };
};

const fakeRequest = (method: string, url: string): IncomingMessage & EventEmitter =>
  Object.assign(new EventEmitter(), { method, url }) as unknown as IncomingMessage & EventEmitter;

const committedCreditOrder = (payment: ECPayPayment): ECPayOrder<never> =>
  new ECPayOrder(
    {
      id: 'order1',
      items: [{ name: 'item', unitPrice: 100, quantity: 1 }],
      gateway: payment,
      createdAt: new Date(),
      committedAt: new Date(),
      platformTradeNumber: 'T1',
      paymentType: ECPayCallbackPaymentType.CREDIT_CARD,
      status: ECPayQueryResultStatus.COMMITTED,
    },
    { channel: Channel.CREDIT_CARD, gwsr: '123' } as never,
  ) as unknown as ECPayOrder<never>;

describe('ECPay hardening', () => {
  afterEach(() => jest.restoreAllMocks());

  it('escapes user controlled values in the auto submit form', async () => {
    const order = await new ECPayPayment().prepare({
      channel: Channel.CREDIT_CARD,
      description: '"><script>alert(1)</script>&amp;',
      items: [{ name: 'a', unitPrice: 100, quantity: 1 }],
    });

    const html = order.formHTML;

    expect(html).not.toContain('<script>alert(1)');
    expect(html).toContain('value="&quot;&gt;&lt;script&gt;alert(1)&lt;/script&gt;&amp;amp;"');
  });

  it('does not move a finished order back to PRE_COMMIT through checkoutURL', () => {
    const payment = new ECPayPayment();
    const order = committedCreditOrder(payment);

    expect(() => order.checkoutURL).toThrow('withServer');
    expect(order.state).toBe(OrderState.COMMITTED);
  });

  it('answers 404 instead of rejecting when a served page can no longer be rendered', async () => {
    const payment = new ECPayPayment();

    await payment.prepareBindCard('member1');

    const url = '/payments/ecpay/bind-card/member1';

    await payment.defaultServerListener(fakeRequest('GET', url), fakeResponse().res);

    const second = fakeResponse();

    await expect(payment.defaultServerListener(fakeRequest('GET', url), second.res)).resolves.toBeUndefined();
    expect(second.writeHead).toHaveBeenCalledWith(404);
  });

  it('rejects oversized callback bodies', async () => {
    const payment = new ECPayPayment();
    const req = fakeRequest('POST', '/payments/ecpay/callback');
    const response = fakeResponse();

    await payment.defaultServerListener(req, response.res);

    req.emit('data', Buffer.alloc(1024 * 1024 + 1, 'a'));
    req.emit('end');

    expect(response.writeHead).toHaveBeenCalledTimes(1);
    expect(response.writeHead).toHaveBeenCalledWith(413, { Connection: 'close' });
  });

  it('parses the urlencoded DoAction response ECPay actually returns', async () => {
    const payment = new ECPayPayment();
    const post = jest.spyOn(axios, 'post').mockResolvedValue({ data: 'RtnCode=1&RtnMsg=OK' });

    await expect(payment.doOrderAction(committedCreditOrder(payment), 'R', 100)).resolves.toBeUndefined();

    post.mockResolvedValue({ data: 'RtnCode=0&RtnMsg=denied' });

    await expect(payment.doOrderAction(committedCreditOrder(payment), 'R', 100)).rejects.toThrow('denied');
  });

  it('sends the same trade number as the returned order id on bound card checkout', async () => {
    const addMac = getAddMac();
    const post = jest.spyOn(axios, 'post').mockResolvedValue({
      data: new URLSearchParams(
        addMac({ RtnCode: '1', AllpayTradeNo: 'A1', process_date: '2024/01/01 00:00:00' }),
      ).toString(),
    });

    const order = await new ECPayPayment().checkoutWithBoundCard({
      memberId: 'm',
      cardId: 'c',
      items: [{ name: 'a', unitPrice: 100, quantity: 1 }],
    });

    expect(new URLSearchParams(post.mock.calls[0][1] as string).get('MerchantTradeNo')).toBe(order.id);
  });

  it('refunds only once when refund is called concurrently', async () => {
    const payment = new ECPayPayment();

    jest.spyOn(payment, 'getCreditCardTradeStatus').mockResolvedValue(ECPayCreditCardOrderStatus.CLOSED);

    const action = jest.spyOn(payment, 'doOrderAction').mockResolvedValue(undefined);
    const order = committedCreditOrder(payment);
    const results = await Promise.allSettled([order.refund(10), order.refund(10)]);

    expect(action).toHaveBeenCalledTimes(1);
    expect(results.map(result => result.status)).toEqual(['fulfilled', 'rejected']);
  });

  it('does not send a DoAction for an unknown credit card status', async () => {
    const payment = new ECPayPayment();

    jest.spyOn(payment, 'getCreditCardTradeStatus').mockResolvedValue('要關帳' as ECPayCreditCardOrderStatus);

    const action = jest.spyOn(payment, 'doOrderAction').mockResolvedValue(undefined);

    await expect(committedCreditOrder(payment).refund()).rejects.toThrow('Unsupported credit card status');
    expect(action).not.toHaveBeenCalled();
  });

  it('settles a pending waitForIssuance when the ticket gateway is destroyed', async () => {
    jest.spyOn(axios, 'post').mockResolvedValue({
      data: buildTicketResponseEnvelope({
        RtnCode: 1,
        RtnMsg: '',
        MerchantTradeNo: 'M1',
        TicketTradeNo: 'T1',
        TicketData: [],
      }),
    });

    const gateway = new ECPayTicketGateway();
    const issued = gateway.issue({
      merchantTradeNo: 'M1',
      issueType: ECPayIssueType.CVS,
      operator: 'op',
      tickets: [{ ticketAmount: 1 }],
      waitForIssuance: true,
    });

    await new Promise(resolve => setImmediate(resolve));
    await gateway.destroy();

    await expect(issued).resolves.toEqual({ status: 'processing', merchantTradeNo: 'M1' });
  });
});
