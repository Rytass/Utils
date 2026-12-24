import { CTBCRefundNotExecutedError } from './errors';

// 請款完成前銀行端只能整筆取消，部分退款若繼續執行會變成全額取消
export function assertFullCancellation(refundAmount: number, originalAmount: number): void {
  if (refundAmount !== originalAmount) {
    throw new CTBCRefundNotExecutedError(
      `Partial refund (${refundAmount} of ${originalAmount}) is not available before the capture is settled, only the whole order can be cancelled.`,
    );
  }
}

// 金額 0、負數或小數送到銀行端的結果無法預期，一律在送出前擋下
export function assertValidRefundAmount(amount: number): void {
  if (!Number.isInteger(amount) || amount <= 0) {
    throw new CTBCRefundNotExecutedError(`Refund amount must be a positive integer, received: ${amount}`);
  }
}
