import axios from 'axios';
import { InvoiceCarrierType, TaxType } from '@rytass/invoice';
import { EZPayInvoiceGateway } from '../src';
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

describe('EZPay Taipei time', () => {
  it('reads CreateTime as Taipei time', async () => {
    jest.spyOn(axios, 'post').mockResolvedValue({
      data: { Status: 'SUCCESS', Result: JSON.stringify({ CreateTime: '2026-01-02 01:30:00' }) },
    });

    const gateway = new EZPayInvoiceGateway({
      hashIv: 'gmY2MPN8PHFvA7KR',
      hashKey: 'cNg3wIe8PkCVcqb37RY0LFbf00FgrNXg',
      merchantId: '31090553',
    });

    jest.spyOn(gateway as unknown as { getResponseCheckCode(): string }, 'getResponseCheckCode').mockReturnValue('');

    const invoice = await gateway.issue({
      orderId: 'ORDER1',
      items: [{ name: 'Pen', quantity: 1, unitPrice: 100, unit: 'x', taxType: TaxType.TAXED }],
      buyerEmail: 'a@b.co',
      buyerName: 'Tester',
      carrier: { type: InvoiceCarrierType.PRINT },
    } as never);

    expect(invoice.issuedOn.toISOString()).toBe('2026-01-01T17:30:00.000Z');
  });
});
