import { ErrorCode, StorageInterface } from '@rytass/storages';
import { StorageR2Service } from '../src';

const mockGetSignedUrl = jest.fn(
  async (_client: unknown, _command: unknown, _options?: { expiresIn?: number }): Promise<string> => 'signed-url',
);

jest.mock('@aws-sdk/s3-request-presigner', () => ({
  getSignedUrl: (...args: Parameters<typeof mockGetSignedUrl>): Promise<string> => mockGetSignedUrl(...args),
}));

jest.mock('@aws-sdk/client-s3', () => ({
  S3Client: class {
    async send(): Promise<object> {
      return {};
    }
  },
  GetObjectCommand: class {},
  HeadObjectCommand: class {},
}));

const options = { accessKey: 'a', secretKey: 's', bucket: 'b', account: 'acc' };
const signOptions = (): ({ expiresIn?: number } | undefined)[] =>
  mockGetSignedUrl.mock.calls.map(([, , signOption]): { expiresIn?: number } | undefined => signOption);

describe('R2 url', () => {
  const service = new StorageR2Service(options);

  beforeEach(() => {
    mockGetSignedUrl.mockClear();
  });

  it('should be callable through StorageInterface only', async () => {
    const storage: StorageInterface = new StorageR2Service(options);

    await expect(storage.url('key', { expiresIn: 60 })).resolves.toBe('signed-url');
    await expect(storage.isExists('key')).resolves.toBe(true);
    expect(signOptions()).toEqual([{ expiresIn: 60 }]);
  });

  it('should keep the existing call styles', async () => {
    await service.url('key');
    await service.url('key', { expires: 3600 });

    expect(signOptions()).toEqual([{}, { expiresIn: 3600 }]);
  });

  it('should prefer expiresIn over the deprecated expires', async () => {
    await service.url('key', { expires: 3600, expiresIn: 60 });

    expect(signOptions()).toEqual([{ expiresIn: 60 }]);
  });

  it.each([0, -1, Number.NaN, Number.POSITIVE_INFINITY])('should reject expiresIn %s', async expiresIn => {
    await expect(service.url('key', { expiresIn })).rejects.toMatchObject({ code: ErrorCode.INVALID_EXPIRES_IN });
    expect(mockGetSignedUrl).not.toHaveBeenCalled();
  });
});
