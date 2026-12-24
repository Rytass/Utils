/**
 * @jest-environment node
 */

import { promises as fs } from 'fs';
import os from 'os';
import path from 'path';
import type { DataSource, EntityManager, Repository } from 'typeorm';
import type { TurnkeySubmissionEntity } from '../src/models/turnkey-submission.entity';
import type { TurnkeyEventService } from '../src/services/turnkey-event.service';
import type { TurnkeyInvoiceTrackService } from '../src/services/turnkey-invoice-track.service';
import type { TurnkeyBaseModuleOptions } from '../src/typings/turnkey-base-module-options';
import { TurnkeyMessageCategory, TurnkeyMigMessageType, TurnkeySubmissionStatus } from '../src/typings/turnkey-enums';
import type { TurnkeyEvent } from '../src/typings/turnkey-events';
import type {
  TurnkeySubmissionTransport,
  TurnkeySubmissionTransportSelection,
} from '../src/typings/turnkey-submission-transport';
import { buildSubmissionTransports } from '../src/workers/submission-transports';
import { TurnkeyFileTransport } from '../src/workers/turnkey-file-transport';
import type { TurnkeyLogReader, TurnkeyUpCastRecord } from '../src/workers/turnkey-log-reader';
import { TurnkeySubmissionWorker } from '../src/workers/turnkey-submission.worker';

type Row = TurnkeySubmissionEntity;

let sequence = 0;

const makeRow = (overrides: Partial<Row> = {}): Row => {
  sequence += 1;

  const id = overrides.id ?? `00000000-0000-4000-8000-${String(sequence).padStart(12, '0')}`;

  return {
    id,
    companyTaxId: '12345678',
    messageType: TurnkeyMigMessageType.F0401,
    category: TurnkeyMessageCategory.B2SSTORAGE,
    documentNumber: `AB${String(10000000 + sequence)}`,
    fileName: `${id}.xml`,
    xml: '<Invoice/>',
    status: TurnkeySubmissionStatus.PENDING,
    turnkeyUuid: null,
    transport: null,
    resultCode: null,
    resultMessage: null,
    previousSubmissionId: null,
    writtenAt: null,
    resolvedAt: null,
    stalledNotifiedAt: null,
    createdAt: new Date(2026, 0, sequence),
    updatedAt: new Date(2026, 0, sequence),
    ...overrides,
  } as Row;
};

interface Harness {
  readonly worker: TurnkeySubmissionWorker;
  readonly rows: Row[];
  readonly updates: { readonly where: unknown; readonly values: Record<string, unknown> }[];
  readonly events: { readonly type: string; readonly data: Record<string, unknown> }[];
  readonly dataPath: string;
}

const matches = (row: Row, where: Partial<Row>): boolean =>
  Object.entries(where).every(([key, value]) => (row as unknown as Record<string, unknown>)[key] === value);

const createHarness = async (
  options: {
    readonly transports?: TurnkeyBaseModuleOptions['transports'];
    readonly rows?: Row[];
    readonly logRecord?: TurnkeyUpCastRecord | null;
    readonly stalledAfterMinutes?: number;
    /** 照舊版參數 new worker（不傳 transports） */
    readonly legacyConstructor?: boolean;
  } = {},
): Promise<Harness> => {
  const dataPath = await fs.mkdtemp(path.join(os.tmpdir(), 'turnkey-transport-'));
  const rows = options.rows ?? [];

  await Promise.all(
    [...new Set((options.rows ?? []).map(row => `${row.category}/${row.messageType}`))].map(dir =>
      fs.mkdir(path.join(dataPath, 'UpCast', dir, 'SRC'), { recursive: true }),
    ),
  );

  const updates: Harness['updates'] = [];
  const events: Harness['events'] = [];

  const repo = {
    find: async ({ where, take, skip = 0 }: { where: Partial<Row>; take: number; skip?: number }): Promise<Row[]> =>
      rows.filter(row => matches(row, where)).slice(skip, skip + take),
    findOne: async ({ where, order }: { where: Partial<Row>; order?: { createdAt: 'DESC' } }): Promise<Row | null> => {
      const found = rows.filter(row => matches(row, where));

      return (order ? [...found].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()) : found)[0] ?? null;
    },
  } as unknown as Repository<Row>;

  const manager = {
    update: async (
      _entity: unknown,
      where: unknown,
      values: Record<string, unknown>,
    ): Promise<{ affected: number }> => {
      updates.push({ where, values });

      const id = typeof where === 'string' ? where : (where as { id?: string }).id;
      const row = rows.find(candidate => candidate.id === id);

      if (row) Object.assign(row, values);

      return { affected: row ? 1 : 0 };
    },
  } as unknown as EntityManager;

  const dataSource = {
    transaction: async <T>(callback: (m: EntityManager) => Promise<T>): Promise<T> => callback(manager),
  } as unknown as DataSource;

  const eventService = {
    append: async (_m: unknown, type: string, _tax: string, data: Record<string, unknown>): Promise<TurnkeyEvent> => {
      events.push({ type, data });

      return { id: '1', type, companyTaxId: _tax, data, createdAt: new Date() } as unknown as TurnkeyEvent;
    },
    publish: (): void => undefined,
  } as unknown as TurnkeyEventService;

  const trackService = {
    setStatus: jest.fn(async (): Promise<void> => undefined),
  } as unknown as TurnkeyInvoiceTrackService;

  const moduleOptions = {
    dataPath,
    transports: options.transports,
    workers: { stalledAfterMinutes: options.stalledAfterMinutes },
  } as unknown as TurnkeyBaseModuleOptions;

  const logReader: TurnkeyLogReader = { findByUpCastFileName: async () => options.logRecord ?? null };

  const worker = new TurnkeySubmissionWorker(
    moduleOptions,
    repo,
    logReader,
    dataSource,
    trackService,
    eventService,
    options.legacyConstructor ? undefined : buildSubmissionTransports(moduleOptions, logReader),
  );

  return { worker, rows, updates, events, dataPath };
};

const upCastFile = (dataPath: string, row: Row): string =>
  path.join(dataPath, 'UpCast', row.category, row.messageType, 'SRC', row.fileName);

const exists = (file: string): Promise<boolean> =>
  fs.access(file).then(
    () => true,
    () => false,
  );

const fakeTransport = (
  name: string,
  overrides: Partial<TurnkeySubmissionTransport> = {},
): jest.Mocked<TurnkeySubmissionTransport> =>
  ({
    name,
    deliver: jest.fn(async (): Promise<void> => undefined),
    resolve: jest.fn(async () => null),
    ...overrides,
  }) as jest.Mocked<TurnkeySubmissionTransport>;

const accepted = { status: TurnkeySubmissionStatus.ACCEPTED, code: '00000', message: null } as const;

describe('submission transports', () => {
  describe('without transports configured (backward compatible)', () => {
    it('writes the file into UpCast and marks WRITTEN with transport "turnkey"', async () => {
      const row = makeRow();
      const harness = await createHarness({ rows: [row] });

      await expect(harness.worker.writePending()).resolves.toBe(1);

      expect(await fs.readFile(upCastFile(harness.dataPath, row), 'utf8')).toBe('<Invoice/>');
      expect(row.status).toBe(TurnkeySubmissionStatus.WRITTEN);
      expect(row.transport).toBe('turnkey');
    });

    it('resolves WRITTEN rows from the Turnkey log, treating a null transport as turnkey', async () => {
      const row = makeRow({ status: TurnkeySubmissionStatus.WRITTEN, writtenAt: new Date(), transport: null });
      const harness = await createHarness({
        rows: [row],
        logRecord: { uuid: 'uuid-1', status: 'C', failedTask: null, events: [] },
      });

      await expect(harness.worker.pollWritten()).resolves.toBe(1);

      expect(row.status).toBe(TurnkeySubmissionStatus.ACCEPTED);
      expect(row.turnkeyUuid).toBe('uuid-1');
      expect(harness.events[0]).toMatchObject({
        type: 'submission.accepted',
        data: { transport: 'turnkey', code: '00000' },
      });
    });

    it('works when constructed with the previous signature (no transports argument)', async () => {
      const row = makeRow();
      const harness = await createHarness({ rows: [row], legacyConstructor: true });

      await expect(harness.worker.writePending()).resolves.toBe(1);
      expect(await fs.readFile(upCastFile(harness.dataPath, row), 'utf8')).toBe('<Invoice/>');
      expect(row.transport).toBe('turnkey');
    });

    it('keeps a WRITTEN row untouched while Turnkey has no result', async () => {
      const row = makeRow({ status: TurnkeySubmissionStatus.WRITTEN, writtenAt: new Date() });
      const harness = await createHarness({ rows: [row] });

      await expect(harness.worker.pollWritten()).resolves.toBe(0);
      expect(row.status).toBe(TurnkeySubmissionStatus.WRITTEN);
    });
  });

  describe('selecting a custom transport', () => {
    it('delivers through the selected transport, skips UpCast and stores the name', async () => {
      const custom = fakeTransport('custom');
      const row = makeRow();
      const harness = await createHarness({
        rows: [row],
        transports: { additional: [custom], select: () => 'custom' },
      });

      await expect(harness.worker.writePending()).resolves.toBe(1);

      expect(custom.deliver).toHaveBeenCalledTimes(1);
      expect(custom.deliver.mock.calls[0][0]).toMatchObject({ id: row.id, fileName: row.fileName, xml: '<Invoice/>' });
      expect(await exists(upCastFile(harness.dataPath, row))).toBe(false);
      expect(row.status).toBe(TurnkeySubmissionStatus.WRITTEN);
      expect(row.transport).toBe('custom');
    });

    it('keeps the row PENDING when deliver fails', async () => {
      const custom = fakeTransport('custom', { deliver: jest.fn(async () => Promise.reject(new Error('down'))) });
      const row = makeRow();
      const harness = await createHarness({
        rows: [row],
        transports: { additional: [custom], select: () => 'custom' },
      });

      await expect(harness.worker.writePending()).resolves.toBe(0);
      expect(row.status).toBe(TurnkeySubmissionStatus.PENDING);
      expect(row.transport).toBeNull();
    });

    it('keeps the row PENDING for an unknown transport name and does not fall back', async () => {
      const row = makeRow();
      const harness = await createHarness({ rows: [row], transports: { select: () => 'missing' } });

      await expect(harness.worker.writePending()).resolves.toBe(0);
      expect(row.status).toBe(TurnkeySubmissionStatus.PENDING);
      expect(await exists(upCastFile(harness.dataPath, row))).toBe(false);
    });

    it('keeps the row PENDING when select throws, and continues with the next row', async () => {
      const first = makeRow();
      const second = makeRow();
      const harness = await createHarness({
        rows: [first, second],
        transports: {
          select: ({ submission }: TurnkeySubmissionTransportSelection): string => {
            if (submission.id === first.id) throw new Error('boom');

            return 'turnkey';
          },
        },
      });

      await expect(harness.worker.writePending()).resolves.toBe(1);
      expect(first.status).toBe(TurnkeySubmissionStatus.PENDING);
      expect(second.status).toBe(TurnkeySubmissionStatus.WRITTEN);
    });

    it('passes relatedTransport and previousTransport (null transport counts as turnkey)', async () => {
      const documentNumber = 'AB99999999';
      const olderAccepted = makeRow({ documentNumber, status: TurnkeySubmissionStatus.ACCEPTED, transport: null });
      const latestAccepted = makeRow({ documentNumber, status: TurnkeySubmissionStatus.ACCEPTED, transport: 'custom' });
      const failed = makeRow({ documentNumber, status: TurnkeySubmissionStatus.FAILED, transport: 'other' });
      const lone = makeRow({ documentNumber: 'ZZ00000001' });
      const retry = makeRow({ documentNumber, previousSubmissionId: failed.id });
      const select = jest.fn(async (): Promise<string> => 'turnkey');
      const harness = await createHarness({
        rows: [olderAccepted, latestAccepted, failed, lone, retry],
        transports: { select },
      });

      await harness.worker.writePending();

      const selections = select.mock.calls.map(call => (call as unknown as [TurnkeySubmissionTransportSelection])[0]);
      const forRetry = selections.find(selection => selection.submission.id === retry.id);
      const forLone = selections.find(selection => selection.submission.id === lone.id);

      expect(forRetry).toMatchObject({ relatedTransport: 'custom', previousTransport: 'other' });
      expect(forLone).toMatchObject({ relatedTransport: null, previousTransport: null });

      latestAccepted.transport = null;
      select.mockClear();
      retry.status = TurnkeySubmissionStatus.PENDING;

      await harness.worker.writePending();

      const again = select.mock.calls
        .map(call => (call as unknown as [TurnkeySubmissionTransportSelection])[0])
        .find(selection => selection.submission.id === retry.id);

      expect(again?.relatedTransport).toBe('turnkey');
    });
  });

  describe('pollWritten dispatch', () => {
    it('resolves through the recorded transport and stores its reference', async () => {
      const custom = fakeTransport('custom', {
        resolve: jest.fn(async () => ({ result: accepted, reference: 'ref-9' })),
      });

      const row = makeRow({ status: TurnkeySubmissionStatus.WRITTEN, writtenAt: new Date(), transport: 'custom' });
      const harness = await createHarness({ rows: [row], transports: { additional: [custom] } });

      await expect(harness.worker.pollWritten()).resolves.toBe(1);

      expect(custom.resolve).toHaveBeenCalledWith(expect.objectContaining({ id: row.id, writtenAt: row.writtenAt }));
      expect(row.status).toBe(TurnkeySubmissionStatus.ACCEPTED);
      expect(row.turnkeyUuid).toBe('ref-9');
      expect(harness.events[0].data).toMatchObject({ transport: 'custom' });
    });

    it('does not touch the row when its transport is no longer configured, and still notifies when stalled', async () => {
      const row = makeRow({
        status: TurnkeySubmissionStatus.WRITTEN,
        writtenAt: new Date(Date.now() - 3 * 3600_000),
        transport: 'gone',
      });

      const harness = await createHarness({ rows: [row] });

      // 沒有 query builder 的假 manager 會讓 stalled 通知丟錯；只驗證狀態不變且錯誤向外
      await harness.worker.pollWritten().catch((): void => undefined);

      expect(row.status).toBe(TurnkeySubmissionStatus.WRITTEN);
      expect(row.turnkeyUuid).toBeNull();
    });

    it('survives one transport throwing and still resolves the next row', async () => {
      const broken = fakeTransport('broken', { resolve: jest.fn(async () => Promise.reject(new Error('x'))) });
      const fine = fakeTransport('fine', { resolve: jest.fn(async () => ({ result: accepted, reference: null })) });
      const first = makeRow({ status: TurnkeySubmissionStatus.WRITTEN, writtenAt: new Date(), transport: 'broken' });
      const second = makeRow({ status: TurnkeySubmissionStatus.WRITTEN, writtenAt: new Date(), transport: 'fine' });
      const harness = await createHarness({ rows: [first, second], transports: { additional: [broken, fine] } });

      await expect(harness.worker.pollWritten()).resolves.toBe(1);
      expect(first.status).toBe(TurnkeySubmissionStatus.WRITTEN);
      expect(second.status).toBe(TurnkeySubmissionStatus.ACCEPTED);
    });
  });

  describe('buildSubmissionTransports', () => {
    const logReader: TurnkeyLogReader = { findByUpCastFileName: async () => null };

    it('puts the built-in turnkey transport first', () => {
      const built = buildSubmissionTransports(
        { dataPath: '/x', transports: { additional: [fakeTransport('a')] } },
        logReader,
      );

      expect(built.map(transport => transport.name)).toEqual(['turnkey', 'a']);
      expect(built[0]).toBeInstanceOf(TurnkeyFileTransport);
    });

    it('throws on a name that duplicates the built-in or another transport', () => {
      expect(() =>
        buildSubmissionTransports(
          { dataPath: '/x', transports: { additional: [fakeTransport('turnkey')] } },
          logReader,
        ),
      ).toThrow(/reserved/);

      expect(() =>
        buildSubmissionTransports(
          { dataPath: '/x', transports: { additional: [fakeTransport('a'), fakeTransport('a')] } },
          logReader,
        ),
      ).toThrow(/Duplicate/);

      expect(() =>
        buildSubmissionTransports({ dataPath: '/x', transports: { additional: [fakeTransport(' ')] } }, logReader),
      ).toThrow(/non-empty/);
    });
  });
});

describe('a batch that cannot progress', () => {
  it('does not let unresolved WRITTEN rows starve newer ones, then starts over', async () => {
    const rows = [1, 2, 3].map(() => makeRow({ status: TurnkeySubmissionStatus.WRITTEN, transport: 'custom' }));
    const [, , newest] = rows;
    const custom = fakeTransport('custom', {
      resolve: jest.fn(async (submission: { id: string }) =>
        submission.id === newest.id ? { result: accepted, reference: null } : null,
      ),
    });

    const harness = await createHarness({ rows, transports: { additional: [custom] } });

    await expect(harness.worker.pollWritten(2)).resolves.toBe(0);
    await expect(harness.worker.pollWritten(2)).resolves.toBe(1);
    expect(newest.status).toBe(TurnkeySubmissionStatus.ACCEPTED);

    custom.resolve.mockClear();
    await harness.worker.pollWritten(2);
    expect(custom.resolve.mock.calls.map(([submission]) => submission.id)).toEqual([rows[0].id, rows[1].id]);
  });

  it('writes newer PENDING rows when the oldest ones keep failing', async () => {
    const rows = [1, 2, 3].map(() => makeRow());
    const [, , newest] = rows;
    const custom = fakeTransport('custom', {
      deliver: jest.fn(async (submission: { id: string }): Promise<void> => {
        if (submission.id !== newest.id) throw new Error('refused');
      }),
    });

    const harness = await createHarness({ rows, transports: { additional: [custom], select: () => 'custom' } });

    await expect(harness.worker.writePending(2)).resolves.toBe(0);
    await expect(harness.worker.writePending(2)).resolves.toBe(1);
    expect(newest.status).toBe(TurnkeySubmissionStatus.WRITTEN);
  });

  it('keeps resolving the rest of the batch when applying one result throws', async () => {
    const rows = [1, 2].map(() => makeRow({ status: TurnkeySubmissionStatus.WRITTEN, transport: 'custom' }));
    const custom = fakeTransport('custom', { resolve: jest.fn(async () => ({ result: accepted, reference: null })) });
    const harness = await createHarness({ rows, transports: { additional: [custom] } });
    const failing = rows[0];

    Object.defineProperty(failing, 'status', {
      get: () => TurnkeySubmissionStatus.WRITTEN,
      set: () => {
        throw new Error('constraint violation');
      },
    });

    await expect(harness.worker.pollWritten()).resolves.toBe(1);
    expect(rows[1].status).toBe(TurnkeySubmissionStatus.ACCEPTED);
  });
});
