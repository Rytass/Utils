import { randomUUID } from 'node:crypto';
import { BadRequestException, Inject, Injectable, Logger, OnApplicationBootstrap, Optional } from '@nestjs/common';
import { DeepPartial, FindOptionsWhere, LessThan, MoreThan, Repository } from 'typeorm';
import { hash, verify } from 'argon2';
import { BaseMemberEntity } from '../models/base-member.entity';
import {
  ACCESS_TOKEN_EXPIRATION,
  ACCESS_TOKEN_SECRET,
  CUSTOMIZED_JWT_PAYLOAD,
  FORCE_REJECT_LOGIN_ON_PASSWORD_EXPIRED,
  LOGIN_FAILED_AUTO_UNLOCK_SECONDS,
  LOGIN_FAILED_BAN_THRESHOLD,
  LOGIN_LOG_ENABLED,
  LOGIN_LOG_RECORD_IP,
  MEMBER_BASE_MODULE_OPTIONS,
  PASSWORD_HASH_OPTIONS,
  ONLY_RESET_REFRESH_TOKEN_EXPIRATION_BY_PASSWORD,
  PASSWORD_AGE_LIMIT_IN_DAYS,
  REFRESH_TOKEN_EXPIRATION,
  REFRESH_TOKEN_SECRET,
  RESET_PASSWORD_TOKEN_EXPIRATION,
  RESET_PASSWORD_TOKEN_SECRET,
  RESOLVED_MEMBER_REPO,
  TOKEN_POLICY_RESOLVER,
} from '../typings/member-base.tokens';
import jwt from 'jsonwebtoken';
import type { AuthTokenPayloadBase } from '../typings/auth-token-payload';
import type { SignTokenOptions } from '../typings/sign-token-options';
import { currentEpochSeconds } from '../utils/current-epoch-seconds';
import { isMissing } from '../utils/is-missing';
import { isUniqueViolation } from '../utils/is-unique-violation';
import { createTokenPolicyResolver } from '../utils/create-token-policy-resolver';
import type { TokenPolicy, TokenPolicyResolver } from '../typings/token-policy';
import { toStorableCidr } from '../utils/to-inet-cidr';
import type { PasswordHashOptions } from '../typings/password-hash-options';
import { MemberLoginLogEntity, MemberLoginLogRepo } from '../models/member-login-log.entity';
import { TokenPairDto } from '../dto/token-pair.dto';
import { MemberBaseModuleOptionsDTO } from '../typings/member-base-module-options.dto';
import { PasswordValidatorService } from './password-validator.service';
import { MemberSessionService, type RevokeAllSessionsOptions } from './member-session.service';
import type { MemberSessionEntity, MemberSessionRevokedReason } from '../models/member-session.entity';
import type { SessionContext, SessionTokenBinding } from '../typings/session-tracking-options';
import type { LoginAuthorization, LoginContext, LoginGate } from '../typings/login-gate';
import { PASSWORD_CHANNEL } from '../constants/password-channel';
import { MemberPasswordHistoryEntity, MemberPasswordHistoryRepo } from '../models/member-password-history.entity';
import {
  InvalidPasswordError,
  InvalidToken,
  MemberAlreadyExistedError,
  MemberBannedError,
  MemberNotFoundError,
  MultiFactorNotConsideredError,
  MultiFactorTokenError,
  PasswordChangedError,
  PasswordDoesNotMeetPolicyError,
  PasswordExpiredError,
  PasswordShouldUpdatePasswordError,
  PasswordValidationError,
  SessionNotFoundError,
} from '../constants/errors/base.error';

/**
 * Resolve the authTime claim fragment for a token payload.
 *
 * Omitted options mean "authenticating right now"; an explicit null means the
 * authentication time is unknown (a refresh of a token issued before the claim
 * existed) and the claim must stay absent rather than be invented.
 */
/** A timestamp column as epoch milliseconds, or null; tolerant of string-typed parsers. */
const epochMsOrNull = (value: Date | string | null | undefined): number | null =>
  value === null || value === undefined ? null : new Date(value).getTime();

const resolveAuthTimeClaim = (options?: SignTokenOptions): { authTime?: number } =>
  options?.authTime === null ? {} : { authTime: options?.authTime ?? currentEpochSeconds() };

export interface IssueTokenPairOptions extends SessionContext {
  /** See `SignTokenOptions.authTime`. */
  authTime?: number | null;
  /** See `SignTokenOptions.amr`. */
  amr?: readonly string[];
  /** See `SignTokenOptions.multiFactor`. */
  multiFactor?: 'bypass';
  /** From `authorizeLogin`; pass it on together with `amr`. Checked once the session is open. */
  stillHolds?: LoginAuthorization['stillHolds'];
}

const toSignOptions = (session: SessionTokenBinding, options?: IssueTokenPairOptions): SignTokenOptions => ({
  session,
  ...(options?.authTime === undefined ? {} : { authTime: options.authTime }),
  ...(options?.amr === undefined ? {} : { amr: options.amr }),
  ...(options?.multiFactor === undefined ? {} : { multiFactor: options.multiFactor }),
});

export interface ReissueSessionTokensOptions {
  /** Casbin domain for the new pair. default: the one the session was opened with. */
  domain?: string;
  /**
   * `authTime` to stamp on the new pair.
   *
   * default: none — the claim is left off, so anything that depends on a known
   * authentication time fails closed. Pass the moment the member actually
   * authenticated, when you know it: the instant they confirmed their old
   * password, for instance.
   *
   * Every later refresh carries this value forward, so leaving it off is not
   * a one-off: until the member signs in again, nothing that requires a known
   * authentication time (`max_age`, step-up checks) will accept this device.
   */
  authTime?: number | null;
  /**
   * `amr` to stamp on the new pair. default: none, so `@RequireMultiFactor()`
   * fails closed. Pass the `amr` of the access token the request came with to
   * keep what the session had already proven.
   */
  amr?: readonly string[];
}

export interface ChangePasswordOptions {
  /**
   * The session the member is changing the password from. Every other session
   * is revoked; this one is marked as belonging to the new password and left
   * open, so it stays active.
   *
   * The refresh token that device holds still stops refreshing — it embeds the
   * old `passwordChangedAt` — so follow up, in the same request, with
   * `reissueSessionTokens(id, keepSessionId)` and hand the client the new pair.
   * If the session could not be marked it is not spared — it goes with the
   * others — and that call fails with a refusal: the password has changed, and
   * the device signs in again.
   *
   * Only this member's own open sessions can be kept: any other id spares
   * nothing, and revokes nothing of anyone else's.
   */
  keepSessionId?: string;
}

interface RefreshTokenClaims {
  id: string;
  account: string;
  passwordChangedAt: number | null;
  exp: number;
  domain?: string;
  authTime?: number;
  /**
   * The `amr` a login proved, to carry forward. Not under the name `amr`: an
   * application may put one of its own there, which is not ours to vouch for
   * and has to be asked for again at every refresh.
   */
  provenAmr?: string[];
  sid?: string;
  jti?: string;
}

/** A login attempt counted by claimLoginAttempt, and the failure it logged with it, if it did. */
interface ClaimedLoginAttempt {
  readonly logId: string | null;
}

@Injectable()
export class MemberBaseService<
  MemberEntity extends BaseMemberEntity = BaseMemberEntity,
> implements OnApplicationBootstrap {
  constructor(
    @Inject(MEMBER_BASE_MODULE_OPTIONS)
    private readonly originalProvidedOptions: MemberBaseModuleOptionsDTO | undefined,
    @Inject(RESOLVED_MEMBER_REPO)
    private readonly baseMemberRepo: Repository<BaseMemberEntity>,
    @Inject(MemberLoginLogRepo)
    private readonly memberLoginLogRepo: Repository<MemberLoginLogEntity>,
    @Inject(LOGIN_FAILED_BAN_THRESHOLD)
    private readonly loginFailedBanThreshold: number,
    @Inject(RESET_PASSWORD_TOKEN_EXPIRATION)
    private readonly resetPasswordTokenExpiration: number,
    @Inject(RESET_PASSWORD_TOKEN_SECRET)
    private readonly resetPasswordTokenSecret: string,
    @Inject(ACCESS_TOKEN_SECRET)
    private readonly accessTokenSecret: string,
    @Inject(ACCESS_TOKEN_EXPIRATION)
    accessTokenExpiration: number,
    @Inject(REFRESH_TOKEN_SECRET)
    private readonly refreshTokenSecret: string,
    @Inject(REFRESH_TOKEN_EXPIRATION)
    refreshTokenExpiration: number,
    @Inject(ONLY_RESET_REFRESH_TOKEN_EXPIRATION_BY_PASSWORD)
    onlyResetRefreshTokenExpirationByPassword: boolean,
    @Inject(MemberPasswordHistoryRepo)
    private readonly memberPasswordHistoryRepo: Repository<MemberPasswordHistoryEntity>,
    @Inject(PASSWORD_AGE_LIMIT_IN_DAYS)
    private readonly passwordAgeLimitInDays: number | undefined,
    @Inject(FORCE_REJECT_LOGIN_ON_PASSWORD_EXPIRED)
    private readonly forceRejectLoginOnPasswordExpired: boolean,
    @Inject(PasswordValidatorService)
    private readonly passwordValidatorService: PasswordValidatorService,
    @Inject(CUSTOMIZED_JWT_PAYLOAD)
    private readonly customizedJwtPayload: (member: MemberEntity) => AuthTokenPayloadBase,
    @Inject(LOGIN_FAILED_AUTO_UNLOCK_SECONDS)
    private readonly loginFailedAutoUnlockSeconds: number | null,
    @Inject(PASSWORD_HASH_OPTIONS)
    private readonly passwordHashOptions: PasswordHashOptions,
    @Inject(LOGIN_LOG_ENABLED)
    private readonly loginLogEnabled: boolean,
    @Inject(LOGIN_LOG_RECORD_IP)
    private readonly loginLogRecordIp: boolean,
    @Inject(MemberSessionService)
    private readonly memberSessionService: MemberSessionService,
    @Optional()
    @Inject(TOKEN_POLICY_RESOLVER)
    tokenPolicyResolver: TokenPolicyResolver | null = null,
  ) {
    this.resolveTokenPolicy =
      tokenPolicyResolver ??
      createTokenPolicyResolver({
        accessTokenExpiration,
        refreshTokenExpiration,
        onlyResetRefreshTokenExpirationByPassword,
      });
  }

  private readonly logger = new Logger(MemberBaseService.name);

  private readonly resolveTokenPolicy: TokenPolicyResolver;

  private decoyHash: Promise<string> | null = null;

  private registeredLoginGate: LoginGate | null = null;

  /** The gate every login has to pass, or null when nothing registered one. */
  get loginGate(): LoginGate | null {
    return this.registeredLoginGate;
  }

  /**
   * Hold every login to a gate. Called by `MemberBaseMultiFactorModule`.
   *
   * One only: with two, which of them decides would depend on import order.
   */
  registerLoginGate(gate: LoginGate): void {
    if (this.registeredLoginGate) {
      throw new Error('[MemberBase] A login gate is already registered. Import MemberBaseMultiFactorModule once.');
    }

    this.registeredLoginGate = gate;
  }

  /**
   * Decide whether a proven first factor is enough to sign in.
   *
   * Throws `MultiFactorRequiredError` when it is not. Otherwise resolves to the
   * what to issue tokens with — empty without multi-factor authentication. Give
   * all of it to `issueTokenPair`, not `amr` alone.
   */
  async authorizeLogin(member: MemberEntity, context: LoginContext): Promise<LoginAuthorization> {
    return this.registeredLoginGate ? this.registeredLoginGate.authorize(member, context) : {};
  }

  /**
   * Sign a member in once a first factor has been proven: multi-factor policy
   * first, then the token pair.
   *
   * This is what to call after `verifyCredentials`, `gateway.authenticate` or
   * `gateway.handleCallback`.
   */
  async completeLogin(member: MemberEntity, context: LoginContext): Promise<TokenPairDto> {
    const authorization = await this.authorizeLogin(member, context);

    return this.issueTokenPair(member, {
      domain: context.domain,
      ip: context.ip,
      userAgent: context.userAgent,
      ...authorization,
    });
  }

  /**
   * How long tokens of a login in this domain last: its `domainTokenPolicies`
   * entry over the module-level settings. For the `Max-Age` of cookies written
   * outside this module.
   */
  tokenPolicyOf(domain?: string | null): TokenPolicy {
    return this.resolveTokenPolicy(domain);
  }

  /** The password-age fields a password login returns next to its tokens. */
  passwordStatusOf(member: BaseMemberEntity): Pick<TokenPairDto, 'shouldUpdatePassword' | 'passwordChangedAt'> {
    if (!this.passwordAgeLimitInDays) return {};

    return {
      shouldUpdatePassword: this.passwordValidatorService.shouldUpdatePassword(member),
      passwordChangedAt: member.passwordChangedAt ? new Date(member.passwordChangedAt).toISOString() : undefined,
    };
  }

  /** `findById`, never answered by a replica that may be a moment behind. */
  async findByIdOnPrimary<T extends MemberEntity = MemberEntity>(id: string): Promise<T | null> {
    return (await this.findMemberOnPrimary({ id })) as T | null;
  }

  /**
   * What the application puts on a token. With a gate, `amr` is the gate's to
   * state: one out of `customizedJwtPayload` would pass for a second factor.
   */
  private applicationClaims(member: MemberEntity): AuthTokenPayloadBase {
    const claims = this.customizedJwtPayload(member);

    if (!this.registeredLoginGate || !('amr' in claims)) return claims;

    return Object.fromEntries(Object.entries(claims).filter(([name]) => name !== 'amr')) as AuthTokenPayloadBase;
  }

  private assertMultiFactorConsidered(options?: Pick<SignTokenOptions, 'amr' | 'multiFactor'>): void {
    if (!this.registeredLoginGate || options?.amr !== undefined || options?.multiFactor === 'bypass') return;

    throw new MultiFactorNotConsideredError();
  }

  /**
   * Deliberately not awaited: an attempt is recorded alongside the login, not
   * as a step the caller waits on. Its failure is therefore logged here — left
   * unhandled, a rejected write would take the whole process down.
   */
  private recordLoginAttempt(memberId: string, success: boolean, ip?: string): void {
    if (!this.loginLogEnabled) return;

    Promise.resolve(
      this.memberLoginLogRepo.save({
        memberId,
        success,
        ip: this.loginLogRecordIp ? toStorableCidr(ip) : null,
      }),
    ).catch((error: unknown) => {
      this.logger.error(
        `Failed to record a login attempt of member ${memberId}: ${error instanceof Error ? error.message : error}`,
      );
    });
  }

  /**
   * Read a member from the primary.
   *
   * For the reads that are compared with a write made a moment earlier — the
   * `passwordChangedAt` a refresh checks, the one a reissue signs into its
   * token. With TypeORM replication a plain read goes to a replica, and one
   * that is a second behind would sign a token carrying the old value, which
   * the next refresh then refuses.
   */
  private async findMemberOnPrimary(where: FindOptionsWhere<BaseMemberEntity>): Promise<BaseMemberEntity | null> {
    if (isMissing(where.id)) return null;

    const runner = this.baseMemberRepo.manager.connection.createQueryRunner('master');

    try {
      return await runner.manager.findOne(this.baseMemberRepo.target, { where });
    } finally {
      await runner.release();
    }
  }

  onApplicationBootstrap(): void {
    if (this.originalProvidedOptions?.requireLoginGate && !this.registeredLoginGate) {
      throw new Error(
        '[MemberBase] requireLoginGate is set but nothing registered one. Import MemberBaseMultiFactorModule from ' +
          '@rytass/member-base-nestjs-module/mfa; without it every login succeeds on its first factor alone.',
      );
    }

    if (!this.originalProvidedOptions?.accessTokenSecret || !this.originalProvidedOptions?.refreshTokenSecret) {
      this.logger.warn('No access token secret or refresh token secret provided, using random secret');
    }

    // Made ahead of time: the first login that needs it would otherwise take
    // visibly longer. A failure is met again, and dealt with, when it is used.
    this.getDecoyHash().catch((): undefined => undefined);

    // Auto-unlock reads the timestamp of the last failed attempt out of the
    // login log, so turning the log off silently disables it. Say so rather
    // than leave an account locked until someone works out why.
    if (!this.loginLogEnabled && this.loginFailedAutoUnlockSeconds) {
      this.logger.warn(
        'loginFailedAutoUnlockSeconds is set but loginLogEnabled is false; auto unlock reads the last failed ' +
          'attempt from member_login_logs and cannot work without it. A banned account will stay banned until ' +
          'its loginFailedCounter is reset.',
      );
    }
  }

  /**
   * Sign a refresh token bound to a session.
   *
   * Pass `options.session` to bind it to one that already exists. Without it a
   * session is opened for the token — and because this method is synchronous,
   * that insert is not awaited: a failure is logged, and surfaces only when the
   * token is refused at its first refresh. `issueTokenPair` awaits the insert
   * and puts the same `sid` on the access token; prefer it.
   */
  signRefreshToken(member: MemberEntity, domain?: string, options?: SignTokenOptions): string {
    this.assertMultiFactorConsidered(options);

    const session =
      options?.session ?? this.memberSessionService.openSessionDetached(member, { ...options?.sessionContext, domain });

    const { refreshTokenExpiration } = this.signingPolicy(domain, options);

    return jwt.sign(
      {
        ...this.applicationClaims(member),
        passwordChangedAt: epochMsOrNull(member.passwordChangedAt),
        ...resolveAuthTimeClaim(options),
        ...(options?.amr ? { provenAmr: options.amr } : {}),
        ...(domain ? { domain } : {}),
        sid: session.sessionId,
        jti: session.tokenId,
      },
      this.refreshTokenSecret,
      {
        expiresIn:
          options?.refreshExpiresAt === undefined
            ? this.validateExpiration(refreshTokenExpiration, 'REFRESH_TOKEN_EXPIRATION')
            : Math.min(refreshTokenExpiration, options.refreshExpiresAt - currentEpochSeconds()),
      },
    );
  }

  /**
   * A login keeps the lifetime it was made with, so it must not be exchanged
   * for tokens of a domain whose logins last differently: a month-long login
   * to an app would otherwise get around the daily one of the back office.
   */
  private assertSameTokenPolicy(sessionDomain: string | null | undefined, domain: string | undefined): void {
    const [own, asked] = [this.resolveTokenPolicy(sessionDomain), this.resolveTokenPolicy(domain)];

    if (
      own.accessTokenExpiration !== asked.accessTokenExpiration ||
      own.refreshTokenExpiration !== asked.refreshTokenExpiration ||
      own.onlyResetRefreshTokenExpirationByPassword !== asked.onlyResetRefreshTokenExpirationByPassword
    ) {
      throw new InvalidToken();
    }
  }

  private signingPolicy(domain?: string, options?: SignTokenOptions): TokenPolicy {
    return this.resolveTokenPolicy(options?.policyDomain === undefined ? domain : options.policyDomain);
  }

  signAccessToken(member: MemberEntity, domain?: string, options?: SignTokenOptions): string {
    this.assertMultiFactorConsidered(options);

    return jwt.sign(
      {
        ...this.applicationClaims(member),
        ...resolveAuthTimeClaim(options),
        ...(options?.amr ? { amr: options.amr } : {}),
        ...(domain ? { domain } : {}),
        ...(options?.session ? { sid: options.session.sessionId } : {}),
      },
      this.accessTokenSecret,
      {
        expiresIn: this.validateExpiration(
          this.signingPolicy(domain, options).accessTokenExpiration,
          'ACCESS_TOKEN_EXPIRATION',
        ),
      },
    );
  }

  /**
   * Open a session and sign the pair that belongs to it.
   *
   * Every login path in this package ends here, but it asks no questions: a
   * login goes through `completeLogin`, which applies the multi-factor policy
   * first. With multi-factor authentication on, calling this without `amr` (or
   * an explicit `multiFactor: 'bypass'`) throws.
   */
  async issueTokenPair(member: MemberEntity, options?: IssueTokenPairOptions): Promise<TokenPairDto> {
    // Before the session is opened, so that a refusal leaves no row behind.
    this.assertMultiFactorConsidered(options);

    const session = await this.memberSessionService.openSession(member, {
      domain: options?.domain,
      ip: options?.ip,
      userAgent: options?.userAgent,
    });

    // Now that the session can be seen and revoked: a change of factors from
    // here on ends it like any other, and one from before shows up here.
    if (options?.stillHolds && !(await options.stillHolds())) {
      await this.memberSessionService.revokeSession(session.sessionId, 'multi_factor_changed');

      throw new MultiFactorTokenError();
    }

    const signOptions = toSignOptions(session, options);

    return {
      accessToken: this.signAccessToken(member, options?.domain, signOptions),
      refreshToken: this.signRefreshToken(member, options?.domain, signOptions),
    };
  }

  /**
   * `issueTokenPair` for a caller that cannot await.
   *
   * Both tokens name the same session, but its row is written in the
   * background: see `signRefreshToken` for what that costs. It exists so that
   * synchronous code which used to call the two sign methods one after the
   * other has a drop-in that still puts a `sid` on the access token.
   */
  issueTokenPairDetached(member: MemberEntity, options?: IssueTokenPairOptions): TokenPairDto {
    this.assertMultiFactorConsidered(options);

    const session = this.memberSessionService.openSessionDetached(member, {
      domain: options?.domain,
      ip: options?.ip,
      userAgent: options?.userAgent,
    });

    const signOptions = toSignOptions(session, options);

    return {
      accessToken: this.signAccessToken(member, options?.domain, signOptions),
      refreshToken: this.signRefreshToken(member, options?.domain, signOptions),
    };
  }

  /**
   * Sign a fresh pair for one of a member's own sessions, rotating its token.
   *
   * The companion to `changePassword(..., { keepSessionId })`, and meant to be
   * called right after it, in the same request. A session from before a
   * password change that was not kept by it is refused with
   * `PasswordChangedError`. It performs no authentication of its own, so it takes the member as well as the session
   * and refuses a session that is not that member's: a session id alone — the
   * `sid` of some token, a value a client sent — must never be enough to be
   * handed tokens for whoever owns it. Pass the member id your guard
   * authenticated, not one read from the request body.
   */
  async reissueSessionTokens(
    memberId: string,
    sessionId: string,
    options?: ReissueSessionTokensOptions,
  ): Promise<TokenPairDto> {
    const session = await this.memberSessionService.findSession(sessionId);

    // Someone else's session is reported exactly like a missing one.
    if (!session || session.memberId !== memberId) throw new SessionNotFoundError();

    const member = await this.findMemberOnPrimary({ id: memberId });

    if (!member) throw new MemberNotFoundError();

    const domain = options?.domain ?? session.domain ?? undefined;

    this.assertSameTokenPolicy(session.domain, domain);

    // A session from before a password change is reissued only if that change
    // kept it (`changePassword(..., { keepSessionId })` marks it). Otherwise a
    // session that merely outlived a failed revocation could be turned, by
    // anything holding its access token, into tokens under the new password.
    if (epochMsOrNull(session.passwordChangedAt) !== epochMsOrNull(member.passwordChangedAt)) {
      throw new PasswordChangedError();
    }

    // With a fixed expiry only a password change opens a new window. One that
    // happened since the last rotation is what this call completes; anything
    // else, a step-up included, stays within the session's current one.
    const passwordChangedAt = epochMsOrNull(member.passwordChangedAt);
    const followsPasswordChange =
      passwordChangedAt !== null && passwordChangedAt >= new Date(session.lastRefreshedAt).getTime();

    const absoluteExpiresAt =
      this.resolveTokenPolicy(session.domain).onlyResetRefreshTokenExpirationByPassword && !followsPasswordChange
        ? new Date(session.expiresAt)
        : undefined;

    const binding = await this.memberSessionService.rotateUnconditionally(member, sessionId, absoluteExpiresAt);
    // Not "now": this method authenticates nobody, so it must not let a token
    // claim a fresh authentication it never saw.
    const signOptions: SignTokenOptions = {
      session: binding,
      policyDomain: session.domain,
      authTime: options?.authTime ?? null,
      ...(absoluteExpiresAt ? { refreshExpiresAt: Math.floor(absoluteExpiresAt.getTime() / 1000) } : {}),
      ...(options?.amr === undefined ? { multiFactor: 'bypass' } : { amr: options.amr }),
    };

    return {
      accessToken: this.signAccessToken(member as MemberEntity, domain, signOptions),
      refreshToken: this.signRefreshToken(member as MemberEntity, domain, signOptions),
    };
  }

  /**
   * End one session, whoever it belongs to. Returns false when it was already
   * ended or never existed.
   *
   * For administrative use. A route acting for a signed-in member — "sign out
   * that device" — must use `revokeMemberSession`, or a session id taken from
   * the request would let anyone sign anyone else out.
   */
  revokeSession(sessionId: string, reason: MemberSessionRevokedReason): Promise<boolean> {
    return this.memberSessionService.revokeSession(sessionId, reason);
  }

  /**
   * End one of a member's own sessions. Returns false when the session is not
   * that member's, does not exist, or was already ended.
   */
  revokeMemberSession(
    memberId: string,
    sessionId: string,
    reason: MemberSessionRevokedReason = 'logout',
  ): Promise<boolean> {
    return this.memberSessionService.revokeMemberSession(memberId, sessionId, reason);
  }

  /**
   * Whether a session is the member's, has not been ended, and was issued
   * under the member's current password.
   *
   * The last part is what makes it more than the row's own state: a session
   * from before a password change is false here even when revoking it failed,
   * unless that change kept it (`changePassword(..., { keepSessionId })`).
   *
   * The guard never asks this — access tokens stay stateless — but a route that
   * hands out something longer-lived on the strength of an access token should.
   */
  async isSessionActive(memberId: string, sessionId: string): Promise<boolean> {
    // One read of the session, so that what is judged is a single state of it.
    const session = await this.memberSessionService.findOpenSession(memberId, sessionId);

    if (!session) return false;

    const member = await this.findMemberOnPrimary({ id: memberId });

    if (!member) return false;

    // A password change revokes the member's sessions, but that write can fail
    // and is only logged (see revokeAfterPasswordChange). The backstop is the
    // same test a refresh applies to its token: the session was issued under
    // the member's current password, or it is over. Equality, against one
    // clock — no time of this module's own is compared with the database's.
    // A session a change was told to keep is marked with the new value by it.
    return epochMsOrNull(session.passwordChangedAt) === epochMsOrNull(member.passwordChangedAt);
  }

  /** End every live session of a member. Returns how many were ended. */
  revokeAllSessions(memberId: string, options: RevokeAllSessionsOptions): Promise<number> {
    return this.memberSessionService.revokeAllSessions(memberId, options);
  }

  /**
   * The session a refresh token is bound to, or null.
   *
   * The signature is checked; the expiry is not, because the use for this is
   * logging out, and a browser that sat closed past the token's lifetime should
   * still be able to end its session rather than be told the token is invalid.
   * Do not treat a non-null answer as proof the token can still refresh.
   */
  async getSessionFromRefreshToken(refreshToken: string): Promise<MemberSessionEntity | null> {
    let claims: RefreshTokenClaims;

    try {
      claims = jwt.verify(refreshToken, this.refreshTokenSecret, { ignoreExpiration: true }) as RefreshTokenClaims;
    } catch {
      return null;
    }

    if (typeof claims.sid !== 'string') return null;

    const session = await this.memberSessionService.findSession(claims.sid);

    return session && session.memberId === claims.id ? session : null;
  }

  /**
   * Log out: end the session a refresh token belongs to.
   *
   * Returns false when the token is not one of ours, is past its own expiry
   * with no session left, or its session was already ended — none of those is
   * an error for a logout, so none of them throws. A database failure does
   * throw: the session may still be open, and the caller should know.
   */
  async revokeSessionByRefreshToken(
    refreshToken: string,
    reason: MemberSessionRevokedReason = 'logout',
  ): Promise<boolean> {
    const session = await this.getSessionFromRefreshToken(refreshToken);

    return session ? this.memberSessionService.revokeSession(session.id, reason) : false;
  }

  async getResetPasswordToken(account: string): Promise<string> {
    const member = isMissing(account) ? null : await this.baseMemberRepo.findOne({ where: { account } });

    if (!member) {
      throw new MemberNotFoundError();
    }

    const requestedOn = new Date();

    await this.baseMemberRepo.update({ id: member.id }, { resetPasswordRequestedAt: requestedOn });

    member.resetPasswordRequestedAt = requestedOn;

    const token = jwt.sign(
      {
        id: member.id,
        requestedOn: requestedOn.getTime(),
      },
      this.resetPasswordTokenSecret,
      {
        expiresIn: this.validateExpiration(this.resetPasswordTokenExpiration, 'RESET_PASSWORD_TOKEN_EXPIRATION'),
      },
    );

    return token;
  }

  async changePassword<T extends MemberEntity = MemberEntity>(
    id: string,
    originPassword: string,
    newPassword: string,
    options?: ChangePasswordOptions,
  ): Promise<T> {
    if (!(await this.passwordValidatorService.validatePassword(newPassword, id))) {
      throw new PasswordDoesNotMeetPolicyError();
    }

    const member = isMissing(id) ? null : await this.baseMemberRepo.findOne({ where: { id } });

    if (!member) {
      throw new MemberNotFoundError();
    }

    try {
      if (await verify(member.password, originPassword)) {
        const changes = {
          password: await hash(newPassword, this.passwordHashOptions),
          passwordChangedAt: new Date(),
          shouldUpdatePassword: false,
          // A reset link asked for before this change must not overwrite it.
          resetPasswordRequestedAt: null,
        };

        await this.baseMemberRepo.update({ id: member.id }, changes);

        Object.assign(member, changes);

        await this.memberPasswordHistoryRepo.save(
          this.memberPasswordHistoryRepo.create({
            memberId: member.id,
            password: member.password,
          }),
        );
      } else {
        throw new InvalidPasswordError();
      }
    } catch (_err) {
      throw new PasswordValidationError();
    }

    await this.revokeAfterPasswordChange(member, options?.keepSessionId);

    return member as T;
  }

  async changePasswordWithToken<T extends MemberEntity = MemberEntity>(token: string, newPassword: string): Promise<T> {
    const member = await this.applyPasswordReset(token, newPassword);

    // A reset is what someone does after losing control of the account, so
    // nothing is kept: whoever else is signed in is signed out.
    await this.revokeAfterPasswordChange(member);

    return member as T;
  }

  /**
   * End a member's sessions once their password has changed.
   *
   * By the time this runs the password has been written, so a failure here
   * must not be reported as a failed change — the member would retry with a
   * password that is no longer theirs, or be told a reset link was invalid.
   * Nothing is left open by it either: every refresh token issued before the
   * change embeds the old `passwordChangedAt` and is refused on that alone.
   * The sessions just stay marked as open, which is logged.
   */
  private async revokeAfterPasswordChange(member: BaseMemberEntity, keepSessionId?: string): Promise<void> {
    const memberId = member.id;

    // Before the others are revoked, and on its own. A session is spared from
    // the revocation below only if it was actually marked as kept: if marking
    // it fails, or it is not an open session of this member, it is revoked with
    // the rest and the device signs in again — the safe way for it to go wrong,
    // and the row then says so instead of being left looking open.
    let kept = false;

    if (keepSessionId) {
      try {
        kept = await this.memberSessionService.adoptPassword(member, keepSessionId);
      } catch (error) {
        this.logger.error(
          `Password of member ${memberId} changed but session ${keepSessionId} could not be kept through it; ` +
            `that device will have to sign in again. ${error instanceof Error ? error.message : error}`,
        );
      }
    }

    try {
      await this.memberSessionService.revokeAllSessions(memberId, {
        reason: 'password_changed',
        exceptSessionId: kept ? keepSessionId : undefined,
      });
    } catch (error) {
      this.logger.error(
        `Password of member ${memberId} changed but its sessions could not be revoked; their refresh tokens are ` +
          `still refused by the passwordChangedAt check. ${error instanceof Error ? error.message : error}`,
      );
    }
  }

  private async applyPasswordReset(token: string, newPassword: string): Promise<BaseMemberEntity> {
    try {
      const { id, requestedOn } = jwt.verify(token, this.resetPasswordTokenSecret) as {
        id: string;
        requestedOn: number;
      };

      // Signed with our secret is not enough: without both claims the lookup
      // below would lose a condition and match a member it was not issued for.
      if (typeof id !== 'string' || !Number.isSafeInteger(requestedOn)) throw new InvalidToken();

      if (!(await this.passwordValidatorService.validatePassword(newPassword, id))) {
        throw new PasswordDoesNotMeetPolicyError();
      }

      const member = await this.baseMemberRepo.findOne({
        where: {
          id,
          resetPasswordRequestedAt: new Date(requestedOn),
        },
      });

      if (!member) {
        throw new InvalidToken();
      }

      const changes = {
        password: await hash(newPassword, this.passwordHashOptions),
        passwordChangedAt: new Date(),
        shouldUpdatePassword: false,
        resetPasswordRequestedAt: null,
        // Completing the reset-token flow proves email ownership, so clear the
        // login failure lock to keep a self-service recovery path for banned members.
        loginFailedCounter: 0,
      };

      // Conditional on the password this request read, so that of two
      // submissions of one link only the first takes effect. A string rather
      // than the timestamp, which not every driver compares the same in a write.
      const { affected } = await this.baseMemberRepo.update({ id: member.id, password: member.password }, changes);

      if (affected === 0) throw new InvalidToken();

      Object.assign(member, changes);

      await this.memberPasswordHistoryRepo.save(
        this.memberPasswordHistoryRepo.create({
          memberId: member.id,
          password: member.password,
        }),
      );

      return member;
    } catch (_ex) {
      throw new InvalidToken();
    }
  }

  async register<T extends MemberEntity = MemberEntity>(
    account: string,
    password: string,
    memberOptions?: DeepPartial<Omit<T, 'account' | 'password'>>,
  ): Promise<T> {
    if (!(await this.passwordValidatorService.validatePassword(password))) {
      throw new PasswordDoesNotMeetPolicyError();
    }

    const member = await this.insertMember(account, password, memberOptions);

    return member as T;
  }

  async registerWithoutPassword<T extends MemberEntity = MemberEntity>(
    account: string,
    memberOptions?: DeepPartial<Omit<T, 'account' | 'password'>>,
  ): Promise<[T, string]> {
    const password = this.passwordValidatorService.generateValidPassword();

    const member = await this.insertMember(account, password, { shouldUpdatePassword: true, ...memberOptions });

    return [member as T, password];
  }

  /** Both rows or neither, so that a registration reported as failed can be tried again. */
  private async insertMember(account: string, password: string, memberOptions?: object): Promise<BaseMemberEntity> {
    const passwordHash = await hash(password, this.passwordHashOptions);

    try {
      return await this.baseMemberRepo.manager.transaction(async (manager): Promise<BaseMemberEntity> => {
        const member = await manager.getRepository<BaseMemberEntity>(this.baseMemberRepo.target).save({
          ...memberOptions,
          account,
          password: passwordHash,
        });

        await manager
          .getRepository<MemberPasswordHistoryEntity>(this.memberPasswordHistoryRepo.target)
          .save({ memberId: member.id, password: passwordHash });

        return member;
      });
    } catch (error) {
      if (isUniqueViolation(error)) throw new MemberAlreadyExistedError();

      throw error;
    }
  }

  /**
   * Exchange a refresh token for a new pair, rotating the token.
   *
   * The token presented stops working as soon as this returns, apart from the
   * grace window. Presenting one that has already been rotated away, outside
   * that window, revokes the session.
   *
   * Three kinds of failure, and a client must tell them apart:
   *   - `InvalidToken` — not a refresh token of ours, past its own expiry, or
   *     issued before sessions existed (no `sid`), exactly as 0.14 answered it.
   *   - a `SessionRejectedError` subclass, `PasswordChangedError`,
   *     `MemberNotFoundError` — the server has refused this credential and will
   *     keep refusing it. Sign the user out.
   *   - anything else (a database error, a timeout) — nothing was decided.
   *     Keep the credential and retry.
   */
  async refreshToken(refreshToken: string, options?: { domain?: string }): Promise<TokenPairDto> {
    let claims: RefreshTokenClaims;

    try {
      claims = jwt.verify(refreshToken, this.refreshTokenSecret) as RefreshTokenClaims;
    } catch {
      throw new InvalidToken();
    }

    const { id, account, passwordChangedAt, domain, authTime, provenAmr: amr, sid, jti } = claims;

    // A token from before sessions existed. There is no session to check it
    // against, and therefore no way to ever revoke it: it is refused — as the
    // plain InvalidToken (104, "Invalid token") that 0.14 answered a bad token
    // with, so that every client's existing "sign the user out" handling
    // applies to it unchanged, whatever it keys on.
    if (typeof sid !== 'string' || typeof jti !== 'string') {
      throw new InvalidToken();
    }

    const resolvedDomain = options?.domain ?? domain ?? undefined;
    const loaded: { member?: BaseMemberEntity; sessionDomain?: string | null } = {};

    // The domain the session was opened with, not the one asked for now: which
    // rules a login is under is settled when it is made.
    const hasFixedExpiry = (sessionDomain?: string | null): boolean =>
      this.resolveTokenPolicy(sessionDomain).onlyResetRefreshTokenExpirationByPassword;

    const session = await this.memberSessionService.rotate(
      { sessionId: sid, tokenId: jti },
      id,
      async openedSession => {
        this.assertSameTokenPolicy(openedSession.domain, resolvedDomain);

        if (hasFixedExpiry(openedSession.domain) && !Number.isSafeInteger(claims.exp)) throw new InvalidToken();

        const member = await this.findMemberOnPrimary({ id, account });

        if (!member) {
          throw new MemberNotFoundError();
        }

        if (epochMsOrNull(member.passwordChangedAt) !== passwordChangedAt) {
          throw new PasswordChangedError();
        }

        await this.registeredLoginGate?.authorizeRefresh(member, { amr });

        loaded.member = member;
        loaded.sessionDomain = openedSession.domain;
      },
      openedSession => (hasFixedExpiry(openedSession.domain) ? new Date(claims.exp * 1000) : undefined),
    );

    // Carry the original authentication time forward. Re-stamping it here
    // would make every refresh look like a fresh login to anything that
    // relies on authTime (OIDC max_age / prompt=login, step-up auth).
    // Tokens issued before the claim existed resolve to null so the claim is
    // omitted rather than fabricated.
    const signOptions: SignTokenOptions = {
      authTime: authTime ?? null,
      session,
      policyDomain: loaded.sessionDomain,
      ...(hasFixedExpiry(loaded.sessionDomain) ? { refreshExpiresAt: claims.exp } : {}),
      ...(amr === undefined ? { multiFactor: 'bypass' } : { amr }),
    };

    const member = loaded.member as MemberEntity;

    return {
      accessToken: this.signAccessToken(member, resolvedDomain, signOptions),
      refreshToken: this.signRefreshToken(member, resolvedDomain, signOptions),
    };
  }

  async login(
    account: string,
    password: string,
    ip?: string, // IP address as string
  ): Promise<TokenPairDto>;
  async login(
    account: string,
    password: string,
    options?: {
      domain?: string;
      ip?: string;
      userAgent?: string;
    },
  ): Promise<TokenPairDto>;
  async login(
    account: string,
    password: string,
    options?:
      | {
          domain?: string;
          ip?: string;
          userAgent?: string;
        }
      | string,
  ): Promise<TokenPairDto> {
    const member = await this.authenticateMember(account, password, options);
    const context: SessionContext = typeof options === 'string' ? { ip: options } : { ...options };

    // Outside the try below: needing a second factor is not a validation
    // error, and a gate that cannot decide must not read as a wrong password.
    const authorization = await this.authorizeLogin(member, {
      channel: PASSWORD_CHANNEL,
      domain: context.domain,
      ip: context.ip,
      userAgent: context.userAgent,
    });

    // Token signing stays inside an identical try/catch so the error taxonomy
    // is unchanged: BadRequestException passes through, anything else is
    // reported as PasswordValidationError.
    try {
      const tokenPair = await this.issueTokenPair(member, {
        domain: context.domain,
        ip: context.ip,
        userAgent: context.userAgent,
        ...authorization,
      });

      return { ...tokenPair, ...this.passwordStatusOf(member) };
    } catch (err) {
      if (err instanceof BadRequestException) throw err;

      // Reported to the client as it always was, but not swallowed: since a
      // login also opens a session, a missing table or an unregistered entity
      // fails here, and PasswordValidationError alone would name neither.
      this.logger.error(
        `Login of member ${member.id} failed after its credentials were verified: ${
          err instanceof Error ? (err.stack ?? err.message) : String(err)
        }`,
      );

      throw new PasswordValidationError();
    }
  }

  /**
   * Verify a member's credentials without issuing any token.
   *
   * Runs the exact same checks as login (ban threshold with optional auto
   * unlock, password expiry, argon2 verification) and keeps the same side
   * effects (failure counter, login log). Intended for flows that own their own
   * session mechanics — an OIDC provider interaction, for example — where the
   * member-base token pair would be discarded anyway.
   *
   * It proves the password and nothing more. To sign the member in on the
   * strength of it, continue with `completeLogin`.
   */
  async verifyCredentials<T extends MemberEntity = MemberEntity>(
    account: string,
    password: string,
    options?: { ip?: string },
  ): Promise<T> {
    return (await this.authenticateMember(account, password, options)) as T;
  }

  async findById<T extends MemberEntity = MemberEntity>(id: string): Promise<T | null> {
    if (isMissing(id)) return null;

    const member = await this.baseMemberRepo.findOne({ where: { id } });

    return (member as T) ?? null;
  }

  async findByAccount<T extends MemberEntity = MemberEntity>(account: string): Promise<T | null> {
    if (isMissing(account)) return null;

    const member = await this.baseMemberRepo.findOne({ where: { account } });

    return (member as T) ?? null;
  }

  private async authenticateMember(
    account: string,
    password: string,
    options?:
      | {
          domain?: string;
          ip?: string;
        }
      | string,
  ): Promise<MemberEntity> {
    const member = isMissing(account) ? null : await this.baseMemberRepo.findOne({ where: { account } });

    if (!member) {
      await this.spendVerification(password);

      throw new MemberNotFoundError();
    }

    if (member.loginFailedCounter >= this.loginFailedBanThreshold) {
      if (this.loginFailedAutoUnlockSeconds) {
        const latestFailedRecord = await this.findLatestFailedLoginOnPrimary(member.id);

        if (
          !latestFailedRecord ||
          latestFailedRecord.createdAt.getTime() + this.loginFailedAutoUnlockSeconds * 1000 > Date.now()
        ) {
          await this.spendVerification(password, member);

          throw new MemberBannedError();
        }
      } else {
        await this.spendVerification(password, member);

        throw new MemberBannedError();
      }
    }

    const isPasswordExpired = this.passwordAgeLimitInDays
      ? this.passwordValidatorService.shouldUpdatePassword(member)
      : false;

    if (isPasswordExpired && this.forceRejectLoginOnPasswordExpired) {
      await this.spendVerification(password, member);

      throw new PasswordExpiredError();
    }

    const ip = typeof options === 'string' ? options : (options?.ip ?? undefined);

    try {
      // Taken before the password is checked, so that a burst of concurrent
      // attempts cannot all pass the threshold check above on the same stale
      // read and each get a guess. The attempt is counted as a failure up front
      // and the count is cleared, or given back, once the password turns out right.
      const claimed = await this.claimLoginAttempt(member, ip);

      if (!claimed) {
        await this.spendVerification(password, member);

        throw new MemberBannedError();
      }

      let verified: boolean;

      try {
        verified = await verify(member.password, password);
      } catch (err) {
        await this.releaseLoginAttempt(member, claimed);

        throw err;
      }

      if (verified) {
        if (member.shouldUpdatePassword) {
          await this.releaseLoginAttempt(member, claimed);

          throw new PasswordShouldUpdatePasswordError();
        }

        await this.baseMemberRepo.update({ id: member.id }, { loginFailedCounter: 0 });

        member.loginFailedCounter = 0;

        if (claimed.logId) {
          this.markLoginAttemptSucceeded(member.id, claimed.logId);
        } else {
          this.recordLoginAttempt(member.id, true, ip);
        }

        return member as MemberEntity;
      }

      if (!claimed.logId) {
        this.recordLoginAttempt(member.id, false, ip);
      }

      throw new InvalidPasswordError();
    } catch (err) {
      if (err instanceof BadRequestException) throw err;

      throw new PasswordValidationError();
    }
  }

  private getDecoyHash(): Promise<string> {
    this.decoyHash ??= hash(randomUUID(), this.passwordHashOptions);

    return this.decoyHash;
  }

  /**
   * Do the work of checking a password for a login that is refused without it.
   *
   * Answered straight away, "no such account" or "locked" would come back many
   * times faster than "wrong password", and tell the accounts that exist from
   * those that do not even where the application gives one answer for all. The
   * member's own hash is used when there is one, since its cost may differ
   * from the current settings. The outcome is ignored: this is never a login.
   */
  private async spendVerification(password: string, member?: BaseMemberEntity): Promise<void> {
    try {
      await verify(member?.password ?? (await this.getDecoyHash()), password);
    } catch {
      // Not a hash, or not a password: the refusal is the answer either way.
    }
  }

  /**
   * The last failed attempt of a member, which auto unlock is judged by. Read
   * from the primary: a replica a moment behind would show an older one and
   * open the window early.
   */
  private async findLatestFailedLoginOnPrimary(memberId: string): Promise<MemberLoginLogEntity | null> {
    const runner = this.baseMemberRepo.manager.connection.createQueryRunner('master');

    try {
      return await runner.manager.findOne(this.memberLoginLogRepo.target, {
        order: { createdAt: 'DESC' },
        where: { memberId, success: false },
      });
    } finally {
      await runner.release();
    }
  }

  /**
   * Count one login attempt as failed, if the member may still make one.
   *
   * A single conditional UPDATE, so concurrent attempts are counted one by one
   * on the primary and no more of them get through than the threshold leaves
   * room for. A member already at the threshold only gets here once the auto
   * unlock window has elapsed, and then the attempt is taken only if the counter
   * is still the one that was read. Returns null when another attempt took the
   * last one first.
   *
   * With auto unlock on, the failure is also logged here, in the same
   * transaction. The window is judged by the last failure in the log, and an
   * attempt still being checked must already count as one: logged only after
   * its password was checked, every attempt arriving meanwhile would find the
   * window open — one attempt per window would become one per verification,
   * and crossing the threshold would not lock until the log caught up. Such a
   * login therefore fails if its failure cannot be logged.
   */
  private async claimLoginAttempt(member: BaseMemberEntity, ip?: string): Promise<ClaimedLoginAttempt | null> {
    const where = {
      id: member.id,
      loginFailedCounter:
        member.loginFailedCounter >= this.loginFailedBanThreshold
          ? member.loginFailedCounter
          : LessThan(this.loginFailedBanThreshold),
    };

    const claimed =
      this.loginFailedAutoUnlockSeconds && this.loginLogEnabled
        ? await this.baseMemberRepo.manager.transaction(async (manager): Promise<ClaimedLoginAttempt | null> => {
            const { affected } = await manager.increment(this.baseMemberRepo.target, where, 'loginFailedCounter', 1);

            if (affected === 0) return null;

            // Named here rather than read back from the insert, which not every driver reports.
            const logId = randomUUID();

            await manager.insert(this.memberLoginLogRepo.target, {
              id: logId,
              memberId: member.id,
              success: false,
              ip: this.loginLogRecordIp ? toStorableCidr(ip) : null,
            });

            return { logId };
          })
        : await this.baseMemberRepo
            .increment(where, 'loginFailedCounter', 1)
            // A driver that does not report affected rows leaves `affected` undefined;
            // the attempt is still counted atomically, it just cannot be refused here.
            .then(({ affected }): ClaimedLoginAttempt | null => (affected === 0 ? null : { logId: null }));

    if (claimed) {
      member.loginFailedCounter += 1;
    }

    return claimed;
  }

  /**
   * Give back an attempt taken by claimLoginAttempt that did not turn out a
   * wrong password, together with the failure it logged — as the attempt
   * logged nothing before attempts were claimed.
   */
  private async releaseLoginAttempt(member: BaseMemberEntity, claimed: ClaimedLoginAttempt): Promise<void> {
    const where = { id: member.id, loginFailedCounter: MoreThan(0) };
    const { logId } = claimed;

    if (logId) {
      await this.baseMemberRepo.manager.transaction(async (manager): Promise<void> => {
        await manager.delete(this.memberLoginLogRepo.target, { id: logId });
        await manager.decrement(this.baseMemberRepo.target, where, 'loginFailedCounter', 1);
      });
    } else {
      await this.baseMemberRepo.decrement(where, 'loginFailedCounter', 1);
    }

    member.loginFailedCounter = Math.max(member.loginFailedCounter - 1, 0);
  }

  /**
   * Turn the failure claimLoginAttempt logged into the success it turned out
   * to be. Not awaited, like recordLoginAttempt: the counter is already clear,
   * so a failure left behind no longer locks anyone, and it is logged.
   */
  private markLoginAttemptSucceeded(memberId: string, logId: string): void {
    Promise.resolve(this.memberLoginLogRepo.update({ id: logId }, { success: true })).catch((error: unknown): void => {
      this.logger.error(
        `Failed to record a login attempt of member ${memberId} as successful: ${
          error instanceof Error ? error.message : error
        }`,
      );
    });
  }

  async resetLoginFailedCounter<T extends MemberEntity = MemberEntity>(id: string): Promise<T> {
    const member = isMissing(id) ? null : await this.baseMemberRepo.findOne({ where: { id } });

    if (!member) {
      throw new MemberNotFoundError();
    }

    await this.baseMemberRepo.update({ id }, { loginFailedCounter: 0 });

    member.loginFailedCounter = 0;

    return member as T;
  }

  private validateExpiration(source: unknown, tokenName: string): number {
    if (typeof source !== 'number' || Number.isNaN(source)) {
      throw new BadRequestException(`[${tokenName}] must be a number (in seconds), but got: ${source}`);
    }

    return source;
  }
}
