import { Readable, PassThrough, finished } from 'stream';
import { createHash } from 'crypto';
import { Buffer } from 'buffer';
import { FileTypeResult, fileTypeFromBuffer, fileTypeFromStream } from 'file-type';
import { ConverterManager } from '@rytass/file-converter';
import {
  FilenameHashAlgorithm,
  InputFile,
  ReadBufferFileOptions,
  ReadStreamFileOptions,
  StorageFile,
  StorageOptions,
  StorageUrlOptions,
  WriteFileOptions,
} from './typings';
import { ErrorCode, StorageError } from './errors';

export interface StorageInterface {
  write(file: InputFile): Promise<StorageFile>;
  batchWrite(files: InputFile[]): Promise<StorageFile[]>;

  read(key: string): Promise<Readable>;
  read(key: string, options: ReadBufferFileOptions): Promise<Buffer>;
  read(key: string, options: ReadStreamFileOptions): Promise<Readable>;

  remove(key: string): Promise<void>;

  url(key: string, options?: StorageUrlOptions): Promise<string>;
  isExists(key: string): Promise<boolean>;
}

const MIN_BUFFER_LENGTH = 16;

// file-type 22 renamed these MIME types; keep reporting the values this package has always stored and returned.
const LEGACY_MIME_TYPES: Readonly<Record<string, string>> = {
  'application/lzip': 'application/x-lzip',
  'application/x-ms-shortcut': 'application/x.ms.shortcut',
  'application/x-ft-apple.alias': 'application/x.apple.alias',
  'application/x-ft-fbx': 'application/x.autodesk.fbx',
  'application/x-ft-draco': 'application/vnd.google.draco',
};

const toLegacyFileType = (result: FileTypeResult | undefined): FileTypeResult | undefined => {
  const legacyMime = result ? LEGACY_MIME_TYPES[result.mime] : undefined;

  return result && legacyMime ? { ...result, mime: legacyMime as FileTypeResult['mime'] } : result;
};

const detectBufferType = async (buffer: Buffer): Promise<FileTypeResult | undefined> =>
  toLegacyFileType(await fileTypeFromBuffer(buffer));

// Below this size every chunk triggers a detection; beyond it the sample has to double before the next one,
// so detecting an unrecognized (e.g. plain text) stream stays linear instead of quadratic.
const EAGER_DETECTION_LENGTH = 64 * 1024;

export class Storage<O extends Record<string, unknown> = Record<string, unknown>> implements StorageInterface {
  readonly converterManager: ConverterManager;

  readonly hashAlgorithm: FilenameHashAlgorithm;

  constructor(options?: StorageOptions<O>) {
    this.converterManager = new ConverterManager(options?.converters ?? []);
    this.hashAlgorithm = options?.hashAlgorithm || 'sha256';
  }

  public getExtension(file: InputFile): Promise<FileTypeResult | undefined> {
    if (file instanceof Buffer) {
      return detectBufferType(file);
    }

    return new Promise((resolve, reject) => {
      const extensionStream = new PassThrough();

      // pipe() does not forward errors; reject on source failure instead of waiting forever
      finished(file as Readable, { writable: false }, (error): void => {
        if (!error) return;

        reject(error);
        extensionStream.destroy(error);
      });

      // The source may still fail after detection already resolved; keep that from becoming an uncaught 'error'
      extensionStream.on('error', reject);

      (file as Readable).pipe(extensionStream);

      // file-type 22 only reads web streams
      fileTypeFromStream(Readable.toWeb(extensionStream) as Parameters<typeof fileTypeFromStream>[0])
        .then(toLegacyFileType)
        .then(resolve, reject);
    });
  }

  async getBufferFilename(buffer: Buffer): Promise<[string, string | undefined]> {
    const extension = await detectBufferType(buffer);

    return [
      `${createHash(this.hashAlgorithm).update(buffer).digest('hex')}${extension?.ext ? `.${extension.ext}` : ''}`,
      extension?.mime ?? undefined,
    ];
  }

  getStreamFilename(stream: Readable): Promise<[string, string | undefined]> {
    return new Promise((resolve, reject) => {
      const hashStream = new PassThrough();
      const extensionStream = new PassThrough();

      const getStreamHash = new Promise(subResolve => {
        const hash = createHash(this.hashAlgorithm);

        hashStream.on('data', (buffer: Buffer) => {
          hash.update(buffer);
        });

        hashStream.on('end', () => {
          subResolve(hash.digest('hex'));
        });
      });

      const getStreamFileType = new Promise<FileTypeResult | undefined>(subResolve => {
        let resolved = false;
        let isEnd = false;
        let totalLength = 0;
        let detectedLength = 0;
        let nextDetectionLength = MIN_BUFFER_LENGTH;
        let pendingDetections = 0;

        const bufferStorage: Buffer[] = [];

        const done = (result: FileTypeResult | undefined): void => {
          resolved = true;
          bufferStorage.length = 0;

          subResolve(result);
        };

        const detect = (): void => {
          detectedLength = totalLength;
          pendingDetections += 1;

          detectBufferType(Buffer.concat(bufferStorage))
            .then(result => {
              pendingDetections -= 1;

              if (resolved) return;

              if (result || (isEnd && pendingDetections === 0)) done(result);
            })
            // a detection failure would otherwise be an unhandled rejection that leaves the promise pending
            .catch(reject);
        };

        extensionStream.on('data', (buffer: Buffer) => {
          if (resolved) return;

          bufferStorage.push(buffer);
          totalLength += buffer.length;

          if (totalLength < nextDetectionLength) return;

          nextDetectionLength = totalLength < EAGER_DETECTION_LENGTH ? totalLength + 1 : totalLength * 2;

          detect();
        });

        extensionStream.on('end', () => {
          isEnd = true;

          if (resolved) return;

          // the last detection has to see the whole content, matching getBufferFilename()
          if (totalLength >= MIN_BUFFER_LENGTH && totalLength > detectedLength) {
            detect();
          } else if (pendingDetections === 0) {
            done(undefined);
          }
        });
      });

      Promise.all([getStreamHash, getStreamFileType])
        .then(([filename, extension]) => {
          resolve([`${filename}${extension?.ext ? `.${extension.ext}` : ''}`, extension?.mime ?? undefined]);
        })
        .catch(reject);

      // pipe() does not forward errors, so reject when the source or an intermediate stream fails
      // (including premature close) instead of leaving the promise pending forever.
      finished(stream, { writable: false }, (error): void => {
        if (error) reject(error);
      });

      hashStream.on('error', reject);
      extensionStream.on('error', reject);

      stream.pipe(hashStream).pipe(extensionStream);
    });
  }

  write(_file: InputFile, _options?: WriteFileOptions): Promise<StorageFile> {
    throw new Error('Method not implemented.');
  }

  batchWrite(_files: InputFile[], _options?: WriteFileOptions[]): Promise<StorageFile[]> {
    throw new Error('Method not implemented.');
  }

  read(key: string): Promise<Readable>;
  read(key: string, options: ReadBufferFileOptions): Promise<Buffer>;
  read(key: string, options: ReadStreamFileOptions): Promise<Readable>;
  read(_key: string, _options?: ReadBufferFileOptions | ReadStreamFileOptions): Promise<Readable> | Promise<Buffer> {
    throw new Error('Method not implemented.');
  }

  remove(_key: string): Promise<void> {
    throw new Error('Method not implemented.');
  }

  isExists(_key: string): Promise<boolean> {
    throw new Error('Method not implemented.');
  }

  url(_key: string, _options?: StorageUrlOptions): Promise<string> {
    throw new Error('Method not implemented.');
  }

  protected assertValidExpiresIn(expiresIn: number | undefined): void {
    if (expiresIn === undefined || (Number.isInteger(expiresIn) && expiresIn > 0)) return;

    throw new StorageError(
      ErrorCode.INVALID_EXPIRES_IN,
      `expiresIn must be a positive whole number of seconds, received ${expiresIn}`,
    );
  }
}
