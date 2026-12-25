import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { DataSource, EntityManager, In, Repository } from 'typeorm';
import { TurnkeyAllowanceEntity } from '../models/turnkey-allowance.entity';
import { BaseTurnkeyInvoiceEntity } from '../models/turnkey-invoice.entity';
import {
  TurnkeyReceivedDocumentEntity,
  TurnkeyReceivedDocumentStatus,
} from '../models/turnkey-received-document.entity';
import { TurnkeySubmissionEntity, TurnkeySubmissionRepo } from '../models/turnkey-submission.entity';
import { TurnkeyEventService } from '../services/turnkey-event.service';
import { TurnkeyInvoiceTrackService } from '../services/turnkey-invoice-track.service';
import { findReceivedReplyTarget } from '../services/received-reply-specs';
import type { TurnkeyBaseModuleOptions } from '../typings/turnkey-base-module-options';
import {
  TURNKEY_BASE_MODULE_OPTIONS,
  TURNKEY_LOG_READER,
  TURNKEY_SUBMISSION_TRANSPORTS,
} from '../typings/turnkey-base-providers';
import {
  TurnkeyAllowanceStatus,
  TurnkeyInvoiceStatus,
  TurnkeyMigMessageType,
  TurnkeyNumberStatus,
  TurnkeySubmissionStatus,
} from '../typings/turnkey-enums';
import { TurnkeyEvent, TurnkeyEvents } from '../typings/turnkey-events';
import {
  DEFAULT_SUBMISSION_TRANSPORT,
  type TurnkeySubmissionDelivery,
  type TurnkeySubmissionTransport,
  type TurnkeySubmissionTransportResult,
  type TurnkeySubmissionTransportSelection,
} from '../typings/turnkey-submission-transport';
import { TurnkeyValidationCode, TurnkeyValidationError } from '../validation/turnkey-validation-error';
import type { SubmissionResult } from './resolve-submission-result';
import { TurnkeyFileTransport } from './turnkey-file-transport';
import type { TurnkeyLogReader } from './turnkey-log-reader';

const INVOICE_ISSUE_TYPES: ReadonlySet<TurnkeyMigMessageType> = new Set([
  TurnkeyMigMessageType.F0401,
  TurnkeyMigMessageType.A0101,
]);

const SUBMISSION_EVENT: Readonly<Record<SubmissionResult['status'], TurnkeyEvents>> = {
  [TurnkeySubmissionStatus.ACCEPTED]: TurnkeyEvents.SUBMISSION_ACCEPTED,
  [TurnkeySubmissionStatus.REJECTED]: TurnkeyEvents.SUBMISSION_REJECTED,
  [TurnkeySubmissionStatus.FAILED]: TurnkeyEvents.SUBMISSION_FAILED,
};

const toDelivery = (submission: TurnkeySubmissionEntity): TurnkeySubmissionDelivery => ({
  id: submission.id,
  companyTaxId: submission.companyTaxId,
  messageType: submission.messageType,
  category: submission.category,
  documentNumber: submission.documentNumber,
  fileName: submission.fileName,
  xml: submission.xml,
  previousSubmissionId: submission.previousSubmissionId,
});

/** 人工判定送件時記錄的結果代碼 */
export const MANUAL_RESULT_CODE = 'MANUAL';

export type TurnkeyManualResolution = TurnkeySubmissionStatus.ACCEPTED | TurnkeySubmissionStatus.FAILED;

/** SubmissionWriter 與 StatusPoller；由 TurnkeyWorkerRunner 在取得 advisory lock 的實例上定期呼叫 */
@Injectable()
export class TurnkeySubmissionWorker {
  private readonly logger = new Logger(TurnkeySubmissionWorker.name);

  /** 可用的傳輸方式；沒有注入時只有內建的 Turnkey 寫檔 */
  private readonly transports: readonly TurnkeySubmissionTransport[];

  /** 整批都處理不掉時往後翻頁的位移，避免最舊的幾筆永遠佔住批次 */
  private writeOffset = 0;
  private pollOffset = 0;

  // 參數順序維持舊版（第三個仍是 TurnkeyLogReader），transports 加在最後且可省略，自行 new 的使用者不受影響
  constructor(
    @Inject(TURNKEY_BASE_MODULE_OPTIONS)
    private readonly options: TurnkeyBaseModuleOptions,
    @Inject(TurnkeySubmissionRepo)
    private readonly submissionRepo: Repository<TurnkeySubmissionEntity>,
    @Inject(TURNKEY_LOG_READER)
    logReader: TurnkeyLogReader,
    private readonly dataSource: DataSource,
    private readonly trackService: TurnkeyInvoiceTrackService,
    private readonly eventService: TurnkeyEventService,
    @Optional()
    @Inject(TURNKEY_SUBMISSION_TRANSPORTS)
    transports?: readonly TurnkeySubmissionTransport[],
  ) {
    this.transports = transports ?? [new TurnkeyFileTransport(options.dataPath, logReader)];
  }

  /** 把 PENDING 的 submission 寫進 UpCast；回傳寫出的筆數 */
  async writePending(limit = 50): Promise<number> {
    const pending = await this.submissionRepo.find({
      where: { status: TurnkeySubmissionStatus.PENDING },
      order: { createdAt: 'ASC' },
      take: limit,
      skip: this.writeOffset,
    });

    const written = await pending.reduce<Promise<number>>(async (countPromise, submission) => {
      const count = await countPromise;

      const transport = await this.selectTransport(submission);

      if (!transport) return count;

      try {
        await transport.deliver(toDelivery(submission));

        // 交出（內建為 rename）之後才改狀態；若在這之間當掉，下一輪會用同檔名重送，平台以 E0201（重複）回覆，視為已收
        await this.dataSource.transaction(async manager => {
          await manager.update(TurnkeySubmissionEntity, submission.id, {
            status: TurnkeySubmissionStatus.WRITTEN,
            writtenAt: new Date(),
            transport: transport.name,
          });

          if (INVOICE_ISSUE_TYPES.has(submission.messageType)) {
            await this.trackService.setStatus(
              manager,
              submission.companyTaxId,
              submission.documentNumber,
              TurnkeyNumberStatus.SUBMITTED,
            );
          }
        });
      } catch (error) {
        this.logger.error(`Cannot write ${submission.fileName}: ${(error as Error).message}`);

        return count;
      }

      return count + 1;
    }, Promise.resolve(0));

    this.writeOffset = pending.length < limit ? 0 : this.writeOffset + pending.length - written;

    return written;
  }

  /**
   * 人工判定一筆卡在 WRITTEN 的送件：Turnkey log 已清除或查不到結果，由人到 Turnkey 確認後回填。
   * ACCEPTED 表示平台已收下；FAILED 表示沒送進平台，之後可 retry 或放棄號碼。
   * 套用流程與自動輪詢相同（發票、號碼、折讓、收件狀態與事件），resultCode 記為 MANUAL、resultMessage 為原因。
   */
  async resolveManually(
    companyTaxId: string,
    submissionId: string,
    status: TurnkeyManualResolution,
    reason: string,
  ): Promise<TurnkeySubmissionEntity> {
    const invalid = (code: TurnkeyValidationCode, message: string, field: string): TurnkeyValidationError =>
      new TurnkeyValidationError([{ code, message, field }]);

    if (status !== TurnkeySubmissionStatus.ACCEPTED && status !== TurnkeySubmissionStatus.FAILED) {
      throw invalid(TurnkeyValidationCode.INVALID_STATE, '人工判定只能是 ACCEPTED 或 FAILED', 'status');
    }

    const note = typeof reason === 'string' ? reason.trim() : '';

    if (!note || note.length > 500) {
      throw invalid(TurnkeyValidationCode.INVALID_STATE, '請填寫判定原因（500 字以內）', 'reason');
    }

    const submission = await this.submissionRepo.findOne({ where: { id: submissionId, companyTaxId } });

    if (!submission) throw invalid(TurnkeyValidationCode.SUBMISSION_NOT_FOUND, '找不到送件紀錄', 'submissionId');

    if (submission.status !== TurnkeySubmissionStatus.WRITTEN) {
      throw invalid(TurnkeyValidationCode.INVALID_STATE, `送件狀態 ${submission.status} 不需人工判定`, 'submissionId');
    }

    const events = await this.dataSource.transaction(manager =>
      this.applyResult(manager, submission, { status, code: MANUAL_RESULT_CODE, message: note }, null),
    );

    // applyResult 只更新仍是 WRITTEN 的列：同時被輪詢套用了結果就不覆寫
    if (!events.length) {
      throw invalid(TurnkeyValidationCode.INVALID_STATE, '送件已有結果，不需人工判定', 'submissionId');
    }

    this.eventService.publish(events);

    return (await this.submissionRepo.findOne({ where: { id: submission.id } })) as TurnkeySubmissionEntity;
  }

  /** 讀 Turnkey DB 更新 WRITTEN 的 submission；回傳有結果的筆數 */
  async pollWritten(limit = 200): Promise<number> {
    const written = await this.submissionRepo.find({
      where: { status: TurnkeySubmissionStatus.WRITTEN },
      order: { writtenAt: 'ASC' },
      take: limit,
      skip: this.pollOffset,
    });

    const resolved = await written.reduce<Promise<number>>(async (countPromise, submission) => {
      const count = await countPromise;

      // 單筆失敗只記錄，不讓它擋住同一批後面的送件
      try {
        const outcome = await this.resolveOutcome(submission);

        if (!outcome) {
          await this.notifyIfStalled(submission);

          return count;
        }

        const events = await this.dataSource.transaction(manager =>
          this.applyResult(manager, submission, outcome.result, outcome.reference),
        );

        this.eventService.publish(events);
      } catch (error) {
        this.logger.error(`Cannot apply the result of ${submission.fileName}: ${(error as Error).message}`);

        return count;
      }

      return count + 1;
    }, Promise.resolve(0));

    this.pollOffset = written.length < limit ? 0 : this.pollOffset + written.length - resolved;

    return resolved;
  }

  /** 找出這筆送件要用的傳輸方式；選不到（例外或名稱不存在）時記錄錯誤並回傳 null，該筆留在 PENDING */
  private async selectTransport(submission: TurnkeySubmissionEntity): Promise<TurnkeySubmissionTransport | null> {
    const select = this.options.transports?.select;

    try {
      const name = select ? await select(await this.buildSelection(submission)) : DEFAULT_SUBMISSION_TRANSPORT;
      const transport = this.transports.find(candidate => candidate.name === name);

      if (!transport) {
        this.logger.error(`Unknown submission transport "${name}" for ${submission.fileName}; leaving it PENDING`);

        return null;
      }

      return transport;
    } catch (error) {
      this.logger.error(`Cannot select a transport for ${submission.fileName}: ${(error as Error).message}`);

      return null;
    }
  }

  private async buildSelection(submission: TurnkeySubmissionEntity): Promise<TurnkeySubmissionTransportSelection> {
    const [related, previous] = await Promise.all([
      this.submissionRepo.findOne({
        where: {
          companyTaxId: submission.companyTaxId,
          documentNumber: submission.documentNumber,
          status: TurnkeySubmissionStatus.ACCEPTED,
        },
        order: { createdAt: 'DESC' },
      }),
      submission.previousSubmissionId
        ? this.submissionRepo.findOne({ where: { id: submission.previousSubmissionId } })
        : Promise.resolve(null),
    ]);

    return {
      submission: toDelivery(submission),
      relatedTransport: related ? (related.transport ?? DEFAULT_SUBMISSION_TRANSPORT) : null,
      previousTransport: previous ? (previous.transport ?? DEFAULT_SUBMISSION_TRANSPORT) : null,
    };
  }

  /** 依送件記錄的傳輸方式查結果；null 表示還沒有結果（含找不到傳輸方式、查詢丟錯，這兩種只記錄錯誤、不改狀態） */
  private async resolveOutcome(submission: TurnkeySubmissionEntity): Promise<TurnkeySubmissionTransportResult | null> {
    const name = submission.transport ?? DEFAULT_SUBMISSION_TRANSPORT;
    const transport = this.transports.find(candidate => candidate.name === name);

    if (!transport) {
      this.logger.error(`Submission transport "${name}" is not configured; cannot resolve ${submission.fileName}`);

      return null;
    }

    try {
      return await transport.resolve({ ...toDelivery(submission), writtenAt: submission.writtenAt });
    } catch (error) {
      this.logger.error(`Cannot resolve ${submission.fileName} via "${name}": ${(error as Error).message}`);

      return null;
    }
  }

  /**
   * 長時間沒有結果時只通知、不改狀態：平台可能稍後才收下，自動標失敗再重送會重複開立。
   * 這段期間同一文件的作廢、註銷與空白申報仍會被擋，需人工到 Turnkey 確認。
   */
  private async notifyIfStalled(submission: TurnkeySubmissionEntity): Promise<void> {
    const thresholdMs = (this.options.workers?.stalledAfterMinutes ?? 120) * 60_000;

    if (submission.stalledNotifiedAt || !submission.writtenAt) return;

    if (Date.now() - submission.writtenAt.getTime() < thresholdMs) return;

    const events = await this.dataSource.transaction(async manager => {
      const updated = await manager
        .createQueryBuilder()
        .update(TurnkeySubmissionEntity)
        .set({ stalledNotifiedAt: () => 'now()' })
        .where('id = :id AND "stalledNotifiedAt" IS NULL AND status = :status', {
          id: submission.id,
          status: TurnkeySubmissionStatus.WRITTEN,
        })
        .execute();

      if (!updated.affected) return [];

      return [
        await this.eventService.append(manager, TurnkeyEvents.SUBMISSION_STALLED, submission.companyTaxId, {
          submissionId: submission.id,
          messageType: submission.messageType,
          documentNumber: submission.documentNumber,
          fileName: submission.fileName,
          transport: submission.transport ?? DEFAULT_SUBMISSION_TRANSPORT,
          writtenAt: submission.writtenAt?.toISOString() ?? null,
        }),
      ];
    });

    this.eventService.publish(events);
  }

  private async applyResult(
    manager: EntityManager,
    submission: TurnkeySubmissionEntity,
    result: SubmissionResult,
    turnkeyUuid: string | null,
  ): Promise<readonly TurnkeyEvent[]> {
    // 只更新仍是 WRITTEN 的列，避免兩個實例重複套用
    const updated = await manager.update(
      TurnkeySubmissionEntity,
      { id: submission.id, status: In([TurnkeySubmissionStatus.WRITTEN]) },
      {
        status: result.status,
        resultCode: result.code,
        resultMessage: result.message,
        turnkeyUuid,
        resolvedAt: new Date(),
      },
    );

    if (!updated.affected) return [];

    const submissionEvent = await this.eventService.append(
      manager,
      SUBMISSION_EVENT[result.status],
      submission.companyTaxId,
      {
        submissionId: submission.id,
        messageType: submission.messageType,
        documentNumber: submission.documentNumber,
        code: result.code,
        message: result.message,
        transport: submission.transport ?? DEFAULT_SUBMISSION_TRANSPORT,
      },
    );

    const follow = await this.applyDocumentResult(
      manager,
      submission,
      result.status === TurnkeySubmissionStatus.ACCEPTED,
    );

    return [submissionEvent, ...follow];
  }

  /** 依訊息類型更新發票狀態與號碼，回傳額外的事件 */
  private async applyDocumentResult(
    manager: EntityManager,
    submission: TurnkeySubmissionEntity,
    accepted: boolean,
  ): Promise<readonly TurnkeyEvent[]> {
    const { companyTaxId, documentNumber: invoiceNumber, messageType } = submission;
    const where = { companyTaxId, invoiceNumber };

    switch (messageType) {
      case TurnkeyMigMessageType.F0401:
      case TurnkeyMigMessageType.A0101: {
        await this.trackService.setStatus(
          manager,
          companyTaxId,
          invoiceNumber,
          accepted ? TurnkeyNumberStatus.USED : TurnkeyNumberStatus.RETURNED,
        );

        await manager.update(BaseTurnkeyInvoiceEntity, where, {
          status: accepted ? TurnkeyInvoiceStatus.ISSUED : TurnkeyInvoiceStatus.FAILED,
        });

        return accepted
          ? [
              await this.eventService.append(manager, TurnkeyEvents.INVOICE_ISSUED, companyTaxId, {
                invoiceNumber,
                messageType,
              }),
            ]
          : [];
      }

      case TurnkeyMigMessageType.F0501: {
        if (!accepted) {
          // 作廢沒被收下：發票維持原狀態，清掉作廢資訊讓呼叫端可以重送
          await manager.update(BaseTurnkeyInvoiceEntity, where, { voidedAt: null, voidReason: null });

          return [];
        }

        await manager.update(BaseTurnkeyInvoiceEntity, where, { status: TurnkeyInvoiceStatus.VOIDED });

        return [await this.eventService.append(manager, TurnkeyEvents.INVOICE_VOIDED, companyTaxId, { invoiceNumber })];
      }

      case TurnkeyMigMessageType.F0701: {
        if (!accepted) {
          // 註銷沒被收下：清掉註銷資訊，發票維持 ISSUED，可再呼叫 annul()
          await manager.update(BaseTurnkeyInvoiceEntity, where, { annulledAt: null, annulReason: null });

          return [];
        }

        // 號碼維持 USED，之後以原號碼重開
        await manager.update(BaseTurnkeyInvoiceEntity, where, { status: TurnkeyInvoiceStatus.ANNULLED });

        return [
          await this.eventService.append(manager, TurnkeyEvents.INVOICE_ANNULLED, companyTaxId, { invoiceNumber }),
        ];
      }

      case TurnkeyMigMessageType.A0201: {
        await manager.update(
          BaseTurnkeyInvoiceEntity,
          where,
          accepted ? { status: TurnkeyInvoiceStatus.VOID_PENDING } : { voidedAt: null, voidReason: null },
        );

        return [];
      }

      case TurnkeyMigMessageType.A0302: {
        if (!accepted) return [];

        await manager.update(
          BaseTurnkeyInvoiceEntity,
          { ...where, status: TurnkeyInvoiceStatus.REJECTED },
          { status: TurnkeyInvoiceStatus.REJECTION_ACKNOWLEDGED },
        );

        return [];
      }

      case TurnkeyMigMessageType.G0401:
      case TurnkeyMigMessageType.B0101: {
        await manager.update(
          TurnkeyAllowanceEntity,
          { companyTaxId, allowanceNumber: invoiceNumber },
          { status: accepted ? TurnkeyAllowanceStatus.ISSUED : TurnkeyAllowanceStatus.FAILED },
        );

        return accepted
          ? [
              await this.eventService.append(manager, TurnkeyEvents.ALLOWANCE_ISSUED, companyTaxId, {
                allowanceNumber: invoiceNumber,
                messageType,
              }),
            ]
          : [];
      }

      case TurnkeyMigMessageType.G0501:
      case TurnkeyMigMessageType.B0201: {
        const allowanceWhere = { companyTaxId, allowanceNumber: invoiceNumber };

        if (!accepted) {
          await manager.update(TurnkeyAllowanceEntity, allowanceWhere, { voidedAt: null, voidReason: null });

          return [];
        }

        if (messageType === TurnkeyMigMessageType.B0201) {
          await manager.update(TurnkeyAllowanceEntity, allowanceWhere, { status: TurnkeyAllowanceStatus.VOID_PENDING });

          return [];
        }

        await manager.update(TurnkeyAllowanceEntity, allowanceWhere, { status: TurnkeyAllowanceStatus.VOIDED });

        return [
          await this.eventService.append(manager, TurnkeyEvents.ALLOWANCE_VOIDED, companyTaxId, {
            allowanceNumber: invoiceNumber,
          }),
        ];
      }

      case TurnkeyMigMessageType.A0102:
      case TurnkeyMigMessageType.A0202:
      case TurnkeyMigMessageType.A0301:
      case TurnkeyMigMessageType.B0102:
      case TurnkeyMigMessageType.B0202: {
        const target = accepted ? null : findReceivedReplyTarget(submission);

        // 回覆被平台退件：收件改回 RECEIVED，呼叫端可以重新回覆（例如改成退回）或 retry 這筆送件
        if (target) {
          await manager.update(
            TurnkeyReceivedDocumentEntity,
            { ...target.where, status: target.repliedStatus },
            { status: TurnkeyReceivedDocumentStatus.RECEIVED },
          );
        }

        return [];
      }

      default:
        return [];
    }
  }
}
