import { SecretManager } from '@rytass/secret';
import axios, { AxiosError } from 'axios';
import { EventEmitter } from 'events';
import { VaultSecretOptions } from './typings';
import {
  VaultAuthMethods,
  VaultEvents,
  VaultGetSecretResponse,
  VaultAPIFailedResponse,
  VaultTokenRetrieveResponse,
  VaultTokenRetrieveSuccessResponse,
  VaultGetSecretSuccessResponse,
  VaultSecretState,
  VaultGetType,
  VaultSetType,
  VaultDeleteType,
} from './typings';

// Vault errors carry the request that failed; strip the password and token before anyone logs them
const redactCredentials = (ex: unknown): never => {
  if (ex && typeof ex === 'object') {
    const error = ex as {
      config?: { data?: unknown; headers?: Record<string, unknown> };
      request?: unknown;
      response?: { request?: unknown };
    };

    if (error.config) {
      delete error.config.data;
      delete error.config.headers?.['X-Vault-Token'];
    }

    // the raw request object keeps a copy of the sent headers
    delete error.request;
    delete error.response?.request;
  }

  throw ex;
};

export class VaultSecret<Options extends VaultSecretOptions> extends SecretManager {
  private readonly _host: string;
  private readonly _auth: VaultAuthMethods;
  private readonly _tokenTTL: number = 2764724;
  private readonly _sessionInterval?: ReturnType<typeof setInterval>;

  private _state: VaultSecretState = VaultSecretState.INIT;

  private readonly emitter = new EventEmitter();

  private _tokenExpiredOn?: number;
  private _token?: string;
  private readonly _online: boolean = false;

  private _cacheData: Record<string, unknown> | undefined;
  private _cacheVersion: number | undefined;

  // in-flight initial login (and offline cache load), then in-flight token refresh
  private _initialization: Promise<void> | undefined;
  private _refreshing: Promise<void> | undefined;

  constructor(path: string, options: Options) {
    super(path);

    this._host = options.host;
    this._auth = options.auth;
    this._tokenTTL = options.tokenTTL || this._tokenTTL;
    this._online = options.online || this._online;

    this._initialization = this.retrieveToken()
      ?.then(async () => {
        // login was rejected, errors have already been emitted
        if (!this._token) return;

        if (!this._online) {
          [this._cacheData, this._cacheVersion] = await this.getSecretVersionOnline();
        }

        // terminated while the login or the cache load was in flight
        if (this.isTerminated()) return;

        this._state = VaultSecretState.READY;

        this.emitter.emit(VaultEvents.READY);
      })
      .catch(ex => {
        this.emitter.emit(VaultEvents.ERROR, ex);
      })
      .finally(() => {
        this._initialization = undefined;
      });

    if (typeof options.onError === 'function') {
      this.emitter.on(VaultEvents.ERROR, options.onError);
    }

    if (typeof options.onReady === 'function') {
      this.emitter.on(VaultEvents.READY, options.onReady);
    }

    if (this._online) {
      this._sessionInterval = setInterval(() => this.checkRenew(), this._tokenTTL);
    }
  }

  private checkRenew(): void {
    if (this._token) {
      this.renewToken().catch(ex => {
        this.emitter.emit(VaultEvents.ERROR, ex);
      });
    }
  }

  private isTerminated(): boolean {
    return this._state === VaultSecretState.TERMINATED;
  }

  private hasValidToken(): boolean {
    return !this.isTerminated() && !!this._token && !!this._tokenExpiredOn && this._tokenExpiredOn >= Date.now();
  }

  // Waits for the running login, or logs in again once the token has expired. Rejects instead of hanging.
  private async ensureSession(): Promise<void> {
    await this._initialization;

    if (this.isTerminated()) {
      throw new Error('Vault session terminated');
    }

    if (this.hasValidToken()) return;

    this._refreshing ??= Promise.resolve(this.retrieveToken()).finally(() => {
      this._refreshing = undefined;
    });

    await this._refreshing;

    if (!this._token || this.isTerminated()) {
      throw new Error('Vault login failed');
    }
  }

  private retrieveToken(): Promise<void> | undefined {
    if (this._auth.account) {
      return this.retrieveTokenByUserPass(this._auth.account, this._auth.password);
    }
  }

  private async retrieveTokenByUserPass(account: string, password: string): Promise<void> {
    const { data } = await axios
      .post<VaultTokenRetrieveResponse>(
        `${this._host}/v1/auth/userpass/login/${account}`,
        JSON.stringify({
          password,
        }),
        {
          headers: {
            'Content-Type': 'application/json',
          },
        },
      )
      .catch(redactCredentials);

    if (Array.isArray((data as VaultAPIFailedResponse)?.errors)) {
      (data as VaultAPIFailedResponse)?.errors.forEach(error => {
        this.emitter.emit(VaultEvents.ERROR, error);
      });

      this.terminate();

      return;
    }

    // terminate() may have been called while the request was in flight
    if (this.isTerminated()) return;

    this._token = (data as VaultTokenRetrieveSuccessResponse).auth.client_token;
    this._tokenExpiredOn = this.getExpiryTime((data as VaultTokenRetrieveSuccessResponse).auth.lease_duration);
  }

  // `lease_duration` is in seconds; expire 300 seconds early for safety
  private getExpiryTime(leaseDuration: number): number {
    return Date.now() + Math.max(leaseDuration - 300, 0) * 1000;
  }

  private async renewToken(): Promise<void | Promise<void>> {
    if (!this._token || this._tokenExpiredOn! < Date.now()) {
      return this.retrieveToken();
    }

    const response = await axios
      .post<VaultTokenRetrieveResponse>(`${this._host}/v1/auth/token/renew-self`, null, {
        headers: {
          'X-Vault-Token': this._token,
        },
      })
      .catch((): undefined => undefined);

    // Renewal is refused past the max TTL or for non-renewable tokens: log in again
    if (!response) return this.retrieveToken();

    const { data } = response;

    if (Array.isArray((data as VaultAPIFailedResponse)?.errors)) {
      (data as VaultAPIFailedResponse)?.errors.forEach(error => {
        this.emitter.emit(VaultEvents.ERROR, error);
      });

      this.terminate();

      return;
    }

    // terminate() may have been called while the request was in flight
    if (this.isTerminated()) return;

    this._token = (data as VaultTokenRetrieveSuccessResponse).auth.client_token;
    this._tokenExpiredOn = this.getExpiryTime((data as VaultTokenRetrieveSuccessResponse).auth.lease_duration);

    this.emitter.emit(VaultEvents.TOKEN_RENEWED);
  }

  private async getSecretVersionOnline(): Promise<[Record<string, unknown>, number]> {
    try {
      const { data } = await axios
        .get<VaultGetSecretResponse>(`${this._host}/v1/secret/data/${this.project}`, {
          headers: {
            'X-Vault-Token': this._token!,
          },
        })
        .catch(redactCredentials);

      if (Array.isArray((data as VaultAPIFailedResponse)?.errors)) {
        (data as VaultAPIFailedResponse)?.errors.forEach(error => {
          this.emitter.emit(VaultEvents.ERROR, error);
        });

        throw new Error((data as VaultAPIFailedResponse)?.errors.join(', '));
      }

      return [
        (data as VaultGetSecretSuccessResponse).data.data,
        (data as VaultGetSecretSuccessResponse).data.metadata.version,
      ];
    } catch (ex) {
      if (axios.isAxiosError(ex)) {
        const { response } = ex as AxiosError;

        switch (response?.status) {
          case 404:
            return [{}, 0];

          case 403:
          default:
            this.emitter.emit(VaultEvents.ERROR, ex);

            throw ex;
        }
      }

      throw ex;
    }
  }

  private getSecretValue<T>(key: string): Promise<T> | T {
    if (!this._online) {
      return this._cacheData![key] as T;
    }

    return this.getSecretVersionOnline().then(([currentVersion]) => (currentVersion[key] || undefined) as T);
  }

  private async fullReplaceSecretValue(newData: Record<string, unknown>): Promise<void> {
    await this.renewToken();

    const { data } = await axios
      .post<VaultGetSecretResponse>(
        `${this._host}/v1/secret/data/${this.project}`,
        JSON.stringify({
          data: newData,
        }),
        {
          headers: {
            'X-Vault-Token': this._token!,
          },
        },
      )
      .catch(redactCredentials);

    if (Array.isArray((data as VaultAPIFailedResponse)?.errors)) {
      (data as VaultAPIFailedResponse)?.errors.forEach(error => {
        this.emitter.emit(VaultEvents.ERROR, error);
      });

      throw new Error((data as VaultAPIFailedResponse)?.errors.join(', '));
    }
  }

  private async setSecretValueOnline<T>(key: string, value: T): Promise<void> {
    const [currentValue, currentVersion] = await this.getSecretVersionOnline();

    const { data } = await axios
      .post<VaultGetSecretResponse>(
        `${this._host}/v1/secret/data/${this.project}`,
        JSON.stringify({
          data: {
            ...currentValue,
            [key]: value,
          },
          options: {
            cas: currentVersion,
          },
        }),
        {
          headers: {
            'X-Vault-Token': this._token!,
          },
        },
      )
      .catch(redactCredentials);

    if (Array.isArray((data as VaultAPIFailedResponse)?.errors)) {
      (data as VaultAPIFailedResponse)?.errors.forEach(error => {
        this.emitter.emit(VaultEvents.ERROR, error);
      });

      throw new Error((data as VaultAPIFailedResponse)?.errors.join(', '));
    }

    if (!this._online && this._cacheData) {
      this._cacheData[key] = value;
    }
  }

  private async removeSecretKeyOnline(key: string): Promise<void> {
    const [currentValue, currentVersion] = await this.getSecretVersionOnline();

    if (!Object.prototype.hasOwnProperty.call(currentValue, key)) throw new Error('Secret key not found');

    const { data } = await axios
      .post<VaultGetSecretResponse>(
        `${this._host}/v1/secret/data/${this.project}`,
        JSON.stringify({
          data: {
            ...Object.entries(currentValue).reduce((vars, [secretKey, secret]) => {
              if (secretKey === key) return vars;

              return {
                ...vars,
                [secretKey]: secret,
              };
            }, {}),
          },
          options: {
            cas: currentVersion,
          },
        }),
        {
          headers: {
            'X-Vault-Token': this._token!,
          },
        },
      )
      .catch(redactCredentials);

    if (Array.isArray((data as VaultAPIFailedResponse)?.errors)) {
      (data as VaultAPIFailedResponse)?.errors.forEach(error => {
        this.emitter.emit(VaultEvents.ERROR, error);
      });

      throw new Error((data as VaultAPIFailedResponse)?.errors.join(', '));
    }

    if (!this._online && this._cacheData) {
      delete this._cacheData[key];
    }
  }

  public terminate(): void {
    this._state = VaultSecretState.TERMINATED;
    this._tokenExpiredOn = Date.now();

    if (this._sessionInterval) {
      clearInterval(this._sessionInterval);
    }

    this.emitter.emit(VaultEvents.TERMINATED);
  }

  get state(): VaultSecretState {
    return this._state;
  }

  get<T>(key: string): VaultGetType<Options, T> {
    if (!this._online) {
      if (this._state === VaultSecretState.INIT) {
        throw new Error('Cache data not ready');
      }

      return this.getSecretValue<T>(key) as VaultGetType<Options, T>;
    }

    if (this.hasValidToken()) {
      return this.getSecretValue<T>(key) as VaultGetType<Options, T>;
    }

    return this.ensureSession().then(() => this.getSecretValue<T>(key)) as VaultGetType<Options, T>;
  }

  set<T>(key: string, value: T, syncToOnline = false): VaultSetType<Options> {
    if (!syncToOnline) {
      if (this._state === VaultSecretState.INIT) {
        throw new Error('Cache data not ready');
      }

      this._cacheData![key] = value;

      return Promise.resolve() as VaultSetType<Options>;
    }

    if (this.hasValidToken()) {
      return this.setSecretValueOnline<T>(key, value) as VaultSetType<Options>;
    }

    return this.ensureSession().then(() => this.setSecretValueOnline<T>(key, value)) as VaultSetType<Options>;
  }

  delete(key: string, syncToOnline = false): VaultDeleteType<Options> {
    if (!syncToOnline) {
      if (this._state === VaultSecretState.INIT) {
        throw new Error('Cache data not ready');
      }

      delete this._cacheData![key];

      return Promise.resolve() as VaultSetType<Options>;
    }

    if (this.hasValidToken()) {
      return this.removeSecretKeyOnline(key) as VaultDeleteType<Options>;
    }

    return this.ensureSession().then(() => this.removeSecretKeyOnline(key)) as VaultDeleteType<Options>;
  }

  async sync(force = false): Promise<void> {
    if (this._online) {
      throw new Error('This feature only works for offline mode');
    }

    // log in again if the token expired; a terminated session keeps trying its last token as before
    if (!this.isTerminated()) await this.ensureSession();

    const [_data, version] = await this.getSecretVersionOnline();

    if (version !== this._cacheVersion && !force) {
      throw new Error('Online version is not match cached version, please use force mode instead');
    }

    await this.fullReplaceSecretValue(this._cacheData!);

    [this._cacheData, this._cacheVersion] = await this.getSecretVersionOnline();
  }
}
