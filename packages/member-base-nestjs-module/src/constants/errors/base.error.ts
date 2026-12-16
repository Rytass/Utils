import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  InternalServerErrorException,
  UnauthorizedException,
} from '@nestjs/common';
import type { CasbinAuthorizationDecision } from '../../typings/casbin-permission';
import type { MemberSessionRevokedReason } from '../../models/member-session.entity';
import type { MultiFactorChallenge } from '../../typings/login-gate';

export class MemberNotFoundError extends BadRequestException {
  constructor() {
    super('Member not found');
  }

  code = 100;
}

export class PasswordDoesNotMeetPolicyError extends BadRequestException {
  constructor() {
    super('Password does not meet the policy');
  }

  code = 101;
}

export class InvalidPasswordError extends BadRequestException {
  constructor() {
    super('Invalid password');
  }

  code = 102;
}

export class PasswordValidationError extends InternalServerErrorException {
  constructor() {
    super('Password validation error');
  }

  code = 103;
}

export class InvalidToken extends BadRequestException {
  constructor(message = 'Invalid token') {
    super(message);
  }

  code = 104;
}

export class MemberAlreadyExistedError extends BadRequestException {
  constructor() {
    super('Member already existed');
  }

  code = 105;
}

export class PasswordChangedError extends BadRequestException {
  constructor() {
    super('Password changed, please sign in again');
  }

  code = 106;
}

export class MemberBannedError extends BadRequestException {
  constructor() {
    super('Member banned');
  }

  code = 107;
}

export class PasswordExpiredError extends BadRequestException {
  constructor() {
    super('Password expired, please update password');
  }

  code = 108;
}

export class PasswordShouldUpdatePasswordError extends BadRequestException {
  constructor() {
    super('Member should update password before login');
  }

  code = 109;
}

export class PasswordInHistoryError extends BadRequestException {
  constructor() {
    super('Password is in history');
  }

  code = 110;
}

export class AuthProviderNotFoundError extends BadRequestException {
  constructor(channel?: string) {
    super(channel ? `Authentication provider not found: ${channel}` : 'Authentication provider not found');
  }

  code = 111;
}

export class ExternalIdentityNotLinkedError extends BadRequestException {
  constructor() {
    super('External identity is not linked to any member');
  }

  code = 112;
}

export class AuthProviderMisconfiguredError extends InternalServerErrorException {
  constructor(message?: string) {
    super(message ?? 'Authentication provider is misconfigured');
  }

  code = 113;
}

/**
 * Thrown by OidcClientService. It lives here rather than under oidc/ so every
 * error code the package can raise is assigned in one file and cannot collide.
 */
export class OidcClientNotFoundError extends BadRequestException {
  constructor(clientId?: string) {
    super(clientId ? `Oidc client not found: ${clientId}` : 'Oidc client not found');
  }

  code = 114;
}

export class OidcClientAlreadyExistsError extends BadRequestException {
  constructor(clientId: string) {
    super(`Oidc client already registered: ${clientId}`);
  }

  code = 115;
}

/**
 * `clientId` is the primary key and removal is soft, so a removed id keeps
 * occupying it. Saying so is the difference between a fixable message and a
 * unique-violation stack trace from the driver.
 */
export class OidcClientIdRetiredError extends BadRequestException {
  constructor(clientId: string) {
    super(`Oidc client id belongs to a removed client and cannot be reused: ${clientId}`);
  }

  code = 116;
}

export class PublicOidcClientNotAllowedError extends BadRequestException {
  constructor() {
    super('Public oidc clients are disabled; register a confidential client');
  }

  code = 117;
}

export class InvalidOidcRedirectUriError extends BadRequestException {
  constructor(uri: string, reason: string) {
    super(`Invalid redirect uri (${reason}): ${uri}`);
  }

  code = 118;
}

export class InconsistentOidcClientGrantsError extends BadRequestException {
  constructor(message: string) {
    super(message);
  }

  code = 119;
}

/**
 * The five outcomes CasbinGuard can deny with.
 *
 * They exist because a guard that returns `false` produces exactly one thing —
 * `ForbiddenException('Forbidden resource')` — for causes that are not the same
 * question. An application deciding between 401 and 403, or between "log this
 * user out" and "hide this field", was left comparing that one string, which is
 * true of both an absent token and a policy denial. Each cause now carries its
 * own class and status.
 *
 * `InvalidToken` (code 104) is deliberately not reused: it is a
 * BadRequestException, and 400 is the wrong answer to a credential the guard
 * could not accept.
 */

/** No credential was presented at all. */
export class MissingAccessTokenError extends UnauthorizedException {
  constructor() {
    super('Access token is missing');
  }

  code = 120;
}

/** A credential was presented and did not verify — bad signature, expired, malformed. */
export class InvalidAccessTokenError extends UnauthorizedException {
  constructor() {
    super('Access token is invalid or expired');
  }

  code = 121;
}

/**
 * Authenticated, and the policy said no.
 *
 * `decision` carries whatever the permission checker reported (matched domain,
 * matched action, meta) for an exception filter or audit log to read. Nest
 * serializes only `getResponse()`, so it never reaches the client; only
 * `decision.reason`, which the application's own checker chose, becomes the
 * message.
 */
export class PermissionDeniedError extends ForbiddenException {
  constructor(readonly decision?: CasbinAuthorizationDecision) {
    super(decision?.reason ?? 'Permission denied');
  }

  code = 122;
}

/**
 * The handler carries none of `@AllowActions()`, `@Authenticated()` or
 * `@IsPublic()`, so it is unreachable for everyone including a super admin.
 *
 * That is a configuration mistake rather than a runtime denial, and it stays a
 * 403 rather than a 500 on purpose: the deny direction is the correct one, and
 * a route nobody declared should not page whoever watches the 5xx rate. The
 * handler is named in a warning on the server, not in this message.
 */
export class RouteMissingPermissionMetadataError extends ForbiddenException {
  constructor() {
    super('Route has no permission metadata');
  }

  code = 123;
}

/** An `@AllowActions()` route was reached while `CASBIN_ENFORCER` resolved to null. */
export class CasbinEnforcerUnavailableError extends ForbiddenException {
  constructor() {
    super('Casbin enforcer is not configured');
  }

  code = 124;
}

/**
 * A directory query failed at the source.
 *
 * A 5xx from Microsoft Graph, or a 4xx that retrying cannot fix (a revoked
 * application permission, a missing admin consent, an expired delta token).
 * `upstreamStatus` and `detail` carry Graph's own answer so an operator can
 * tell a throttled tenant apart from a misconfigured app registration without
 * turning on request logging. It is deliberately not called `status`: that name
 * belongs to `HttpException` and means the status this exception answers with,
 * which is not the one the directory replied.
 *
 * A 500 rather than a 400: nothing the caller passed is wrong, the directory
 * is unreachable or refusing this application.
 */
export class DirectoryRequestFailedError extends InternalServerErrorException {
  constructor(
    readonly upstreamStatus: number,
    readonly detail?: string,
    /**
     * How long the directory asked the caller to wait, in milliseconds, when it
     * said so and the wait was longer than this client is willing to hold a
     * request open. Present only on a throttle the caller has to reschedule.
     */
    readonly retryAfterMs?: number,
  ) {
    super(
      `Directory request failed with status ${upstreamStatus}${detail ? `: ${detail}` : ''}` +
        (retryAfterMs === undefined ? '' : ` (retry after ${Math.ceil(retryAfterMs / 1000)}s)`),
    );
  }

  code = 125;
}

/**
 * A redirect callback arrived without a usable transaction.
 *
 * Covers every way the browser and the server disagree about which
 * authorization request is being completed: no transaction cookie, a cookie
 * that does not parse, a `state` that does not match the one that was issued,
 * or a callback delivered to a different channel than the one it started on.
 * All four are indistinguishable from a forged callback, so they answer with
 * the same class, status and `code`; the message differs so a server log can
 * tell a misrouted redirect uri from a replayed one.
 */
export class RedirectAuthTransactionError extends BadRequestException {
  constructor(message?: string) {
    super(message ?? 'Authorization transaction is missing or does not match');
  }

  code = 126;
}

/**
 * The issuer refused the authorization request.
 *
 * The callback arrived carrying `error` instead of `code` — the user declined
 * consent, the tenant blocked the sign-in, conditional access said no. Nothing
 * is wrong with this application's configuration or with the transaction, so it
 * is neither a 500 nor a transaction mismatch; `oauthError` carries the code the
 * issuer sent so the host can tell `access_denied` from `login_required`.
 *
 * The message is a constant. Both fields arrive as query parameters on a public
 * unauthenticated endpoint, so interpolating either into the message would
 * reflect unbounded attacker-controlled text into the serialized response body
 * — which is a stored XSS the moment a host application renders an API error
 * message into an admin page, a toast or a log viewer. They stay on the
 * instance, where the host decides what to do with them.
 */
export class RedirectAuthDeniedError extends BadRequestException {
  constructor(
    readonly oauthError: string,
    readonly oauthErrorDescription?: string,
  ) {
    super('Authorization was refused by the issuer');
  }

  code = 127;
}

/**
 * The refresh token was well-formed and correctly signed, and the server
 * refuses it anyway because of the state of the session behind it.
 *
 * This is the signal a client waits for before discarding its credentials: the
 * answer will not change on a retry. Everything else a refresh can fail with —
 * a database that is down, a timeout, a 5xx — is not one of these, and must be
 * retried rather than treated as a logout.
 *
 * A subclass of `InvalidToken`, with its status (400), on purpose. Code written
 * before sessions existed handles a refused refresh as `InvalidToken` — an
 * `instanceof`, a 400 — and every refresh token issued before the upgrade is
 * refused exactly once. That code has to keep working unchanged. What is new is
 * the `code`, for a caller that wants to know why.
 */
export abstract class SessionRejectedError extends InvalidToken {}

/** The session was ended on purpose: a logout, a password change, an administrator. */
export class SessionRevokedError extends SessionRejectedError {
  constructor(readonly reason: MemberSessionRevokedReason | null = null) {
    super('Session revoked, please sign in again');
  }

  code = 128;
}

export class SessionExpiredError extends SessionRejectedError {
  constructor() {
    super('Session expired, please sign in again');
  }

  code = 129;
}

/**
 * A refresh token that had already been rotated away was presented again,
 * outside the grace window. Either the token was copied, or one client kept
 * using a stale one; the two cannot be told apart, so the session is revoked
 * and both holders have to sign in again.
 */
export class RefreshTokenReuseDetectedError extends SessionRejectedError {
  constructor() {
    super('Refresh token reuse detected, session revoked');
  }

  code = 130;
}

/**
 * The refresh token names a session that is not there for it.
 *
 * Its row was purged; or it belongs to another member; or it was opened
 * without waiting for the write — `signRefreshToken`, `issueTokenPairDetached`
 * — and that write failed, or has not landed yet on the instance the refresh
 * reached. A refresh token issued before sessions existed carries no `sid` at
 * all and is refused as a plain `InvalidToken` instead, as 0.14 refused it.
 */
export class SessionNotFoundError extends SessionRejectedError {
  constructor() {
    super('Session not found, please sign in again');
  }

  code = 131;
}

/**
 * Two requests changed the same session at the same moment, and this one could
 * not tell what the outcome was.
 *
 * Not a refusal, and deliberately not an `InvalidToken`: nothing about the
 * credential was decided, the session is still open, and the same request will
 * very likely succeed if repeated. A client keeps its credential and retries.
 */
export class SessionRotationConflictError extends ConflictException {
  constructor() {
    super('Session was changed by a concurrent request, please retry');
  }

  code = 132;
}

/**
 * The first factor was right and a second one is needed.
 *
 * Not a failure of the login so much as its first half. The response body — and
 * `extensions.originalError` under GraphQL — carries the challenge, because the
 * client cannot continue without `mfaToken`.
 */
export class MultiFactorRequiredError extends BadRequestException {
  constructor(readonly challenge: MultiFactorChallenge) {
    super({
      statusCode: 400,
      error: 'multi_factor_required',
      message: 'Multi-factor authentication required',
      code: 133,
      ...challenge,
    });
  }

  code = 133;
}

/**
 * A response body that names the code, which Nest's own body leaves out. The
 * multi-factor errors call for different reactions from a client — ask again,
 * start over, step up — and over REST the body is all it has to go by.
 */
const bodyWithCode = (
  statusCode: number,
  error: string,
  message: string,
  code: number,
): Record<string, string | number | null> => ({ statusCode, error, message, code });

/** The code, recovery code or passkey did not check out. */
export class MultiFactorFailedError extends BadRequestException {
  constructor() {
    super(bodyWithCode(400, 'Bad Request', 'Multi-factor verification failed', 134));
  }

  code = 134;
}

/** Too many wrong codes. A passkey or a recovery code is still accepted. */
export class MultiFactorLockedError extends BadRequestException {
  /** `retryAt` is null when only an administrator, a passkey or a recovery code can unlock it. */
  constructor(readonly retryAt: Date | null) {
    super({
      ...bodyWithCode(400, 'Bad Request', 'Too many failed verification codes', 135),
      retryAt: retryAt?.toISOString() ?? null,
    });
  }

  code = 135;
}

/**
 * The challenge, passkey or enrolment token is not one of ours, has expired,
 * was already used, or belongs to another flow. Start the login again.
 */
export class MultiFactorTokenError extends BadRequestException {
  constructor() {
    super(bodyWithCode(400, 'Bad Request', 'Multi-factor token is invalid or expired', 136));
  }

  code = 136;
}

/** Signed in, but not strongly or recently enough for this operation. */
export class MultiFactorStepUpRequiredError extends ForbiddenException {
  constructor(message = 'This operation requires a recent multi-factor authentication') {
    super(bodyWithCode(403, 'Forbidden', message, 137));
  }

  code = 137;
}

/** The method is turned off, or the member has none of it. */
export class MultiFactorMethodUnavailableError extends BadRequestException {
  constructor(message = 'Multi-factor method is not available') {
    super(bodyWithCode(400, 'Bad Request', message, 138));
  }

  code = 138;
}

/** The member already has as many of this factor as the configuration allows. */
export class MultiFactorCredentialLimitError extends BadRequestException {
  constructor() {
    super(bodyWithCode(400, 'Bad Request', 'No more credentials of this kind can be enrolled', 139));
  }

  code = 139;
}

export class MultiFactorCredentialNotFoundError extends BadRequestException {
  constructor() {
    super(bodyWithCode(400, 'Bad Request', 'Multi-factor credential not found', 140));
  }

  code = 140;
}

/**
 * A session that the current policy would not have let in without a second
 * factor was presented for refresh. A `SessionRejectedError`: sign the user out.
 */
export class MultiFactorSessionRejectedError extends SessionRejectedError {
  constructor() {
    super('Multi-factor authentication is now required, please sign in again');
  }

  getResponse(): Record<string, string | number | null> {
    return bodyWithCode(400, 'Bad Request', this.message, 141);
  }

  code = 141;
}

/**
 * Tokens were requested while multi-factor authentication is on, without saying
 * how the member authenticated.
 *
 * A programming error in the application: it verified a first factor itself and
 * went straight to issuing tokens, which would skip the second one for every
 * member who has it. Use `completeLogin`.
 */
export class MultiFactorNotConsideredError extends InternalServerErrorException {
  constructor() {
    super(
      'Multi-factor authentication is enabled but tokens were requested without it being considered. ' +
        'Use completeLogin(member, { channel, identity }) instead, pass on what authorizeLogin resolved to, ' +
        "or pass multiFactor: 'bypass' " +
        'if this is deliberately not a login.',
    );
  }

  code = 142;
}
