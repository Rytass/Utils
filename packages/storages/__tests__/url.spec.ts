import { ErrorCode, Storage, StorageError, StorageInterface, StorageUrlOptions } from '../src';

class ValidatingStorage extends Storage {
  async url(key: string, options?: StorageUrlOptions): Promise<string> {
    this.assertValidExpiresIn(options?.expiresIn);

    return `${key}:${options?.expiresIn ?? 'default'}`;
  }

  async isExists(key: string): Promise<boolean> {
    return key === 'saved';
  }
}

describe('Storage url contract', () => {
  it('should be callable through StorageInterface only', async () => {
    const storage: StorageInterface = new ValidatingStorage();

    await expect(storage.url('saved')).resolves.toBe('saved:default');
    await expect(storage.url('saved', { expiresIn: 30 })).resolves.toBe('saved:30');
    await expect(storage.isExists('saved')).resolves.toBe(true);
  });

  it('should not implement url on the base class', () => {
    expect((): Promise<string> => new Storage().url('saved')).toThrow('Method not implemented.');
  });

  it.each([0, 1.5, -1, Number.NaN, Number.POSITIVE_INFINITY])('should reject expiresIn %s', async expiresIn => {
    const result = new ValidatingStorage().url('saved', { expiresIn });

    await expect(result).rejects.toBeInstanceOf(StorageError);
    await expect(result).rejects.toMatchObject({ code: ErrorCode.INVALID_EXPIRES_IN });
  });
});
