import type {
  TurnkeySubmissionDelivery,
  TurnkeySubmissionTransport,
  TurnkeySubmissionTransportResult,
} from '../typings/turnkey-submission-transport';
import { DEFAULT_SUBMISSION_TRANSPORT } from '../typings/turnkey-submission-transport';
import { resolveSubmissionResult } from './resolve-submission-result';
import { writeSubmissionFile } from './submission-writer';
import type { TurnkeyLogReader } from './turnkey-log-reader';

/** 內建傳輸方式：把 XML 寫進 Turnkey 的 UpCast，再讀 Turnkey 的 log 判定結果 */
export class TurnkeyFileTransport implements TurnkeySubmissionTransport {
  readonly name = DEFAULT_SUBMISSION_TRANSPORT;

  constructor(
    private readonly dataPath: string,
    private readonly logReader: TurnkeyLogReader,
  ) {}

  async deliver(submission: TurnkeySubmissionDelivery): Promise<void> {
    await writeSubmissionFile(this.dataPath, submission);
  }

  async resolve(submission: TurnkeySubmissionDelivery): Promise<TurnkeySubmissionTransportResult | null> {
    const record = await this.logReader.findByUpCastFileName(submission.fileName);
    const result = resolveSubmissionResult(record);

    return result ? { result, reference: record?.uuid ?? null } : null;
  }
}
