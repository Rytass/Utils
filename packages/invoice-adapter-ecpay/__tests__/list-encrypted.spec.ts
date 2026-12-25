import axios from 'axios';
import { createCipheriv } from 'crypto';
import { ECPayInvoiceGateway } from '../src';

describe('ECPayInvoiceGateway list with encrypted Data', () => {
  const post = jest.spyOn(axios, 'post');

  afterEach(() => {
    post.mockReset();
  });

  it('decrypts Data before reading the invoice list', async () => {
    const cipher = createCipheriv('aes-128-cbc', 'ejCk326UnaZWKisg', 'q9jcZX8Ib9LM8wYk');
    const plain = encodeURIComponent(
      JSON.stringify({
        RtnCode: 1,
        InvoiceData: [
          {
            IIS_Number: 'FJ20004474',
            IIS_Relate_Number: 'ORDER1',
            IIS_Sales_Amount: 100,
            IIS_Tax_Type: '1',
            IIS_Create_Date: '2025-01-02 10:00:00',
            IIS_Invalid_Status: '0',
            IIS_Award_Type: '0',
          },
        ],
      }),
    );

    post.mockResolvedValueOnce({
      data: { TransCode: 1, Data: cipher.update(plain, 'utf8', 'base64') + cipher.final('base64') },
    });

    const invoices = await new ECPayInvoiceGateway().list({ startDate: '2025-01-01', endDate: '2025-01-31' });

    expect(invoices.map(invoice => [invoice.invoiceNumber, invoice.issuedAmount])).toEqual([['FJ20004474', 100]]);
  });
});
