import { StorageOptions, StorageUrlOptions } from '@rytass/storages';

export interface StorageR2Options extends StorageOptions {
  accessKey: string;
  secretKey: string;
  bucket: string;
  account: string;
  customDomain?: string;
  [key: string]: unknown;
}

export interface PresignedURLOptions extends StorageUrlOptions {
  /** @deprecated Use `expiresIn`, which takes precedence. Also in seconds. */
  expires?: number;
}
