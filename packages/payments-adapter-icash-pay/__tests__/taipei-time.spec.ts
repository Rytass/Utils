import { ICashPayPayment } from '../src/icash-pay-payment';
import { ICashPayBaseUrls, ICashPayDeductResponsePayloadBody } from '../src/typing';
import { Settings } from 'luxon';

// A non-Taipei default zone, so the assertions do not depend on the host time zone.
beforeAll(() => {
  Settings.defaultZone = 'America/New_York';
  jest.useFakeTimers({ now: new Date('2026-01-01T17:30:00Z'), doNotFake: ['nextTick', 'setImmediate'] });
});

afterAll(() => {
  Settings.defaultZone = 'system';
  jest.useRealTimers();
});

afterEach(() => jest.restoreAllMocks());

describe('iCash Pay Taipei time', () => {
  it('sends MerchantTradeDate and reads PaymentDate in Taipei time', async () => {
    const gateway = new ICashPayPayment({
      baseUrl: ICashPayBaseUrls.DEVELOPMENT,
      merchantId: 'merchant',
      clientPrivateKey: 'private',
      serverPublicKey: 'public',
      aesKey: { id: 'id', key: 'k'.repeat(32), iv: 'i'.repeat(16) },
    });

    const encrypt = jest.spyOn(gateway, 'encrypt').mockReturnValue('encrypted');

    jest
      .spyOn(gateway, 'commit')
      .mockResolvedValue({ PaymentDate: '2026/01/02 01:31:00' } as ICashPayDeductResponsePayloadBody);

    const order = await gateway.prepare({
      id: 'order1',
      storeName: 'store',
      amount: 100,
      barcode: 'barcode',
      items: [{ name: 'a', unitPrice: 100, quantity: 1 }],
    });

    await order.commit();

    expect(JSON.parse(encrypt.mock.calls[0][0]).MerchantTradeDate).toBe('2026/01/02 01:30:00');
    expect(order.committedAt?.toISOString()).toBe('2026-01-01T17:31:00.000Z');
  });
});
