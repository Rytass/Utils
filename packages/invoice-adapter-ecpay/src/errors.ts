/**
 * Thrown when ECPay answers a request with a failure. `code` and
 * `ecpayMessage` are ECPay's own RtnCode/RtnMsg (or TransCode/TransMsg when
 * the request was rejected before reaching the invoice service).
 */
export class ECPayInvoiceError extends Error {
  readonly code: number;
  readonly ecpayMessage: string;

  constructor(action: string, code: number, ecpayMessage: string) {
    super(`ECPay ${action}: [${code}] ${ecpayMessage}`);

    this.name = 'ECPayInvoiceError';
    this.code = code;
    this.ecpayMessage = ecpayMessage;
  }
}
