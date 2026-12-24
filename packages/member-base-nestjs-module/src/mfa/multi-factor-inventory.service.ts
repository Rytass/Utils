import { Inject, Injectable, Logger } from '@nestjs/common';
import { DataSource, EntityManager, IsNull } from 'typeorm';
import {
  MEMBER_BASE_MULTI_FACTOR_OPTIONS,
  type MemberBaseMultiFactorOptions,
  type MultiFactorEvent,
} from './multi-factor.options';
import { MemberPasskeyEntity } from './models/member-passkey.entity';
import { MemberRecoveryCodeEntity } from './models/member-recovery-code.entity';
import { MemberTotpCredentialEntity } from './models/member-totp-credential.entity';
import { onPrimary } from './on-primary';
import type { MultiFactorEnrollableMethod, MultiFactorMethodName } from '../typings/login-gate';

export interface FactorInventory {
  readonly totp: number;
  readonly passkeys: number;
  /** Unused ones. */
  readonly recoveryCodes: number;
}

/** What a member has, and what the configuration makes of it. */
@Injectable()
export class MultiFactorInventoryService {
  private readonly logger = new Logger(MultiFactorInventoryService.name);

  constructor(
    @Inject(DataSource)
    private readonly dataSource: DataSource,
    @Inject(MEMBER_BASE_MULTI_FACTOR_OPTIONS)
    private readonly options: MemberBaseMultiFactorOptions,
  ) {}

  /** Methods a member may enrol as a second factor. */
  get enrollable(): readonly MultiFactorEnrollableMethod[] {
    return [
      ...(this.options.totp ? (['totp'] as const) : []),
      ...(this.options.passkey && this.options.passkey.secondFactor !== false ? (['passkey'] as const) : []),
    ];
  }

  of(memberId: string): Promise<FactorInventory> {
    return onPrimary(this.dataSource, manager => this.read(manager, memberId));
  }

  async read(manager: EntityManager, memberId: string): Promise<FactorInventory> {
    // One after the other: a transaction has a single connection.
    const totp = await manager.countBy(MemberTotpCredentialEntity, { memberId });
    const passkeys = await manager.countBy(MemberPasskeyEntity, { memberId });
    const recoveryCodes = await manager.countBy(MemberRecoveryCodeEntity, { memberId, usedAt: IsNull() });

    return { totp, passkeys, recoveryCodes };
  }

  /** Whether there is any credential at all, whatever is switched on right now. */
  hasAny(inventory: FactorInventory): boolean {
    return inventory.totp > 0 || inventory.passkeys > 0;
  }

  /**
   * Whether the member set up a second factor.
   *
   * Judged by what they have, not by what is switched on: removing `totp` from
   * the configuration must not quietly let everyone with TOTP in on a password.
   * Passkeys do not count where the configuration says they are not one.
   */
  hasSecondFactor(inventory: FactorInventory): boolean {
    return inventory.totp > 0 || (inventory.passkeys > 0 && this.options.passkey?.secondFactor !== false);
  }

  /** What the member can answer a challenge with, right now. */
  usableMethods(inventory: FactorInventory): readonly MultiFactorMethodName[] {
    const owned = { totp: inventory.totp, passkey: inventory.passkeys };

    return [
      ...this.enrollable.filter(method => owned[method] > 0),
      ...(this.options.recoveryCodes !== false && inventory.recoveryCodes > 0 ? (['recovery_code'] as const) : []),
    ];
  }

  emit(event: MultiFactorEvent): void {
    const { onEvent } = this.options;

    if (!onEvent) return;

    Promise.resolve()
      .then(() => onEvent(event))
      .catch((error: unknown) => {
        this.logger.error(
          `onEvent failed for "${event.type}" of member ${event.memberId}: ${error instanceof Error ? error.message : error}`,
        );
      });
  }
}
