import axios from 'axios';
import { InvoiceAllowanceState, InvoiceState, TaxType } from '@rytass/invoice';
import { BankProInvoice, BankProInvoiceGateway } from '../src';
import { BankProAllowance } from '../src/bank-pro-allowance';

describe('BankProInvoiceGateway invoice state', () => {
  const post = jest.spyOn(axios, 'post');
  const gateway = new BankProInvoiceGateway({
    user: 'user',
    password: 'password',
    systemOID: 1,
    sellerBAN: '80178859',
  });

  afterEach(() => {
    post.mockReset();
  });

  const createInvoice = (): BankProInvoice =>
    new BankProInvoice({
      orderId: 'ORDER1',
      invoiceNumber: 'AA00000001',
      randomCode: '1234',
      issuedOn: new Date(),
      taxType: TaxType.TAXED,
      items: [{ name: 'Pen', quantity: 1, unitPrice: 100 }],
    });

  const allowanceResponse = {
    data: [{ ErrorMessage: '', AllowanceNo: 'AL1', AllowanceDate: '2025/01/02 10:00:00' }],
  };

  it.each([
    ['Y', InvoiceState.VOID],
    ['N', InvoiceState.ISSUED],
  ])('maps IsNillify %s of a queried invoice to %s', async (IsNillify, state) => {
    post.mockResolvedValueOnce({
      data: [
        {
          InvoiceNo: 'AA00000001',
          InvoiceDate: '2025/01/02',
          OrderNo: 'ORDER1',
          RandomNumber: '1234',
          RateType: '應稅',
          IsNillify,
          InvoiceDetails: [{ ProductName: 'Pen', Qty: '1', UnitPrice: '100' }],
        },
      ],
    });

    const invoice = await gateway.query({ orderId: 'ORDER1' });

    expect(invoice.state).toBe(state);
  });

  it('deducts an allowance from nowAmount and restores it when invalidated', async () => {
    post.mockResolvedValueOnce(allowanceResponse).mockResolvedValueOnce({ data: [{ ErrorMessage: '' }] });

    const invoice = createInvoice();

    await gateway.allowance(invoice, [{ name: 'Pen', quantity: 1, unitPrice: 30 }]);

    expect(invoice.nowAmount).toBe(70);

    const [allowance] = invoice.allowances;

    await gateway.invalidAllowance(allowance);

    expect(invoice.nowAmount).toBe(100);
    expect(allowance.status).toBe(InvoiceAllowanceState.INVALID);
    expect(allowance.invalidOn).toBeInstanceOf(Date);

    allowance.invalid();

    expect(invoice.nowAmount).toBe(100);
  });

  it('does not inflate nowAmount when invalidating an allowance that was never deducted', () => {
    const invoice = createInvoice();
    const allowance = new BankProAllowance({
      allowanceNumber: 'AL1',
      allowancePrice: 30,
      allowancedOn: new Date(),
      items: [],
      parentInvoice: invoice,
      status: InvoiceAllowanceState.ISSUED,
      invalidOn: null,
    });

    allowance.invalid();

    expect(allowance.status).toBe(InvoiceAllowanceState.INVALID);
    expect(invoice.nowAmount).toBe(100);
  });
});
