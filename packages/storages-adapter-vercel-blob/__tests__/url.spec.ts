import { ErrorCode, StorageInterface } from '@rytass/storages';
import { StorageVercelBlobService } from '../src';

const mockIssueSignedToken = jest.fn(async (options: { validUntil: number }): Promise<{ validUntil: number }> => ({
  validUntil: options.validUntil,
}));

const mockPresignUrl = jest.fn(async (): Promise<{ presignedUrl: string }> => ({
  presignedUrl: `signed-${mockPresignUrl.mock.calls.length}`,
}));

jest.mock('@vercel/blob', () => ({
  issueSignedToken: (options: { validUntil: number }): Promise<object> => mockIssueSignedToken(options),
  presignUrl: (): Promise<object> => mockPresignUrl(),
  del: jest.fn(async (): Promise<void> => undefined),
  head: jest.fn(async (): Promise<object> => ({})),
  list: jest.fn(async (): Promise<object> => ({ blobs: [{ pathname: 'uploads/key', url: 'public-url' }] })),
  put: jest.fn(),
}));

const NOW = 1_700_000_000_000;
const lifetimes = (): number[] =>
  mockIssueSignedToken.mock.calls.map(([options]): number => (options.validUntil - NOW) / 1000);

const createService = (): StorageVercelBlobService =>
  new StorageVercelBlobService({ token: 'token', access: 'private' });

describe('Vercel Blob url', () => {
  beforeEach(() => {
    jest.spyOn(Date, 'now').mockReturnValue(NOW);
    mockIssueSignedToken.mockClear();
    mockPresignUrl.mockClear();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('should be callable through StorageInterface only', async () => {
    const storage: StorageInterface = createService();

    await expect(storage.url('key', { expiresIn: 60 })).resolves.toBe('signed-1');
    await expect(storage.isExists('key')).resolves.toBe(true);
    expect(lifetimes()).toEqual([60]);
  });

  it('should cache each lifetime separately', async () => {
    const service = createService();

    const long = await service.url('key');
    const short = await service.url('key', { expiresIn: 60 });

    expect(short).not.toBe(long);
    await expect(service.url('key')).resolves.toBe(long);
    await expect(service.url('key', { expiresIn: 60 })).resolves.toBe(short);
    expect(lifetimes()).toEqual([3600, 60]);
  });

  it('should drop every lifetime of a removed key only', async () => {
    const service = createService();
    const lookalike = 'key",60';

    await service.url('key');
    await service.url('key', { expiresIn: 60 });
    const kept = await service.url(lookalike, { expiresIn: 60 });

    await service.remove('key');
    await service.url('key');
    await service.url('key', { expiresIn: 60 });

    await expect(service.url(lookalike, { expiresIn: 60 })).resolves.toBe(kept);
    expect(lifetimes()).toEqual([3600, 60, 60, 3600, 60]);
  });

  it('should evict the oldest signed URL beyond 10000 entries', async () => {
    const service = createService();

    for (let index = 0; index <= 10000; index += 1) {
      await service.url('key', { expiresIn: index + 1 });
    }

    mockIssueSignedToken.mockClear();
    await service.url('key', { expiresIn: 10001 });
    await service.url('key', { expiresIn: 1 });

    expect(lifetimes()).toEqual([1]);
  });

  it('should ignore expiresIn for public blobs', async () => {
    const service = new StorageVercelBlobService({ token: 'token' });

    await expect(service.url('key', { expiresIn: 60 })).resolves.toBe('public-url');
    expect(mockIssueSignedToken).not.toHaveBeenCalled();
  });

  it.each([0, -1, Number.NaN, Number.POSITIVE_INFINITY])('should reject expiresIn %s', async expiresIn => {
    await expect(createService().url('key', { expiresIn })).rejects.toMatchObject({
      code: ErrorCode.INVALID_EXPIRES_IN,
    });

    expect(mockIssueSignedToken).not.toHaveBeenCalled();
  });
});
