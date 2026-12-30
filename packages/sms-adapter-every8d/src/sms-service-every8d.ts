import { normalizedTaiwanMobilePhoneNumber, SMSRequestResult, SMSService, TAIWAN_PHONE_NUMBER_RE } from '@rytass/sms';
import axios from 'axios';
import { Every8DRequestError } from './errors';
import {
  Every8DDeliveryRecord,
  Every8DDeliveryStatusOptions,
  Every8DDeliveryStatusResult,
  Every8DError,
  Every8DSMSMultiTargetRequest,
  Every8DSMSRequest,
  Every8DSMSRequestInit,
  Every8DSMSSendResponse,
} from './typings';

const DEFAULT_TIMEOUT = 30_000;

/** Longest delay a Node.js timer takes; anything above fires at once. */
const MAX_TIMEOUT = 2_147_483_647;

/** `-99,發生不明錯誤`: how Every8D reports an error whatever format was asked for. */
const ERROR_RE = /^(-\d+)(?:,([\s\S]*))?$/;

const toText = (value: unknown): string | undefined =>
  (typeof value === 'string' || typeof value === 'number') && String(value).trim() ? String(value).trim() : undefined;

const toNumber = (value: unknown): number | undefined => {
  const text = toText(value);

  return text === undefined || !Number.isFinite(Number(text)) ? undefined : Number(text);
};

const toMobile = (mobile: string): string =>
  TAIWAN_PHONE_NUMBER_RE.test(mobile) ? normalizedTaiwanMobilePhoneNumber(mobile) : mobile;

const toDeliveryRecord = (row: unknown): Every8DDeliveryRecord => {
  const { MOBILE, STATUS, NAME, SEND_TIME, RECEIVED_TIME, COST, REAL_COST } = (row ?? {}) as Record<string, unknown>;
  const mobile = toText(MOBILE);
  const status = toNumber(STATUS);

  if (mobile === undefined || status === undefined) {
    throw new Every8DRequestError('Every8D returned a delivery record without a mobile number or status.');
  }

  return {
    mobile: toMobile(mobile),
    status,
    name: toText(NAME),
    sentAt: toText(SEND_TIME),
    receivedAt: toText(RECEIVED_TIME),
    cost: toNumber(COST),
    realCost: toNumber(REAL_COST),
  };
};

export class SMSServiceEvery8D implements SMSService<
  Every8DSMSRequest,
  Every8DSMSSendResponse,
  Every8DSMSMultiTargetRequest
> {
  private readonly username: string;
  private readonly password: string;
  private readonly baseUrl: string = 'https://api.e8d.tw';
  private readonly onlyTaiwanMobileNumber: boolean = false;
  private readonly timeout: number;

  constructor(options: Every8DSMSRequestInit) {
    this.username = options.username;
    this.password = options.password;
    this.baseUrl = options.baseUrl || this.baseUrl;
    this.onlyTaiwanMobileNumber = options.onlyTaiwanMobileNumber || this.onlyTaiwanMobileNumber;
    this.timeout = options.timeout ?? DEFAULT_TIMEOUT;

    if (!Number.isInteger(this.timeout) || this.timeout < 0 || this.timeout > MAX_TIMEOUT) {
      throw new Error(`\`timeout\` must be an integer from 0 to ${MAX_TIMEOUT} (milliseconds).`);
    }
  }

  /** Credits left in the account. */
  async getCredit(): Promise<number> {
    const answer = await this.query('GetCredit', {});
    const credit = toNumber(answer);

    if (credit === undefined) throw new Every8DRequestError('Every8D returned a credit that is not a number.');

    return credit;
  }

  /**
   * Whether the messages of one `send()` reached their phones.
   *
   * Every8D answers an unknown `messageId` and a batch with no records yet the
   * same way: `total` is 0.
   */
  async getDeliveryStatus(
    messageId: string,
    options?: Every8DDeliveryStatusOptions,
  ): Promise<Every8DDeliveryStatusResult> {
    const page = options?.page ?? 1;

    if (!messageId) throw new Error('No message id provided.');

    if (!Number.isInteger(page) || page < 1) throw new Error('`page` must be an integer from 1.');

    const answer = await this.query('GetDeliveryStatus', { BID: messageId, PNO: String(page), RESPFORMAT: '1' });
    const { SMS_COUNT, DATA } = this.parseObject(answer);
    const total = toNumber(SMS_COUNT);

    if (total === undefined || (DATA !== undefined && DATA !== null && !Array.isArray(DATA))) {
      throw new Every8DRequestError('Every8D returned a delivery status that could not be read.');
    }

    return { messageId, total, records: ((DATA ?? []) as unknown[]).map(toDeliveryRecord) };
  }

  private parseObject(answer: string): Record<string, unknown> {
    try {
      const parsed: unknown = JSON.parse(answer);

      if (typeof parsed === 'object' && parsed !== null) return parsed as Record<string, unknown>;
    } catch {
      // Reported below, the same as JSON of another shape.
    }

    throw new Every8DRequestError('Every8D returned a delivery status that could not be read.');
  }

  private async query(action: 'GetCredit' | 'GetDeliveryStatus', params: Record<string, string>): Promise<string> {
    const { data } = await axios.post<unknown>(
      `${this.baseUrl}/API21/HTTP/${action}.ashx`,
      new URLSearchParams({ UID: this.username, PWD: this.password, ...params }),
      {
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        timeout: this.timeout,
        // As text: axios would turn `-99` and a credit balance into numbers.
        responseType: 'text',
        transformResponse: (body: unknown): unknown => body,
      },
    );

    const answer = typeof data === 'string' ? data.replace(/^\uFEFF/, '').trim() : '';
    const [, code, message] = ERROR_RE.exec(answer) ?? [];

    // A balance is never reported as a bare negative integer, but with decimals.
    if (code !== undefined)
      throw new Every8DRequestError(message?.trim() || 'Every8D refused the request.', Number(code));

    return answer;
  }

  async send(requests: Every8DSMSRequest[]): Promise<Every8DSMSSendResponse[]>;
  async send(request: Every8DSMSRequest): Promise<Every8DSMSSendResponse>;
  async send(request: Every8DSMSMultiTargetRequest): Promise<Every8DSMSSendResponse[]>;

  async send(
    requests: Every8DSMSMultiTargetRequest | Every8DSMSRequest | Every8DSMSRequest[],
  ): Promise<Every8DSMSSendResponse | Every8DSMSSendResponse[]> {
    if (
      (Array.isArray(requests) && !requests.length) ||
      ((requests as Every8DSMSMultiTargetRequest).mobileList &&
        !(requests as Every8DSMSMultiTargetRequest).mobileList?.length)
    ) {
      throw new Error('No target provided.');
    }

    // message -> recipients. Appended in place: copying the list per recipient is quadratic.
    const batches = new Map<string, string[]>();

    const addTarget = (text: string, mobile: string): void => {
      const isTaiwanMobile = TAIWAN_PHONE_NUMBER_RE.test(mobile);

      if (!isTaiwanMobile && this.onlyTaiwanMobileNumber) {
        throw new Error(`${mobile} is not taiwan mobile phone (\`onlyTaiwanMobileNumber\` option is true)`);
      }

      const target = isTaiwanMobile ? normalizedTaiwanMobilePhoneNumber(mobile) : mobile;
      const batch = batches.get(text);

      if (batch) {
        batch.push(target);
      } else {
        batches.set(text, [target]);
      }
    };

    (Array.isArray(requests) ? requests : [requests]).forEach(request => {
      const { mobileList } = request as Every8DSMSMultiTargetRequest;

      if (mobileList) {
        mobileList.forEach(mobile => addTarget(request.text, mobile));

        return;
      }

      addTarget(request.text, (request as Every8DSMSRequest).mobile);
    });

    const result = await Array.from(batches.entries())
      .map(
        ([message, mobileList]) =>
          async (resultMap: Map<string, Every8DSMSSendResponse>): Promise<Map<string, Every8DSMSSendResponse>> => {
            const { data } = await axios.post<string>(
              `${this.baseUrl}/API21/HTTP/SendSMS.ashx`,
              new URLSearchParams({
                UID: this.username,
                PWD: this.password,
                MSG: message,
                DEST: mobileList.join(','),
              }),
              {
                headers: {
                  'Content-Type': 'application/x-www-form-urlencoded',
                },
                timeout: this.timeout,
              },
            );

            const [credit, sended, _cost, unsend, batchId] = data.split(/,/);

            if (batchId) {
              return mobileList.reduce((map, mobile, index) => {
                const sent = index < mobileList.length - Number(unsend);

                map.set(`${message}:${mobile}`, {
                  messageId: batchId,
                  status: sent ? SMSRequestResult.SUCCESS : SMSRequestResult.FAILED,
                  mobile,
                } as Every8DSMSSendResponse);

                return map;
              }, resultMap);
            }

            return mobileList.reduce((map, mobile) => {
              map.set(`${message}:${mobile}`, {
                messageId: batchId,
                status: SMSRequestResult.FAILED,
                mobile,
                errorMessage: sended,
                errorCode: Number(credit) as Every8DError,
              } as Every8DSMSSendResponse);

              return map;
            }, resultMap);
          },
      )
      .reduce<Promise<Map<string, Every8DSMSSendResponse>>>(
        (prev, next) => prev.then(next),
        Promise.resolve(new Map<string, Every8DSMSSendResponse>()),
      );

    if ((requests as Every8DSMSMultiTargetRequest).mobileList) {
      return (requests as Every8DSMSMultiTargetRequest).mobileList.map(mobile => {
        const sendMobile = TAIWAN_PHONE_NUMBER_RE.test(mobile) ? normalizedTaiwanMobilePhoneNumber(mobile) : mobile;

        return result.get(`${(requests as Every8DSMSMultiTargetRequest).text}:${sendMobile}`)!;
      });
    }

    if (Array.isArray(requests)) {
      return requests.map(request => {
        const sendMobile = TAIWAN_PHONE_NUMBER_RE.test(request.mobile)
          ? normalizedTaiwanMobilePhoneNumber(request.mobile)
          : request.mobile;

        return result.get(`${request.text}:${sendMobile}`)!;
      });
    }

    return Array.from(result.values())[0];
  }
}
