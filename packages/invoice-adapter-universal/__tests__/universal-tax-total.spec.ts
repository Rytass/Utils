import axios from 'axios';
import { TaxType } from '@rytass/invoice';
import { UniversalInvoice, UniversalInvoiceGateway } from '../src';

const items = Array.from({ length: 10 }, (_, index) => ({ name: `item ${index}`, quantity: 1, unitPrice: 10 }));

describe('UniversalInvoiceGateway tax on the taxed total', () => {
  const gateway = new UniversalInvoiceGateway({
    companyID: '12345675',
    userID: 'user',
    auth: 'password',
    apiKey: 'key',
    sellerID: '12345675',
  });

  afterEach(() => jest.restoreAllMocks());

  it.each([undefined, '12345675'])('issues with tax computed once (vatNumber %p)', async vatNumber => {
    const post = jest.spyOn(axios, 'post').mockResolvedValue({
      data: { statusCode: '0', respData: { invNo: 'AB12345678', invDate: '20260102', randomNumber: '1234' } },
    });

    await gateway.issue({ orderId: 'ORDER1', buyerName: 'A123', vatNumber, items });

    expect((post.mock.calls[0][1] as { reqData: object }).reqData).toMatchObject({
      salesAmount: 95,
      taxAmount: 5,
      totalAmount: 100,
    });
  });

  it('keeps allowance header and lines consistent', async () => {
    const post = jest.spyOn(axios, 'post').mockResolvedValue({
      data: { statusCode: '0', respData: { allowanceNumber: 'AL1', allowanceDate: '20260102' } },
    });

    const invoice = new UniversalInvoice({
      orderId: 'ORDER1',
      sellerID: '12345675',
      buyerID: '0000000000',
      items,
      issuedOn: new Date(),
      invoiceNumber: 'AB12345678',
      randomCode: '1234',
      taxType: TaxType.TAXED,
    });

    await gateway.allowance(invoice, items);

    const { reqData } = post.mock.calls[0][1] as {
      reqData: { taxAmount: number; totalAmount: number; salesReturnDetail: { amount: number; tax: number }[] };
    };

    const lines = reqData.salesReturnDetail;

    expect([reqData.totalAmount, reqData.taxAmount]).toEqual([95, 5]);
    expect(lines.reduce((sum, line) => sum + line.amount, 0)).toBe(95);
    expect(lines.reduce((sum, line) => sum + line.tax, 0)).toBe(5);
    expect(lines.every(line => line.amount + line.tax === 10)).toBe(true);
  });
});
