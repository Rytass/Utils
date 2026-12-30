import type { StorageOptions } from '@rytass/storages';

export interface StorageLocalOptions extends StorageOptions {
  directory: string;
  autoMkdir?: boolean;
  /**
   * Builds the link returned by `url()`. The package neither signs URLs nor serves files: the host application
   * has to serve them and enforce `expiresAt`, which is only given when the caller passed `expiresIn`.
   */
  urlBuilder?: (key: string, options: { expiresAt?: Date }) => string | Promise<string>;
}

// @dev: for *NIX systems
export enum StorageLocalHelperCommands {
  USED = "du -sm __DIR__ | awk '{ print $1 }'",
  FREE = "df -m __DIR__ | awk '$3 ~ /[0-9]+/ { print $4 }'",
  TOTAL = "df -m __DIR__ | awk '$3 ~ /[0-9]+/ { print $2 }'",
}

// @dev: in 1M blocks
export interface StorageLocalUsageInfo {
  used: number;
  free: number;
  total: number;
}
