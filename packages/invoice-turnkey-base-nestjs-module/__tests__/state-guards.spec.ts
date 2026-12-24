/**
 * @jest-environment node
 */

import type { DataSource, EntityManager, Repository } from 'typeorm';
import { TurnkeyInboundService } from '../src/inbound/turnkey-inbound.service';
import { TurnkeyAllowanceItemEntity } from '../src/models/turnkey-allowance-item.entity';
import { TurnkeyAllowanceEntity } from '../src/models/turnkey-allowance.entity';
import type { BaseTurnkeyCompanyEntity } from '../src/models/turnkey-company.entity';
import { TurnkeyInvoiceItemEntity } from '../src/models/turnkey-invoice-item.entity';
import type { BaseTurnkeyInvoiceEntity } from '../src/models/turnkey-invoice.entity';
import { TurnkeySubmissionEntity } from '../src/models/turnkey-submission.entity';
import { TurnkeyAllowanceService } from '../src/services/turnkey-allowance.service';
import { TurnkeyCompanyService } from '../src/services/turnkey-company.service';
import type { TurnkeyEventService } from '../src/services/turnkey-event.service';
import { TurnkeyInvoiceService } from '../src/services/turnkey-invoice.service';
import { TurnkeyReceivedDocumentService } from '../src/services/turnkey-received-document.service';
import { TurnkeySubmissionService } from '../src/services/turnkey-submission.service';
import type { TurnkeyBaseModuleOptions } from '../src/typings/turnkey-base-module-options';
import {
  TurnkeyAllowanceStatus,
  TurnkeyDeliveryMode,
  TurnkeyInvoiceStatus,
  TurnkeyMigMessageType,
  TurnkeySubmissionStatus,
  TurnkeyTaxType,
} from '../src/typings/turnkey-enums';
import type { TurnkeyInvoiceIssueInput } from '../src/typings/turnkey-invoice.types';
import { validateInvoiceShape } from '../src/validation/invoice-rules';
import { TurnkeyValidationCode } from '../src/validation/turnkey-validation-error';

const transactional = (manager: EntityManager): DataSource =>
  ({ transaction: async <T>(run: (m: EntityManager) => Promise<T>): Promise<T> => run(manager) }) as DataSource;

const lockedQuery = (result: unknown): Record<string, unknown> => {
  const builder: Record<string, unknown> = {};

  ['setLock', 'where'].forEach(name => {
    builder[name] = (): unknown => builder;
  });

  builder.getOne = async (): Promise<unknown> => result;

  return builder;
};

const invoice = {
  id: 'invoice-1',
  invoiceNumber: 'AB00000001',
  status: TurnkeyInvoiceStatus.ISSUED,
  issuedAt: new Date('2026-10-01T00:00:00Z'),
  buyerTaxId: '0000000000',
  buyerName: '消費者',
  totalAmount: 315,
  deliveryMode: TurnkeyDeliveryMode.STORAGE,
  voidedAt: null,
  annulledAt: null,
};

describe('allowance quantity accumulation', () => {
  const issue = async (quantities: readonly (number | string)[], previous: readonly number[]): Promise<unknown> => {
    const manager = {
      createQueryBuilder: () => lockedQuery(invoice),
      find: async (entity: unknown): Promise<unknown[]> => {
        if (entity === TurnkeyInvoiceItemEntity) {
          return [{ sequenceNumber: 1, description: 'A', quantity: 0.3, taxType: TurnkeyTaxType.TAXABLE }];
        }

        if (entity === TurnkeyAllowanceEntity)
          return previous.length ? [{ id: 'p', totalAmount: 0, taxAmount: 0 }] : [];

        return previous.map(quantity => ({ originalSequenceNumber: 1, quantity }));
      },
      create: (_entity: unknown, value: unknown) => value,
      save: async (value: unknown) => value,
    } as unknown as EntityManager;

    const service = new TurnkeyAllowanceService(
      {} as Repository<TurnkeyAllowanceEntity>,
      {
        findOne: async () => ({ taxId: '12345675', name: 'S', address: 'addr' }),
      } as unknown as Repository<BaseTurnkeyCompanyEntity>,
      transactional(manager),
      { enqueue: async () => undefined } as unknown as TurnkeySubmissionService,
    );

    return service.issue({
      companyTaxId: '12345675',
      invoiceNumber: 'AB00000001',
      items: quantities.map(quantity => ({
        description: 'A',
        quantity: quantity as number,
        unitPrice: 1000,
        taxType: TurnkeyTaxType.TAXABLE,
      })),
    });
  };

  it('accepts decimal parts that add up to the original quantity', async () => {
    await expect(issue([0.2], [0.1])).resolves.toMatchObject({ status: TurnkeyAllowanceStatus.SUBMITTED });
  });

  it('adds numeric strings instead of concatenating them past the limit', async () => {
    await expect(issue(['0.2'], [0.2])).rejects.toMatchObject({
      code: TurnkeyValidationCode.ALLOWANCE_EXCEEDS_INVOICE,
    });
  });

  it('still rejects more than the original quantity', async () => {
    await expect(issue([0.2], [0.2])).rejects.toMatchObject({ code: TurnkeyValidationCode.ALLOWANCE_EXCEEDS_INVOICE });
  });
});

describe('retrying a failed allowance', () => {
  const retry = (usedByOthers: number): Promise<unknown> => {
    const submission = {
      id: 's1',
      status: TurnkeySubmissionStatus.FAILED,
      messageType: TurnkeyMigMessageType.G0401,
      category: 'B2SSTORAGE',
      documentNumber: 'AL1',
      fileName: 'G0401_AL1.xml',
      companyTaxId: '12345675',
    };

    const allowance = {
      id: 'retried',
      companyTaxId: '12345675',
      invoiceNumber: 'AB00000001',
      totalAmount: 10,
      taxAmount: 1,
      status: TurnkeyAllowanceStatus.FAILED,
    };

    const manager = {
      createQueryBuilder: (entity: unknown) => lockedQuery(entity === TurnkeySubmissionEntity ? submission : invoice),
      count: async () => 0,
      findOne: async () => allowance,
      find: async (entity: unknown): Promise<unknown[]> => {
        if (entity === TurnkeyInvoiceItemEntity) return [{ sequenceNumber: 1, quantity: 2 }];

        if (entity === TurnkeyAllowanceItemEntity) {
          return [
            { allowanceId: 'retried', originalSequenceNumber: 1, quantity: 1 },
            { allowanceId: 'other', originalSequenceNumber: 1, quantity: usedByOthers },
          ];
        }

        return [{ id: 'other', totalAmount: 10, taxAmount: 1 }];
      },
      update: async () => ({ affected: 1 }),
      create: (_entity: unknown, value: unknown) => value,
      save: async (value: unknown) => value,
    } as unknown as EntityManager;

    const service = new TurnkeySubmissionService(
      {} as Repository<TurnkeySubmissionEntity>,
      { dataPath: '/nonexistent-turnkey-data' } as TurnkeyBaseModuleOptions,
      transactional(manager),
    );

    return service.retry('12345675', 's1');
  };

  it('rejects when other allowances have since used up the item quantity', async () => {
    await expect(retry(2)).rejects.toMatchObject({ code: TurnkeyValidationCode.ALLOWANCE_EXCEEDS_INVOICE });
  });

  it('accepts when quantity is still left', async () => {
    await expect(retry(1)).resolves.toMatchObject({ previousSubmissionId: 's1' });
  });
});

describe('void confirmation arriving before the local void result', () => {
  const process = (current: { status: TurnkeyInvoiceStatus; voidedAt: Date | null }): Promise<string> => {
    const manager = {
      findOne: async () => current,
      update: async () => ({ affected: 0 }),
    } as unknown as EntityManager;

    const service = new TurnkeyInboundService(
      { findOne: async () => ({}) } as unknown as Repository<BaseTurnkeyCompanyEntity>,
      transactional(manager),
      { publish: () => undefined } as unknown as TurnkeyEventService,
    );

    return service.process(
      {
        messageType: TurnkeyMigMessageType.A0202,
        documentNumber: 'AB00000001',
        documentDate: '20261001',
        buyerTaxId: '87654322',
        sellerTaxId: '12345675',
        occurredAt: null,
        reason: null,
        xml: '',
      },
      'a.xml',
    );
  };

  it('throws so the file stays for the next round while the void is in flight', async () => {
    await expect(process({ status: TurnkeyInvoiceStatus.ISSUED, voidedAt: new Date() })).rejects.toThrow(
      'before the local status reached VOID_PENDING',
    );
  });

  it('still ignores it when no void is in flight', async () => {
    await expect(process({ status: TurnkeyInvoiceStatus.ISSUED, voidedAt: null })).resolves.toBe('IGNORED');
  });
});

describe('issue date order lookup', () => {
  it('asks the database for one previous invoice only', async () => {
    const limit = jest.fn();
    const builder: Record<string, unknown> = {};

    ['where', 'andWhere', 'orderBy'].forEach(name => {
      builder[name] = (): unknown => builder;
    });

    builder.limit = (value: number): unknown => {
      limit(value);

      return builder;
    };

    builder.getOne = async (): Promise<null> => null;

    const service = new TurnkeyInvoiceService(
      {} as TurnkeyBaseModuleOptions,
      {} as Repository<BaseTurnkeyInvoiceEntity>,
      {} as Repository<BaseTurnkeyCompanyEntity>,
      {} as DataSource,
      {} as never,
      {} as never,
      {} as never,
    ) as unknown as {
      assertDateOrder(m: EntityManager, taxId: string, invoiceNumber: string, issuedAt: Date): Promise<void>;
    };

    await service.assertDateOrder(
      { createQueryBuilder: () => builder } as unknown as EntityManager,
      '12345675',
      'AB00000002',
      new Date(),
    );

    expect(limit).toHaveBeenCalledWith(1);
  });
});

describe('structured values in free-text fields', () => {
  const base: TurnkeyInvoiceIssueInput = {
    companyTaxId: '12345675',
    deliveryMode: TurnkeyDeliveryMode.STORAGE,
    items: [{ description: 'A', quantity: 1, unitPrice: 1, taxType: TurnkeyTaxType.TAXABLE }],
  };

  const nested = { '@_x': '1', Injected: 'y' } as unknown as string;

  it('are rejected before a number is allocated', () => {
    expect(validateInvoiceShape({ ...base, mainRemark: nested })).toMatchObject([{ field: 'mainRemark' }]);
    expect(validateInvoiceShape({ ...base, buyer: { name: nested } })).toMatchObject([{ field: 'buyer.name' }]);
    expect(validateInvoiceShape({ ...base, items: [{ ...base.items[0], remark: nested }] })).toMatchObject([
      { field: 'items[0].remark' },
    ]);
  });

  it('keeps numbers and null working', () => {
    expect(
      validateInvoiceShape({ ...base, mainRemark: 12 as unknown as string, buyer: { name: null as never } }),
    ).toEqual([]);
  });

  it('are rejected as validation errors on void, annul, reply and company address', async () => {
    const untouched = {} as never;
    const invoices = new TurnkeyInvoiceService(
      untouched,
      untouched,
      untouched,
      untouched,
      untouched,
      untouched,
      untouched,
    );

    const invalid = { code: TurnkeyValidationCode.INVALID_STATE };

    await expect(invoices.void('12345675', 'AB00000001', { reason: 1 as unknown as string })).rejects.toMatchObject(
      invalid,
    );

    await expect(invoices.void('12345675', 'AB00000001', { reason: 'r', remark: nested })).rejects.toMatchObject(
      invalid,
    );

    await expect(invoices.annul('12345675', 'AB00000001', { reason: 'r', remark: nested })).rejects.toMatchObject(
      invalid,
    );

    await expect(
      new TurnkeyAllowanceService(untouched, untouched, untouched, untouched).void('12345675', 'AL1', nested),
    ).rejects.toMatchObject(invalid);

    await expect(
      new TurnkeyReceivedDocumentService(untouched, untouched, untouched).reply(
        'confirmInvoice',
        '12345675',
        'AB00000001',
        { sellerTaxId: '87654322', remark: nested },
      ),
    ).rejects.toMatchObject(invalid);

    await expect(
      new TurnkeyCompanyService(untouched, untouched).register({
        taxId: '12345675',
        name: 'S',
        routingId: 'R',
        address: nested,
      }),
    ).rejects.toMatchObject(invalid);
  });
});
