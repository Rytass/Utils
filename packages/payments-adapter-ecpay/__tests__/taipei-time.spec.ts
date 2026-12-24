import axios from 'axios';
import { Channel, ECPayOrderForm, ECPayPayment, ECPayTicketGateway } from '../src';
import { getAddMac } from '../__utils__/add-mac';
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

describe('ECPay Taipei time', () => {
  it('writes MerchantTradeDate in Taipei time', async () => {
    const order = await new ECPayPayment().prepare({
      channel: Channel.CREDIT_CARD,
      items: [{ name: 'a', unitPrice: 100, quantity: 1 }],
    });

    expect((order.form as ECPayOrderForm).MerchantTradeDate).toBe('2026/01/02 01:30:00');
  });

  it('reads queried trade dates as Taipei time', async () => {
    const data = getAddMac()({
      MerchantTradeNo: 'order1',
      ItemName: 'a x1',
      TradeAmt: '100',
      TradeDate: '2026/01/02 01:30:00',
      PaymentDate: '2026/01/02 01:31:00',
      PaymentType: 'WebATM_TAISHIN',
      TradeStatus: '1',
    });

    jest.spyOn(axios, 'post').mockResolvedValue({ data: new URLSearchParams(data).toString() });

    const order = await new ECPayPayment().query('order1');

    expect(order.createdAt?.toISOString()).toBe('2026-01-01T17:30:00.000Z');
    expect(order.committedAt?.toISOString()).toBe('2026-01-01T17:31:00.000Z');
  });

  it('formats and parses ticket dates in Taipei time', () => {
    const gateway = new ECPayTicketGateway() as unknown as {
      formatDate(date: Date): string;
      parseDateYMD(value: string): Date;
      parseTimestamp(value: string): Date;
    };

    expect(gateway.formatDate(new Date())).toBe('20260102');
    expect(gateway.parseDateYMD('20260102').toISOString()).toBe('2026-01-01T16:00:00.000Z');
    expect(gateway.parseTimestamp('2026/01/02 01:30:00').toISOString()).toBe('2026-01-01T17:30:00.000Z');
  });
});
