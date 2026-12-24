/**
 * @jest-environment node
 */

import { ConfigService } from '@nestjs/config';
import { createServer, Server } from 'http';
import { AddressInfo } from 'net';
import { VaultService } from '../src/service';

describe('VaultService failure handling', () => {
  const vault = { loginStatus: 200, writeStatus: 200, writes: 0 };

  let server: Server;

  const createConfig = (): ConfigService =>
    new Map<string, string>([
      ['VAULT_HOST', `http://127.0.0.1:${(server.address() as AddressInfo).port}`],
      ['VAULT_ACCOUNT', 'user'],
      ['VAULT_PASSWORD', 'password'],
      ['existing', 'from-env'],
    ]) as unknown as ConfigService;

  beforeAll(done => {
    server = createServer((request, response) => {
      const reply = (status: number, body: unknown): void => {
        response.writeHead(status, { 'Content-Type': 'application/json' });
        response.end(JSON.stringify(body));
      };

      request.resume();
      request.on('end', () => {
        if (request.url?.includes('/login/')) {
          reply(vault.loginStatus, { auth: { client_token: 'token', lease_duration: 3600 } });
        } else if (request.method === 'GET') {
          reply(200, { data: { data: { existing: 'from-vault' }, metadata: { version: 1 } } });
        } else {
          vault.writes += 1;
          reply(vault.writeStatus, { data: {} });
        }
      });
    });

    server.listen(0, '127.0.0.1', done);
  });

  afterAll(done => {
    server.close(done);
  });

  beforeEach(() => {
    Object.assign(vault, { loginStatus: 200, writeStatus: 200, writes: 0 });
  });

  it('should keep serving vault secrets after a later request fails', async () => {
    const service = new VaultService(createConfig(), 'project');

    await service.get('existing');

    // a failing sync emits ERROR through the manager's online read
    vault.writeStatus = 500;
    await expect(service.set('other', 'value', true)).rejects.toThrow();

    const manager = (service as unknown as { manager: { emitter: { emit: (e: string, x: Error) => void } } }).manager;

    manager.emitter.emit('ERROR', new Error('runtime failure'));

    await expect(service.get('existing')).resolves.toBe('from-vault');
  });

  it('should reject queued writes when the initial login fails', async () => {
    vault.loginStatus = 400;

    const service = new VaultService(createConfig(), 'project');

    await expect(service.set('key', 'value')).rejects.toThrow('fallback to env file');
  });

  it('should not replay queued writes on a later error', async () => {
    const service = new VaultService(createConfig(), 'project');

    await service.set('other', 'value', true);

    expect(vault.writes).toBe(1);

    const manager = (service as unknown as { manager: { emitter: { emit: (e: string) => void } } }).manager;

    manager.emitter.emit('READY');
    await new Promise(resolve => setTimeout(resolve, 100));

    expect(vault.writes).toBe(1);
  });
});
