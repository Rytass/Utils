import { Inject, Injectable, Logger } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import {
  InvalidPasswordError,
  MultiFactorCredentialLimitError,
  MultiFactorCredentialNotFoundError,
  MultiFactorFailedError,
  MultiFactorMethodUnavailableError,
  MultiFactorStepUpRequiredError,
  MultiFactorTokenError,
  SessionNotFoundError,
} from '../constants/errors/base.error';
import type { BaseMemberEntity } from '../models/base-member.entity';
import { MemberBaseService } from '../services/member-base.service';
import type { AuthTokenPayloadBase } from '../typings/auth-token-payload';
import type { MultiFactorEnrollableMethod } from '../typings/login-gate';
import { currentEpochSeconds } from '../utils/current-epoch-seconds';
import { isMissing } from '../utils/is-missing';
import { MultiFactorFlowTokenService, type EnrollmentClaims } from './flow-token.service';
import { MultiFactorInventoryService } from './multi-factor-inventory.service';
import { MultiFactorStateService } from './multi-factor-state.service';
import {
  MEMBER_BASE_MULTI_FACTOR_OPTIONS,
  type MemberBaseMultiFactorOptions,
  type MultiFactorSecretCipher,
} from './multi-factor.options';
import { MultiFactorService, passwordChangedAtOf } from './multi-factor.service';
import { MemberPasskeyEntity } from './models/member-passkey.entity';
import { MemberRecoveryCodeEntity } from './models/member-recovery-code.entity';
import { MemberTotpCredentialEntity } from './models/member-totp-credential.entity';
import { affectedRows } from './on-primary';
import { PasskeyService } from './passkey.service';
import { generateRecoveryCodes, hashRecoveryCode } from './recovery-code';
import { MULTI_FACTOR_SECRET_CIPHER } from './tokens';
import { buildOtpauthUri, generateTotpSecret, matchTotpStep } from './totp';

/**
 * Who is changing a member's factors.
 *
 * - Signed in: the payload the guard put on the request. A member without any
 *   factor confirms with their `password` as well — an access token alone must
 *   not be enough to plant one. Signed in through an external source, where
 *   there is no password to ask for, a recent login takes its place.
 * - During a login that demands a first factor: the `mfaToken`.
 */
export type MultiFactorActor =
  | { readonly payload: AuthTokenPayloadBase | null | undefined; readonly password?: string; readonly ip?: string }
  | { readonly mfaToken: string };

export interface TotpEnrollment {
  /** Hand back with the first code. */
  readonly enrollmentToken: string;
  /** For typing in by hand. Shown once; not retrievable later. */
  readonly secret: string;
  /** Render this as a QR code. */
  readonly otpauthUri: string;
}

export interface PasskeyEnrollment {
  readonly enrollmentToken: string;
  /** `PublicKeyCredentialCreationOptionsJSON`, to hand to the browser as is. */
  readonly options: unknown;
}

export interface EnrolledFactor {
  readonly id: string;
  readonly method: MultiFactorEnrollableMethod;
  /** Set when codes were generated along with it. Show them now; only hashes are kept. */
  readonly recoveryCodes: readonly string[] | null;
  /**
   * Set when enrolled during a login: complete it with
   * `{ method: 'enrollment', proofToken }` instead of asking for another code.
   */
  readonly proofToken: string | null;
}

export interface MultiFactorCredentialView {
  readonly id: string;
  readonly method: MultiFactorEnrollableMethod;
  readonly name: string | null;
  readonly createdAt: Date;
  readonly lastUsedAt: Date | null;
  /** Passkeys only: whether it is synced to the member's other devices. */
  readonly backedUp?: boolean;
  /** Passkeys only: the model of the authenticator. */
  readonly aaguid?: string;
}

export interface MultiFactorOverview {
  readonly credentials: readonly MultiFactorCredentialView[];
  readonly recoveryCodesRemaining: number;
}

interface AuthorizedChange {
  readonly member: BaseMemberEntity;
  readonly claims: Omit<EnrollmentClaims, 'name'>;
}

const DEFAULT_MAX_AUTH_AGE = 600;
const DEFAULT_RECOVERY_CODES = 10;

const entityOf = (
  method: MultiFactorEnrollableMethod,
): typeof MemberTotpCredentialEntity | typeof MemberPasskeyEntity =>
  method === 'totp' ? MemberTotpCredentialEntity : MemberPasskeyEntity;

/** Adding, listing and removing a member's factors. */
@Injectable()
export class MultiFactorEnrollmentService {
  private readonly logger = new Logger(MultiFactorEnrollmentService.name);

  constructor(
    @Inject(MEMBER_BASE_MULTI_FACTOR_OPTIONS)
    private readonly options: MemberBaseMultiFactorOptions,
    @Inject(DataSource)
    private readonly dataSource: DataSource,
    @Inject(MemberBaseService)
    private readonly memberBaseService: MemberBaseService,
    @Inject(MultiFactorService)
    private readonly multiFactor: MultiFactorService,
    @Inject(MultiFactorFlowTokenService)
    private readonly flowTokens: MultiFactorFlowTokenService,
    @Inject(MultiFactorStateService)
    private readonly state: MultiFactorStateService,
    @Inject(MultiFactorInventoryService)
    private readonly inventories: MultiFactorInventoryService,
    @Inject(PasskeyService)
    private readonly passkeys: PasskeyService,
    @Inject(MULTI_FACTOR_SECRET_CIPHER)
    private readonly cipher: MultiFactorSecretCipher | null,
  ) {}

  /** Nothing is stored until the first code is confirmed, so an abandoned attempt leaves nothing behind. */
  async beginTotpEnrollment(actor: MultiFactorActor, options?: { name?: string }): Promise<TotpEnrollment> {
    const { totp } = this.options;

    if (!totp || !this.cipher) throw new MultiFactorMethodUnavailableError();

    const { member, claims } = await this.authorize(actor);
    const secret = generateTotpSecret();

    return {
      enrollmentToken: this.flowTokens.sign('totp-enrollment', {
        ...claims,
        name: options?.name ?? null,
        secret: await this.cipher.encrypt(secret, member.id),
      }),
      secret,
      otpauthUri: buildOtpauthUri({
        issuer: totp.issuer,
        account: totp.accountLabel?.(member) ?? member.account,
        secret,
      }),
    };
  }

  async confirmTotpEnrollment(enrollmentToken: string, code: string): Promise<EnrolledFactor> {
    const { totp } = this.options;

    if (!totp || !this.cipher) throw new MultiFactorMethodUnavailableError();

    const token = this.flowTokens.verify('totp-enrollment', enrollmentToken);

    await this.assertStillAuthorized(token);

    const step = matchTotpStep(await this.cipher.decrypt(token.secret, token.memberId), code, totp.window ?? 1);

    if (step === null) throw new MultiFactorFailedError();

    return this.enroll('totp', token, ['otp'], async manager => {
      const { identifiers } = await manager.insert(MemberTotpCredentialEntity, {
        memberId: token.memberId,
        name: token.name,
        secret: token.secret,
        // The code just shown is spent; it does not also sign the member in.
        lastUsedStep: step,
        lastUsedAt: null,
      });

      return String(identifiers[0].id);
    });
  }

  async beginPasskeyEnrollment(actor: MultiFactorActor, options?: { name?: string }): Promise<PasskeyEnrollment> {
    // During a login only a second factor helps; one for signing in alone does not.
    if ('mfaToken' in actor && !this.inventories.enrollable.includes('passkey')) {
      throw new MultiFactorMethodUnavailableError();
    }

    if (!this.options.passkey) throw new MultiFactorMethodUnavailableError();

    const { member, claims } = await this.authorize(actor);
    const { options: creationOptions, challenge } = await this.passkeys.registrationOptions(member);

    return {
      enrollmentToken: this.flowTokens.sign('passkey-enrollment', {
        ...claims,
        name: options?.name ?? null,
        challenge,
      }),
      options: creationOptions,
    };
  }

  async confirmPasskeyEnrollment(enrollmentToken: string, response: unknown): Promise<EnrolledFactor> {
    const token = this.flowTokens.verify('passkey-enrollment', enrollmentToken);

    await this.assertStillAuthorized(token);

    const passkey = await this.passkeys.verifyRegistration(token.challenge, response);
    const amr = [passkey.deviceType === 'singleDevice' ? 'hwk' : 'swk'];

    return this.enroll('passkey', token, amr, async manager => {
      // Asked rather than left to the unique index: a violation would abort the
      // transaction and surface as a database error.
      if (await manager.existsBy(MemberPasskeyEntity, { credentialId: passkey.credentialId })) {
        throw new MultiFactorFailedError();
      }

      const { identifiers } = await manager.insert(MemberPasskeyEntity, {
        ...passkey,
        memberId: token.memberId,
        name: token.name,
        lastUsedAt: null,
      });

      return String(identifiers[0].id);
    });
  }

  async listFactors(memberId: string): Promise<MultiFactorOverview> {
    // Without an id the reads below would answer with every member's factors.
    if (isMissing(memberId)) return { credentials: [], recoveryCodesRemaining: 0 };

    const [totp, passkeys, { recoveryCodes }] = await Promise.all([
      this.dataSource.manager.findBy(MemberTotpCredentialEntity, { memberId }),
      this.dataSource.manager.findBy(MemberPasskeyEntity, { memberId }),
      this.inventories.of(memberId),
    ]);

    // Field by field: the rows carry secrets and keys.
    return {
      credentials: [
        ...totp.map(({ id, name, createdAt, lastUsedAt }) => ({
          id,
          method: 'totp' as const,
          name,
          createdAt,
          lastUsedAt,
        })),
        ...passkeys.map(({ id, name, createdAt, lastUsedAt, backedUp, aaguid }) => ({
          id,
          method: 'passkey' as const,
          name,
          createdAt,
          lastUsedAt,
          backedUp,
          aaguid,
        })),
      ],
      recoveryCodesRemaining: recoveryCodes,
    };
  }

  /** Pass the id your guard authenticated. A factor of anyone else is reported as not found. */
  async renameFactor(
    memberId: string,
    factor: { method: MultiFactorEnrollableMethod; id: string },
    name: string | null,
  ): Promise<void> {
    const result = await this.dataSource.manager.update(entityOf(factor.method), { id: factor.id, memberId }, { name });

    if (affectedRows(result) !== 1) throw new MultiFactorCredentialNotFoundError();
  }

  /** Removing the last one also removes the recovery codes, which stand in for it. */
  async removeFactor(
    actor: MultiFactorActor,
    factor: { method: MultiFactorEnrollableMethod; id: string },
  ): Promise<void> {
    const { member, claims } = await this.authorize(actor);

    await this.state.changeFactors(member.id, claims.factorVersion, async manager => {
      const removed = await manager.delete(entityOf(factor.method), { id: factor.id, memberId: member.id });

      if (affectedRows(removed) !== 1) throw new MultiFactorCredentialNotFoundError();

      if (!this.inventories.hasSecondFactor(await this.inventories.read(manager, member.id))) {
        await manager.delete(MemberRecoveryCodeEntity, { memberId: member.id });
      }
    });

    await this.revokeOtherSessions(member.id, claims.sessionId);

    this.inventories.emit({ type: 'removed', memberId: member.id, method: factor.method });
  }

  /** Replaces every code, used or not. */
  async regenerateRecoveryCodes(actor: MultiFactorActor): Promise<readonly string[]> {
    if (this.options.recoveryCodes === false) throw new MultiFactorMethodUnavailableError();

    const { member, claims } = await this.authorize(actor);

    const codes = await this.state.changeFactors(member.id, claims.factorVersion, async manager => {
      if (!this.inventories.hasSecondFactor(await this.inventories.read(manager, member.id))) {
        throw new MultiFactorMethodUnavailableError();
      }

      return this.replaceRecoveryCodes(manager, member.id);
    });

    this.inventories.emit({ type: 'recovery_codes_regenerated', memberId: member.id });

    return codes;
  }

  /**
   * Take every factor off a member and sign them out everywhere.
   *
   * For an administrator helping someone who lost their device. It asks no
   * questions: guard the route, and establish who is asking some other way.
   */
  async resetMember(memberId: string): Promise<void> {
    await this.state.changeFactors(memberId, null, async manager => {
      await manager.delete(MemberTotpCredentialEntity, { memberId });
      await manager.delete(MemberPasskeyEntity, { memberId });
      await manager.delete(MemberRecoveryCodeEntity, { memberId });
    });

    await this.state.clearAttempts(memberId);
    await this.memberBaseService.revokeAllSessions(memberId, { reason: 'admin' });

    this.inventories.emit({ type: 'reset', memberId });
  }

  private async authorize(actor: MultiFactorActor): Promise<AuthorizedChange> {
    if ('mfaToken' in actor) {
      const { token, member } = await this.multiFactor.resolveChallenge(actor.mfaToken, null);

      if (!token.enrollmentAllowed) throw new MultiFactorStepUpRequiredError();

      return {
        member,
        claims: {
          memberId: member.id,
          factorVersion: token.factorVersion,
          passwordChangedAt: token.passwordChangedAt,
          sessionId: null,
          challengeId: token.id,
        },
      };
    }

    const session = await this.multiFactor.requireActiveSession(actor.payload);
    const member = await this.memberBaseService.findByIdOnPrimary(session.memberId);

    if (!member) throw new SessionNotFoundError();

    // Before the factors are read: whatever changes after this voids the token.
    const factorVersion = await this.state.factorVersionOf(member.id);

    const recent =
      session.authTime !== null &&
      session.authTime >= currentEpochSeconds() - (this.options.management?.maxAuthAge ?? DEFAULT_MAX_AUTH_AGE);

    if (this.inventories.hasAny(await this.inventories.of(member.id))) {
      if (!recent || !session.amr?.includes('mfa')) throw new MultiFactorStepUpRequiredError();
    } else if (!session.amr || session.amr.includes('pwd')) {
      // No claim is a session from before multi-factor was on; ask to be safe.
      await this.confirmPassword(member, actor.password, actor.ip);
    } else if (!recent) {
      throw new MultiFactorStepUpRequiredError('Sign in again to set up a second factor');
    }

    return {
      member,
      claims: {
        memberId: member.id,
        factorVersion,
        passwordChangedAt: passwordChangedAtOf(member),
        sessionId: session.sessionId,
        challengeId: null,
      },
    };
  }

  private async confirmPassword(member: BaseMemberEntity, password: string | undefined, ip?: string): Promise<void> {
    if (typeof password !== 'string' || !password) {
      throw new MultiFactorStepUpRequiredError('Confirm your password to set up a second factor');
    }

    // The same check a login makes, with its counter: this is not another
    // place to guess passwords at.
    const confirmed = await this.memberBaseService.verifyCredentials(member.account, password, { ip });

    if (confirmed.id !== member.id) throw new InvalidPasswordError();
  }

  /** What allowed the enrolment to begin still has to hold when it ends. */
  private async assertStillAuthorized(claims: EnrollmentClaims): Promise<void> {
    const member = await this.memberBaseService.findByIdOnPrimary(claims.memberId);

    if (!member || passwordChangedAtOf(member) !== claims.passwordChangedAt) throw new MultiFactorTokenError();

    if (claims.sessionId && !(await this.memberBaseService.isSessionActive(member.id, claims.sessionId))) {
      throw new SessionNotFoundError();
    }
  }

  private async enroll(
    method: MultiFactorEnrollableMethod,
    claims: EnrollmentClaims,
    amr: readonly string[],
    insert: (manager: EntityManager) => Promise<string>,
  ): Promise<EnrolledFactor> {
    const { memberId } = claims;

    const limit =
      method === 'totp' ? (this.options.totp?.maxCredentials ?? 1) : (this.options.passkey?.maxCredentials ?? 10);

    // The version check inside also makes the enrolment token single-use.
    const { id, recoveryCodes } = await this.state.changeFactors(memberId, claims.factorVersion, async manager => {
      const before = await this.inventories.read(manager, memberId);

      // Enrolling during a login is for a member with nothing. Whatever the
      // challenge was issued under, that is settled here, under the lock.
      if (claims.challengeId && this.inventories.hasAny(before)) throw new MultiFactorTokenError();

      if ((method === 'totp' ? before.totp : before.passkeys) >= limit) throw new MultiFactorCredentialLimitError();

      const enrolledId = await insert(manager);

      const needsCodes =
        this.options.recoveryCodes !== false &&
        !this.inventories.hasSecondFactor(before) &&
        this.inventories.enrollable.includes(method);

      return { id: enrolledId, recoveryCodes: needsCodes ? await this.replaceRecoveryCodes(manager, memberId) : null };
    });

    await this.revokeOtherSessions(memberId, claims.sessionId);

    this.inventories.emit({ type: 'enrolled', memberId, method });

    return {
      id,
      method,
      recoveryCodes,
      proofToken: claims.challengeId
        ? this.flowTokens.sign('enrollment-proof', {
            memberId,
            challengeId: claims.challengeId,
            factorVersion: claims.factorVersion + 1,
            amr,
          })
        : null,
    };
  }

  private async replaceRecoveryCodes(manager: EntityManager, memberId: string): Promise<readonly string[]> {
    const { recoveryCodes } = this.options;
    const codes = generateRecoveryCodes((recoveryCodes && recoveryCodes.count) || DEFAULT_RECOVERY_CODES);

    await manager.delete(MemberRecoveryCodeEntity, { memberId });

    await manager.insert(
      MemberRecoveryCodeEntity,
      codes.map(code => ({ memberId, codeHash: hashRecoveryCode(memberId, code), usedAt: null })),
    );

    return codes;
  }

  /** The factors have changed by now, so a failure is logged: reporting it would invite a pointless retry. */
  private async revokeOtherSessions(memberId: string, keepSessionId: string | null): Promise<void> {
    if (this.options.management?.revokeOtherSessions === false) return;

    try {
      await this.memberBaseService.revokeAllSessions(memberId, {
        reason: 'multi_factor_changed',
        ...(keepSessionId ? { exceptSessionId: keepSessionId } : {}),
      });
    } catch (error) {
      this.logger.error(
        `The factors of member ${memberId} changed but their other sessions could not be revoked: ` +
          `${error instanceof Error ? error.message : error}`,
      );
    }
  }
}
