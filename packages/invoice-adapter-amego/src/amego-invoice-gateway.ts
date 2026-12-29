import {
  InvoiceAllowanceState,
  InvoiceCarrierType,
  InvoiceGateway,
  InvoiceState,
  TaxType,
  isValidVATNumber,
} from '@rytass/invoice';
import axios from 'axios';
import { createHash } from 'crypto';
import { DateTime } from 'luxon';

import { AmegoAllowance } from './amego-allowance';
import { AmegoInvoice } from './amego-invoice';
import {
  AmegoAllowanceOptions,
  AmegoBaseUrls,
  AmegoInvoiceGatewayOptions,
  AmegoInvoiceIssueOptions,
  AmegoInvoiceQueryArgs,
  AmegoInvoiceQueryFromInvoiceNumberArgs,
  AmegoInvoiceQueryFromOrderIdArgs,
  AmegoIssueInvoiceResponse,
  AmegoPaymentItem,
  AmegoTaxType,
  ReverseAmegoTaxType,
  AMEGO_CONSTANTS,
} from './typings';

const TAIPEI_TIME_ZONE = 'Asia/Taipei';

const PRICE_EPSILON = 1e-6; // 浮點數誤差

const sumPrices = (items: AmegoPaymentItem[]): number =>
  items.reduce((sum, { quantity, unitPrice }) => sum + quantity * unitPrice, 0);

export class AmegoInvoiceGateway implements InvoiceGateway<AmegoPaymentItem, AmegoInvoice> {
  private static readonly DEFAULT_ALLOWANCE_TYPE = 2;
  private static readonly COMMON_HEADERS = {
    'Content-Type': 'application/x-www-form-urlencoded',
  } as const;

  private readonly baseUrl: string = AmegoBaseUrls.DEVELOPMENT;
  private readonly vatNumber: string;
  private readonly appKey: string;

  constructor(options: AmegoInvoiceGatewayOptions) {
    // 測試與正式環境共用同一網址，僅以統編與 App Key 區分，因此缺少時不可退回公開的測試帳號
    if (!options?.vatNumber || !options.appKey) {
      throw new Error('Amego vatNumber and appKey are required');
    }

    this.baseUrl = options.baseUrl || this.baseUrl;
    this.vatNumber = options.vatNumber;
    this.appKey = options.appKey;
  }

  async allowance(
    invoice: AmegoInvoice,
    allowanceItems: AmegoPaymentItem[],
    options?: AmegoAllowanceOptions,
  ): Promise<AmegoInvoice> {
    if (invoice.state !== InvoiceState.ISSUED) {
      throw new Error('Invoice is not issued');
    }

    this.validateAllowanceItems(allowanceItems);

    const amounts = this.getAllowanceAmounts(allowanceItems, invoice);
    const exactPrice = sumPrices(allowanceItems);
    const totalTaxAmount = amounts.reduce((sum, { tax }) => sum + tax, 0);
    const dutyFreeTotalAmount = amounts.reduce((sum, { dutyFree }) => sum + dutyFree, 0);
    const totalAllowanceAmount = dutyFreeTotalAmount + totalTaxAmount;

    const thisAllowanceSeq = invoice.allowances.length + 1;
    const thisAllowanceNumber = `${invoice.invoiceNumber}AL${String(thisAllowanceSeq).padStart(4, '0')}`; // 使用`{訂單編號}:AL:{項次index}`作為 AllowanceNumber

    const now = DateTime.now().setZone(TAIPEI_TIME_ZONE);

    const payload = [
      {
        AllowanceNumber: thisAllowanceNumber,
        AllowanceDate: now.toFormat('yyyyMMdd'), // 使用當前日期作為 AllowanceDate
        AllowanceType: options?.allowanceType || AmegoInvoiceGateway.DEFAULT_ALLOWANCE_TYPE, // 預設為 2 (賣方開立折讓單)
        BuyerIdentifier: invoice.vatNumber,
        BuyerName: invoice.vatNumber !== '0000000000' ? invoice.vatNumber : '消費者',
        ProductItem: allowanceItems.map((item, index) => {
          // 折讓單須填未稅單價；含稅價發票的應稅品項需先扣除稅額
          const dutyFreeUnitPrice =
            invoice.detailVat && item.taxType === TaxType.TAXED
              ? Number((item.unitPrice / (1 + invoice.taxRate)).toFixed(7))
              : item.unitPrice;

          return {
            OriginalInvoiceNumber: invoice.invoiceNumber, // 原發票號碼
            OriginalInvoiceDate: DateTime.fromJSDate(invoice.issuedOn, { zone: TAIPEI_TIME_ZONE }).toFormat('yyyyMMdd'), // 原發票日期
            OriginalDescription: item.name,
            Quantity: item.quantity, // 折讓數量
            UnitPrice: dutyFreeUnitPrice, // 折讓單價, 未稅
            Amount: amounts[index].dutyFree, // 折讓金額, 未稅
            Tax: amounts[index].tax,
            TaxType: Number(AmegoTaxType[item.taxType]) || Number(AmegoTaxType[TaxType.TAXED]), // 預設為課稅
          };
        }),
        TaxAmount: totalTaxAmount, // 折讓稅額, 預設為課稅
        TotalAmount: dutyFreeTotalAmount,
      },
    ];

    const encodedPayload = this.generateEncodedPayload(JSON.stringify(payload));

    const data = await this.makeApiRequest<{ code: number; msg: string }>('/json/g0401', encodedPayload);

    if (data.code !== 0) {
      throw new Error(`Failed to allowance invoice: ${data.msg}`);
    }

    invoice.allowances.push(
      new AmegoAllowance({
        allowanceNumber: thisAllowanceNumber,
        allowancedOn: now.toJSDate(),
        allowancePrice: totalAllowanceAmount,
        taxAmount: totalTaxAmount,
        taxedAmount: amounts.reduce(
          (sum, { dutyFree, tax }, index) =>
            allowanceItems[index].taxType === TaxType.TAXED ? sum + dutyFree + tax : sum,
          0,
        ),
        exactPrice,
        items: allowanceItems,
        status: InvoiceAllowanceState.ISSUED,
        invalidOn: null,
        parentInvoice: invoice,
      }),
    );

    invoice.nowAmount -= totalAllowanceAmount;

    return invoice;
  }

  async query(options: AmegoInvoiceQueryFromOrderIdArgs): Promise<AmegoInvoice>;
  async query(options: AmegoInvoiceQueryFromInvoiceNumberArgs): Promise<AmegoInvoice>;
  async query(options: AmegoInvoiceQueryArgs): Promise<AmegoInvoice> {
    const apiData =
      'orderId' in options
        ? {
            type: 'order',
            order_id: options.orderId,
          }
        : {
            type: 'invoice',
            invoice_number: options.invoiceNumber,
          };

    const encodedPayload = this.generateEncodedPayload(JSON.stringify(apiData));

    const { data } = await axios.post<{
      code: number;
      msg: string;
      data: {
        order_id: string;
        invoice_number: string;
        random_number: string;
        invoice_type: string;
        invoice_date: string;
        invoice_time: string;
        buyer_identifier: string;
        carrier_type: string;
        carrier_id1: string;
        carrier_id2: string;
        buyer_name: string;
        buyer_email_address: string;
        npoban: string;
        tax_rate: string;
        tax_type: number;
        detail_vat?: number;
        allowance: {
          invoice_type: string;
          invoice_status: number;
          allowance_type: string;
          allowance_number: string;
          allowance_date: string;
          tax_amount: number;
          total_amount: number;
        }[];
        product_item: {
          tax_type: number; // AmegoTaxType
          description: string;
          unit_price: number;
          quantity: number;
          unit?: string;
          amount: number;
          remark?: string;
        }[];
        cancel_date: number;
      };
    }>(`${this.baseUrl}/json/invoice_query`, encodedPayload, {
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
    });

    if (data.code !== 0) {
      throw new Error(`Amego invoice query failed: ${data.msg}`);
    }

    const thisInvoiceItems = data.data.product_item.map(item => {
      return {
        taxType: ReverseAmegoTaxType[item.tax_type] as TaxType.TAXED | TaxType.ZERO_TAX | TaxType.TAX_FREE,
        name: item.description,
        unitPrice: item.unit_price,
        quantity: item.quantity,
        amount: item.amount,
        unit: item.unit || '',
        remark: item.remark || '',
      };
    });

    const voidOn = data.data.cancel_date ? DateTime.fromSeconds(data.data.cancel_date).toJSDate() : null;

    const state = this.getInvoiceState(data.data.invoice_type);

    const thisInvoice = new AmegoInvoice({
      orderId: data.data.order_id,
      vatNumber: data.data.buyer_identifier,
      issuedOn: DateTime.fromFormat(`${data.data.invoice_date}${data.data.invoice_time}`, 'yyyyMMddHH:mm:ss', {
        zone: TAIPEI_TIME_ZONE,
      }).toJSDate(),
      items: thisInvoiceItems,
      invoiceNumber: data.data.invoice_number || '',
      randomCode: data.data.random_number || '',
      carrier: this.parseCarrierFromResponse(
        data.data.carrier_type,
        data.data.carrier_id1,
        data.data.carrier_id2,
        data.data.npoban,
      ),
      taxType: ReverseAmegoTaxType[data.data.tax_type],
      taxRate: parseFloat(data.data.tax_rate),
      detailVat: data.data.detail_vat !== 0,
      voidOn: voidOn,
      state: state,
      buyerInfo: {
        name: data.data.buyer_name || '',
        email: data.data.buyer_email_address || '',
      },
    });

    const isAllTaxed = thisInvoiceItems.every(item => item.taxType === TaxType.TAXED);

    const thisInvoiceAllowances = data.data.allowance.map((allowanceData, index) => {
      // 創建一個該 allowance 專用的 invoice 副本
      const parentInvoice = new AmegoInvoice({ ...thisInvoice });

      // 創建當前 allowance 之前的所有 allowances（累積狀態）
      const previousAllowances = data.data.allowance
        .slice(0, index) // 只取當前 allowance 之前的
        .map(prevAllowanceData => {
          // 判斷是否為無效狀態
          const isInvalid =
            this.getInvoiceAllowanceState(prevAllowanceData.invoice_type) === InvoiceAllowanceState.INVALID;

          return new AmegoAllowance({
            allowanceNumber: prevAllowanceData.allowance_number,
            invoiceType: prevAllowanceData.invoice_type,
            allowancedOn: DateTime.fromFormat(String(prevAllowanceData.allowance_date), 'yyyyMMdd', {
              zone: TAIPEI_TIME_ZONE,
            }).toJSDate(),
            allowancePrice: prevAllowanceData.total_amount + prevAllowanceData.tax_amount,
            taxAmount: prevAllowanceData.tax_amount,
            taxedAmount: isAllTaxed ? prevAllowanceData.total_amount + prevAllowanceData.tax_amount : undefined,
            items: [], // Amego does not provide items in allowance query, so we set it to empty array
            status: this.getInvoiceAllowanceState(prevAllowanceData.invoice_type),
            invalidOn: isInvalid
              ? DateTime.fromFormat(String(prevAllowanceData.allowance_date), 'yyyyMMdd', {
                  zone: TAIPEI_TIME_ZONE,
                }).toJSDate()
              : null,
            parentInvoice: parentInvoice,
          });
        });

      // 將之前的 allowances 加入到 parent invoice 中
      parentInvoice.accumulatedAllowances.push(...previousAllowances);

      // 判斷當前 allowance 是否為無效狀態
      const isCurrentInvalid =
        this.getInvoiceAllowanceState(allowanceData.invoice_type) === InvoiceAllowanceState.INVALID;

      // 創建當前的 allowance。作廢的折讓從未自 nowAmount 扣除，因此不可再呼叫 invalid() 加回
      return new AmegoAllowance({
        allowanceNumber: allowanceData.allowance_number,
        invoiceType: allowanceData.invoice_type,
        allowancedOn: DateTime.fromFormat(String(allowanceData.allowance_date), 'yyyyMMdd', {
          zone: TAIPEI_TIME_ZONE,
        }).toJSDate(),
        allowancePrice: allowanceData.total_amount + allowanceData.tax_amount,
        taxAmount: allowanceData.tax_amount,
        taxedAmount: isAllTaxed ? allowanceData.total_amount + allowanceData.tax_amount : undefined,
        items: [], // Amego does not provide items in allowance query, so we set it to empty array
        status: this.getInvoiceAllowanceState(allowanceData.invoice_type),
        invalidOn: isCurrentInvalid
          ? DateTime.fromFormat(String(allowanceData.allowance_date), 'yyyyMMdd', { zone: TAIPEI_TIME_ZONE }).toJSDate()
          : null,
        parentInvoice: parentInvoice,
      });
    });

    return new AmegoInvoice({
      orderId: data.data.order_id,
      vatNumber: data.data.buyer_identifier,
      issuedOn: DateTime.fromFormat(`${data.data.invoice_date}${data.data.invoice_time}`, 'yyyyMMddHH:mm:ss', {
        zone: TAIPEI_TIME_ZONE,
      }).toJSDate(),
      invoiceNumber: data.data.invoice_number || '',
      randomCode: data.data.random_number || '',
      carrier: this.parseCarrierFromResponse(
        data.data.carrier_type,
        data.data.carrier_id1,
        data.data.carrier_id2,
        data.data.npoban,
      ),
      taxType: ReverseAmegoTaxType[data.data.tax_type],
      taxRate: parseFloat(data.data.tax_rate),
      detailVat: data.data.detail_vat !== 0,
      voidOn: voidOn,
      state: state,
      allowances: thisInvoiceAllowances,
      items: thisInvoiceItems,
      buyerInfo: {
        name: data.data.buyer_name || '',
        email: data.data.buyer_email_address || '',
      },
    });
  }

  getInvoiceState(invoiceType: string): InvoiceState {
    switch (invoiceType) {
      case 'A0401': // B2B發票開立
      case 'C0401': // B2C發票開立
      case 'F0401': // 發票開立
      case 'B0501': // B2B折讓作廢
      case 'D0501': // B2C折讓作廢
      case 'G0501': // 折讓單作廢
        return InvoiceState.ISSUED;
      case 'A0501': // B2B發票作廢
      case 'C0501': // B2C發票作廢
      case 'F0501': // 發票作廢
        return InvoiceState.VOID;
      case 'B0401': // B2B折讓開立
      case 'D0401': // B2C折讓開立
      case 'G0401': // 折讓單開立
        return InvoiceState.ALLOWANCED;
      default:
        return InvoiceState.INITED;
    }
  }

  getInvoiceAllowanceState(invoiceType: string): InvoiceAllowanceState {
    switch (invoiceType) {
      case 'B0501': // B2B折讓作廢
      case 'D0501': // B2C折讓作廢
      case 'G0501': // 折讓單作廢
        return InvoiceAllowanceState.INVALID;
      case 'B0401': // B2B折讓開立
      case 'D0401': // B2C折讓開立
      case 'G0401': // 折讓單開立
        return InvoiceAllowanceState.ISSUED;
      default:
        return InvoiceAllowanceState.INITED;
    }
  }

  getCarrierInfo(options: { carrier?: { type?: InvoiceCarrierType; code?: string }; buyerEmail?: string }): {
    carrierId: string;
    carrierType: '3J0002' | 'CQ0001' | 'amego' | '';
    buyerEmail: string;
    loveCode: string;
  } {
    switch (options.carrier?.type) {
      case InvoiceCarrierType.PLATFORM:
        return {
          carrierId: options.buyerEmail ?? '',
          carrierType: 'amego',
          buyerEmail: options.buyerEmail ?? '',
          loveCode: '',
        };
      case InvoiceCarrierType.MOBILE:
        return {
          carrierId: options.carrier?.code ?? '',
          carrierType: '3J0002',
          buyerEmail: options.buyerEmail ?? '',
          loveCode: '',
        };
      case InvoiceCarrierType.MOICA:
        return {
          carrierId: options.carrier?.code ?? '',
          carrierType: 'CQ0001',
          buyerEmail: options.buyerEmail ?? '',
          loveCode: '',
        };
      case InvoiceCarrierType.LOVE_CODE:
        return {
          carrierId: '',
          carrierType: '',
          buyerEmail: options.buyerEmail ?? '',
          loveCode: options.carrier?.code ?? '',
        };
      default:
        return {
          carrierId: '',
          carrierType: '',
          buyerEmail: options.buyerEmail ?? '',
          loveCode: '',
        };
    }
  }

  private parseCarrierFromResponse(
    carrierType: string,
    carrierId1: string,
    carrierId2: string,
    loveCode?: string,
  ): { type: InvoiceCarrierType; code: string } | undefined {
    if (carrierType === undefined) {
      return undefined;
    }

    switch (carrierType) {
      case '3J0002': // 手機條碼
        return {
          type: InvoiceCarrierType.MOBILE,
          code: carrierId1 || carrierId2 || '',
        };
      case 'CQ0001': // 自然人憑證條碼
        return {
          type: InvoiceCarrierType.MOICA,
          code: carrierId1 || carrierId2 || '',
        };
      case 'amego': // 平台載具
        return {
          type: InvoiceCarrierType.PLATFORM,
          code: carrierId1 || carrierId2 || '',
        };
      default: {
        // 如果是其他未知的載具類型，嘗試判斷是否為愛心碼
        const code = carrierId1 || carrierId2 || loveCode || '';

        if (
          code &&
          code.length >= AMEGO_CONSTANTS.LOVE_CODE_MIN_LENGTH &&
          code.length <= AMEGO_CONSTANTS.LOVE_CODE_MAX_LENGTH &&
          /^\d+$/.test(code)
        ) {
          return {
            type: InvoiceCarrierType.LOVE_CODE,
            code: code,
          };
        }

        return undefined;
      }
    }
  }

  async invalidAllowance(allowance: AmegoAllowance): Promise<AmegoInvoice> {
    const encodedData = this.generateEncodedPayload(
      JSON.stringify([{ CancelAllowanceNumber: allowance.allowanceNumber }]),
    );

    const data = await this.makeApiRequest<{ code: number; msg: string }>('/json/g0501', encodedData);

    if (data.code !== 0) {
      throw new Error(`Amego invoice cancel void failed: ${data.msg}`);
    }

    allowance.invalid();

    return this.query({
      invoiceNumber: allowance.parentInvoice.invoiceNumber,
    });
  }

  async issue(options: AmegoInvoiceIssueOptions): Promise<AmegoInvoice> {
    if (!options.orderId) {
      throw new Error('Order ID is required');
    }

    if (options.vatNumber && !isValidVATNumber(options.vatNumber)) {
      throw new Error('Invalid VAT number format');
    }

    if (options.detailVat === false && !options.vatNumber) {
      throw new Error('未稅價發票必須提供統一編號 (DetailVat=0 requires VAT number)');
    }

    if (options.orderId.length > AMEGO_CONSTANTS.MAX_ORDER_ID_LENGTH) {
      throw new Error(`Order ID must be less than or equal to ${AMEGO_CONSTANTS.MAX_ORDER_ID_LENGTH} characters`);
    }

    if (!options.items || options.items.length === 0) {
      throw new Error('At least one product item is required');
    }

    if (
      options.items.some(item => !item.name || (item.name && item.name.length > AMEGO_CONSTANTS.MAX_ITEM_NAME_LENGTH))
    ) {
      throw new Error(
        `Item description must be less than or equal to ${AMEGO_CONSTANTS.MAX_ITEM_NAME_LENGTH} characters`,
      );
    }

    if (options.items.some(item => item.unit && item.unit.length > AMEGO_CONSTANTS.MAX_ITEM_UNIT_LENGTH)) {
      throw new Error(`Item unit must be less than or equal to ${AMEGO_CONSTANTS.MAX_ITEM_UNIT_LENGTH} characters`);
    }

    if (options.items.some(item => item.remark && item.remark.length > AMEGO_CONSTANTS.MAX_ITEM_REMARK_LENGTH)) {
      throw new Error(`Item remark must be less than or equal to ${AMEGO_CONSTANTS.MAX_ITEM_REMARK_LENGTH} characters`);
    }

    if (options.remark && options.remark.length > AMEGO_CONSTANTS.MAX_MAIN_REMARK_LENGTH) {
      throw new Error(
        `Invoice remark must be less than or equal to ${AMEGO_CONSTANTS.MAX_MAIN_REMARK_LENGTH} characters`,
      );
    }

    if (options.carrier?.type === InvoiceCarrierType.PLATFORM && !options.buyerEmail) {
      throw new Error('Platform carrier should provide buyer email to received notification');
    }

    const salesAmountTaxed = options.items
      .filter(item => item.taxType === TaxType.TAXED)
      .reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);

    // 單價可為小數，但發票總額欄位只接受整數
    const salesAmountZeroTax = Math.round(
      options.items
        .filter(item => item.taxType === TaxType.ZERO_TAX)
        .reduce((sum, item) => sum + item.quantity * item.unitPrice, 0),
    );

    const salesAmountTaxFree = Math.round(
      options.items
        .filter(item => item.taxType === TaxType.TAX_FREE)
        .reduce((sum, item) => sum + item.quantity * item.unitPrice, 0),
    );

    const taxType = AmegoTaxType[options.taxType];

    const taxRate = options.taxRate ?? AMEGO_CONSTANTS.DEFAULT_TAX_RATE; // 預設稅率 5%

    // 未稅價：明細合計即銷售額，稅額外加。含稅價（預設）：稅額內含，未打統編時一律為 0
    const isUntaxedPrice = options.detailVat === false;

    const salesAmount = Math.round(
      !isUntaxedPrice && options.vatNumber ? Math.round(salesAmountTaxed) / (1 + taxRate) : salesAmountTaxed,
    );

    const taxAmount = isUntaxedPrice ? Math.round(salesAmount * taxRate) : Math.round(salesAmountTaxed) - salesAmount;

    const totalAmount = salesAmount + salesAmountZeroTax + salesAmountTaxFree + taxAmount;

    const { carrierId, carrierType, buyerEmail, loveCode } = this.getCarrierInfo({
      carrier: options.carrier,
      buyerEmail: options.buyerEmail,
    });

    const payload = {
      OrderId: options.orderId,
      BuyerIdentifier: options.vatNumber ? options.vatNumber : '0000000000', // 預設為空統一編號
      BuyerName: options.vatNumber && options.buyerName ? options.buyerName : (options.vatNumber ?? '消費者'),
      BuyerEmailAddress: buyerEmail,
      CarrierType: carrierType,
      CarrierId1: carrierId ?? '',
      CarrierId2: carrierId ?? '',
      NPOBAN: loveCode,
      MainRemark: options.remark ?? '',
      ProductItem: options.items.map(item => {
        return {
          Description: item.name,
          Quantity: item.quantity,
          Unit: item.unit || '',
          UnitPrice: item.unitPrice,
          Amount: item.quantity * item.unitPrice,
          Remark: item.remark || '',
          TaxType: AmegoTaxType[item.taxType] || AmegoTaxType[TaxType.TAXED], // 預設為課稅
        };
      }),
      SalesAmount: salesAmount, // 銷售金額
      ZeroTaxSalesAmount: salesAmountZeroTax, // 零稅率銷售金額
      FreeTaxSalesAmount: salesAmountTaxFree, // 免稅銷售金額
      TaxType: taxType,
      TaxRate: taxRate,
      TaxAmount: taxAmount, // 稅額
      TotalAmount: totalAmount, // 總金額
      DetailVat: isUntaxedPrice ? 0 : 1, // 明細單價類型: 1:含稅價(預設), 0:未稅價(只有打統編才能設定)
      DetailAmountRound: 0, // 明細小計處理: 0:小數精準度到7位數(預設), 1:四捨五入到整數
    };

    const encodedPayload = this.generateEncodedPayload(JSON.stringify(payload));

    const { data } = await axios.post<AmegoIssueInvoiceResponse>(`${this.baseUrl}/json/f0401`, encodedPayload, {
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
    });

    if (data.code !== 0) {
      throw new Error(`Amego invoice issue failed: ${data.msg}`);
    }

    const carrier = this.parseCarrierFromResponse(carrierType, carrierId, carrierId, loveCode);
    const buyerInfo = {
      name: options.buyerName || (options.vatNumber ? options.vatNumber : '消費者'),
      email: buyerEmail,
    };

    return new AmegoInvoice({
      orderId: options.orderId,
      vatNumber: options.vatNumber,
      items: options.items,
      issuedOn: data.invoice_time ? new Date(data.invoice_time * 1000) : null,
      invoiceNumber: data.invoice_number,
      randomCode: data.random_number,
      taxType: options.taxType,
      voidOn: null,
      state: InvoiceState.ISSUED,
      allowances: [],
      taxRate: taxRate,
      detailVat: !isUntaxedPrice,
      carrier,
      buyerInfo,
    });
  }

  async void(invoice: AmegoInvoice): Promise<AmegoInvoice> {
    const encodedData = this.generateEncodedPayload(JSON.stringify([{ CancelInvoiceNumber: invoice.invoiceNumber }]));

    const data = await this.makeApiRequest<{ code: number; msg: string }>('/json/f0501', encodedData);

    if (data.code !== 0) {
      throw new Error(`Amego invoice void failed: ${data.msg}`);
    }

    invoice.setVoid();

    return invoice;
  }

  async isMobileBarcodeValid(code: string): Promise<boolean> {
    const encodedPayload = this.generateEncodedPayload(JSON.stringify({ barCode: code }));

    const data = await this.makeApiRequest<{ code: number; msg: string }>('/json/barcode', encodedPayload);

    if (data.code === 0) return true;

    if (AMEGO_CONSTANTS.INVALID_BARCODE_CODES.includes(data.code)) return false;

    // 簽名錯誤、系統維護等狀況無法判斷條碼是否有效
    throw new Error(`Amego mobile barcode query failed: ${data.msg}`);
  }

  async isLoveCodeValid(_code: string): Promise<boolean> {
    throw new Error('Method not supported in Amego API.');
  }

  private generateEncodedPayload(apiData: string): string {
    const nowMillisecond = Math.floor(DateTime.now().setZone(TAIPEI_TIME_ZONE).toSeconds());

    const apiSign = `${apiData}${nowMillisecond}${this.appKey}`;

    const hashSign = createHash('md5').update(apiSign, 'utf8').digest('hex');

    const payload = {
      invoice: this.vatNumber,
      data: apiData,
      time: nowMillisecond,
      sign: hashSign,
    };

    return `invoice=${payload.invoice}&data=${encodeURIComponent(payload.data)}&time=${payload.time}&sign=${payload.sign}`;
  }

  private async makeApiRequest<T>(endpoint: string, payload: string): Promise<T> {
    const { data } = await axios.post<T>(`${this.baseUrl}${endpoint}`, payload, {
      headers: AmegoInvoiceGateway.COMMON_HEADERS,
    });

    return data;
  }

  /**
   * 折讓單金額只接受整數。同課稅別先累計再取整，差額落在各明細；
   * 稅額接續先前有效的折讓累計，使全數折讓後的稅額與發票一致。
   */
  private getAllowanceAmounts(items: AmegoPaymentItem[], invoice: AmegoInvoice): { dutyFree: number; tax: number }[] {
    const previous = this.getPreviousAllowanceTax(invoice);
    const remaining = this.getRemainingPrice(items, invoice);
    const roundPrice = (sum: number): number => Math.min(Math.round(sum), remaining.price);

    // 最後一次折讓的不足額，由金額最大的明細補足
    const shortage = remaining.isLast ? remaining.price - roundPrice(sumPrices(items)) : 0;
    const prices = items.map(item => sumPrices([item]));
    const largestIndex = prices.indexOf(Math.max(...prices));

    const { amounts } = items.reduce<{
      sums: Partial<Record<TaxType, number>>;
      tax: number;
      amounts: { dutyFree: number; tax: number }[];
    }>(
      (state, item, index) => {
        const previousSum = state.sums[item.taxType] ?? 0;
        const currentSum = previousSum + item.quantity * item.unitPrice;
        const amount = roundPrice(currentSum) - roundPrice(previousSum) + (index === largestIndex ? shortage : 0);
        const sums = { ...state.sums, [item.taxType]: currentSum };

        if (item.taxType !== TaxType.TAXED) {
          return { ...state, sums, amounts: [...state.amounts, { dutyFree: amount, tax: 0 }] };
        }

        const taxedTotal = previous.taxedPrice + roundPrice(currentSum) + (index >= largestIndex ? shortage : 0);

        const totalTax = Math.min(
          previous.maxTax,
          invoice.detailVat
            ? taxedTotal - Math.round(taxedTotal / (1 + invoice.taxRate))
            : Math.round(taxedTotal * invoice.taxRate),
        );

        const tax = Math.min(amount, Math.max(0, totalTax - state.tax));

        return {
          sums,
          tax: state.tax + tax,
          amounts: [...state.amounts, { dutyFree: invoice.detailVat ? amount - tax : amount, tax }],
        };
      },
      { sums: {}, tax: previous.tax, amounts: [] },
    );

    return amounts;
  }

  /**
   * 小數單價分次折讓時，每次取整的誤差會累積。取整前未超過發票的折讓，取整後也不可超過發票的剩餘金額；
   * 剛好折完時等於剩餘金額。混合稅率、查詢回來的發票已有折讓，或確實超額時不限制，由光貿判斷。
   */
  private getRemainingPrice(items: AmegoPaymentItem[], invoice: AmegoInvoice): { price: number; isLast: boolean } {
    const allowances = invoice.allowances.filter(({ status }) => status === InvoiceAllowanceState.ISSUED);
    const invoicedPrice = sumPrices(invoice.items);

    const exactRemaining =
      invoicedPrice - sumPrices(items) - allowances.reduce((sum, { exactPrice }) => sum + (exactPrice ?? NaN), 0);

    const isSingleTaxType = [...invoice.items, ...items].every(({ taxType }) => taxType === items[0].taxType);

    if (!isSingleTaxType || !(exactRemaining > -PRICE_EPSILON)) return { price: Infinity, isLast: false };

    const allowedPrice = allowances.reduce(
      (sum, { allowancePrice, taxAmount }) => sum + allowancePrice - (invoice.detailVat ? 0 : (taxAmount ?? 0)),
      0,
    );

    return { price: Math.round(invoicedPrice) - allowedPrice, isLast: exactRemaining < PRICE_EPSILON };
  }

  /** 先前有效折讓的累計稅額，以及與發票明細相同計價方式（含稅／未稅）的應稅金額 */
  private getPreviousAllowanceTax(invoice: AmegoInvoice): { taxedPrice: number; tax: number; maxTax: number } {
    const allowances = invoice.allowances.filter(({ status }) => status === InvoiceAllowanceState.ISSUED);
    const tax = allowances.reduce((sum, allowance) => sum + (allowance.taxAmount ?? 0), 0);

    // 查詢回來的混合稅率折讓無法得知應稅金額，僅能確保稅額合計不超過發票
    if (allowances.some(allowance => allowance.taxAmount === undefined || allowance.taxedAmount === undefined)) {
      return { taxedPrice: 0, tax: 0, maxTax: Math.max(0, invoice.taxAmount - tax) };
    }

    const taxedAmount = allowances.reduce((sum, allowance) => sum + (allowance.taxedAmount ?? 0), 0);

    return { taxedPrice: invoice.detailVat ? taxedAmount : taxedAmount - tax, tax, maxTax: Infinity };
  }

  private validateAllowanceItems(items: AmegoPaymentItem[]): void {
    if (!items || items.length === 0) {
      throw new Error('Allowance items cannot be empty');
    }

    items.forEach((item, index) => {
      if (item.quantity <= 0) {
        throw new Error(`Item ${index}: quantity must be positive`);
      }

      if (item.unitPrice <= 0) {
        throw new Error(`Item ${index}: unitPrice must be positive`);
      }
    });
  }
}
