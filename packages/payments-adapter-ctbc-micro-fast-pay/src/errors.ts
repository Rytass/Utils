export class CtbcPaymentFailedError extends Error {
  orderId?: string;

  constructor(message: string, orderId?: string) {
    super(message);
    this.name = 'CtbcPaymentFailedError';
    this.orderId = orderId;
  }
}

// 錯誤訊息中僅保留開頭片段，完整內容請取用 responseText，避免維護公告頁灌爆 log
const HTML_ERROR_PREVIEW_LENGTH = 200;

// CTBC 回傳 HTML 錯誤頁時，訂單上記錄的失敗代碼（POS 錯誤碼為數字，故以字串常數區隔）
export const CTBC_HTML_ERROR_RESPONSE_FAILED_CODE = 'HTML_ERROR_RESPONSE';

export class CTBCHtmlErrorResponseError extends Error {
  readonly responseText: string;

  constructor(responseText: string) {
    const preview =
      responseText.length > HTML_ERROR_PREVIEW_LENGTH
        ? `${responseText.slice(0, HTML_ERROR_PREVIEW_LENGTH)}…`
        : responseText;

    super(`CTBC API returned an HTML error page: ${preview}`);

    this.name = 'CTBCHtmlErrorResponseError';
    this.responseText = responseText;
  }
}

export class CTBCPosQueryFailedError extends Error {
  readonly respCode?: string;
  readonly errCode?: string;
  readonly errDesc: string;

  constructor(respCode: string | undefined, errCode: string | undefined, errDesc: string | undefined) {
    const resolvedErrDesc = errDesc || 'Unknown error';

    super(`Query failed, RespCode: ${respCode} - ErrCode: ${errCode} - ErrDesc: ${resolvedErrDesc}`);

    this.name = 'CTBCPosQueryFailedError';
    this.respCode = respCode;
    this.errCode = errCode;
    this.errDesc = resolvedErrDesc;
  }
}

// 尚未向銀行送出任何取消／退款請求就中止時拋出，訂單仍維持原狀態（已付款）
export class CTBCRefundNotExecutedError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = 'CTBCRefundNotExecutedError';
  }
}

// 銀行端已有退款紀錄，本次未送出退款請求。已退金額可能與本次要求的不同，因此不可視為本次退款成功
export class CTBCAlreadyRefundedError extends CTBCRefundNotExecutedError {
  constructor(message = 'The bank has already refunded this transaction, no refund was requested.') {
    super(message);
    this.name = 'CTBCAlreadyRefundedError';
  }
}
