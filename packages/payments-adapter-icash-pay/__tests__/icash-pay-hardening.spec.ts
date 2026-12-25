import { OrderState } from '@rytass/payments';
import debug from 'debug';
import { ICashPayOrder } from '../src/icash-pay-order';
import { ICashPayPayment } from '../src/icash-pay-payment';
import { ICashPayBaseUrls, ICashPayDeductResponsePayloadBody } from '../src/typing';

const createGateway = (): ICashPayPayment =>
  new ICashPayPayment({
    baseUrl: ICashPayBaseUrls.DEVELOPMENT,
    merchantId: 'merchant',
    clientPrivateKey: 'private',
    serverPublicKey: 'public',
    aesKey: { id: 'id', key: 'k'.repeat(32), iv: 'i'.repeat(16) },
  });

const createOrder = (gateway: ICashPayPayment): ICashPayOrder =>
  new ICashPayOrder({
    id: 'order-1',
    items: [],
    gateway,
    createdAt: new Date(),
    deductEncData: 'encrypted',
    isTWQRCode: false,
    isRefunded: false,
    paidAmount: 10,
    bonusAmount: 0,
  });

describe('iCashPay hardening', () => {
  it('should keep the debug namespaces enabled by the host application', () => {
    const previous = debug.disable();

    debug.enable('my-app:*');
    createGateway();
    createGateway();

    expect(debug.enabled('my-app:server')).toBe(true);
    expect(debug.enabled('Payment:iCashPay:Error')).toBe(true);
    expect(debug.disable()).toBe('my-app:*,Payment:iCashPay:Error');

    debug.enable(previous);
  });

  it('should send one deduct request for overlapping commits', async () => {
    const gateway = createGateway();
    const commit = jest.spyOn(gateway, 'commit').mockResolvedValue({
      PaymentDate: '2026/01/01 00:00:00',
    } as ICashPayDeductResponsePayloadBody);

    const order = createOrder(gateway);
    const first = order.commit();

    await expect(order.commit()).rejects.toThrow('Order is not committable');
    await first;

    expect(commit).toHaveBeenCalledTimes(1);
    expect(order.state).toBe(OrderState.COMMITTED);
  });

  it('should not report a code left over from an unrelated RegExp match for network errors', async () => {
    const gateway = createGateway();

    jest.spyOn(gateway, 'commit').mockRejectedValue(new Error('socket hang up'));

    const order = createOrder(gateway);

    /(stale)-(value)/.test('stale-value');
    await order.commit();

    expect(order.failedMessage).toEqual({ code: '', message: 'socket hang up' });
  });
});
