import { MultiTargetRequest, SMSRequest, SMSRequestResult, SMSSendResponse } from '@rytass/sms';

export interface Every8DSMSRequestInit {
  username: string;
  password: string;
  baseUrl?: string;
  onlyTaiwanMobileNumber?: boolean;
  /**
   * Milliseconds to wait for each request to Every8D. `0` waits forever.
   *
   * A `send()` that timed out may still have been accepted: sending it again
   * can deliver the message twice.
   *
   * @default 30000
   */
  timeout?: number;
}

export enum Every8DError {
  FORMAT_ERROR = -306,
  UNKNOWN = -99,
}

export interface Every8DSMSSendResponse extends SMSSendResponse {
  messageId?: string;
  status: SMSRequestResult;
  mobile: string;
  errorMessage?: string;
  errorCode?: Every8DError;
}

export interface Every8DSMSRequest extends SMSRequest {
  mobile: string;
  text: string;
}

export interface Every8DSMSMultiTargetRequest extends MultiTargetRequest {
  mobileList: string[];
  text: string;
}

/** `STATUS` of a delivery record (API 2.1 specification v2.2). */
export enum Every8DDeliveryStatus {
  MMS_NOT_SUPPORTED = -10,
  INVALID_MOBILE = -8,
  CONTENT_TOO_LONG = -5,
  /** More than 24 hours past the scheduled time. */
  SCHEDULE_EXPIRED = -4,
  INTERACTIVE_BLOCKLISTED = -3,
  INVALID_CREDENTIALS = -2,
  INVALID_PARAMETER = -1,
  /** Handed to the carrier; no answer from the phone yet. */
  SENT_TO_CARRIER = 0,
  /** Received by the phone. */
  DELIVERED = 100,
  /** Phone off, out of coverage, or out of storage. */
  PHONE_UNREACHABLE = 101,
  CARRIER_ERROR = 102,
  /** The number does not exist or is suspended. */
  NUMBER_NOT_IN_SERVICE = 103,
  CARRIER_BLOCKLISTED = 104,
  BLOCKED_BY_CARRIER_KEYWORD = 105,
  BLOCKED_BY_SYSTEM_KEYWORD = 106,
  SCHEDULED = 300,
  INSUFFICIENT_CREDIT = 301,
  SCHEDULE_CANCELLED = 303,
  INTERNATIONAL_NOT_ENABLED = 500,
  SENT = 700,
  REPLY = 999,
}

export interface Every8DDeliveryRecord {
  /** Taiwan mobiles in the `09xxxxxxxx` form `send()` returns, others as Every8D gives them. */
  mobile: string;
  /** A `number` too, for a code Every8D adds later. */
  status: Every8DDeliveryStatus | number;
  name?: string;
  /** `yyyy-MM-dd HH:mm:ss` as given; Every8D does not document the time zone. */
  sentAt?: string;
  /** `yyyy-MM-dd HH:mm:ss` as given; Every8D does not document the time zone. */
  receivedAt?: string;
  /** Credits the message was estimated at. */
  cost?: number;
  /** Credits actually charged. */
  realCost?: number;
}

export interface Every8DDeliveryStatusOptions {
  /** From 1; a page holds up to 1000 records. @default 1 */
  page?: number;
}

export interface Every8DDeliveryStatusResult {
  messageId: string;
  /** Records in the whole batch, not on this page. */
  total: number;
  records: Every8DDeliveryRecord[];
}
