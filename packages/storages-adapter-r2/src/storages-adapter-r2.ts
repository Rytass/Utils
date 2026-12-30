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
import {
  S3Client,
  GetObjectCommand,
  DeleteObjectCommand,
  HeadObjectCommand,
  CopyObjectCommand,
} from '@aws-sdk/client-s3';
import { Upload } from '@aws-sdk/lib-storage';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { Readable, PassThrough } from 'stream';
import { pipeline } from 'stream/promises';
import { PresignedURLOptions, StorageR2Options } from './typings';

export class StorageR2Service extends Storage<StorageR2Options> {
  private readonly bucket: string;

  private readonly client: S3Client;

  private readonly parseSignedURL: ((url: string) => string) | undefined;

  constructor(options: StorageR2Options) {
    super(options);

    this.bucket = options.bucket;

    if (options.customDomain) {
      const re = new RegExp(`^https://${options.bucket}.${options.account}.r2.cloudflarestorage.com`);

      this.parseSignedURL = (url: string): string => {
        return url.replace(re, options.customDomain as string);
      };
    }

    this.client = new S3Client({
      endpoint: `https://${options.account}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId: options.accessKey,
        secretAccessKey: options.secretKey,
      },
      region: 'auto',
      forcePathStyle: true,
    });
  }

  async url(key: string, options?: PresignedURLOptions): Promise<string> {
    this.assertValidExpiresIn(options?.expiresIn);

    const expiresIn = options?.expiresIn ?? options?.expires;
    const command = new GetObjectCommand({
      Bucket: this.bucket,
      Key: key,
    });

    const signedURL = await getSignedUrl(this.client, command, {
      ...(expiresIn ? { expiresIn } : {}),
    });

    if (this.parseSignedURL) {
      return this.parseSignedURL(signedURL);
    }

    return signedURL;
  }

  read(key: string): Promise<Readable>;
  read(key: string, options: ReadBufferFileOptions): Promise<Buffer>;
  read(key: string, options: ReadStreamFileOptions): Promise<Readable>;
  async read(key: string, options?: ReadBufferFileOptions | ReadStreamFileOptions): Promise<Buffer | Readable> {
    try {
      const command = new GetObjectCommand({
        Bucket: this.bucket,
        Key: key,
      });

      const response = await this.client.send(command);

      if (!response.Body) {
        throw new StorageError(ErrorCode.READ_FILE_ERROR, 'Empty response body');
      }

      // AWS SDK v3 returns a ReadableStream (web) or Readable (node)
      const bodyStream = response.Body as Readable;

      if (options?.format === 'buffer') {
        const chunks: Buffer[] = [];

        for await (const chunk of bodyStream) {
          chunks.push(Buffer.from(chunk));
        }

        return Buffer.concat(chunks);
      }

      return bodyStream;
    } catch (ex: unknown) {
      if (ex && typeof ex === 'object' && 'name' in ex && (ex as { name: string }).name === 'NoSuchKey') {
        throw new StorageError(ErrorCode.READ_FILE_ERROR, 'File not found');
      }

      throw ex;
    }
  }

  private async writeStreamFile(stream: Readable, options?: WriteFileOptions): Promise<StorageFile> {
    const givenFilename = options?.filename;

    if (givenFilename) {
      const upload = new Upload({
        client: this.client,
        params: {
          Bucket: this.bucket,
          Key: givenFilename,
          Body: stream,
          ...(options?.contentType ? { ContentType: options?.contentType } : {}),
        },
      });

      await upload.done();

      return { key: givenFilename };
    }

    const tempFilename = randomUUID();
    const uploadStream = new PassThrough();

    const getFilenamePromise = this.getStreamFilename(stream);

    const upload = new Upload({
      client: this.client,
      params: {
        Bucket: this.bucket,
        Key: tempFilename,
        Body: uploadStream,
        ...(options?.contentType ? { ContentType: options?.contentType } : {}),
      },
    });

    const uploadPromise = upload.done();

    try {
      // pipeline forwards source errors into uploadStream so the upload settles instead of hanging
      const [[filename, mime]] = await Promise.all([getFilenamePromise, pipeline(stream, uploadStream), uploadPromise]);

      const copyCommand = new CopyObjectCommand({
        Bucket: this.bucket,
        CopySource: `/${this.bucket}/${tempFilename}`,
        Key: filename,
        // CopyObject keeps the source metadata and ignores ContentType unless told to replace it
        ...(mime && !options?.contentType ? { ContentType: mime, MetadataDirective: 'REPLACE' } : {}),
        ...(options?.contentType ? { ContentType: options?.contentType } : {}),
      });

      await this.client.send(copyCommand);

      const deleteCommand = new DeleteObjectCommand({
        Bucket: this.bucket,
        Key: tempFilename,
      });

      await this.client.send(deleteCommand);

      return { key: filename };
    } catch (ex: unknown) {
      // Destroy with the error so the uploader settles even if the source is still healthy (e.g. filename
      // detection failed first), then wait for it so it cannot recreate the temp object after the cleanup below.
      uploadStream.on('error', (): void => undefined);
      uploadStream.destroy(ex instanceof Error ? ex : new Error(String(ex)));

      await uploadPromise.catch((): undefined => undefined);

      // Best-effort cleanup of the temp object; never mask the original error.
      try {
        await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: tempFilename }));
      } catch {
        // ignore cleanup failure
      }

      throw ex;
    }
  }

  async writeBufferFile(buffer: Buffer, options?: WriteFileOptions): Promise<StorageFile> {
    const fileInfo = options?.filename || (await this.getBufferFilename(buffer));

    const filename = Array.isArray(fileInfo) ? fileInfo[0] : fileInfo;

    const upload = new Upload({
      client: this.client,
      params: {
        Key: filename,
        Bucket: this.bucket,
        Body: buffer,
        ...(Array.isArray(fileInfo) && fileInfo[1] ? { ContentType: fileInfo[1] } : {}),
        ...(options?.contentType ? { ContentType: options?.contentType } : {}),
      },
    });

    await upload.done();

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
    const command = new DeleteObjectCommand({
      Bucket: this.bucket,
      Key: key,
    });

    await this.client.send(command);
  }

  async isExists(key: string): Promise<boolean> {
    try {
      const command = new HeadObjectCommand({
        Bucket: this.bucket,
        Key: key,
      });

      await this.client.send(command);

      return true;
    } catch (ex: unknown) {
      if (ex && typeof ex === 'object' && 'name' in ex && (ex as { name: string }).name === 'NotFound') return false;

      throw ex;
    }
  }
}
