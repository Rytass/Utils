/**
 * @jest-environment node
 */

// Runs the real axios against a local fake Vault, so errors carry the request exactly as in production
import { createServer, IncomingMessage, Server, ServerResponse } from 'http';
import { AddressInfo } from 'net';
import { VaultSecret, VaultSecretOptions, VaultSecretState } from '../src';

const PASSWORD = 'super-secret-password';
const TOKEN = 'hvs.super-secret-token';

interface FakeVault {
  leaseDuration: number;
  loginStatus: number;
  renewStatus: number;
  readStatus: number;
  data: Record<string, unknown>;
  requests: string[];
}

describe('VaultSecret session handling', () => {
  const vault: FakeVault = {
    leaseDuration: 3600,
    loginStatus: 200,
    renewStatus: 200,
    readStatus: 200,
    data: {},
    requests: [],
  };

  const managers: VaultSecret<VaultSecretOptions>[] = [];

  let server: Server;
  let host: string;

  const reply = (response: ServerResponse, status: number, body: unknown): void => {
    response.writeHead(status, { 'Content-Type': 'application/json' });
    response.end(JSON.stringify(body));
  };

  const handle = (request: IncomingMessage, response: ServerResponse, body: string): void => {
    const url = request.url as string;
    const auth = { client_token: TOKEN, lease_duration: vault.leaseDuration };

    vault.requests.push(`${request.method} ${url}`);

    if (url.startsWith('/v1/auth/userpass/login/')) {
      reply(response, vault.loginStatus, vault.loginStatus === 200 ? { auth } : { errors: ['invalid'] });
    } else if (url === '/v1/auth/token/renew-self') {
      reply(response, vault.renewStatus, vault.renewStatus === 200 ? { auth } : { errors: ['denied'] });
    } else if (request.method === 'GET') {
      reply(
        response,
        vault.readStatus,
        vault.readStatus === 200 ? { data: { data: vault.data, metadata: { version: 1 } } } : { errors: ['denied'] },
      );
    } else {
      vault.data = (JSON.parse(body) as { data: Record<string, unknown> }).data;
      reply(response, 200, { data: {} });
    }
  };

  const create = (
    options: Partial<VaultSecretOptions> = {},
  ): { manager: VaultSecret<VaultSecretOptions>; ready: Promise<void>; errors: unknown[] } => {
    const errors: unknown[] = [];

    let onReady: () => void = () => undefined;

    const ready = new Promise<void>(resolve => {
      onReady = resolve;
    });

    const manager = new VaultSecret('project', {
      host,
      auth: { account: 'user', password: PASSWORD },
      onReady,
      onError: (error: unknown) => errors.push(error),
      ...options,
    } as VaultSecretOptions);

    managers.push(manager);

    return { manager, ready, errors };
  };

  const wait = (ms: number): Promise<void> => new Promise(resolve => setTimeout(resolve, ms));

  // A fixed delay fails when the process stalls: timers fire before the pending responses are handled.
  // Returns on timeout as well, so the assertion that follows reports what is missing.
  const waitUntil = async (condition: () => boolean, timeout = 3000): Promise<void> => {
    const deadline = performance.now() + timeout;

    while (!condition() && performance.now() < deadline) {
      await wait(5);
    }
  };

  const logins = (): number => vault.requests.filter(request => request.includes('/login/')).length;

  beforeAll(done => {
    server = createServer((request, response) => {
      const chunks: Buffer[] = [];

      request.on('data', chunk => chunks.push(chunk as Buffer));
      request.on('end', () => handle(request, response, Buffer.concat(chunks).toString()));
    });

    server.listen(0, '127.0.0.1', () => {
      host = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
      done();
    });
  });

  afterAll(done => {
    server.close(done);
  });

  beforeEach(() => {
    Object.assign(vault, {
      leaseDuration: 3600,
      loginStatus: 200,
      renewStatus: 200,
      readStatus: 200,
      data: { existing: 'value', zero: 0 },
      requests: [],
    });
  });

  afterEach(() => {
    managers.splice(0).forEach(manager => manager.terminate());
    jest.restoreAllMocks();
  });

  it('should treat lease_duration as seconds', async () => {
    const { manager, ready } = create({ online: true });

    await ready;

    const now = Date.now();

    jest.spyOn(Date, 'now').mockReturnValue(now + 30 * 60 * 1000);

    await expect(manager.get('existing')).resolves.toBe('value');
    expect(logins()).toBe(1);
  });

  it('should log in again instead of hanging once the token has expired', async () => {
    const { manager, ready } = create();

    await ready;

    const now = Date.now();

    jest.spyOn(Date, 'now').mockReturnValue(now + 2 * 3600 * 1000);

    await Promise.all([manager.set('a', '1', true), manager.delete('existing', true)]);

    expect(logins()).toBe(2);
  });

  it('should reject pending reads when login is refused, without reporting ready', async () => {
    vault.loginStatus = 400;

    const onReady = jest.fn();
    const { manager } = create({ online: true, onReady });

    await expect(manager.get('existing')).rejects.toThrow('400');
    expect(onReady).not.toHaveBeenCalled();
    expect(manager.state).toBe(VaultSecretState.INIT);
  });

  it('should not expose the password or token through emitted or thrown errors', async () => {
    vault.loginStatus = 400;

    const refused = create({ online: true });

    await expect(refused.manager.get('existing')).rejects.toThrow();

    vault.loginStatus = 200;
    vault.readStatus = 403;

    const forbidden = create({ online: true });

    await forbidden.ready;

    const thrown = await Promise.resolve(forbidden.manager.get('existing')).catch((error: unknown) => error);

    const exposed = [...refused.errors, ...forbidden.errors, thrown].map(error => {
      const axiosError = error as { config?: unknown; request?: unknown; response?: { config?: unknown } };

      return JSON.stringify([axiosError.config, axiosError.response?.config]) + String(axiosError.request);
    });

    expect(forbidden.errors.length).toBeGreaterThan(0);
    expect(exposed.join()).not.toContain(PASSWORD);
    expect(exposed.join()).not.toContain(TOKEN);
    expect((thrown as { request?: unknown }).request).toBeUndefined();
    expect((thrown as { response: { status: number; request?: unknown } }).response.status).toBe(403);
    expect((thrown as { response: { request?: unknown } }).response.request).toBeUndefined();
  });

  it('should log in again when renewal is refused', async () => {
    vault.renewStatus = 403;

    const { ready, errors } = create({ online: true, tokenTTL: 20 });

    await ready;
    await waitUntil(() => logins() > 1);

    expect(logins()).toBeGreaterThan(1);
    expect(errors).toEqual([]);
  });

  it('should report a failed renewal instead of leaving an unhandled rejection', async () => {
    const { ready, errors, manager } = create({ online: true, tokenTTL: 20 });

    await ready;

    vault.renewStatus = 503;
    vault.loginStatus = 503;

    await waitUntil(() => errors.length > 0);

    expect(errors.length).toBeGreaterThan(0);
    expect(manager.state).toBe(VaultSecretState.READY);
  });

  it('should delete a key holding a falsy value', async () => {
    const { manager, ready } = create({ online: true });

    await ready;
    await manager.delete('zero', true);

    expect(vault.data).toEqual({ existing: 'value' });
  });

  it('should reject online operations after terminate', async () => {
    const { manager, ready } = create({ online: true });

    await ready;

    const now = Date.now();

    manager.terminate();
    jest.spyOn(Date, 'now').mockReturnValue(now + 1000);

    await expect(manager.get('existing')).rejects.toThrow('terminated');
  });

  it('should stay terminated when terminate is called during the initial login', async () => {
    const onReady = jest.fn();
    const { manager } = create({ online: true, onReady });

    manager.terminate();

    await expect(manager.get('existing')).rejects.toThrow('terminated');
    await wait(50);

    expect(onReady).not.toHaveBeenCalled();
    expect(manager.state).toBe(VaultSecretState.TERMINATED);
  });

  it('should stay terminated when terminate is called while logging in again', async () => {
    const { manager, ready } = create({ online: true });

    await ready;

    const now = Date.now();

    jest.spyOn(Date, 'now').mockReturnValue(now + 2 * 3600 * 1000);

    const pending = manager.get('existing') as Promise<unknown>;
    const outcome = expect(pending).rejects.toThrow('Vault login failed');

    await wait(0);
    manager.terminate();
    await outcome;

    await expect(manager.get('existing')).rejects.toThrow('terminated');
  });

  it('should log in again before syncing with an expired token', async () => {
    const { manager, ready } = create();

    await ready;

    const now = Date.now();

    jest.spyOn(Date, 'now').mockReturnValue(now + 2 * 3600 * 1000);

    await manager.sync();

    expect(vault.requests.slice(0, 3)).toEqual([
      expect.stringContaining('/login/'),
      'GET /v1/secret/data/project',
      expect.stringContaining('/login/'),
    ]);
  });
});
