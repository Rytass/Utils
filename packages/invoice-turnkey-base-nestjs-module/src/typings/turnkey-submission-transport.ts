import type { SubmissionResult } from '../workers/resolve-submission-result';
import type { TurnkeyMessageCategory, TurnkeyMigMessageType } from './turnkey-enums';

/** 內建傳輸方式（寫進 Turnkey UpCast、讀 Turnkey log）的名稱；`turnkey_submissions.transport` 為 null 的舊資料視為此值 */
export const DEFAULT_SUBMISSION_TRANSPORT = 'turnkey';

/** 交給傳輸層的送件內容 */
export interface TurnkeySubmissionDelivery {
  readonly id: string;
  readonly companyTaxId: string;
  readonly messageType: TurnkeyMigMessageType;
  readonly category: TurnkeyMessageCategory;
  readonly documentNumber: string;
  /** 送件檔名（`<submission id>.xml`），寫檔前就決定 */
  readonly fileName: string;
  readonly xml: string;
  /** 前一次送件（重送時） */
  readonly previousSubmissionId: string | null;
}

export interface TurnkeySubmissionTransportResult {
  readonly result: SubmissionResult;
  /** 傳輸層回傳的參考值，存進 `turnkeyUuid`（內建為 turnkey_message_log.uuid） */
  readonly reference: string | null;
}

export interface TurnkeySubmissionTransport {
  /** 唯一名稱，會存進 `turnkey_submissions.transport`；不可與內建的 `turnkey` 或其他傳輸方式重複 */
  readonly name: string;
  /** 交出 XML。同一筆 submission 可能被重複呼叫（交出後、改狀態前當掉），實作必須冪等；丟出錯誤則該筆留在 PENDING 下一輪重試 */
  deliver(submission: TurnkeySubmissionDelivery): Promise<void>;
  /** 查詢結果；回傳 null 表示還沒有結果 */
  resolve(
    submission: TurnkeySubmissionDelivery & { readonly writtenAt: Date | null },
  ): Promise<TurnkeySubmissionTransportResult | null>;
}

/** 選擇傳輸方式時可參考的資訊 */
export interface TurnkeySubmissionTransportSelection {
  readonly submission: TurnkeySubmissionDelivery;
  /** 同營業人、同 documentNumber 最近一筆 ACCEPTED 送件所用的傳輸方式；沒有為 null。舊資料（transport 為 null）以 `turnkey` 計 */
  readonly relatedTransport: string | null;
  /** 重送時前一筆送件（previousSubmissionId）所用的傳輸方式；沒有為 null。舊資料以 `turnkey` 計 */
  readonly previousTransport: string | null;
}

export interface TurnkeySubmissionTransportOptions {
  /** 額外的傳輸方式；name 不可與內建 `turnkey` 或彼此重複（啟動時丟錯） */
  readonly additional?: readonly TurnkeySubmissionTransport[];
  /**
   * 決定 PENDING 送件用哪個傳輸方式；未設定一律 `turnkey`。
   * 回傳不存在的名稱時記錄錯誤、該筆留在 PENDING，不會自動退回預設
   */
  readonly select?: (selection: TurnkeySubmissionTransportSelection) => string | Promise<string>;
}
