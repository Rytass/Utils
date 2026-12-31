import {
  AdditionalInfo,
  BindCardPaymentGateway,
  CardType,
  Channel,
  CreditCardECI,
  InputFromOrderCommitMessage,
  Order,
  OrderCreditCardCommitMessage,
  OrderState,
  PaymentEvents,
  PaymentGateway,
} from '@rytass/payments';
import debug from 'debug';
import * as iconv from 'iconv-lite';
import { LRUCache } from 'lru-cache';
import { DateTime } from 'luxon';
import { createDecipheriv, randomBytes } from 'node:crypto';
import EventEmitter from 'node:events';
import { createServer, IncomingMessage, Server, ServerResponse } from 'node:http';
import { URLSearchParams } from 'node:url';
import { amexInquiry, getAmexRefundOrderState } from './ctbc-amex-api-utils';
import { CTBCBindCardRequest } from './ctbc-bind-card-request';
import {
  decrypt3DES,
  desMac,
  encrypt3DES,
  getDivKey,
  getMAC,
  getMacFromParams,
  getSSLAuthIV,
  setSSLAuthIV,
} from './ctbc-crypto-core';
import { CTBCOrder } from './ctbc-order';
import { redactCardData } from './ctbc-redact';
import { posApiQuery } from './ctbc-pos-api-utils';
import { CtbcPaymentFailedError, CTBCPosQueryFailedError } from './errors';
import {
  BindCardRequestCache,
  CTBCAmexConfig,
  CTBCAmexInquiryParams,
  CTBCBindCardRequestPayload,
  CTBCCheckoutWithBoundCardOptions,
  CTBCOrderCommitMessage,
  CTBCOrderFormKey,
  CTBCPaymentOptions,
  CTBCPayOrderForm,
  CTBCPosApiConfig,
  CTBCPosApiQueryParams,
  CTBCRawRequest,
  CTBCRequestPrepareBindCardOptions,
  CTBCResponsePayload,
  OrderCache,
} from './typings';

export const debugPayment = debug('Rytass:Payment:CTBC');
export const debugPaymentServer = debug('Rytass:Payment:CTBC:Server');

// Callbacks are a few KB of hex / JSON
const MAX_CALLBACK_BODY_BYTES = 1024 * 1024;

export class CTBCPayment<CM extends CTBCOrderCommitMessage = CTBCOrderCommitMessage>
  implements PaymentGateway<CM, CTBCOrder<CM>>, BindCardPaymentGateway<CM>
{
  private serverHost = 'http://localhost:3000';
  private readonly callbackPath: string = '/payments/ctbc/callback';
  private readonly checkoutPath: string = '/payments/ctbc/checkout';
  private readonly bindCardPath: string = '/payments/ctbc/bind-card';
  private readonly boundCardPath: string = '/payments/ctbc/bound-card';
  private readonly boundCardCheckoutResultPath: string = '/payments/ctbc/bound-card/checkout-result';
  private readonly isAmex: boolean = false;

  readonly merchantId: string;
  readonly merchantName?: string;
  readonly merId: string;
  readonly txnKey: string;
  readonly terminalId: string;
  readonly baseUrl: string;
  readonly endpoint: string;

  readonly emitter = new EventEmitter();

  _server?: Server;

  private isGatewayReady = false;
  /* istanbul ignore next: class member initializer only invoked through HTTP server */
  private readonly serverListener: (req: IncomingMessage, res: ServerResponse) => void = (req, res) =>
    this.defaultServerListener(req, res);

  private readonly orderCache: OrderCache<CM>;
  private readonly bindCardRequestsCache: BindCardRequestCache;

  constructor(options: CTBCPaymentOptions) {
    this.merchantId = options.merchantId;
    this.merchantName = options.merchantName;
    this.merId = options.merId;
    this.txnKey = options.txnKey;
    this.terminalId = options.terminalId;
    this.baseUrl = options.baseUrl;
    this.serverHost = options?.serverHost || this.serverHost;
    this.callbackPath = options?.callbackPath || this.callbackPath;
    this.checkoutPath = options?.checkoutPath || this.checkoutPath;
    this.bindCardPath = options?.bindCardPath || this.bindCardPath;
    this.boundCardPath = options?.boundCardPath || this.boundCardPath;
    this.boundCardCheckoutResultPath = options?.boundCardCheckoutResultPath || this.boundCardCheckoutResultPath;

    this.isAmex = options?.isAmex ?? this.isAmex;

    setSSLAuthIV(Buffer.from(options.sslAuthIV, 'utf8'));

    /* istanbul ignore if: server creation - tested in integration tests */
    if (options?.withServer) {
      this.serverListener = options?.serverListener || this.serverListener;

      this.createServer(options.withServer === 'ngrok');
    } else {
      this.isGatewayReady = true;
    }

    this.emitter.on(PaymentEvents.SERVER_LISTENED, () => {
      this.isGatewayReady = true;
    });

    if (typeof options?.onCommit === 'function') {
      this.emitter.on(PaymentEvents.ORDER_COMMITTED, options.onCommit);
    }

    if (typeof options?.onServerListen === 'function') {
      this.emitter.on(PaymentEvents.SERVER_LISTENED, options.onServerListen);
    }

    const orderLruCache = new LRUCache<string, CTBCOrder<CM>>({
      ttlAutopurge: true,
      ttl: options?.orderCacheTTL ?? 10 * 60 * 1000, // default: 10 mins
    });

    this.orderCache = options?.orderCache ?? {
      get: async (key: string): Promise<CTBCOrder<CM> | undefined> => orderLruCache!.get(key),
      set: async (key: string, value: CTBCOrder<CM>): Promise<void> => {
        orderLruCache!.set(key, value);
      },
    };

    const requestLruCache = new LRUCache<string, CTBCBindCardRequest>({
      ttlAutopurge: true,
      ttl: options?.bindCardRequestsCacheTTL ?? 10 * 60 * 1000, // default: 10 mins
    });

    /* istanbul ignore next: default cache methods - tests use custom cache for predictable behavior */
    this.bindCardRequestsCache = options?.bindCardRequestsCache ?? {
      get: async (key: string): Promise<CTBCBindCardRequest | undefined> => requestLruCache!.get(key),
      set: async (key: string, value: CTBCBindCardRequest): Promise<void> => {
        requestLruCache!.set(key, value);
      },
    };
  }

  // A late or repeated failure notice must not undo a finished payment
  private failUnfinishedOrder(order: Pick<CTBCOrder<CM>, 'state' | 'fail'>, code: string, message: string): void {
    if (![OrderState.COMMITTED, OrderState.REFUNDED].includes(order.state)) {
      order.fail(code, message);
    }
  }

  async handleCallbackTextBodyByURLPath(
    url: string,
    body: string,
  ): Promise<{
    status?: number;
    headers?: Record<string, string>;
    body?: string;
  }> {
    switch (url) {
      case this.callbackPath: {
        const params = new URLSearchParams(body);
        const response = params.get('URLResEnc');

        if (!response) {
          throw new Error('Missing URLResEnc parameter in callback');
        }

        const decipher = createDecipheriv('des-ede3-cbc', Buffer.from(this.txnKey, 'utf8'), getSSLAuthIV());

        decipher.setAutoPadding(false);

        const decrypted = Buffer.concat([decipher.update(Buffer.from(response, 'hex')), decipher.final()]);

        const plain = iconv.decode(decrypted, 'big5');

        const payload = new URLSearchParams(plain);

        const requestId = payload.get('lidm');

        if (!requestId) {
          throw new Error('Missing lidm parameter in callback');
        }

        const order = (await this.orderCache.get(requestId)) as CTBCOrder<OrderCreditCardCommitMessage>;

        if (!order) {
          throw new Error(`Unknown callback checkout order: ${requestId}`);
        }

        const errorCode = payload.get('errcode');
        const errorMessage = payload.get('errDesc');

        const isSuccess =
          (order.cardType === CardType.AE && errorCode === 'A000') ||
          (order.cardType === CardType.VMJ && errorCode === '00');

        if (!isSuccess) {
          this.failUnfinishedOrder(order, errorCode ?? 'x9999', errorMessage ?? '-');

          const typeLabel =
            {
              [CardType.AE]: 'Amex',
              [CardType.VMJ]: 'Card',
            }[order.cardType] ?? 'Unknown';

          throw new CtbcPaymentFailedError(
            `CTBC ${typeLabel} Checkout Failed: ${errorCode} - ${errorMessage}`,
            order.id,
          );
        }

        const now = DateTime.now().toJSDate();

        order.commit(
          {
            id: order.id,
            totalPrice: Number(payload.get('authAmt')),
            committedAt: now,
          } as OrderCreditCardCommitMessage,
          {
            channel: Channel.CREDIT_CARD,
            processDate: now,
            amount: Number(payload.get('authAmt')),
            eci: CreditCardECI.VISA_AE_JCB_3D,
            authCode: payload.get('authCode') as string,
            card6Number: (payload.get('CardNumber') ?? '').substring(0, 6),
            card4Number: payload.get('Last4digitPAN') as string,
            xid: payload.get('XID') ?? payload.get('xid') ?? undefined,
          } as AdditionalInfo<OrderCreditCardCommitMessage>,
        );

        debugPaymentServer(`CTBCPayment callback checkout order ${order.id} successful.`);

        if (order.clientBackUrl) {
          return {
            status: 302,
            headers: {
              Location: order.clientBackUrl,
            },
          };
        }

        return {
          status: 200,
          headers: {
            'Content-Type': 'text/plain',
          },
          body: '1|OK',
        };
      }

      case this.boundCardPath: {
        const params = new URLSearchParams(body);
        const payload = JSON.parse(decodeURIComponent(params.get('rspjsonpwd') as string)) as {
          Response: CTBCResponsePayload;
        };

        const { Data } = payload.Response;

        const divKey = getDivKey(this.txnKey);

        const plainPayload = decrypt3DES(Buffer.from(Data.TXN, 'hex'), divKey);

        const decryptedParams = new URLSearchParams(plainPayload);

        const statusCode = decryptedParams.get('StatusCode');
        const statusDesc = decryptedParams.get('StatusDesc');
        const requestId = decryptedParams.get('RequestNo') ?? '';

        const request = await this.bindCardRequestsCache.get(requestId);

        if (statusCode !== 'I0000') {
          if (request) {
            request.fail(statusCode ?? 'x9999', statusDesc ?? '-');
          }

          throw new Error(`CTBC Bind Card Failed: ${statusCode} - ${statusDesc}`);
        }

        if (!request) {
          throw new Error(`Unknown bind card request: ${requestId}`);
        }

        request.bound({
          cardToken: decryptedParams.get('CardToken') as string,
          cardNoMask: (decryptedParams.get('CardNoMask') as string).replace(/-/g, ''),
          requestNo: requestId,
        });

        debugPaymentServer(`CTBCPayment bound card for request ${requestId} [${request.memberId}]`);

        return {
          status: 200,
          headers: {
            'Content-Type': 'text/plain',
          },
          body: '1|OK',
        };
      }

      case this.boundCardCheckoutResultPath: {
        const payload = JSON.parse(decodeURIComponent(body)) as {
          Response: CTBCResponsePayload;
        };

        const { Data } = payload.Response;

        const divKey = getDivKey(this.txnKey);

        const plainPayload = decrypt3DES(Buffer.from(Data.TXN, 'hex'), divKey);

        const decryptedParams = new URLSearchParams(plainPayload);

        const statusCode = decryptedParams.get('StatusCode');
        const statusDesc = decryptedParams.get('StatusDesc');
        const requestId = decryptedParams.get('RequestNo') ?? '';
        const order = await this.orderCache.get(requestId);

        if (statusCode !== 'I0000') {
          if (order) {
            this.failUnfinishedOrder(order, statusCode ?? 'x9999', statusDesc ?? '-');
          }

          throw new Error(`CTBC Bound Card Checkout Failed: ${statusCode} - ${statusDesc}`);
        }

        if (!order) {
          throw new Error(`Unknown bound card checkout order: ${requestId}`);
        }

        const now = DateTime.now().toJSDate();

        order.commit({
          id: order.id,
          totalPrice: Number(decryptedParams.get('AuthAmount')),
          committedAt: now,
        } as CM);

        debugPaymentServer(`CTBCPayment bound card checkout order ${order.id} successful.`);

        if (order.clientBackUrl) {
          return {
            status: 302,
            headers: {
              Location: order.clientBackUrl,
            },
          };
        }

        return {
          status: 200,
          headers: {
            'Content-Type': 'text/plain',
          },
          body: '1|OK',
        };
      }

      default:
        return {
          status: 404,
          headers: {
            'Content-Type': 'text/plain',
          },
          body: '0|Not Found',
        };
    }
  }

  public async defaultServerListener(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const checkoutRe = new RegExp(`^${this.checkoutPath}/([^/]+)$`);
    const bindCardRe = new RegExp(`^${this.bindCardPath}/([^/]+)$`);

    debugPaymentServer(`[${req.method}] ${req.url}`);

    if (req.method === 'GET' && req.url) {
      if (checkoutRe.test(req.url)) {
        const orderId = RegExp.$1;

        if (orderId) {
          try {
            const order = await this.orderCache.get(orderId);

            if (order) {
              debugPayment(`CTBCPayment serve checkout page for order ${orderId}`);

              // Throws for finished orders, so render before writing the header
              const html = order.formHTML;

              res.writeHead(200, {
                'Content-Type': 'text/html; charset=utf-8',
              });

              res.end(html);

              return;
            }
          } catch (ex) {
            debugPaymentServer(`CTBCPayment checkout page error: ${ex instanceof Error ? ex.message : ex}`);
          }
        }
      }

      if (bindCardRe.test(req.url)) {
        const memberId = RegExp.$1;

        if (memberId) {
          try {
            const request = await this.bindCardRequestsCache.get(memberId);

            if (request) {
              debugPayment(`CTBCPayment serve bind card page for member ${memberId}`);

              // Throws when the form was already used (e.g. page reload)
              const html = request.formHTML;

              res.writeHead(200, {
                'Content-Type': 'text/html; charset=utf-8',
              });

              res.end(html);

              return;
            }
          } catch (ex) {
            debugPaymentServer(`CTBCPayment bind card page error: ${ex instanceof Error ? ex.message : ex}`);
          }
        }
      }
    }

    if (
      !req.url ||
      req.method !== 'POST' ||
      !~[this.boundCardPath, this.boundCardCheckoutResultPath, this.callbackPath].indexOf(req.url)
    ) {
      res.writeHead(404);
      res.end();

      return;
    }

    const bufferArray = [] as Buffer[];

    let receivedBytes = 0;

    req.on('data', chunk => {
      if (receivedBytes > MAX_CALLBACK_BODY_BYTES) return;

      receivedBytes += chunk.length;

      if (receivedBytes > MAX_CALLBACK_BODY_BYTES) {
        res.writeHead(413, { 'Content-Type': 'text/plain' });
        res.end('0|ERROR');

        return;
      }

      bufferArray.push(chunk);
    });

    req.on('end', async () => {
      if (receivedBytes > MAX_CALLBACK_BODY_BYTES) return;

      const payloadString = Buffer.from(Buffer.concat(bufferArray)).toString('utf8');

      try {
        const response = await this.handleCallbackTextBodyByURLPath(req.url as string, payloadString);

        res.writeHead(
          response.status || 404,
          response.headers || {
            'Content-Type': 'text/plain',
          },
        );

        if (response.body) {
          res.end(response.body);
        } else {
          res.end();
        }
      } catch (ex) {
        debugPaymentServer(`CTBCPayment server listener error: ${ex instanceof Error ? ex.message : ex}`);

        res.writeHead(400, {
          'Content-Type': 'text/plain',
        });

        res.end('0|ERROR');
      }
    });
  }

  /* istanbul ignore next: server creation - tested in integration tests */
  private createServer(useNgrok: boolean): void {
    const url = new URL(this.serverHost);

    this._server = createServer((req, res) => this.serverListener(req, res));

    const port = Number(url.port || 3000);

    this._server.listen(port, '0.0.0.0', async () => {
      /* istanbul ignore if: ngrok external dependency - tested in integration tests */
      if (useNgrok) {
        if (!process.env.NGROK_AUTHTOKEN) {
          debugPayment('[CTBCPayment] NGROK_AUTHTOKEN is not set. Please set it in your environment variables.');

          throw new Error('[CTBCPayment] NGROK_AUTHTOKEN is not set. Please set it in your environment variables.');
        }

        try {
          await import('@ngrok/ngrok');
        } catch (ex) {
          debugPayment('[CTBCPayment] Failed to import ngrok. Please install it to use ngrok feature.');

          throw ex;
        }

        const ngrok = (await import('@ngrok/ngrok')).default;

        await ngrok.authtoken(process.env.NGROK_AUTHTOKEN);

        const forwarder = await ngrok.forward(port);

        this.serverHost = forwarder.url() as string;

        debugPayment(`CTBCPayment Callback Server Listen on port ${port} with ngrok url: ${this.serverHost}`);
      } /* istanbul ignore next: debug statement for non-ngrok mode */ else {
        debugPayment(`CTBCPayment Callback Server Listen on port ${port}`);
      }

      this.emitter.emit(PaymentEvents.SERVER_LISTENED);
    });
  }

  async prepareBindCard(
    memberId: string,
    options: CTBCRequestPrepareBindCardOptions = {},
  ): Promise<CTBCBindCardRequest> {
    if (!this.isGatewayReady) {
      throw new Error('Please waiting gateway ready');
    }

    const payload = {
      MerID: this.merId,
      MemberID: memberId,
      RequestNo: options.requestId ?? randomBytes(8).toString('hex'),
      TokenURL: options.finishRedirectURL ?? `${this.serverHost}${this.boundCardPath}`,
      PromoCode: options.promoCode ?? undefined,
      Pid: options.Pid ?? undefined,
      PhoneNum: options.PhoneNum ?? undefined,
      PhoneNumEditable: options.PhoneNumEditable ?? undefined,
      Birthday: options.Birthday ? DateTime.fromJSDate(options.Birthday).toFormat('MMddyyyy') : undefined,
    } satisfies CTBCBindCardRequestPayload;

    const request = new CTBCBindCardRequest(payload, this);

    await this.bindCardRequestsCache.set(payload.RequestNo, request);

    debugPayment(
      `CTBCPayment prepareBindCard for member ${memberId}, URL: ${this.serverHost}${this.bindCardPath}/${payload.RequestNo}`,
    );

    return request;
  }

  async prepare<N extends CTBCOrderCommitMessage>(options: InputFromOrderCommitMessage<N>): Promise<Order<N>> {
    if (options.id && options.id.length > 19) {
      throw new Error('Order ID must be less than 20 characters');
    }

    if (options.id && /[^0-9a-z_]/i.test(options.id)) {
      throw new Error('Order ID can only contain alphanumeric characters and underscores');
    }

    const totalPrice = options.items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);

    if (totalPrice <= 0) {
      throw new Error('Total price must be greater than 0');
    }

    // AMEX 查詢與退款 API 不接受底線，放行會造成付款後無法退款
    if (options.cardType === CardType.AE && options.id?.includes('_')) {
      throw new Error('AMEX order ID can only contain alphanumeric characters');
    }

    const orderId = options.id ?? randomBytes(8).toString('hex');
    const cardType = options.cardType;
    const txType = options.cardType === CardType.AE ? '6' : '0';
    const option = options.cardType === CardType.AE ? '' : '1';

    const mac = getMacFromParams({
      MerchantID: this.merchantId,
      TerminalID: this.terminalId,
      lidm: orderId,
      purchAmt: totalPrice,
      txType,
      Option: option,
      Key: this.txnKey,
    }).slice(-48);

    // Keep Order In Params
    const params: (string | Buffer)[] = [];

    params.push(`MerchantID=${this.merchantId}&`);
    params.push(`TerminalID=${this.terminalId}&`);
    params.push(`lidm=${orderId}&`);
    params.push(`purchAmt=${totalPrice.toString()}&`);
    params.push(`txType=${txType}&`);

    if (this.merchantName) {
      params.push(`MerchantName=`);
      params.push(iconv.encode(this.merchantName, 'big5'));
      params.push('&');
    }

    params.push(`AuthResURL=${`${this.serverHost}${this.callbackPath}`}&`);

    params.push('ProdCode=&');
    params.push('AutoCap=1&');
    params.push('customize=1&');
    params.push('NumberOfPay=&');
    params.push(`InMac=${mac}`);

    const encPayload = Buffer.concat(
      params.map(param => (Buffer.isBuffer(param) ? param : Buffer.from(param, 'utf8'))),
    );

    const enc = desMac(encPayload, this.txnKey);

    const order = new CTBCOrder({
      id: orderId,
      items: options.items,
      form: {
        [CTBCOrderFormKey.URLEnc]: enc,
        [CTBCOrderFormKey.merID]: this.merId,
      } satisfies CTBCPayOrderForm,
      gateway: this,
      clientBackUrl: options.clientBackUrl,
      cardType,
    });

    await this.orderCache.set(orderId, order);

    debugPayment(`CTBCPayment Checkout URL: ${this.serverHost}${this.checkoutPath}/${orderId}`);

    return order as Order<N>;
  }

  private mapAmexAuthorizationState(id: string, status: string): OrderState {
    if (['AP', 'B1', 'B2', 'B3', 'B4', 'B5', 'B6', 'RV'].includes(status)) return OrderState.COMMITTED;

    if (status === 'VD') return OrderState.REFUNDED;

    if (['DC', 'TO'].includes(status)) return OrderState.FAILED;

    throw new Error(`Unexpected AMEX authorization status "${status}": ${id}`);
  }

  async query<OO extends CTBCOrder>(id: string): Promise<OO> {
    // 先嘗試從快取中獲取訂單
    const order = await this.orderCache.get(id);

    // 如果訂單在快取中且不是初始狀態，直接返回
    if (order && order.state !== OrderState.INITED) {
      debugPayment(`Order ${id} found in cache with state ${order.state}.`);

      return order as OO;
    }

    // 如果快取中沒有訂單，根據查詢結果創建一個
    if (this.isAmex) {
      // 使用 AMEX SOAP API 查詢
      const wsdlUrl = `${this.baseUrl}/HubAgentConsole/services/AEPaymentSoap?wsdl`;

      const amexConfig: CTBCAmexConfig = {
        wsdlUrl,
      };

      const amexInquiryParams: CTBCAmexInquiryParams = {
        merId: this.merId,
        lidm: id,
        IN_MAC_KEY: this.txnKey,
      };

      const result = await amexInquiry(amexConfig!, amexInquiryParams);

      if (result.ErrCode !== '00') {
        debugPayment(
          `AMEX Query failed for order ${id}, RespCode: ${result.RespCode} - ErrCode: ${result.ErrCode} - ErrDesc: ${result.ErrDesc}`,
        );

        throw new Error(
          `AMEX Query failed: RespCode: ${result.RespCode} - ErrCode: ${result.ErrCode} - ErrDesc: ${result.ErrDesc || 'Unknown error'}`,
        );
      }

      debugPayment(`AMEX Query successful for order ${id}: ${redactCardData(result)}`);

      // 如果交易成功，直接設定已提交狀態（不使用 commit 方法以避免重複觸發事件）
      if (result.RespCode === '0') {
        // 解析金額：AuthAmt 格式為數字字串
        const amount = result.AuthAmt ? Number(result.AuthAmt) : 0;
        const now = DateTime.now().toJSDate();
        // 建構 AdditionalInfo，包含查詢結果中的重要交易資訊
        const additionalInfo = {
          channel: Channel.CREDIT_CARD,
          processDate: now,
          amount: amount,
          // AMEX API 回應的 ECI 格式為 "05" 等，需要轉換為標準 CreditCardECI 枚舉值
          eci: this.mapECIValue(result.ECI),
          authCode: result.AuthCode || '',
          // 從 PanMask 欄位提取卡號信息（格式如 "400361******7729"）
          card6Number: result.panMask ? result.panMask.substring(0, 6) : result.PAN ? result.PAN.substring(0, 6) : '',
          card4Number: result.panMask ? result.panMask.slice(-4) : result.PAN ? result.PAN.slice(-4) : '',
          xid: result.xid?.trim() || result.XID?.trim() || '',
          aetId: result.aetId || '',
        } as AdditionalInfo<CM>;

        // ◼ AU -授權交易
        // ◼ VD -取消授權
        // ◼ BQ -請款(轉入請款檔)
        // ◼ BV -請款取消
        // ◼ RF -退貨交易
        // ◼ RV -退款取消
        // 授權交易須再看 status：DC 拒絕、TO 逾時、VD 已取消、AP 與 B1~B6（請款）及 RV（退貨取消）為已付款
        const status = result.status?.trim();

        if (result.txnType === 'AU' && !status) {
          throw new Error(`AMEX transaction is still waiting for the authorization result: ${id}`);
        }

        const refundState = result.txnType === 'RF' ? getAmexRefundOrderState(status) : undefined;

        if (result.txnType === 'RF' && !refundState) {
          throw new Error(`AMEX refund result is not available yet (status "${status ?? ''}"): ${id}`);
        }

        const state =
          result.txnType === 'AU'
            ? this.mapAmexAuthorizationState(id, status as string)
            : refundState
              ? refundState
              : result.txnType && ['BQ', 'RV'].includes(result.txnType)
                ? OrderState.COMMITTED
                : result.txnType && ['VD', 'BV'].includes(result.txnType)
                  ? OrderState.REFUNDED
                  : OrderState.FAILED;

        // 從查詢結果重建訂單物件
        const reconstructedOrder = new CTBCOrder<CM>({
          id: id,
          gateway: this,
          committedAt: state === OrderState.COMMITTED ? now : null,
          refundedAt: state === OrderState.REFUNDED ? now : null,
          ...(state === OrderState.FAILED
            ? {
                failure: {
                  code: result.status?.trim() || 'x9999',
                  message: `AMEX transaction is not paid (${result.txnType})`,
                },
              }
            : {}),
          additionalInfo: additionalInfo,
          items: [
            {
              name: 'Unknown Item', // API 查詢結果通常不包含商品詳情
              unitPrice: amount || 0,
              quantity: 1,
            },
          ],
          createdAt: result.Txn_date
            ? DateTime.fromFormat(
                `${result.Txn_date} ${result.Txn_time || '00:00:00'}`,
                'yyyy-MM-dd HH:mm:ss',
              ).toJSDate()
            : now,
          cardType: CardType.AE,
        });

        // 將重建的訂單加入快取
        await this.orderCache.set(id, reconstructedOrder);

        return reconstructedOrder as OO;
      } else {
        debugPayment(`AMEX Query indicates failed transaction for order ${id}: RespCode ${result.RespCode}`);
        throw new Error(`AMEX Query indicates failed transaction: RespCode ${result.RespCode}`);
      }
    } else {
      // 使用 POS API 查詢
      const posApiConfig: CTBCPosApiConfig = {
        URL: this.baseUrl,
        MacKey: this.txnKey,
      };

      // 建構查詢參數
      const queryParams: CTBCPosApiQueryParams = {
        MERID: this.merId,
        'LID-M': id,
        Tx_ATTRIBUTE: 'TX_AUTH',
      };

      // 執行查詢
      const result = await posApiQuery(posApiConfig, queryParams);

      if (typeof result === 'number') {
        throw new Error(`Query failed with error code: ${result}`);
      }

      // 檢查查詢結果
      if (result.ErrCode !== '00') {
        debugPayment(
          `Query failed for order ${id}, RespCode: ${result.RespCode} - ErrCode: ${result.ErrCode} - ErrDesc: ${result.ERRDESC || 'Unknown error'}`,
        );

        throw new CTBCPosQueryFailedError(result.RespCode, result.ErrCode, result.ERRDESC);
      }

      debugPayment(`Query successful for order ${id}: ${redactCardData(result)}`);

      // 如果交易成功，直接設定已提交狀態（不使用 commit 方法以避免重複觸發事件）
      if (result.RespCode === '0' && result.QueryCode && ['1', '2'].includes(result.QueryCode)) {
        // 解析金額：AuthAmt 格式為 "貨幣碼 金額 指數"，如 "901 1000 0"
        const amount = result.AuthAmt
          ? result.AuthAmt.split(' ').length >= 2
            ? Number(result.AuthAmt.split(' ')[1])
            : 0
          : 0;

        const now = DateTime.now().toJSDate();
        const additionalInfo = {
          channel: Channel.CREDIT_CARD,
          processDate: now,
          amount: amount,
          // ECI 映射：API 回應格式（如 "05"）轉換為標準 CreditCardECI 枚舉值
          eci: this.mapECIValue(result.ECI),
          authCode: result.AuthCode || '',
          // 從 PAN 欄位提取卡號信息（格式如 "400361******7729"）
          card6Number: result.PAN ? result.PAN.substring(0, 6) : '',
          card4Number: result.PAN ? result.PAN.slice(-4) : '',
          xid: result.XID?.trim() || '',
        } as AdditionalInfo<CM>;

        // ◼ -1 -授權失敗
        // ◼ 0 -訂單已取消
        // ◼ 1 -授權成功
        // ---
        // ◼ 10 -已請款(請款結帳中)
        // ◼ 11 -已請款(請款中)
        // ◼ 12 -已請款(請款成功)
        // ◼ 13 -已請款(請款失敗)
        // ---
        // ◼ 20 -已退款(退款結帳中)
        // ◼ 21 -已退款(退款中)
        // ◼ 22 -已退款(退款成功)
        // ◼ 23 -已退款(退款失敗)，款項仍在，視為已付款
        const state =
          result.CurrentState && ['1', '10', '11', '12', '23'].includes(result.CurrentState)
            ? OrderState.COMMITTED
            : result.CurrentState && ['0', '20', '21', '22'].includes(result.CurrentState)
              ? OrderState.REFUNDED
              : OrderState.FAILED;

        // 從查詢結果重建訂單物件
        const reconstructedOrder = new CTBCOrder<CM>({
          id: id,
          gateway: this,
          committedAt: state === OrderState.COMMITTED ? now : null,
          refundedAt: state === OrderState.REFUNDED ? now : null,
          ...(state === OrderState.FAILED
            ? {
                failure: {
                  code: result.CurrentState || 'x9999',
                  message: result.CurrentState === '13' ? 'Capture failed' : 'Transaction is not paid',
                },
              }
            : {}),
          additionalInfo: additionalInfo,
          items: [
            {
              name: 'Unknown Item', // API 查詢結果通常不包含商品詳情
              unitPrice: amount || 0,
              quantity: 1,
            },
          ],
          // 根據查詢結果設定訂單狀態
          createdAt: result.Txn_date
            ? DateTime.fromFormat(
                `${result.Txn_date} ${result.Txn_time || '00:00:00'}`,
                'yyyy-MM-dd HH:mm:ss',
              ).toJSDate()
            : now,
        });

        await this.orderCache.set(id, reconstructedOrder);

        return reconstructedOrder as OO;
      } else {
        debugPayment(`Query indicates failed transaction for order ${id}: RespCode ${result.RespCode}`);
        throw new Error(`Query indicates failed transaction: RespCode ${result.RespCode}`);
      }
    }
  }

  /**
   * 將 API 回應的 ECI 值映射為標準 CreditCardECI 枚舉值
   * CTBC API 回應的 ECI 格式為 "05", "07" 等，需要轉換為 "5", "7" 等標準格式
   */
  private mapECIValue(apiECI?: string): CreditCardECI {
    if (!apiECI) {
      return CreditCardECI.VISA_AE_JCB_3D; // 預設值
    }

    // 將字串轉為數字再轉回字串，這樣可以正確處理前導零
    // "05" -> 5 -> "5", "0" -> 0 -> "0", "00" -> 0 -> "0"
    const numericECI = Number(apiECI);
    const normalizedECI = numericECI.toString();

    // 根據標準化後的 ECI 值映射到對應的枚舉
    switch (normalizedECI) {
      case '0':
        return CreditCardECI.MASTER_3D_FAILED;
      case '1':
        return CreditCardECI.MASTER_3D_PART;
      case '2':
        return CreditCardECI.MASTER_3D;
      case '5':
        return CreditCardECI.VISA_AE_JCB_3D;
      case '6':
        return CreditCardECI.VISA_AE_JCB_3D_PART;
      case '7':
        return CreditCardECI.VISA_AE_JCB_3D_FAILED;
      default:
        // 未知的 ECI 值，回傳預設值並記錄警告
        debugPayment(
          `Unknown ECI value from API: ${apiECI} (normalized: ${normalizedECI}), using default VISA_AE_JCB_3D`,
        );

        return CreditCardECI.VISA_AE_JCB_3D;
    }
  }

  get executeURL(): string {
    return `${this.baseUrl}/mFastPay/TxnServlet`;
  }

  getCheckoutUrl(order: CTBCOrder<CM>): string {
    return `${this.serverHost}${this.checkoutPath}/${order.id}`;
  }

  get boundCheckoutResultURL(): string {
    return `${this.serverHost}${this.boundCardCheckoutResultPath}`;
  }

  async checkoutWithBoundCard(options: CTBCCheckoutWithBoundCardOptions): Promise<CTBCOrder<CM>> {
    if (options.orderId && options.orderId.length > 19) {
      throw new Error('Order ID must be less than 20 characters');
    }

    if (options.orderId && /[^0-9a-z_]/i.test(options.orderId)) {
      throw new Error('Order ID can only contain alphanumeric characters and underscores');
    }

    const totalPrice = options.items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);

    if (totalPrice <= 0) {
      throw new Error('Total price must be greater than 0');
    }

    const orderId = options.orderId ?? randomBytes(8).toString('hex');

    const order = new CTBCOrder({
      id: orderId,
      items: options.items,
      gateway: this,
      checkoutCardId: options.cardId,
      checkoutMemberId: options.memberId,
    });

    await this.orderCache.set(orderId, order);

    const payload = order.boundCardCheckoutPayload;

    const urlString = Object.entries(payload)
      .filter(([_, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([k, v]) => `${k}=${v}`)
      .join('&');

    const divKey = getDivKey(this.txnKey);
    const mac = getMAC(urlString, this.txnKey);
    const txn = encrypt3DES(urlString, divKey, true);

    const data = {
      Request: {
        Header: {
          ServiceName: 'PayJSON',
          Version: '1.0',
          MerchantID: this.merchantId,
          RequestTime: DateTime.now().toFormat('yyyy/MM/dd HH:mm:ss'),
        },
        Data: {
          MAC: mac,
          TXN: txn.toString('hex').toUpperCase(),
        },
      },
    } satisfies CTBCRawRequest;

    const response = await fetch(this.executeURL, {
      method: 'POST',
      body: JSON.stringify(data),
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
    });

    // The result arrives via AuthResURL; release the connection instead of leaving the body unread
    // The charge has been sent, so a failure to release must not surface as a failed checkout
    try {
      await response?.body?.cancel();
    } catch (ex) {
      debugPayment('Failed to release the bound card checkout response', ex);
    }

    return order;
  }
}
