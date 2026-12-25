import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { VaultSecret, VaultSecretOptions, VaultSecretState } from '@rytass/secret-adapter-vault';
import { VAULT_PATH_TOKEN } from './constants';

@Injectable()
export class VaultService {
  private readonly manager?: VaultSecret<VaultSecretOptions>;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private readonly onReadyCallbacks: ((dataSource?: { get: (key: string) => Promise<any> }) => void)[] = [];

  private fallbackToEnvFile = false;

  constructor(
    private readonly config: ConfigService,
    @Inject(VAULT_PATH_TOKEN) path: string,
  ) {
    const host = config.get<string>('VAULT_HOST') as string;
    const user = config.get<string>('VAULT_ACCOUNT') as string;
    const pass = config.get<string>('VAULT_PASSWORD') as string;

    if (!host) {
      this.fallbackToEnvFile = true;

      return;
    }

    this.manager = new VaultSecret(path, {
      host,
      auth: {
        account: user,
        password: pass,
      },
      onError: (_err): void => {
        // Only a failed start falls back to env; once ready, a failed request keeps the loaded secrets
        if (this.manager?.state === VaultSecretState.READY) return;

        this.fallbackToEnvFile = true;

        // drain, so a later error cannot replay already executed operations
        this.onReadyCallbacks.splice(0).forEach(done => done(config));
      },
      onReady: (): void => {
        this.onReadyCallbacks.splice(0).forEach(done => done());
      },
    });
  }

  public async get<T = string>(key: string): Promise<T> {
    if (this.fallbackToEnvFile) {
      return Promise.resolve((this.config.get<T>(key) || '') as T);
    }

    if (this.manager!.state === VaultSecretState.READY) {
      return this.manager!.get(key);
    }

    return new Promise<T>(resolve => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      this.onReadyCallbacks.push((dataSource: { get: (key: string) => Promise<any> } = this.manager!) => {
        resolve(dataSource.get(key));
      });
    });
  }

  public async set<T = string>(key: string, value: T, syncToOnline = false): Promise<void> {
    if (this.fallbackToEnvFile) {
      throw new Error('Cannot set value when fallback to env file is enabled.');
    }

    if (this.manager!.state === VaultSecretState.READY) {
      return this.manager!.set(key, value, syncToOnline);
    }

    return new Promise((resolve, reject) => {
      this.onReadyCallbacks.push(() => {
        if (this.fallbackToEnvFile) {
          reject(new Error('Cannot set value when fallback to env file is enabled.'));

          return;
        }

        resolve(this.manager!.set(key, value, syncToOnline));
      });
    });
  }

  public async delete(key: string, syncToOnline = false): Promise<void> {
    if (this.fallbackToEnvFile) {
      throw new Error('Cannot delete value when fallback to env file is enabled.');
    }

    if (this.manager!.state === VaultSecretState.READY) {
      return this.manager!.delete(key, syncToOnline);
    }

    return new Promise((resolve, reject) => {
      this.onReadyCallbacks.push(() => {
        if (this.fallbackToEnvFile) {
          reject(new Error('Cannot delete value when fallback to env file is enabled.'));

          return;
        }

        resolve(this.manager!.delete(key, syncToOnline));
      });
    });
  }
}
