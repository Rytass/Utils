import { Inject, Injectable, Logger, OnApplicationBootstrap, OnApplicationShutdown } from '@nestjs/common';
import { DataSource, QueryRunner } from 'typeorm';
import type { TurnkeyBaseModuleOptions } from '../typings/turnkey-base-module-options';
import { TURNKEY_BASE_MODULE_OPTIONS } from '../typings/turnkey-base-providers';
import path from 'path';
import { DEFAULT_INBOUND_ARCHIVE_DIRECTORY, scanInbound } from '../inbound/inbound-watcher';
import { TurnkeyInboundService } from '../inbound/turnkey-inbound.service';
import { scanAssignmentFiles } from '../inbound/assignment-file-watcher';
import { TurnkeyAssignmentService } from '../inbound/turnkey-assignment.service';
import { TurnkeyMaintenanceService } from '../services/turnkey-maintenance.service';
import { TurnkeyReconciliationService } from '../services/turnkey-reconciliation.service';
import { TurnkeySubmissionWorker } from './turnkey-submission.worker';

/** 背景工作的 session advisory lock key；同一個 DB 只有一個實例會跑背景工作 */
export const TURNKEY_WORKER_LOCK_KEY = 7_308_640_002;

/** 例行維護（冪等 key 清除、憑證到期檢查）的間隔 */
const MAINTENANCE_INTERVAL_MS = 60 * 60 * 1000;

@Injectable()
export class TurnkeyWorkerRunner implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(TurnkeyWorkerRunner.name);
  private timer: NodeJS.Timeout | null = null;
  private lockRunner: QueryRunner | null = null;
  private running = false;
  private stopped = false;
  private inFlight: Promise<void> | null = null;
  private lastMaintenanceAt = 0;

  constructor(
    @Inject(TURNKEY_BASE_MODULE_OPTIONS)
    private readonly options: TurnkeyBaseModuleOptions,
    private readonly dataSource: DataSource,
    private readonly worker: TurnkeySubmissionWorker,
    private readonly inboundService: TurnkeyInboundService,
    private readonly assignmentService: TurnkeyAssignmentService,
    private readonly maintenanceService: TurnkeyMaintenanceService,
    private readonly reconciliationService: TurnkeyReconciliationService,
  ) {}

  onApplicationBootstrap(): void {
    if (this.options.workers?.enabled === false) return;

    const interval = this.options.workers?.pollIntervalMs ?? 10_000;

    this.timer = setInterval(() => void this.tick(), interval);
    void this.tick();
  }

  async onApplicationShutdown(): Promise<void> {
    this.stopped = true;

    if (this.timer) clearInterval(this.timer);

    // 等進行中的一輪收尾再放鎖，否則它可能在關閉後才拿到鎖（連線不再歸還），或與接手的實例同時寫檔
    await this.inFlight;

    if (this.lockRunner) {
      await this.lockRunner.query('SELECT pg_advisory_unlock($1)', [TURNKEY_WORKER_LOCK_KEY]).catch(() => undefined);

      await this.lockRunner.release();
      this.lockRunner = null;
    }
  }

  /** 一輪：先寫檔，再輪詢結果。上一輪還沒跑完就跳過 */
  tick(): Promise<void> {
    if (this.running || this.stopped) return Promise.resolve();

    this.running = true;
    this.inFlight = this.runTick().finally(() => {
      this.running = false;
    });

    return this.inFlight;
  }

  private async runTick(): Promise<void> {
    try {
      if (!(await this.holdLock())) return;

      // 各步驟互不影響：送件卡住時收件與每日維護照跑，反之亦然
      await this.step('write pending submissions', () => this.worker.writePending());
      await this.step('poll written submissions', () => this.worker.pollWritten());

      if (this.options.workers?.inbound !== false) await this.step('scan inbound', () => this.scanInbound());

      if (this.options.workers?.assignmentFiles !== false) {
        await this.step('scan assignment files', () => this.scanAssignmentFiles());
      }

      await this.step('maintenance', () => this.maintain());
    } catch (error) {
      this.logger.error(`Turnkey worker tick failed: ${(error as Error).message}`);
    }
  }

  private async step(label: string, run: () => Promise<unknown>): Promise<void> {
    if (this.stopped) return;

    await run().catch((error: unknown) =>
      this.logger.error(`Turnkey worker ${label} failed: ${error instanceof Error ? error.message : String(error)}`),
    );
  }

  /** 每小時最多一次；憑證通知以台北日去重、對帳以日期去重，重啟不會重複發 */
  private async maintain(): Promise<void> {
    if (Date.now() - this.lastMaintenanceAt < MAINTENANCE_INTERVAL_MS) return;

    this.lastMaintenanceAt = Date.now();

    const result = await this.maintenanceService.run();

    if (result.certificateEvents.length) {
      this.logger.warn(
        `Certificates expiring: ${result.certificateEvents.map(event => event.companyTaxId).join(', ')}`,
      );
    }

    // 彙總還沒到齊時回傳 null，下一小時再試；已對帳過的日期不會重做
    const reports = await this.reconciliationService.reconcileYesterdayIfDue();

    reports
      ?.filter(report => report.issues.length)
      .forEach(report =>
        this.logger.warn(`Reconciliation ${report.date} ${report.companyTaxId}: ${report.issues.length} issue(s)`),
      );
  }

  async scanInbound(): Promise<void> {
    const archivePath =
      this.options.workers?.inboundArchivePath ?? path.join(this.options.dataPath, DEFAULT_INBOUND_ARCHIVE_DIRECTORY);

    const results = await scanInbound(this.options.dataPath, archivePath, (message, fileName) =>
      this.inboundService.process(message, fileName),
    );

    results
      .filter(result => result.outcome === 'ERROR' || result.outcome === 'UNRECOGNIZED' || result.outcome === 'IGNORED')
      .forEach(result =>
        this.logger.warn(`Inbound ${result.fileName}: ${result.outcome}${result.error ? ` (${result.error})` : ''}`),
      );
  }

  async scanAssignmentFiles(): Promise<void> {
    const results = await scanAssignmentFiles(this.options.dataPath, {
      processed: fileNames => this.assignmentService.processedFileNames(fileNames),
      importFile: input => this.assignmentService.importFile(input),
    });

    // 對不到營業人（outcome 為 null）不記錄：同一個 Turnkey 可能服務未登錄在本系統的營業人，每輪都會再遇到
    results
      .filter(result => result.outcome !== null)
      .forEach(result => {
        const message = `Assignment file ${result.fileName}: ${result.outcome}${result.error ? ` (${result.error})` : ''}`;

        if (result.outcome === 'ERROR' || result.outcome === 'CONFLICT' || result.outcome === 'INVALID') {
          this.logger.warn(message);
        } else {
          this.logger.log(message);
        }
      });
  }

  private async holdLock(): Promise<boolean> {
    if (this.lockRunner) {
      // session lock 跟著連線：連線斷了 lock 就已釋放，必須重新搶，否則可能和另一個實例同時跑
      const alive = await this.lockRunner.query('SELECT 1').then(
        () => true,
        () => false,
      );

      if (alive) return true;

      this.logger.warn('Lost the worker lock connection; trying to take the lock again');

      await this.lockRunner.release().catch(() => undefined);
      this.lockRunner = null;
    }

    const runner = this.dataSource.createQueryRunner();

    // 連線或查詢失敗也要釋放，否則 DB 故障期間每一輪都會漏掉一條連線
    const locked = await (async (): Promise<boolean> => {
      await runner.connect();

      const [row] = (await runner.query('SELECT pg_try_advisory_lock($1) AS locked', [TURNKEY_WORKER_LOCK_KEY])) as {
        locked: boolean;
      }[];

      return row?.locked === true;
    })().catch(async (error: unknown) => {
      await runner.release().catch(() => undefined);

      throw error;
    });

    if (!locked) {
      await runner.release();

      return false;
    }

    this.lockRunner = runner;

    return true;
  }
}
