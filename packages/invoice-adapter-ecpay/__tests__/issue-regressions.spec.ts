/**
 * @jest-environment node
 */

import axios from 'axios';
import { createCipheriv, createDecipheriv } from 'crypto';
import {
  ECPayInvoice,
  ECPayInvoiceAllowance,
  ECPayInvoiceError,
  ECPayInvoiceGateway,
  ECPayInvoiceRequestBody,
  InvoiceAllowanceState,
  TaxType,
} from '../src';

const AES_IV = 'q9jcZX8Ib9LM8wYk';
const AES_KEY = 'ejCk326UnaZWKisg';
const MERCHANT_ID = '2000132';

function encrypt(data: unknown): string {
  const cipher = createCipheriv('aes-128-cbc', AES_KEY, AES_IV);

  cipher.setAutoPadding(true);

  return [cipher.update(encodeURIComponent(JSON.stringify(data)), 'utf8', 'base64'), cipher.final('base64')].join('');
}

function decryptRequest<T>(body: string): T {
  const { Data } = JSON.parse(body) as { Data: string };
  const decipher = createDecipheriv('aes-128-cbc', AES_KEY, AES_IV);

  return JSON.parse(decodeURIComponent([decipher.update(Data, 'base64', 'utf8'), decipher.final('utf8')].join('')));
}

function okResponse(data: unknown): { data: Record<string, unknown> } {
  return { data: { MerchantID: MERCHANT_ID, TransCode: 1, TransMsg: 'Success', Data: encrypt(data) } };
}

const ISSUED = {
  RtnCode: 1,
  RtnMsg: '開立發票成功',
  InvoiceNo: 'YA88888888',
  InvoiceDate: '2022-06-17+14:29:59',
  RandomNumber: '2358',
};

describe('ECPayInvoiceGateway issue regressions', () => {
  const post = jest.spyOn(axios, 'post');
  const gateway = new ECPayInvoiceGateway();

  afterEach(() => {
    post.mockReset();
  });

  async function issueAndCapture(
    items: Parameters<ECPayInvoiceGateway['issue']>[0]['items'],
    customerId?: string,
  ): Promise<ECPayInvoiceRequestBody> {
    let captured: ECPayInvoiceRequestBody | undefined;

    post.mockImplementationOnce(async (_url: string, body: unknown) => {
      captured = decryptRequest<ECPayInvoiceRequestBody>(body as string);

      return okResponse(ISSUED);
    });

    await gateway.issue({
      orderId: 'REGRESSION01',
      customer: { id: customerId, email: 'test@example.com' },
      items,
    });

    if (!captured) throw new Error('request was not sent');

    return captured;
  }

  describe('tax type codes follow the ECPay spec (1 應稅, 2 零稅率, 3 免稅)', () => {
    it('sends 免稅 as TaxType 3 with SpecialTaxType 8', async () => {
      const body = await issueAndCapture([{ name: 'Book', quantity: 1, unitPrice: 100, taxType: TaxType.TAX_FREE }]);

      expect(body.TaxType).toBe('3');
      expect(body.SpecialTaxType).toBe(8);
      expect(body.Items[0].ItemTaxType).toBe('3');
    });

    it('sends 零稅率 as TaxType 2 with SpecialTaxType 0', async () => {
      const body = await issueAndCapture([{ name: 'Export', quantity: 1, unitPrice: 100, taxType: TaxType.ZERO_TAX }]);

      expect(body.TaxType).toBe('2');
      expect(body.SpecialTaxType).toBe(0);
      expect(body.Items[0].ItemTaxType).toBe('2');
    });

    it('sends 應稅 as TaxType 1 with SpecialTaxType 0', async () => {
      const body = await issueAndCapture([{ name: 'Pen', quantity: 1, unitPrice: 100 }]);

      expect(body.TaxType).toBe('1');
      expect(body.SpecialTaxType).toBe(0);
      expect(body.Items[0].ItemTaxType).toBe('1');
    });

    it('marks each item of a 應稅 + 免稅 invoice with its own code', async () => {
      const body = await issueAndCapture([
        { name: 'Pen', quantity: 1, unitPrice: 100, taxType: TaxType.TAXED },
        { name: 'Book', quantity: 1, unitPrice: 50, taxType: TaxType.TAX_FREE },
      ]);

      expect(body.TaxType).toBe('9');
      expect(body.SpecialTaxType).toBe(0);
      expect(body.Items.map(item => item.ItemTaxType)).toEqual(['1', '3']);
    });

    it('marks each item of a 應稅 + 零稅率 invoice with its own code', async () => {
      const body = await issueAndCapture([
        { name: 'Pen', quantity: 1, unitPrice: 100, taxType: TaxType.TAXED },
        { name: 'Export', quantity: 1, unitPrice: 50, taxType: TaxType.ZERO_TAX },
      ]);

      expect(body.TaxType).toBe('9');
      expect(body.SpecialTaxType).toBe(0);
      expect(body.Items.map(item => item.ItemTaxType)).toEqual(['1', '2']);
    });
  });

  describe('customer.id', () => {
    it.each(['MEMBER_001', 'abc123', '_', 'A'.repeat(20)])('accepts %s and sends it as CustomerID', async id => {
      const body = await issueAndCapture([{ name: 'Pen', quantity: 1, unitPrice: 100 }], id);

      expect(body.CustomerID).toBe(id);
    });

    it.each(['member-001', 'member 001', '會員001', 'a.b'])('rejects %s', async id => {
      await expect(
        gateway.issue({
          orderId: 'REGRESSION01',
          customer: { id, email: 'test@example.com' },
          items: [{ name: 'Pen', quantity: 1, unitPrice: 100 }],
        }),
      ).rejects.toThrow('`customer.id` only allowed number, alphabets and underline');

      expect(post).not.toHaveBeenCalled();
    });

    it('rejects an id longer than 20 characters', async () => {
      await expect(
        gateway.issue({
          orderId: 'REGRESSION01',
          customer: { id: 'A'.repeat(21), email: 'test@example.com' },
          items: [{ name: 'Pen', quantity: 1, unitPrice: 100 }],
        }),
      ).rejects.toThrow('`customer.id` max length is 20');
    });
  });

  describe('errors carry the ECPay code and message', () => {
    const issue = (): Promise<ECPayInvoice> =>
      gateway.issue({
        orderId: 'REGRESSION01',
        customer: { email: 'test@example.com' },
        items: [{ name: 'Pen', quantity: 1, unitPrice: 100 }],
      });

    const invoice = (): ECPayInvoice =>
      new ECPayInvoice({
        orderId: 'REGRESSION01',
        taxType: TaxType.TAXED,
        issuedOn: new Date('2022-06-17T06:29:59Z'),
        invoiceNumber: 'YA88888888',
        randomCode: '2358',
        items: [{ name: 'Pen', quantity: 1, unitPrice: 100 }],
      });

    async function captureError(promise: Promise<unknown>): Promise<ECPayInvoiceError> {
      try {
        await promise;
      } catch (error) {
        return error as ECPayInvoiceError;
      }

      throw new Error('expected a rejection');
    }

    it('issue: RtnCode and RtnMsg', async () => {
      post.mockResolvedValueOnce(okResponse({ RtnCode: 1200046, RtnMsg: '客戶編號格式錯誤' }));

      const error = await captureError(issue());

      expect(error).toBeInstanceOf(ECPayInvoiceError);
      expect(error.message).toBe('ECPay issue failed: [1200046] 客戶編號格式錯誤');
      expect(error.code).toBe(1200046);
      expect(error.ecpayMessage).toBe('客戶編號格式錯誤');
    });

    it('issue: TransCode and TransMsg', async () => {
      post.mockResolvedValueOnce({ data: { MerchantID: MERCHANT_ID, TransCode: 999, TransMsg: '解密失敗', Data: '' } });

      const error = await captureError(issue());

      expect(error).toBeInstanceOf(ECPayInvoiceError);
      expect(error.message).toBe('ECPay gateway error: [999] 解密失敗');
      expect(error.code).toBe(999);
    });

    it('void: RtnCode and RtnMsg', async () => {
      post.mockResolvedValueOnce(okResponse({ RtnCode: 1500006, RtnMsg: '發票已作廢' }));

      await expect(gateway.void(invoice(), { reason: 'test' })).rejects.toThrow(
        'ECPay void failed: [1500006] 發票已作廢',
      );
    });

    it('void: TransCode and TransMsg', async () => {
      post.mockResolvedValueOnce({ data: { MerchantID: MERCHANT_ID, TransCode: 999, TransMsg: '解密失敗', Data: '' } });

      await expect(gateway.void(invoice(), { reason: 'test' })).rejects.toThrow('ECPay gateway error: [999] 解密失敗');
    });

    it('query: RtnCode and RtnMsg', async () => {
      post.mockResolvedValueOnce(okResponse({ RtnCode: 1600003, RtnMsg: '查無發票資料' }));

      await expect(gateway.query({ orderId: 'REGRESSION01' })).rejects.toThrow(
        'ECPay query failed: [1600003] 查無發票資料',
      );
    });

    it('query: TransCode and TransMsg', async () => {
      post.mockResolvedValueOnce({ data: { MerchantID: MERCHANT_ID, TransCode: 999, TransMsg: '解密失敗', Data: '' } });

      await expect(gateway.query({ orderId: 'REGRESSION01' })).rejects.toThrow('ECPay gateway error: [999] 解密失敗');
    });

    it('allowance: RtnCode and RtnMsg', async () => {
      post.mockResolvedValueOnce(okResponse({ RtnCode: 2000046, RtnMsg: '折讓金額超過' }));

      await expect(gateway.allowance(invoice(), [{ name: 'Pen', quantity: 1, unitPrice: 10 }])).rejects.toThrow(
        'ECPay allowance failed: [2000046] 折讓金額超過',
      );
    });

    it('invalid allowance: RtnCode and RtnMsg', async () => {
      post.mockResolvedValueOnce(okResponse({ RtnCode: 2100001, RtnMsg: '折讓單不存在' }));

      const parent = invoice();
      const allowance = new ECPayInvoiceAllowance({
        allowanceNumber: '2022061712345678',
        allowancePrice: 10,
        allowancedOn: new Date(),
        remainingAmount: 90,
        items: [{ name: 'Pen', quantity: 1, unitPrice: 10 }],
        parentInvoice: parent,
        status: InvoiceAllowanceState.ISSUED,
      });

      await expect(gateway.invalidAllowance(allowance)).rejects.toThrow(
        'ECPay invalid allowance failed: [2100001] 折讓單不存在',
      );
    });

    it('list: TransCode and TransMsg', async () => {
      post.mockResolvedValueOnce({ data: { MerchantID: MERCHANT_ID, TransCode: 999, TransMsg: '解密失敗', Data: '' } });

      await expect(gateway.list({ startDate: '2022-06-01', endDate: '2022-06-30' })).rejects.toThrow(
        'ECPay gateway error: [999] 解密失敗',
      );
    });
  });
});
