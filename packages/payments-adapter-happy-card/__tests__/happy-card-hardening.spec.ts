import { OrderState, PaymentEvents } from '@rytass/payments';
import { HappyCardOrder } from '../src/happy-card-order';
import { HappyCardPayment } from '../src/happy-card-payment';
import { HappyCardCommitMessage, HappyCardProductType } from '../src/typings';

const createOrder = (gateway: HappyCardPayment): HappyCardOrder<HappyCardCommitMessage> =>
  new HappyCardOrder({
    id: 'order-1',
    productType: HappyCardProductType.INVOICE_FIRST_HAPPY_CARD_GF,
    items: [],
    gateway,
    createdAt: new Date(),
    payload: {
      request_no: 'order-1',
      trade_date: '2026-01-01T00:00:00',
      is_own_cup: 0,
      cup_count: 0,
      card_list: [{ card_sn: 'card', record_list: [], use_list: [] }],
    },
  });

describe('HappyCardOrder hardening', () => {
  let gateway: HappyCardPayment;

  beforeEach(() => {
    gateway = new HappyCardPayment({ cSource: 'source', key: 'key' });
  });

  it('should send one Pay request for overlapping commits', async () => {
    const commit = jest.spyOn(gateway, 'commit').mockResolvedValue(undefined);
    const order = createOrder(gateway);
    const first = order.commit();

    await expect(order.commit()).rejects.toThrow('Order is not committable');
    await first;

    expect(commit).toHaveBeenCalledTimes(1);
    expect(order.state).toBe(OrderState.COMMITTED);
  });

  it('should send one CancelPay request for overlapping refunds', async () => {
    jest.spyOn(gateway, 'commit').mockResolvedValue(undefined);
    const refund = jest.spyOn(gateway, 'refund').mockResolvedValue(undefined);
    const order = createOrder(gateway);

    await order.commit();

    const first = order.refund();

    await expect(order.refund()).rejects.toThrow('Order is not committed');
    await first;

    expect(refund).toHaveBeenCalledTimes(1);
  });

  it('should not report a code left over from an unrelated RegExp match for network errors', async () => {
    jest.spyOn(gateway, 'commit').mockRejectedValue(new Error('socket hang up'));
    const order = createOrder(gateway);

    /(stale)-(value)/.test('stale-value');
    await order.commit();

    expect(order.failedMessage).toEqual({ code: '', message: 'socket hang up' });
  });

  it('should allow a refund from inside the committed listener', async () => {
    jest.spyOn(gateway, 'commit').mockResolvedValue(undefined);
    const refund = jest.spyOn(gateway, 'refund').mockResolvedValue(undefined);
    const order = createOrder(gateway);
    const refunds: Promise<void>[] = [];

    gateway.emitter.on(PaymentEvents.ORDER_COMMITTED, () => refunds.push(order.refund()));

    await order.commit();
    await Promise.all(refunds);

    expect(refund).toHaveBeenCalledTimes(1);
    expect(order.state).toBe(OrderState.REFUNDED);
  });
});
