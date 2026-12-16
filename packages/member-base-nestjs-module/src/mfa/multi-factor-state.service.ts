import { Inject, Injectable } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { MultiFactorLockedError, MultiFactorTokenError } from '../constants/errors/base.error';
import { MEMBER_BASE_MULTI_FACTOR_OPTIONS, type MemberBaseMultiFactorOptions } from './multi-factor.options';
import { MemberMultiFactorStateEntity } from './models/member-multi-factor-state.entity';
import { affectedRows, onPrimary } from './on-primary';

/** Attempts at counting one guess while others are being counted. */
const CLAIM_RETRIES = 10;

@Injectable()
export class MultiFactorStateService {
  private readonly attempts: number;
  private readonly seconds: number;
  private readonly maxSeconds: number;
  private readonly maxConsecutiveFailures: number;

  constructor(
    @Inject(DataSource)
    private readonly dataSource: DataSource,
    @Inject(MEMBER_BASE_MULTI_FACTOR_OPTIONS)
    options: MemberBaseMultiFactorOptions,
  ) {
    this.attempts = options.lockout?.attempts ?? 5;
    this.seconds = options.lockout?.seconds ?? 900;
    this.maxSeconds = options.lockout?.maxSeconds ?? 86400;
    this.maxConsecutiveFailures = options.lockout?.maxConsecutiveFailures ?? 100;
  }

  async factorVersionOf(memberId: string): Promise<number> {
    const state = await onPrimary(this.dataSource, manager =>
      manager.findOneBy(MemberMultiFactorStateEntity, { memberId }),
    );

    return state?.factorVersion ?? 0;
  }

  /**
   * Count one guess, before the code is looked at, so that a burst of
   * concurrent ones cannot all be tried on the same reading of the counter.
   *
   * Compare-and-set: the update applies only to the count that was read.
   * Resolves to whether this guess, if wrong, locks the member.
   */
  async claimAttempt(memberId: string): Promise<{ locks: boolean }> {
    await this.ensure(memberId);

    for (let retry = 0; retry < CLAIM_RETRIES; retry += 1) {
      const state = await onPrimary(this.dataSource, manager =>
        manager.findOneByOrFail(MemberMultiFactorStateEntity, { memberId }),
      );

      if (state.failedAttempts >= this.maxConsecutiveFailures) throw new MultiFactorLockedError(null);

      if (state.lockedUntil && new Date(state.lockedUntil).getTime() > Date.now()) {
        throw new MultiFactorLockedError(new Date(state.lockedUntil));
      }

      const failedAttempts = state.failedAttempts + 1;
      const lockedUntil = this.lockAfter(failedAttempts);

      const claimed = affectedRows(
        await this.dataSource.manager.update(
          MemberMultiFactorStateEntity,
          { memberId, failedAttempts: state.failedAttempts },
          { failedAttempts, lockedUntil },
        ),
      );

      if (claimed === 1) {
        return { locks: lockedUntil !== null || failedAttempts >= this.maxConsecutiveFailures };
      }
    }

    // Only reached under a flood of guesses for one member. Not trying this
    // one is the answer that cannot be taken advantage of.
    throw new MultiFactorLockedError(new Date(Date.now() + 1000));
  }

  async clearAttempts(memberId: string): Promise<void> {
    await this.dataSource.manager.update(
      MemberMultiFactorStateEntity,
      { memberId },
      { failedAttempts: 0, lockedUntil: null },
    );
  }

  /**
   * Change a member's factors: everything in `change`, or nothing.
   *
   * `expectedVersion` is the version the caller's decision was made under. If
   * the factors changed since, the decision is void. Null skips that check.
   */
  async changeFactors<T>(
    memberId: string,
    expectedVersion: number | null,
    change: (manager: EntityManager) => Promise<T>,
  ): Promise<T> {
    await this.ensure(memberId);

    return this.dataSource.transaction(async manager => {
      // First, so that its row lock serialises every change to this member.
      const moved = affectedRows(
        await manager.increment(
          MemberMultiFactorStateEntity,
          { memberId, ...(expectedVersion === null ? {} : { factorVersion: expectedVersion }) },
          'factorVersion',
          1,
        ),
      );

      if (moved !== 1) throw new MultiFactorTokenError();

      return change(manager);
    });
  }

  private lockAfter(failedAttempts: number): Date | null {
    if (failedAttempts % this.attempts !== 0) return null;

    const doubled = this.seconds * 2 ** (failedAttempts / this.attempts - 1);

    return new Date(Date.now() + Math.min(doubled, this.maxSeconds) * 1000);
  }

  private async ensure(memberId: string): Promise<void> {
    await this.dataSource
      .createQueryBuilder()
      .insert()
      .into(MemberMultiFactorStateEntity)
      .values({ memberId })
      .orIgnore()
      .execute();
  }
}
