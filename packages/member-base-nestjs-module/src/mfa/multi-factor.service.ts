import { Inject, Injectable } from '@nestjs/common';
import { DataSource, IsNull, LessThan } from 'typeorm';
import { PASSWORD_CHANNEL } from '../constants/password-channel';
import {
  MissingAccessTokenError,
  MultiFactorFailedError,
  MultiFactorMethodUnavailableError,
  MultiFactorRequiredError,
  MultiFactorSessionRejectedError,
  MultiFactorTokenError,
  SessionNotFoundError,
} from '../constants/errors/base.error';
import type { TokenPairDto } from '../dto/token-pair.dto';
import type { BaseMemberEntity } from '../models/base-member.entity';
import { AuthenticationGateway } from '../services/authentication-gateway.service';
import { MemberBaseService } from '../services/member-base.service';
import type { AuthTokenPayloadBase } from '../typings/auth-token-payload';
import type {
  LoginAuthorization,
  LoginContext,
  LoginGate,
  MultiFactorChallenge,
  MultiFactorExpectation,
  MultiFactorMethodName,
  MultiFactorProof,
  PasskeyAssertionChallenge,
  VerifiedMultiFactor,
} from '../typings/login-gate';
import {
  ACCESS_TOKEN_COOKIE_NAME,
  ACCESS_TOKEN_EXPIRATION,
  COOKIE_OPTIONS,
  REFRESH_TOKEN_COOKIE_NAME,
  REFRESH_TOKEN_EXPIRATION,
} from '../typings/member-base.tokens';
import { currentEpochSeconds } from '../utils/current-epoch-seconds';
import type { CookieOptionsConfig } from '../utils/resolve-cookie-options';
import { writeTokenCookies } from '../utils/write-token-cookies';
import { MultiFactorFlowTokenService, type VerifiedFlowToken } from './flow-token.service';
import { MultiFactorInventoryService, type FactorInventory } from './multi-factor-inventory.service';
import { MultiFactorStateService } from './multi-factor-state.service';
import {
  MEMBER_BASE_MULTI_FACTOR_OPTIONS,
  type MemberBaseMultiFactorOptions,
  type MultiFactorRequirement,
} from './multi-factor.options';
import { MemberRecoveryCodeEntity } from './models/member-recovery-code.entity';
import { MemberTotpCredentialEntity } from './models/member-totp-credential.entity';
import { affectedRows, onPrimary } from './on-primary';
import { PASSKEY_CHANNEL, PasskeyAuthProvider } from './passkey-auth.provider';
import { PasskeyService } from './passkey.service';
import { hashRecoveryCode } from './recovery-code';
import { MULTI_FACTOR_SECRET_CIPHER } from './tokens';
import { matchTotpStep } from './totp';
import type { MultiFactorSecretCipher } from './multi-factor.options';

/**
 * `amr` of a login by anything but a password that was let through only because
 * the member had no second factor to ask for. Not a registered value: without
 * it, such a session looks like one the policy asks nothing of.
 */
const SINGLE_FACTOR = 'sfa';

export const passwordChangedAtOf = (member: BaseMemberEntity): number | null =>
  member.passwordChangedAt ? new Date(member.passwordChangedAt).getTime() : null;

export interface MultiFactorLoginResult extends TokenPairDto {
  /** Where a redirect login was headed. Validated when it started, so safe to follow. */
  returnTo?: string;
}

/** The session behind an access token, once it is known to still be open. */
export interface ActiveSession {
  readonly memberId: string;
  readonly sessionId: string;
  readonly amr: readonly string[] | null;
  readonly authTime: number | null;
}

/** Everything that happens between a proven first factor and a token pair. */
@Injectable()
export class MultiFactorService implements LoginGate {
  constructor(
    @Inject(MEMBER_BASE_MULTI_FACTOR_OPTIONS)
    private readonly options: MemberBaseMultiFactorOptions,
    @Inject(DataSource)
    private readonly dataSource: DataSource,
    @Inject(MemberBaseService)
    private readonly memberBaseService: MemberBaseService,
    @Inject(AuthenticationGateway)
    gateway: AuthenticationGateway,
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
    @Inject(ACCESS_TOKEN_COOKIE_NAME)
    private readonly accessTokenCookieName: string,
    @Inject(REFRESH_TOKEN_COOKIE_NAME)
    private readonly refreshTokenCookieName: string,
    @Inject(COOKIE_OPTIONS)
    private readonly cookieOptions: CookieOptionsConfig,
    @Inject(ACCESS_TOKEN_EXPIRATION)
    private readonly accessTokenExpiration: number,
    @Inject(REFRESH_TOKEN_EXPIRATION)
    private readonly refreshTokenExpiration: number,
  ) {
    // In the constructor rather than a lifecycle hook: there is no moment at
    // which the module exists and logins are not held to it.
    memberBaseService.registerLoginGate(this);

    if (passkeys.passwordless) gateway.registerProvider(new PasskeyAuthProvider(passkeys));
  }

  async authorize(
    member: BaseMemberEntity,
    context: LoginContext,
  ): Promise<LoginAuthorization & { amr: readonly string[] }> {
    const amr = this.firstFactorMethods(context);
    // Before the factors are read. The other way round, factors enrolled in
    // between would leave a decision made without them under their version.
    const factorVersion = await this.state.factorVersionOf(member.id);
    const stillHolds = this.holdsWhile(member.id, factorVersion);

    // A passkey login has proven two factors already.
    if (amr.includes('mfa')) return { amr, stillHolds };

    const requirement = await this.requirementOf(member, context);

    if (requirement === 'never') return { amr };

    const inventory = await this.inventories.of(member.id);

    if (requirement === 'enrolled' && !this.inventories.hasSecondFactor(inventory)) {
      return { amr: amr.length ? amr : [SINGLE_FACTOR], stillHolds };
    }

    const challenge = await this.challenge(member, inventory, factorVersion, {
      purpose: context.purpose ?? 'login',
      channel: context.channel,
      amr,
      domain: context.domain,
      binding: context.binding,
      returnTo: context.returnTo,
    });

    throw new MultiFactorRequiredError(challenge);
  }

  async authorizeRefresh(member: BaseMemberEntity, claims: { amr?: readonly string[] }): Promise<void> {
    if (this.options.policy?.existingSessions !== 'enforce') return;

    const { amr } = claims;
    const singleFactor = amr?.includes(SINGLE_FACTOR) ?? false;

    // Multi-factor already, or a channel the policy asked nothing of. No claim
    // at all is a session from before this module.
    if (amr && (amr.includes('mfa') || !(singleFactor || amr.includes('pwd')))) return;

    const requirement = singleFactor ? 'enrolled' : await this.requirementOf(member, { channel: PASSWORD_CHANNEL });

    if (requirement === 'never') return;

    if (requirement === 'always' || this.inventories.hasSecondFactor(await this.inventories.of(member.id))) {
      throw new MultiFactorSessionRejectedError();
    }
  }

  async allowsAutomaticLink(memberId: string): Promise<boolean> {
    return !this.inventories.hasAny(await this.inventories.of(memberId));
  }

  beginPasskeyLogin(): Promise<PasskeyAssertionChallenge> {
    if (!this.passkeys.passwordless) throw new MultiFactorMethodUnavailableError();

    return this.passkeys.beginAssertion('anyone');
  }

  async beginPasskeyAssertion(
    mfaToken: string,
    expected: MultiFactorExpectation = { purpose: 'login' },
  ): Promise<PasskeyAssertionChallenge> {
    const { token, member } = await this.resolveChallenge(mfaToken, expected);

    this.assertEnabled('passkey');

    return this.passkeys.beginAssertion({ memberId: member.id, challengeId: token.id });
  }

  async verify(
    mfaToken: string,
    proof: MultiFactorProof,
    expected: MultiFactorExpectation,
  ): Promise<VerifiedMultiFactor> {
    // A factor enrolled during this very login moved the version the challenge
    // was issued under. The proof names the one it moved to.
    const enrolled =
      proof?.method === 'enrollment' ? this.flowTokens.verify('enrollment-proof', proof.proofToken) : null;

    const { token, member } = await this.resolveChallenge(mfaToken, expected, enrolled?.factorVersion);

    if (enrolled && (enrolled.memberId !== member.id || enrolled.challengeId !== token.id)) {
      throw new MultiFactorTokenError();
    }

    const methods = enrolled ? enrolled.amr : await this.verifyFactor(member, token, proof);

    await this.flowTokens.consume(token);

    this.inventories.emit({
      type: 'verified',
      memberId: member.id,
      purpose: token.purpose,
      channel: token.channel,
      ...(proof.method === 'enrollment' ? {} : { method: proof.method }),
    });

    return {
      member,
      amr: [...new Set([...token.amr, ...methods, 'mfa'])],
      stillHolds: this.holdsWhile(member.id, enrolled?.factorVersion ?? token.factorVersion),
      channel: token.channel,
      ...(token.domain ? { domain: token.domain } : {}),
      ...(token.returnTo ? { returnTo: token.returnTo } : {}),
      ...(token.sessionId ? { sessionId: token.sessionId } : {}),
    };
  }

  /** Finish a login that `MultiFactorRequiredError` interrupted. */
  async completeMultiFactor(
    mfaToken: string,
    proof: MultiFactorProof,
    context?: { ip?: string; userAgent?: string },
  ): Promise<MultiFactorLoginResult> {
    const { member, amr, stillHolds, channel, domain, returnTo } = await this.verify(mfaToken, proof, {
      purpose: 'login',
    });

    const tokenPair = await this.memberBaseService.issueTokenPair(member, {
      domain,
      ip: context?.ip,
      userAgent: context?.userAgent,
      amr,
      stillHolds,
    });

    return {
      ...tokenPair,
      ...(channel === PASSWORD_CHANNEL ? this.memberBaseService.passwordStatusOf(member) : {}),
      ...(returnTo ? { returnTo } : {}),
    };
  }

  /**
   * Ask a signed-in member for their second factor again, before something
   * sensitive. Pass the payload the guard put on the request.
   */
  async beginStepUp(payload: AuthTokenPayloadBase | null | undefined): Promise<MultiFactorChallenge> {
    const session = await this.requireActiveSession(payload);
    const member = await this.memberBaseService.findByIdOnPrimary(session.memberId);

    if (!member) throw new MultiFactorTokenError();

    const factorVersion = await this.state.factorVersionOf(member.id);
    const inventory = await this.inventories.of(member.id);

    // Enrolling is not stepping up: it would let whoever holds an access token
    // turn it into a multi-factor session with a factor of their own.
    if (!this.inventories.usableMethods(inventory).length) throw new MultiFactorMethodUnavailableError();

    return this.challenge(member, inventory, factorVersion, {
      purpose: 'step_up',
      channel: PASSWORD_CHANNEL,
      amr: (session.amr ?? []).filter(method => method !== 'mfa'),
      sessionId: session.sessionId,
    });
  }

  /**
   * Finish a step-up. The same session gets a new pair, now multi-factor and
   * freshly authenticated; the refresh token it held stops working, so the
   * client has to store this one.
   */
  async completeStepUp(
    payload: AuthTokenPayloadBase | null | undefined,
    mfaToken: string,
    proof: MultiFactorProof,
  ): Promise<TokenPairDto> {
    const session = await this.requireActiveSession(payload);

    if (proof?.method === 'enrollment') throw new MultiFactorTokenError();

    const { token } = await this.resolveChallenge(mfaToken, { purpose: 'step_up' });

    if (token.memberId !== session.memberId || token.sessionId !== session.sessionId) throw new MultiFactorTokenError();

    const { member, amr } = await this.verify(mfaToken, proof, { purpose: 'step_up' });

    return this.memberBaseService.reissueSessionTokens(member.id, session.sessionId, {
      authTime: currentEpochSeconds(),
      amr,
    });
  }

  /** Write a pair as the cookies the guard reads, for an application in `cookieMode`. */
  writeTokenCookies(
    req: Parameters<typeof writeTokenCookies>[0],
    res: Parameters<typeof writeTokenCookies>[1],
    tokenPair: TokenPairDto,
  ): void {
    writeTokenCookies(req, res, tokenPair, {
      accessTokenCookieName: this.accessTokenCookieName,
      refreshTokenCookieName: this.refreshTokenCookieName,
      cookieOptions: this.cookieOptions,
      accessTokenExpiration: this.accessTokenExpiration,
      refreshTokenExpiration: this.refreshTokenExpiration,
    });
  }

  /**
   * The session an access token names, if it is still open.
   *
   * The guard does not ask, because an access token is short-lived. Enrolling a
   * factor or raising a session outlives it, so here a logout has to count.
   */
  async requireActiveSession(payload: AuthTokenPayloadBase | null | undefined): Promise<ActiveSession> {
    if (!payload?.id) throw new MissingAccessTokenError();

    if (typeof payload.sid !== 'string' || !(await this.memberBaseService.isSessionActive(payload.id, payload.sid))) {
      throw new SessionNotFoundError();
    }

    return {
      memberId: payload.id,
      sessionId: payload.sid,
      amr: Array.isArray(payload.amr) ? (payload.amr as string[]) : null,
      authTime: typeof payload.authTime === 'number' ? payload.authTime : null,
    };
  }

  /**
   * Check a challenge against the member as they are now. A changed password,
   * a changed set of factors or an archived member voids it.
   */
  async resolveChallenge(
    mfaToken: string,
    expected: MultiFactorExpectation | null,
    factorVersion?: number,
  ): Promise<{ token: VerifiedFlowToken<'challenge'>; member: BaseMemberEntity }> {
    const token = this.flowTokens.verify('challenge', mfaToken);

    if (expected && (token.purpose !== expected.purpose || token.binding !== expected.binding)) {
      throw new MultiFactorTokenError();
    }

    const member = await this.memberBaseService.findByIdOnPrimary(token.memberId);

    if (!member || passwordChangedAtOf(member) !== token.passwordChangedAt) throw new MultiFactorTokenError();

    if ((await this.state.factorVersionOf(member.id)) !== (factorVersion ?? token.factorVersion)) {
      throw new MultiFactorTokenError();
    }

    return { token, member };
  }

  /** What to record as proven. An external source's own claims are not repeated as ours. */
  private firstFactorMethods({ channel, identity }: LoginContext): readonly string[] {
    if (channel === PASSWORD_CHANNEL) return ['pwd'];

    return channel === PASSKEY_CHANNEL ? (identity?.amr ?? []) : [];
  }

  private async requirementOf(member: BaseMemberEntity, context: LoginContext): Promise<MultiFactorRequirement> {
    const { channel, identity, ip, userAgent } = context;
    const policy = this.options.policy;
    const resolved = await policy?.resolve?.({ member, channel, identity, ip, userAgent });

    if (resolved) return resolved;

    const configured = policy?.channels?.[channel];

    if (configured) return configured;

    // Only an identity from elsewhere has an upstream that could have asked for
    // a second factor. A provider that names the member itself checked a local
    // credential; a caller that passes no identity has not said, so no.
    return !identity || identity.memberId || channel === PASSWORD_CHANNEL
      ? 'enrolled'
      : (policy?.otherChannels ?? 'never');
  }

  private holdsWhile(memberId: string, factorVersion: number): () => Promise<boolean> {
    return async () => (await this.state.factorVersionOf(memberId)) === factorVersion;
  }

  /** `factorVersion` must have been read before `inventory`. */
  private async challenge(
    member: BaseMemberEntity,
    inventory: FactorInventory,
    factorVersion: number,
    claims: Pick<
      VerifiedFlowToken<'challenge'>,
      'purpose' | 'channel' | 'amr' | 'domain' | 'binding' | 'returnTo' | 'sessionId'
    >,
  ): Promise<MultiFactorChallenge> {
    const methods = this.inventories.usableMethods(inventory);
    const enrollableMethods = methods.length ? [] : this.inventories.enrollable;

    // Nothing to answer with, yet there are credentials the configuration no
    // longer accepts (or only accepts on their own). Letting the member enrol
    // here would let a password alone replace them.
    if (!methods.length && (this.inventories.hasAny(inventory) || !enrollableMethods.length)) {
      throw new MultiFactorMethodUnavailableError();
    }

    const mfaToken = this.flowTokens.sign('challenge', {
      ...claims,
      memberId: member.id,
      passwordChangedAt: passwordChangedAtOf(member),
      factorVersion,
      enrollmentAllowed: !methods.length,
    });

    this.inventories.emit({
      type: 'challenged',
      memberId: member.id,
      purpose: claims.purpose,
      channel: claims.channel,
    });

    return {
      mfaToken,
      expiresIn: this.flowTokens.expiresIn,
      methods,
      enrollmentRequired: !methods.length,
      enrollableMethods,
    };
  }

  private assertEnabled(method: MultiFactorMethodName): void {
    const enabled =
      method === 'recovery_code' ? this.options.recoveryCodes !== false : this.inventories.enrollable.includes(method);

    if (!enabled) throw new MultiFactorMethodUnavailableError();
  }

  private async verifyFactor(
    member: BaseMemberEntity,
    token: VerifiedFlowToken<'challenge'>,
    proof: MultiFactorProof,
  ): Promise<readonly string[]> {
    switch (proof?.method) {
      case 'totp':
        this.assertEnabled('totp');

        await this.verifyTotp(member.id, proof.code);

        return ['otp'];

      case 'recovery_code':
        this.assertEnabled('recovery_code');

        await this.verifyRecoveryCode(member.id, proof.code);

        return ['otp'];

      case 'passkey': {
        this.assertEnabled('passkey');

        const { amr } = await this.passkeys
          .verifyAssertion({ memberId: member.id, challengeId: token.id }, proof.challengeToken, proof.response)
          .catch((error: unknown) => {
            if (error instanceof MultiFactorFailedError) {
              this.inventories.emit({ type: 'failed', memberId: member.id, method: 'passkey' });
            }

            throw error;
          });

        await this.state.clearAttempts(member.id);

        return amr;
      }

      default:
        throw new MultiFactorMethodUnavailableError();
    }
  }

  private async verifyTotp(memberId: string, code: string): Promise<void> {
    const credentials = await onPrimary(this.dataSource, manager =>
      manager.findBy(MemberTotpCredentialEntity, { memberId }),
    );

    const { cipher } = this;

    if (!credentials.length || !cipher) throw new MultiFactorMethodUnavailableError();

    // Before the guess is counted: a key store that is down is not a wrong code.
    const candidates = await Promise.all(
      credentials.map(async ({ id, secret }) => ({ id, secret: await cipher.decrypt(secret, memberId) })),
    );

    const { locks } = await this.state.claimAttempt(memberId);

    for (const { id, secret } of candidates) {
      const step = matchTotpStep(secret, code, this.options.totp?.window ?? 1);

      if (step !== null && (await this.spendStep(id, step))) {
        await this.state.clearAttempts(memberId);

        return;
      }
    }

    this.inventories.emit({ type: 'failed', memberId, method: 'totp' });

    if (locks) this.inventories.emit({ type: 'locked', memberId, method: 'totp' });

    throw new MultiFactorFailedError();
  }

  /** True for the first use of a step only, however many requests carry the same code. */
  private async spendStep(credentialId: string, step: number): Promise<boolean> {
    const result = await this.dataSource.manager.update(
      MemberTotpCredentialEntity,
      { id: credentialId, lastUsedStep: LessThan(step) },
      { lastUsedStep: step, lastUsedAt: new Date() },
    );

    return affectedRows(result) === 1;
  }

  private async verifyRecoveryCode(memberId: string, code: string): Promise<void> {
    const result = await this.dataSource.manager.update(
      MemberRecoveryCodeEntity,
      { memberId, codeHash: hashRecoveryCode(memberId, code), usedAt: IsNull() },
      { usedAt: new Date() },
    );

    if (affectedRows(result) !== 1) {
      this.inventories.emit({ type: 'failed', memberId, method: 'recovery_code' });

      throw new MultiFactorFailedError();
    }

    await this.state.clearAttempts(memberId);
  }
}
