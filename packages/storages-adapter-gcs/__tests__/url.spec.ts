import { ErrorCode, StorageInterface } from '@rytass/storages';
import { StorageGCSService } from '../src';

const mockGetSignedUrl = jest.fn(async (_config: Record<string, unknown>): Promise<string[]> => ['signed-url']);

jest.mock('@google-cloud/storage', () => ({
  Storage: class {
    bucket(): object {
      return {
        file: (): object => ({
          getSignedUrl: mockGetSignedUrl,
          exists: async (): Promise<boolean[]> => [true],
        }),
      };
    }
  },
}));

const NOW = 1_700_000_000_000;
const DAY = 24 * 60 * 60 * 1000;

describe('GCS url', () => {
  const service = new StorageGCSService({ bucket: 'bucket', projectId: 'project' });

  beforeEach(() => {
    jest.spyOn(Date, 'now').mockReturnValue(NOW);
    mockGetSignedUrl.mockClear();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('should be callable through StorageInterface only', async () => {
    const storage: StorageInterface = new StorageGCSService({ bucket: 'bucket', projectId: 'project' });

    await expect(storage.url('key', { expiresIn: 60 })).resolves.toBe('signed-url');
    await expect(storage.isExists('key')).resolves.toBe(true);
    expect(mockGetSignedUrl).toHaveBeenCalledWith({ action: 'read', expires: NOW + 60_000 });
  });

  it('should keep the existing call styles', async () => {
    await service.url('key');
    await service.url('key', 1000);
    await service.url('key', undefined, { responseDisposition: 'inline' });

    expect(mockGetSignedUrl.mock.calls).toEqual([
      [{ action: 'read', expires: NOW + DAY }],
      [{ action: 'read', expires: 1000 }],
      [{ action: 'read', expires: NOW + DAY, responseDisposition: 'inline' }],
    ]);
  });

  it('should accept download options together with expiresIn', async () => {
    await service.url('key', { expiresIn: 60, responseDisposition: 'inline' });
    await service.url('key', undefined, { expiresIn: 120 });

    expect(mockGetSignedUrl.mock.calls).toEqual([
      [{ action: 'read', expires: NOW + 60_000, responseDisposition: 'inline' }],
      [{ action: 'read', expires: NOW + 120_000 }],
    ]);
  });

  it('should prefer an absolute number over expiresIn', async () => {
    await service.url('key', 1000, { expiresIn: 60 });

    expect(mockGetSignedUrl).toHaveBeenCalledWith({ action: 'read', expires: 1000 });
  });

  it.each([0, -1, Number.NaN, Number.POSITIVE_INFINITY])('should reject expiresIn %s', async expiresIn => {
    await expect(service.url('key', { expiresIn })).rejects.toMatchObject({ code: ErrorCode.INVALID_EXPIRES_IN });
    expect(mockGetSignedUrl).not.toHaveBeenCalled();
  });
});
