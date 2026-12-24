import axios from 'axios';
import { InvoiceAllowanceState, InvoiceState, TaxType } from '@rytass/invoice';
import { AmegoInvoice, AmegoInvoiceGateway } from '../src';

describe('AmegoInvoiceGateway allowance amounts', () => {
  const post = jest.spyOn(axios, 'post');
  const gateway = new AmegoInvoiceGateway({ appKey: 'sHeq7t8G1wiQvhAuIM27', vatNumber: '12345678' });

  afterEach(() => {
    post.mockReset();
  });

  it('deducts the allowance from nowAmount', async () => {
    post.mockResolvedValueOnce({ data: { code: 0, msg: '' } });

    const invoice = new AmegoInvoice({
      orderId: 'ORDER1',
      invoiceNumber: 'AA00000001',
      randomCode: '1234',
      items: [{ name: 'Pen', quantity: 1, unitPrice: 100, taxType: TaxType.TAXED }],
      taxType: TaxType.TAXED,
      voidOn: null,
      state: InvoiceState.ISSUED,
    });

    await gateway.allowance(invoice, [{ name: 'Pen', quantity: 1, unitPrice: 30, taxType: TaxType.TAXED }]);

    expect(invoice.nowAmount).toBe(70);

    invoice.allowances[0].invalid();

    expect(invoice.nowAmount).toBe(100);
  });

  it('does not add voided allowances back to the parent invoice of a queried allowance', async () => {
    const allowance = (allowance_number: string): Record<string, unknown> => ({
      invoice_type: 'G0501',
      invoice_status: 99,
      allowance_type: '2',
      allowance_number,
      allowance_date: '20250102',
      tax_amount: 1,
      total_amount: 29,
    });

    post.mockResolvedValueOnce({
      data: {
        code: 0,
        msg: '',
        data: {
          order_id: 'ORDER1',
          invoice_number: 'AA00000001',
          random_number: '1234',
          invoice_type: 'C0401',
          invoice_date: '20250101',
          invoice_time: '10:00:00',
          buyer_identifier: '0000000000',
          tax_rate: '0.05',
          tax_type: 1,
          allowance: [allowance('A1'), allowance('A2')],
          product_item: [{ tax_type: 1, description: 'Pen', unit_price: 100, quantity: 1, amount: 100 }],
          cancel_date: 0,
        },
      },
    });

    const invoice = await gateway.query({ orderId: 'ORDER1' });

    expect(invoice.nowAmount).toBe(100);
    expect(invoice.allowances.map(item => item.status)).toEqual([
      InvoiceAllowanceState.INVALID,
      InvoiceAllowanceState.INVALID,
    ]);

    expect(invoice.allowances.map(item => item.parentInvoice.nowAmount)).toEqual([100, 100]);
  });
});
