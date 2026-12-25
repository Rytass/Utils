/**
 * @jest-environment node
 */

import { Readable } from 'stream';
import { Storage } from '../src';

jest.mock('file-type', () => ({
  fileTypeFromBuffer: (): Promise<{ ext: string; mime: string }> =>
    Promise.resolve({ ext: 'lz', mime: 'application/lzip' }),
  fileTypeFromStream: (): Promise<{ ext: string; mime: string }> =>
    Promise.resolve({ ext: 'lz', mime: 'application/lzip' }),
}));

describe('Storage MIME types renamed by file-type 22', () => {
  it('should keep reporting the previous MIME type from every detection path', async () => {
    const storage = new Storage();
    const content = Buffer.alloc(32);
    const legacy = 'application/x-lzip';

    expect((await storage.getExtension(content))?.mime).toBe(legacy);
    expect((await storage.getExtension(Readable.from([content])))?.mime).toBe(legacy);
    expect((await storage.getBufferFilename(content))[1]).toBe(legacy);
    expect((await storage.getStreamFilename(Readable.from([content])))[1]).toBe(legacy);
  });
});
