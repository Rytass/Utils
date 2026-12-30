import { ConvertableFile, FileConverter } from '@rytass/file-converter';

export type InputFile = ConvertableFile;

export interface ReadBufferFileOptions {
  format: 'buffer';
}

export interface ReadStreamFileOptions {
  format: 'stream';
}

export type FilenameHashAlgorithm = 'sha1' | 'sha256';

export interface StorageOptions<O extends Record<string, unknown> = Record<string, unknown>> {
  converters?: FileConverter<O>[];
  hashAlgorithm?: FilenameHashAlgorithm;
}

export type FileKey = string;

export interface StorageFile {
  readonly key: FileKey;
}

export interface StorageUrlOptions {
  /**
   * Lifetime of the URL in whole seconds, counted from now. Each adapter applies its own default when omitted;
   * adapters that return permanent URLs ignore it.
   */
  expiresIn?: number;
}

export interface WriteFileOptions {
  filename?: string;
  contentType?: string;
}
