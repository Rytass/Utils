/**
 * @jest-environment node
 */

import { Readable, Writable } from 'stream';
import { pipeline } from 'stream/promises';
import { ImageTranscoder } from '../src';

describe('ImageTranscoder source stream failure', () => {
  it('should fail the output stream instead of leaving it pending', async () => {
    const source = new Readable({ read(): void {} });
    const output = await new ImageTranscoder({ targetFormat: 'webp' }).convert<Readable>(source);
    const sink = new Writable({ write: (_chunk, _encoding, done): void => done() });
    const consumed = pipeline(output, sink);

    setImmediate(() => source.destroy(new Error('source failed')));

    await expect(consumed).rejects.toThrow('source failed');
  });
});
