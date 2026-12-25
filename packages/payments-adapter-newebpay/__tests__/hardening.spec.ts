/**
 * @jest-environment node
 */

import axios from 'axios';
import { createCipheriv, createHash } from 'crypto';
import { EventEmitter } from 'events';
import type { IncomingMessage, ServerResponse } from 'http';
import { OrderState } from '@rytass/payments';
import {
  NewebPayCreditCardBalanceStatus,
  NewebPayCreditCardCommitMessage,
  NewebPaymentChannel,
  NewebPayOrder,
  NewebPayOrderStatusFromAPI,
  NewebPayPayment,
} from '../src';

const AES_KEY = 'X4vM1RymaxkyzZ9mZHNE67Kba2gpv40c';
const AES_IV = '6ma4zu0UFWk54oyX';

interface FakeResponse {
  res: ServerResponse;
  writeHead: jest.Mock;
  done: Promise<void>;
}

const fakeResponse = (): FakeResponse => {
  const writeHead = jest.fn();
  let finish: () => void = () => undefined;
  const done = new Promise<void>(resolve => {
    finish = resolve;
  });

  return { res: { writeHead, end: jest.fn(() => finish()) } as unknown as ServerResponse, writeHead, done };
};

const fakeRequest = (method: string, url: string): IncomingMessage & EventEmitter =>
  Object.assign(new EventEmitter(), { method, url }) as unknown as IncomingMessage & EventEmitter;

const createPayment = (): NewebPayPayment =>
  new NewebPayPayment({ merchantId: 'MS154366906', aesKey: AES_KEY, aesIv: AES_IV });

const committedOrder = (payment: NewebPayPayment): NewebPayOrder<NewebPayCreditCardCommitMessage> =>
  new NewebPayOrder<NewebPayCreditCardCommitMessage>(
    {
      id: 'order1',
      items: [{ name: 'item', unitPrice: 100, quantity: 1 }],
      gateway: payment,
      createdAt: new Date(),
      committedAt: new Date(),
      platformTradeNumber: 'T1',
      channel: NewebPaymentChannel.CREDIT,
      status: NewebPayOrderStatusFromAPI.COMMITTED,
    },
    {
      closeStatus: NewebPayCreditCardBalanceStatus.SETTLED,
      refundStatus: NewebPayCreditCardBalanceStatus.UNSETTLED,
      remainingBalance: 100,
    } as never,
  );

describe('NewebPay hardening', () => {
  afterEach(() => jest.restoreAllMocks());

  it('does not move a finished order back to PRE_COMMIT through checkoutURL', () => {
    const order = committedOrder(createPayment());

    expect(() => order.checkoutURL).toThrow('withServer');
    expect(order.state).toBe(OrderState.COMMITTED);
  });

  it('does not fail a committed order on a late failure notification', async () => {
    const payment = createPayment();
    const order = committedOrder(payment);

    await (payment as unknown as { pendingOrdersCache: { set: (k: string, v: unknown) => Promise<void> } })[
      'pendingOrdersCache'
    ].set(order.id, order);

    const cipher = createCipheriv('aes-256-cbc', AES_KEY, AES_IV);
    const info = JSON.stringify({ Status: 'MPG03009', Message: 'denied', Result: { MerchantOrderNo: order.id } });
    const TradeInfo = `${cipher.update(info, 'utf8', 'hex')}${cipher.final('hex')}`;
    const TradeSha = createHash('sha256')
      .update(`HashKey=${AES_KEY}&${TradeInfo}&HashIV=${AES_IV}`)
      .digest('hex')
      .toUpperCase();

    const req = fakeRequest('POST', '/payments/newebpay/callback');
    const response = fakeResponse();

    await payment.defaultServerListener(req, response.res);
    req.emit('data', Buffer.from(new URLSearchParams({ TradeInfo, TradeSha }).toString()));
    req.emit('end');
    await response.done;

    expect(response.writeHead).toHaveBeenCalledWith(200);
    expect(order.state).toBe(OrderState.COMMITTED);
  });

  it('rejects oversized callback bodies', async () => {
    const req = fakeRequest('POST', '/payments/newebpay/callback');
    const response = fakeResponse();

    await createPayment().defaultServerListener(req, response.res);
    req.emit('data', Buffer.alloc(1024 * 1024 + 1, 'a'));
    req.emit('end');

    expect(response.writeHead).toHaveBeenCalledTimes(1);
    expect(response.writeHead).toHaveBeenCalledWith(413, { Connection: 'close' });
  });

  it('answers 404 instead of rejecting when a checkout page can no longer be rendered', async () => {
    const payment = createPayment();
    const order = await payment.prepare({
      channel: NewebPaymentChannel.CREDIT,
      items: [{ name: 'a', unitPrice: 100, quantity: 1 }],
    });

    order.fail('X', 'failed');

    const response = fakeResponse();

    await expect(
      payment.defaultServerListener(fakeRequest('GET', `/payments/newebpay/checkout/${order.id}`), response.res),
    ).resolves.toBeUndefined();

    expect(response.writeHead).toHaveBeenCalledWith(404);
  });

  it('propagates a bind card cache write failure to the caller', async () => {
    const payment = new NewebPayPayment({
      merchantId: 'MS154366906',
      aesKey: AES_KEY,
      aesIv: AES_IV,
      bindCardRequestsCache: {
        get: async (): Promise<undefined> => undefined,
        set: async (): Promise<void> => {
          throw new Error('cache down');
        },
      },
    });

    await expect(payment.prepareBindCard('member')).rejects.toThrow('cache down');
  });

  it('does not throw URIError when the description is cut inside a surrogate pair', async () => {
    await expect(
      createPayment().prepare({
        channel: NewebPaymentChannel.CREDIT,
        items: [{ name: `${'a'.repeat(49)}\u{1F600}`, unitPrice: 100, quantity: 1 }],
      }),
    ).resolves.toBeDefined();
  });

  it('refunds only once when refund is called concurrently', async () => {
    const post = jest.spyOn(axios, 'post').mockResolvedValue({ data: { Status: 'SUCCESS', Result: {} } });
    const order = committedOrder(createPayment());
    const results = await Promise.allSettled([order.refund(10), order.refund(10)]);

    expect(post).toHaveBeenCalledTimes(1);
    expect(results.map(result => result.status)).toEqual(['fulfilled', 'rejected']);
  });
});
