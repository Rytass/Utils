import { ErrorCode, StorageInterface } from '@rytass/storages';
import { mkdtempSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { LocalStorage } from '../src';

const NOW = 1_700_000_000_000;

describe('LocalStorage url', () => {
  const directory = mkdtempSync(join(tmpdir(), 'storages-local-url-'));
  const urlBuilder = jest.fn((key: string, _options: { expiresAt?: Date }): string => `https://host/${key}`);

  beforeAll(() => {
    writeFileSync(join(directory, 'saved'), 'content');
  });

  afterAll(() => {
    rmSync(directory, { recursive: true, force: true });
  });

  beforeEach(() => {
    jest.spyOn(Date, 'now').mockReturnValue(NOW);
    urlBuilder.mockClear();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('should be callable through StorageInterface only', async () => {
    const storage: StorageInterface = new LocalStorage({ directory, urlBuilder });

    await expect(storage.url('saved')).resolves.toBe('https://host/saved');
    await expect(storage.url('saved', { expiresIn: 60 })).resolves.toBe('https://host/saved');
    await expect(storage.isExists('saved')).resolves.toBe(true);
    expect(urlBuilder.mock.calls).toEqual([
      ['saved', {}],
      ['saved', { expiresAt: new Date(NOW + 60_000) }],
    ]);
  });

  it('should reject without a urlBuilder', async () => {
    await expect(new LocalStorage({ directory }).url('saved')).rejects.toMatchObject({
      code: ErrorCode.URL_NOT_SUPPORTED,
      message: expect.stringContaining('urlBuilder'),
    });
  });

  it.each(['../secret', '/etc/passwd', 'a/../../secret'])('should reject the traversal key %s', async key => {
    await expect(new LocalStorage({ directory, urlBuilder }).url(key)).rejects.toMatchObject({
      code: ErrorCode.FILE_NOT_FOUND,
    });

    expect(urlBuilder).not.toHaveBeenCalled();
  });

  it.each([0, -1, Number.NaN, Number.POSITIVE_INFINITY])('should reject expiresIn %s', async expiresIn => {
    await expect(new LocalStorage({ directory, urlBuilder }).url('saved', { expiresIn })).rejects.toMatchObject({
      code: ErrorCode.INVALID_EXPIRES_IN,
    });

    expect(urlBuilder).not.toHaveBeenCalled();
  });
});
