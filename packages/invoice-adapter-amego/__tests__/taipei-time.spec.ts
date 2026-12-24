import axios from 'axios';
import { InvoiceState, TaxType } from '@rytass/invoice';
import { AmegoInvoice, AmegoInvoiceGateway } from '../src';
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

describe('Amego Taipei time', () => {
  it('writes allowance and original invoice dates in Taipei time', async () => {
    const post = jest.spyOn(axios, 'post').mockResolvedValue({ data: { code: 0, msg: '' } });

    const invoice = new AmegoInvoice({
      orderId: 'ORDER1',
      invoiceNumber: 'AA00000001',
      randomCode: '1234',
      issuedOn: new Date('2025-12-31T17:00:00Z'),
      items: [{ name: 'Pen', quantity: 1, unitPrice: 100, taxType: TaxType.TAXED }],
      taxType: TaxType.TAXED,
      voidOn: null,
      state: InvoiceState.ISSUED,
    });

    await new AmegoInvoiceGateway({ appKey: 'sHeq7t8G1wiQvhAuIM27', vatNumber: '12345678' }).allowance(invoice, [
      { name: 'Pen', quantity: 1, unitPrice: 30, taxType: TaxType.TAXED },
    ]);

    const [payload] = JSON.parse(new URLSearchParams(post.mock.calls[0][1] as string).get('data') as string);

    expect(payload.AllowanceDate).toBe('20260102');
    expect(payload.ProductItem[0].OriginalInvoiceDate).toBe('20260101');
  });

  it('reads queried invoice and allowance dates as Taipei time', async () => {
    jest.spyOn(axios, 'post').mockResolvedValue({
      data: {
        code: 0,
        msg: '',
        data: {
          order_id: 'ORDER1',
          invoice_number: 'AA00000001',
          invoice_type: 'C0401',
          invoice_date: '20260102',
          invoice_time: '01:30:00',
          tax_rate: '0.05',
          product_item: [],
          allowance: [{ allowance_date: '20260102', invoice_type: 'G0401', total_amount: 29, tax_amount: 1 }],
        },
      },
    });

    const invoice = await new AmegoInvoiceGateway({ appKey: 'sHeq7t8G1wiQvhAuIM27', vatNumber: '12345678' }).query({
      orderId: 'ORDER1',
    });

    expect(invoice.issuedOn.toISOString()).toBe('2026-01-01T17:30:00.000Z');
    expect(invoice.allowances[0].allowancedOn.toISOString()).toBe('2026-01-01T16:00:00.000Z');
  });
});
