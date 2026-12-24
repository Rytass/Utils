/**
 * @jest-environment node
 */

import { createHash } from 'crypto';
import { Readable } from 'stream';
import { fileTypeFromBuffer } from 'file-type';
import { Storage } from '../src';

jest.mock('file-type', () => {
  const actual = jest.requireActual('file-type');

  return { ...actual, fileTypeFromBuffer: jest.fn(actual.fileTypeFromBuffer) };
});

describe('Storage stream type detection cost', () => {
  it('should not rescan the whole prefix on every chunk of an unrecognized stream', async () => {
    const chunks = Array.from({ length: 1000 }, () => Buffer.alloc(1024, 'a'));
    const content = Buffer.concat(chunks);
    const detect = jest.mocked(fileTypeFromBuffer);

    detect.mockClear();

    const [filename] = await new Storage().getStreamFilename(Readable.from(chunks));

    const scanned = detect.mock.calls.map(([buffer]) => buffer.byteLength);

    expect(filename).toBe(createHash('sha256').update(content).digest('hex'));
    expect(scanned.length).toBeLessThan(80);
    expect(scanned.reduce((sum, length) => sum + length, 0)).toBeLessThan(content.length * 6);
    // the final detection still sees everything, like the buffer path does
    expect(scanned[scanned.length - 1]).toBe(content.length);
  });
});
