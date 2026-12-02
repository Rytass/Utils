import type { TurnkeyBaseModuleOptions } from '../typings/turnkey-base-module-options';
import { DEFAULT_SUBMISSION_TRANSPORT, type TurnkeySubmissionTransport } from '../typings/turnkey-submission-transport';
import { TurnkeyFileTransport } from './turnkey-file-transport';
import type { TurnkeyLogReader } from './turnkey-log-reader';

/** 組出可用的傳輸方式（內建 turnkey 在最前）；名稱空白、與內建重複或彼此重複時丟錯 */
export const buildSubmissionTransports = (
  options: Pick<TurnkeyBaseModuleOptions, 'dataPath' | 'transports'>,
  logReader: TurnkeyLogReader,
): readonly TurnkeySubmissionTransport[] => {
  const all: readonly TurnkeySubmissionTransport[] = [
    new TurnkeyFileTransport(options.dataPath, logReader),
    ...(options.transports?.additional ?? []),
  ];

  all.reduce<ReadonlySet<string>>((seen, transport) => {
    if (typeof transport.name !== 'string' || !transport.name.trim()) {
      throw new Error('Submission transport name must be a non-empty string');
    }

    if (seen.has(transport.name)) {
      throw new Error(
        transport.name === DEFAULT_SUBMISSION_TRANSPORT
          ? `Submission transport name "${transport.name}" is reserved for the built-in transport`
          : `Duplicate submission transport name "${transport.name}"`,
      );
    }

    return new Set([...seen, transport.name]);
  }, new Set());

  return all;
};
