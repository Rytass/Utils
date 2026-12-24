import axios from 'axios';
import { InvoiceCarrierType, TaxType } from '@rytass/invoice';
import { BankProInvoice, BankProInvoiceGateway } from '../src';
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

describe('Bank Pro Taipei time', () => {
  const gateway = new BankProInvoiceGateway({ user: 'u', password: 'p', systemOID: 1, sellerBAN: '80178859' });

  it('writes order dates in Taipei time when voiding', async () => {
    const post = jest.spyOn(axios, 'post').mockResolvedValue({ data: [{ ErrorMessage: '' }] });

    await gateway.void(
      new BankProInvoice({
        orderId: 'ORDER1',
        invoiceNumber: 'AA00000001',
        randomCode: '1234',
        issuedOn: new Date('2025-12-31T17:00:00Z'),
        taxType: TaxType.TAXED,
        items: [{ name: 'Pen', quantity: 1, unitPrice: 100 }],
      }),
    );

    const [order] = JSON.parse(post.mock.calls[0][1] as string).Orders;

    expect([order.OrderDate, order.ExpectedShipDate, order.UpdateOrderDate]).toEqual([
      '2026/01/01',
      '2026/01/02',
      '2026/01/02',
    ]);
  });

  it('reads the issue date as Taipei time', async () => {
    jest.spyOn(axios, 'post').mockResolvedValue({
      data: [{ ErrorMessage: '', InvoiceDate: '2026/01/02 01:30:00', InvoiceNo: 'AA00000001', RandomNumber: '1' }],
    });

    const invoice = await gateway.issue({
      orderId: 'ORDER1',
      items: [{ name: 'Pen', quantity: 1, unitPrice: 100 }],
      carrier: { type: InvoiceCarrierType.PRINT },
    } as never);

    expect(invoice.issuedOn.toISOString()).toBe('2026-01-01T17:30:00.000Z');
  });
});
