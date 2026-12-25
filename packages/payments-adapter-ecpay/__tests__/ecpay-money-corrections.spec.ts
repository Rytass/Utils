import axios from 'axios';
import { EventEmitter } from 'events';
import type { IncomingMessage, ServerResponse } from 'http';
import {
  Channel,
  ECPayCallbackPaymentType,
  ECPayOrder,
  ECPayPayment,
  ECPayQueryResultStatus,
  OrderState,
} from '../src';
import { getAddMac } from '../__utils__/add-mac';

const PRODUCTION_URL = 'https://payment.ecpay.com.tw';

const simulatePaid = async (payment: ECPayPayment, orderId: string): Promise<jest.Mock> => {
  const req = Object.assign(new EventEmitter(), { method: 'POST', url: '/payments/ecpay/callback' });
  const end = jest.fn();
  const done = new Promise<void>(resolve => end.mockImplementation(() => resolve()));

  await payment.defaultServerListener(
    req as unknown as IncomingMessage,
    { writeHead: jest.fn(), end } as unknown as ServerResponse,
  );

  req.emit(
    'data',
    Buffer.from(
      new URLSearchParams(
        getAddMac()({
          MerchantID: '2000132',
          MerchantTradeNo: orderId,
          RtnCode: '1',
          RtnMsg: 'paid',
          TradeAmt: '100',
          PaymentType: 'Credit_CreditCard',
          TradeDate: '2026/01/02 01:30:00',
          PaymentDate: '2026/01/02 01:31:00',
          process_date: '2026/01/02 01:31:00',
          SimulatePaid: '1',
        }),
      ).toString(),
    ),
  );

  req.emit('end');
  await done;

  return end;
};

const prepare = async (payment: ECPayPayment): Promise<ECPayOrder<never>> => {
  const order = await payment.prepare({
    id: 'order1',
    channel: Channel.CREDIT_CARD,
    items: [{ name: 'a', unitPrice: 100, quantity: 1 }],
  });

  order.formHTML;

  return order as unknown as ECPayOrder<never>;
};

describe('ECPay simulated payments', () => {
  it('acknowledges but does not commit on the production endpoint', async () => {
    const onCommit = jest.fn();
    const payment = new ECPayPayment({ baseUrl: PRODUCTION_URL, onCommit });
    const order = await prepare(payment);
    const end = await simulatePaid(payment, order.id);

    expect(end).toHaveBeenCalledWith('1|OK');
    expect(order.state).toBe(OrderState.PRE_COMMIT);
    expect(onCommit).not.toHaveBeenCalled();
  });

  it('does not commit when handlePaymentResult is called directly on production', async () => {
    const payment = new ECPayPayment({ baseUrl: PRODUCTION_URL });
    const order = await prepare(payment);

    payment.handlePaymentResult(order, { SimulatePaid: 1, RtnCode: 1 } as never);

    expect(order.state).toBe(OrderState.PRE_COMMIT);
  });

  it('still commits on the stage endpoint', async () => {
    const payment = new ECPayPayment();
    const order = await prepare(payment);
    const end = await simulatePaid(payment, order.id);

    expect(end).toHaveBeenCalledWith('1|OK');
    expect(order.state).toBe(OrderState.COMMITTED);
  });
});

describe('ECPay refund amount', () => {
  const createOrder = (payment: ECPayPayment): ECPayOrder<never> =>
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

  afterEach(() => jest.restoreAllMocks());

  it.each([0, -1, Number.NaN])('rejects %p without calling ECPay', async amount => {
    const post = jest.spyOn(axios, 'post').mockRejectedValue(new Error('should not be called'));
    const order = createOrder(new ECPayPayment());

    await expect(order.refund(amount)).rejects.toThrow('Refund amount must be a positive number');
    expect(post).not.toHaveBeenCalled();
    expect(order.state).toBe(OrderState.COMMITTED);
  });
});
