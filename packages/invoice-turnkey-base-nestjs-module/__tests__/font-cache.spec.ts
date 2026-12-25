/**
 * @jest-environment node
 */

import { mkdtemp, rm, writeFile } from 'fs/promises';
import { tmpdir } from 'os';
import path from 'path';
import { loadFont } from '../src/print/render/metrics';

const openSync = jest.fn(() => ({ unitsPerEm: 1000, ascent: 800, descent: -200, postscriptName: 'Fake' }));

jest.mock('fontkit', () => ({ __esModule: true, openSync }));

describe('loadFont', () => {
  it('parses a font once until the file changes', async () => {
    const directory = await mkdtemp(path.join(tmpdir(), 'turnkey-font-'));
    const file = path.join(directory, 'font.ttf');

    await writeFile(file, 'a');

    const [first, second] = await Promise.all([loadFont(file), loadFont(file)]);

    expect(second).toBe(first);
    expect(openSync).toHaveBeenCalledTimes(1);

    await writeFile(file, 'changed');
    await loadFont(file);
    expect(openSync).toHaveBeenCalledTimes(2);

    await rm(directory, { recursive: true, force: true });
  });
});
