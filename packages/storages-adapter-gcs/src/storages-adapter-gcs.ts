import { randomUUID } from 'node:crypto';
import {
  StorageError,
  ErrorCode,
  Storage,
  ReadBufferFileOptions,
  ReadStreamFileOptions,
  InputFile,
  StorageFile,
  WriteFileOptions,
} from '@rytass/storages';
import { Readable } from 'stream';
import { pipeline } from 'stream/promises';
import { Bucket, Storage as GCSStorage } from '@google-cloud/storage';
import { GCSOptions, GCSUrlOptions } from './typings';

const DEFAULT_URL_EXPIRES_IN = 60 * 60 * 24;

const encodeRFC5987 = (value: string): string =>
  encodeURIComponent(value).replace(/['()*]/g, (char): string => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);

const toAttachmentDisposition = (filename: string): string => {
  const asciiFallback = filename.replace(/[^\x20-\x7E]/g, '_').replace(/["\\]/g, '_');

  return `attachment; filename="${asciiFallback}"; filename*=UTF-8''${encodeRFC5987(filename)}`;
};

export class StorageGCSService extends Storage<GCSOptions> {
  private readonly storage: GCSStorage;

  private readonly bucket: Bucket;

  constructor(options: GCSOptions) {
    super(options);

    this.storage = new GCSStorage({
      projectId: options.projectId,
      ...(options.credentials ? { credentials: options.credentials } : {}),
    });

    this.bucket = this.storage.bucket(options.bucket);
  }

  /**
   * @param expires Absolute expiry in epoch milliseconds, or an options object whose `expiresIn` is in seconds.
   * Defaults to 24 hours from now.
   */
  async url(key: string, expires?: number | GCSUrlOptions, options?: GCSUrlOptions): Promise<string> {
    const merged: GCSUrlOptions = { ...options, ...(typeof expires === 'object' ? expires : {}) };
    const expiresAt = typeof expires === 'number' ? expires : this.toExpiresAt(merged.expiresIn);
    const file = this.bucket.file(key);

    const responseDisposition =
      merged.responseDisposition ?? (merged.filename ? toAttachmentDisposition(merged.filename) : undefined);

    const [url] = await file.getSignedUrl({
      action: 'read',
      expires: expiresAt,
      ...(responseDisposition ? { responseDisposition } : {}),
    });

    return url;
  }

  private toExpiresAt(expiresIn: number | undefined): number {
    this.assertValidExpiresIn(expiresIn);

    return Date.now() + (expiresIn ?? DEFAULT_URL_EXPIRES_IN) * 1000;
  }

  read(key: string): Promise<Readable>;
  read(key: string, options: ReadBufferFileOptions): Promise<Buffer>;
  read(key: string, options: ReadStreamFileOptions): Promise<Readable>;
  async read(key: string, options?: ReadBufferFileOptions | ReadStreamFileOptions): Promise<Buffer | Readable> {
    const file = this.bucket.file(key);

    try {
      if (options?.format === 'buffer') {
        const [buffer] = await file.download();

        return buffer;
      }

      return file.createReadStream();
    } catch (ex: unknown) {
      if (
        ex &&
        typeof ex === 'object' &&
        'message' in ex &&
        /No such object/.test((ex as { message: string }).message)
      ) {
        throw new StorageError(ErrorCode.READ_FILE_ERROR, 'File not found');
      }

      throw ex;
    }
  }

  private async writeStreamFile(stream: Readable, options?: WriteFileOptions): Promise<StorageFile> {
    const givenFilename = options?.filename;

    if (givenFilename) {
      const file = this.bucket.file(givenFilename);

      const writeStream = file.createWriteStream({
        gzip: 'auto',
        ...(options?.contentType ? { contentType: options?.contentType } : {}),
      });

      await pipeline(stream, writeStream);

      return { key: givenFilename };
    }

    const tempFilename = randomUUID();

    const getFilenamePromise = this.getStreamFilename(stream);

    const tempFile = this.bucket.file(tempFilename);

    const writeStream = tempFile.createWriteStream({
      gzip: 'auto',
      ...(options?.contentType ? { contentType: options?.contentType } : {}),
    });

    const uploadPromise = pipeline(stream, writeStream);

    try {
      const [[filename, mime]] = await Promise.all([getFilenamePromise, uploadPromise]);

      if (!options?.contentType && mime) {
        await tempFile.setMetadata({ contentType: mime });
      }

      await tempFile.move(filename);

      return { key: filename };
    } catch (ex: unknown) {
      // Abort an upload that may still be running (e.g. filename detection failed first) and wait for it to
      // settle, so it cannot recreate the temp object after the cleanup below.
      writeStream.on('error', (): void => undefined);
      writeStream.destroy(ex instanceof Error ? ex : new Error(String(ex)));

      await uploadPromise.catch((): undefined => undefined);

      // Best-effort cleanup of the partially uploaded temp object; never mask the original error.
      try {
        await tempFile.delete({ ignoreNotFound: true });
      } catch {
        // ignore cleanup failure
      }

      throw ex;
    }
  }

  private async writeBufferFile(buffer: Buffer, options?: WriteFileOptions): Promise<StorageFile> {
    const fileInfo = options?.filename || (await this.getBufferFilename(buffer));

    const filename = Array.isArray(fileInfo) ? fileInfo[0] : fileInfo;

    const file = this.bucket.file(filename);

    await file.save(buffer, {
      gzip: 'auto',
      ...(Array.isArray(fileInfo) && fileInfo[1] ? { contentType: fileInfo[1] } : {}),
      ...(options?.contentType ? { contentType: options?.contentType } : {}),
    });

    return { key: filename };
  }

  write(file: InputFile, options?: WriteFileOptions): Promise<StorageFile> {
    if (file instanceof Buffer) {
      return this.writeBufferFile(file, options);
    }

    return this.writeStreamFile(file as Readable, options);
  }

  batchWrite(files: InputFile[]): Promise<StorageFile[]> {
    return Promise.all(files.map(file => this.write(file)));
  }

  async remove(key: string): Promise<void> {
    await this.bucket.file(key).delete();
  }

  async isExists(filename: string): Promise<boolean> {
    const file = this.bucket.file(filename);

    const [exists] = await file.exists();

    return exists;
  }
}
