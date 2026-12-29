/**
 * @jest-environment node
 */

/**
 * 金額以光貿 API 文件「打統編(含稅價)」「打統編(未稅價)」範例為準：兩者皆為 160 / 8 / 168
 */

import axios from 'axios';
import { AmegoInvoiceGateway, AmegoInvoiceIssueOptions, AmegoPaymentItem, TaxType } from '../src';

jest.mock('axios');

const mockedAxios = axios as jest.Mocked<typeof axios>;

const taxed = (unitPrice: number, quantity = 1): AmegoPaymentItem => ({
  name: '測試商品',
  unitPrice,
  quantity,
  taxType: TaxType.TAXED,
});

describe('Amego invoice amounts', () => {
  const gateway = new AmegoInvoiceGateway({ appKey: 'key', vatNumber: '12345678' });

  const issue = async (
    options: Partial<AmegoInvoiceIssueOptions>,
  ): Promise<{ payload: Record<string, unknown>; invoice: Awaited<ReturnType<typeof gateway.issue>> }> => {
    mockedAxios.post.mockResolvedValueOnce({
      data: { code: 0, msg: '', invoice_number: 'AA00000001', invoice_time: 1700000000, random_number: '1234' },
    });

    const invoice = await gateway.issue({
      orderId: 'A1',
      vatNumber: '28080623',
      taxType: TaxType.TAXED,
      ...options,
    } as AmegoInvoiceIssueOptions);

    const body = mockedAxios.post.mock.calls[mockedAxios.post.mock.calls.length - 1][1] as string;

    return { payload: JSON.parse(new URLSearchParams(body).get('data') as string), invoice };
  };

  afterEach(() => jest.clearAllMocks());

  it('should add the tax on top of untaxed prices', async () => {
    const { payload, invoice } = await issue({ detailVat: false, items: [taxed(161.9), taxed(-1.9)] });

    expect(payload).toMatchObject({ SalesAmount: 160, TaxAmount: 8, TotalAmount: 168, DetailVat: 0 });
    expect(invoice.issuedAmount).toBe(168);
    expect(invoice.nowAmount).toBe(168);
    expect(invoice.taxAmount).toBe(8);
  });

  it('should split the tax out of tax-included prices', async () => {
    const { payload, invoice } = await issue({ detailVat: true, items: [taxed(170), taxed(-2)] });

    expect(payload).toMatchObject({ SalesAmount: 160, TaxAmount: 8, TotalAmount: 168, DetailVat: 1 });
    expect(invoice.issuedAmount).toBe(168);
  });

  it('should treat prices as tax-included when detailVat is omitted', async () => {
    const { payload } = await issue({ vatNumber: undefined, items: [taxed(168)] });

    expect(payload).toMatchObject({ SalesAmount: 168, TaxAmount: 0, TotalAmount: 168, DetailVat: 1 });
  });

  it('should only tax the taxed items of an untaxed-price invoice', async () => {
    const { payload, invoice } = await issue({
      detailVat: false,
      taxType: TaxType.MIXED,
      items: [taxed(100), { ...taxed(50), taxType: TaxType.TAX_FREE }],
    });

    expect(payload).toMatchObject({ SalesAmount: 100, FreeTaxSalesAmount: 50, TaxAmount: 5, TotalAmount: 155 });
    expect(invoice.issuedAmount).toBe(155);
  });

  it('should round fractional prices to whole dollars', async () => {
    const items = [{ ...taxed(33.3), quantity: 3 }];
    const { payload, invoice } = await issue({ detailVat: true, items });

    expect([payload.SalesAmount, payload.TaxAmount, payload.TotalAmount]).toEqual([95, 5, 100]);
    expect(invoice.issuedAmount).toBe(100);

    mockedAxios.post.mockResolvedValueOnce({ data: { code: 0, msg: '' } });
    await gateway.allowance(invoice, items);

    expect(invoice.nowAmount).toBe(0);
  });

  it.each([
    ['untaxed prices', false, [1000], 1050],
    ['several untaxed prices', false, [10.5, 10.5, 3.3], 25],
    ['fractional prices rounding up', true, [10.5, 10.5], 21],
    ['fractional prices rounding down', true, [33.3, 33.3], 67],
  ])('should be cleared by a full allowance with %s', async (_label, detailVat, prices, total) => {
    const items = prices.map(price => taxed(price));
    const { invoice } = await issue({ detailVat, items });

    expect(invoice.issuedAmount).toBe(total);

    mockedAxios.post.mockResolvedValueOnce({ data: { code: 0, msg: '' } });
    await gateway.allowance(invoice, items);

    const body = mockedAxios.post.mock.calls[mockedAxios.post.mock.calls.length - 1][1] as string;
    const [payload] = JSON.parse(new URLSearchParams(body).get('data') as string);
    const sum = (key: string): number =>
      payload.ProductItem.reduce((acc: number, item: Record<string, number>) => acc + item[key], 0);

    expect(invoice.nowAmount).toBe(0);
    expect(payload.TaxAmount + payload.TotalAmount).toBe(total);
    expect([sum('Tax'), sum('Amount')]).toEqual([payload.TaxAmount, payload.TotalAmount]);
  });

  it('should split the tax out of the rounded total', async () => {
    const { payload } = await issue({ detailVat: true, items: [taxed(33.3), taxed(33.3)] });

    expect([payload.SalesAmount, payload.TaxAmount, payload.TotalAmount]).toEqual([64, 3, 67]);
  });

  it('should reject an invoice remark Amego does not accept', async () => {
    await expect(
      gateway.issue({
        orderId: 'A1',
        taxType: TaxType.TAXED,
        items: [taxed(105)],
        remark: '備'.repeat(201),
      } as AmegoInvoiceIssueOptions),
    ).rejects.toThrow('Invoice remark must be less than or equal to 200 characters');

    expect(mockedAxios.post).not.toHaveBeenCalled();
  });

  it('should send the invoice remark', async () => {
    const { payload } = await issue({ detailVat: true, items: [taxed(105)], remark: '月結訂單' });

    expect(payload.MainRemark).toBe('月結訂單');
  });

  it.each([
    ['tax-free items carry no tax', [{ ...taxed(100), taxType: TaxType.TAX_FREE }], [[100, 100, 0]], 0, 100],
    [
      'tax matches the invoice',
      [taxed(10), taxed(10), taxed(10)],
      [
        [9.5238095, 10, 0],
        [9.5238095, 9, 1],
        [9.5238095, 10, 0],
      ],
      1,
      29,
    ],
    ['small items may carry no tax', [taxed(10)], [[9.5238095, 10, 0]], 0, 10],
    [
      'mixed items are taxed separately',
      [taxed(105), { ...taxed(100), taxType: TaxType.TAX_FREE }],
      [
        [100, 100, 5],
        [100, 100, 0],
      ],
      5,
      200,
    ],
  ] as [string, AmegoPaymentItem[], number[][], number, number][])(
    'should build allowances whose %s',
    async (_label, items, lines, tax, total) => {
      const { payload: issued, invoice } = await issue({ detailVat: true, taxType: TaxType.MIXED, items });

      expect([issued.TaxAmount, invoice.taxAmount]).toEqual([tax, tax]);

      mockedAxios.post.mockResolvedValueOnce({ data: { code: 0, msg: '' } });
      await gateway.allowance(invoice, items);

      const body = mockedAxios.post.mock.calls[mockedAxios.post.mock.calls.length - 1][1] as string;
      const [payload] = JSON.parse(new URLSearchParams(body).get('data') as string);

      expect(
        payload.ProductItem.map((item: Record<string, number>) => [item.UnitPrice, item.Amount, item.Tax]),
      ).toEqual(lines);

      expect([payload.TaxAmount, payload.TotalAmount]).toEqual([tax, total]);
      expect(invoice.nowAmount).toBe(0);
    },
  );

  describe('consecutive allowances', () => {
    const allow = async (
      invoice: Awaited<ReturnType<typeof gateway.issue>>,
      items: AmegoPaymentItem[],
    ): Promise<number> => {
      mockedAxios.post.mockResolvedValueOnce({ data: { code: 0, msg: '' } });
      await gateway.allowance(invoice, items);

      const body = mockedAxios.post.mock.calls[mockedAxios.post.mock.calls.length - 1][1] as string;

      return JSON.parse(new URLSearchParams(body).get('data') as string)[0].TaxAmount;
    };

    it.each([
      [true, [11, 11], [1, 0]],
      [true, [10, 10, 10], [0, 1, 0]],
      [true, [100, 333, 7, 1], [5, 16, 0, 0]],
      [false, [10, 10], [1, 0]],
      [false, [9, 9, 9], [0, 1, 0]],
    ])('should add up to the invoice tax (detailVat %s, %j)', async (detailVat, prices, taxes) => {
      const items = prices.map(price => taxed(price));
      const { payload, invoice } = await issue({ detailVat, items });

      const actual = await items.reduce<Promise<number[]>>(
        async (previous, item) => [...(await previous), await allow(invoice, [item])],
        Promise.resolve([]),
      );

      expect(actual).toEqual(taxes);
      expect(actual.reduce((sum, tax) => sum + tax, 0)).toBe(payload.TaxAmount);
      expect(invoice.nowAmount).toBe(0);
    });

    describe('with fractional prices', () => {
      const allowancePrices = (invoice: Awaited<ReturnType<typeof gateway.issue>>): number[] =>
        invoice.allowances.map(({ allowancePrice }) => allowancePrice);

      it.each([
        [true, [33.3, 33.3, 33.3], [33, 33, 34]],
        [true, [10.5, 10.5], [11, 10]],
        [true, [33.6, 33.6, 33.6], [34, 34, 33]],
        [false, [33.3, 33.3, 33.3], [35, 34, 36]],
        [false, [10.5, 10.5], [12, 10]],
        [false, [95.2381, 95.2381, 95.2381], [100, 100, 100]],
      ])('should settle the difference in the last allowance (detailVat %s, %j)', async (detailVat, prices, totals) => {
        const { payload, invoice } = await issue({ detailVat, items: prices.map(price => taxed(price)) });

        await prices.reduce<Promise<unknown>>(
          (previous, price) => previous.then(() => allow(invoice, [taxed(price)])),
          Promise.resolve(),
        );

        expect(allowancePrices(invoice)).toEqual(totals);
        expect(invoice.allowances.reduce((sum, { taxAmount }) => sum + (taxAmount ?? 0), 0)).toBe(payload.TaxAmount);
        expect(invoice.nowAmount).toBe(0);
      });

      it('should settle one line that is allowed unit by unit', async () => {
        const { invoice } = await issue({ detailVat: true, items: [taxed(10.5, 2)] });

        await allow(invoice, [taxed(10.5)]);
        await allow(invoice, [taxed(10.5)]);

        expect(allowancePrices(invoice)).toEqual([11, 10]);
      });

      it('should settle on the largest item', async () => {
        const { invoice } = await issue({ detailVat: true, items: [taxed(10.5), taxed(10.5), taxed(0.2)] });

        await allow(invoice, [taxed(10.5)]);
        await allow(invoice, [taxed(10.5), taxed(0.2)]);

        expect(allowancePrices(invoice)).toEqual([11, 10]);
      });

      it.each([
        [true, [10.5, 10.5, 10.5, 10.5, 10.5, 10.5, 1], [11, 11, 11, 11, 11, 9, 0]],
        [true, [0.5, 0.5, 0.5, 0.5], [1, 1, 0, 0]],
        [false, [0.5, 0.5, 0.5, 0.5], [1, 1, 0, 0]],
      ])('should never exceed the remaining amount (detailVat %s, %j)', async (detailVat, prices, totals) => {
        const { payload, invoice } = await issue({ detailVat, items: prices.map(price => taxed(price)) });

        await prices.reduce<Promise<unknown>>(
          (previous, price) => previous.then(() => allow(invoice, [taxed(price)])),
          Promise.resolve(),
        );

        expect(allowancePrices(invoice)).toEqual(totals);
        expect(invoice.allowances.reduce((sum, { taxAmount }) => sum + (taxAmount ?? 0), 0)).toBe(payload.TaxAmount);
        expect(invoice.nowAmount).toBe(0);
      });

      it('should use up the invoice when an invalidated allowance is split differently', async () => {
        const { invoice } = await issue({ detailVat: true, items: Array(3).fill(taxed(10.4)) });

        await allow(invoice, [taxed(10.4)]);
        await allow(invoice, [taxed(10.4)]);
        await allow(invoice, [taxed(10.4)]);
        invoice.allowances[0].invalid();
        await allow(invoice, [taxed(9.5)]);
        await allow(invoice, [taxed(0.9)]);

        expect(allowancePrices(invoice)).toEqual([10, 10, 11, 10, 0]);
        expect(invoice.nowAmount).toBe(0);
      });

      it('should use up an invoice with a discount line', async () => {
        const { invoice } = await issue({ detailVat: true, items: [taxed(33.6, 3), taxed(-0.6)] });

        await allow(invoice, [taxed(33.6)]);
        await allow(invoice, [taxed(33.6)]);
        await allow(invoice, [taxed(33)]);

        expect(allowancePrices(invoice)).toEqual([34, 34, 32]);
        expect(invoice.nowAmount).toBe(0);
      });

      it('should use the prices of the request when the items change before the response', async () => {
        const { invoice } = await issue({ detailVat: true, items: Array(3).fill(taxed(10.5)) });
        const items = [taxed(10.5)];
        const pending = allow(invoice, items);

        items[0] = taxed(21);
        await pending;
        await allow(invoice, [taxed(10.5)]);

        expect(allowancePrices(invoice)).toEqual([11, 11]);
      });

      it.each([
        [5, 5],
        [10.5, 11],
      ])('should not carry the difference of an invalidated allowance into the next (%s)', async (price, expected) => {
        const { invoice } = await issue({ detailVat: true, items: [taxed(10.5), taxed(10.5)] });

        await allow(invoice, [taxed(10.5)]);
        await allow(invoice, [taxed(10.5)]);
        invoice.allowances[0].invalid();
        await allow(invoice, [taxed(price)]);

        expect(allowancePrices(invoice)).toEqual([11, 10, expected]);
      });

      it('should not adjust an allowance that exceeds the invoice', async () => {
        const { invoice } = await issue({ detailVat: true, items: [taxed(10.5), taxed(10.5)] });

        await allow(invoice, [taxed(21)]);
        await allow(invoice, [taxed(5)]);

        expect(allowancePrices(invoice)).toEqual([21, 5]);
      });
    });

    it.each([TaxType.SPECIAL, TaxType.MIXED])('should allow queried items of tax type %s in full', async taxType => {
      const { invoice } = await issue({
        detailVat: true,
        items: [{ ...taxed(100), taxType } as unknown as AmegoPaymentItem],
      });

      await allow(invoice, invoice.items);

      expect(invoice.nowAmount).toBe(0);
    });

    it('should not depend on the item array after an allowance', async () => {
      const { invoice } = await issue({ detailVat: true, items: [taxed(100), taxed(50), taxed(30)] });
      const items = [taxed(100)];

      await allow(invoice, items);
      items.splice(0, 1, taxed(50), taxed(30));
      await allow(invoice, items);

      expect(invoice.allowances.map(({ allowancePrice }) => allowancePrice)).toEqual([100, 80]);
      expect(invoice.nowAmount).toBe(0);
    });

    it('should only count the taxed items of earlier allowances', async () => {
      const free = { ...taxed(100), taxType: TaxType.TAX_FREE } as AmegoPaymentItem;
      const { invoice } = await issue({ detailVat: true, taxType: TaxType.MIXED, items: [taxed(11), free, taxed(11)] });

      expect(await allow(invoice, [taxed(11), free])).toBe(1);
      expect(await allow(invoice, [taxed(11)])).toBe(0);
      expect(invoice.nowAmount).toBe(0);
    });

    it('should ignore invalidated allowances', async () => {
      const { invoice } = await issue({ detailVat: true, items: [taxed(11), taxed(11)] });

      await allow(invoice, [taxed(11)]);
      invoice.allowances[0].invalid();

      expect(await allow(invoice, [taxed(11)])).toBe(1);
    });

    it.each([
      ['taxed', [1], 0],
      ['mixed', [1, 3], 0],
    ])('should continue from the allowances of a queried %s invoice', async (_label, taxTypes, expected) => {
      mockedAxios.post.mockResolvedValueOnce({
        data: {
          code: 0,
          msg: '',
          data: {
            order_id: 'A1',
            invoice_number: 'AA00000001',
            random_number: '1234',
            invoice_type: 'F0401',
            invoice_date: '20260101',
            invoice_time: '12:00:00',
            buyer_identifier: '28080623',
            tax_rate: '0.05',
            tax_type: 1,
            detail_vat: 1,
            cancel_date: 0,
            product_item: taxTypes.map(taxType => ({
              tax_type: taxType,
              description: '測試商品',
              unit_price: 22,
              quantity: 1,
              amount: 22,
            })),
            allowance: [
              {
                invoice_type: 'G0401',
                invoice_status: 99,
                allowance_type: '2',
                allowance_number: 'AL1',
                allowance_date: '20260102',
                tax_amount: 1,
                total_amount: 10,
              },
            ],
          },
        },
      });

      expect(await allow(await gateway.query({ orderId: 'A1' }), [taxed(11)])).toBe(expected);
    });
  });

  it.each([9000111, 9000112, 9000113])('should report barcode error %s as an invalid barcode', async code => {
    mockedAxios.post.mockResolvedValueOnce({ data: { code, msg: '' } });

    await expect(gateway.isMobileBarcodeValid('/ABC')).resolves.toBe(false);
  });

  it('should not report a barcode as invalid when the query itself failed', async () => {
    mockedAxios.post.mockResolvedValueOnce({ data: { code: 16, msg: 'sign(簽名)驗證錯誤' } });

    await expect(gateway.isMobileBarcodeValid('/TRM+O+P')).rejects.toThrow('sign(簽名)驗證錯誤');
  });

  it('should keep the full amount when an untaxed-price invoice is queried back', async () => {
    mockedAxios.post.mockResolvedValueOnce({
      data: {
        code: 0,
        msg: '',
        data: {
          order_id: 'A1',
          invoice_number: 'AA00000001',
          random_number: '1234',
          invoice_type: 'F0401',
          invoice_date: '20260101',
          invoice_time: '12:00:00',
          buyer_identifier: '28080623',
          tax_rate: '0.05',
          tax_type: 1,
          detail_vat: 0,
          cancel_date: 0,
          product_item: [{ tax_type: 1, description: '測試商品', unit_price: 160, quantity: 1, amount: 160 }],
          allowance: [
            {
              invoice_type: 'G0401',
              invoice_status: 99,
              allowance_type: '2',
              allowance_number: 'AL1',
              allowance_date: '20260102',
              tax_amount: 1,
              total_amount: 20,
            },
          ],
        },
      },
    });

    const invoice = await gateway.query({ orderId: 'A1' });

    expect(invoice.issuedAmount).toBe(168);
    expect(invoice.nowAmount).toBe(147);
    expect(invoice.allowances[0].parentInvoice.issuedAmount).toBe(168);
  });
});
