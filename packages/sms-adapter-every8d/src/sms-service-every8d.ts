import { normalizedTaiwanMobilePhoneNumber, SMSRequestResult, SMSService, TAIWAN_PHONE_NUMBER_RE } from '@rytass/sms';
import axios from 'axios';
import {
  Every8DError,
  Every8DSMSMultiTargetRequest,
  Every8DSMSRequest,
  Every8DSMSRequestInit,
  Every8DSMSSendResponse,
} from './typings';

export class SMSServiceEvery8D implements SMSService<
  Every8DSMSRequest,
  Every8DSMSSendResponse,
  Every8DSMSMultiTargetRequest
> {
  private readonly username: string;
  private readonly password: string;
  private readonly baseUrl: string = 'https://api.e8d.tw';
  private readonly onlyTaiwanMobileNumber: boolean = false;

  constructor(options: Every8DSMSRequestInit) {
    this.username = options.username;
    this.password = options.password;
    this.baseUrl = options.baseUrl || this.baseUrl;
    this.onlyTaiwanMobileNumber = options.onlyTaiwanMobileNumber || this.onlyTaiwanMobileNumber;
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
