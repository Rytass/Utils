/**
 * @jest-environment node
 */

import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { LocalStorage } from '../src';

describe('LocalStorage usage info with a shell-sensitive directory name', (): void => {
  const root = mkdtempSync(join(tmpdir(), 'storages-local-usage-'));

  afterAll((): void => {
    rmSync(root, { recursive: true, force: true });
  });

  it('should treat the directory literally', async (): Promise<void> => {
    const marker = `injected-${process.pid}`;
    const directory = join(root, `it's a $(touch ${marker}) dir`);
    const storage = new LocalStorage({ directory, autoMkdir: true });

    writeFileSync(join(directory, 'payload'), Buffer.alloc(2 * 1024 * 1024, 1));

    const usage = await storage.getUsageInfo();

    expect(usage.used).toBeGreaterThanOrEqual(2);
    expect(usage.total).toBeGreaterThan(0);
    expect(existsSync(join(process.cwd(), marker))).toBeFalsy();
    expect(readdirSync(directory)).toEqual(['payload']);
  });
});
