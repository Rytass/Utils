import { ErrorCode, StorageInterface } from '@rytass/storages';
import { StorageAzureBlobService } from '../src';

const mockGenerateSas = jest.fn((_values: { expiresOn: Date }): { toString: () => string } => ({
  toString: (): string => 'sig=1',
}));

jest.mock('@azure/storage-blob', () => ({
  BlobSASPermissions: class {
    read = false;
  },
  BlobServiceClient: {
    fromConnectionString: (): object => ({
      getContainerClient: (): object => ({
        containerName: 'container',
        getBlobClient: (): object => ({ url: 'https://blob/key', credential: {} }),
        getBlockBlobClient: (): object => ({ exists: async (): Promise<boolean> => true }),
      }),
    }),
  },
  generateBlobSASQueryParameters: (values: { expiresOn: Date }): object => mockGenerateSas(values),
}));

const NOW = 1_700_000_000_000;
const DAY = 24 * 60 * 60 * 1000;
const expiries = (): number[] => mockGenerateSas.mock.calls.map(([values]): number => values.expiresOn.getTime());

describe('Azure Blob url', () => {
  const service = new StorageAzureBlobService({ connectionString: 'connection', container: 'container' });

  beforeEach(() => {
    jest.spyOn(Date, 'now').mockReturnValue(NOW);
    mockGenerateSas.mockClear();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('should be callable through StorageInterface only', async () => {
    const storage: StorageInterface = new StorageAzureBlobService({
      connectionString: 'connection',
      container: 'container',
    });

    await expect(storage.url('key', { expiresIn: 60 })).resolves.toBe('https://blob/key?sig=1');
    await expect(storage.isExists('key')).resolves.toBe(true);
    expect(expiries()).toEqual([NOW + 60_000]);
  });

  it('should keep the existing call styles', async () => {
    await service.url('key');
    await service.url('key', 1000);
    await service.url('key', {});

    expect(expiries()).toEqual([NOW + DAY, 1000, NOW + DAY]);
  });

  it.each([0, -1, Number.NaN, Number.POSITIVE_INFINITY])('should reject expiresIn %s', async expiresIn => {
    await expect(service.url('key', { expiresIn })).rejects.toMatchObject({ code: ErrorCode.INVALID_EXPIRES_IN });
    expect(mockGenerateSas).not.toHaveBeenCalled();
  });
});
