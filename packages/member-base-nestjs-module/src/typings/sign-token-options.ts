import type { SessionContext, SessionTokenBinding } from './session-tracking-options';

export interface SignTokenOptions {
  /** Preserve a refresh token's absolute expiry, in epoch seconds. */
  refreshExpiresAt?: number;
  /**
   * The domain whose `domainTokenPolicies` entry decides how long the token
   * lasts. default: the domain the token is signed for. A refresh passes the
   * one its session was opened with; null means the module-level settings.
   */
  policyDomain?: string | null;
  /**
   * Epoch seconds of the moment the member actually proved its identity.
   *
   * Defaults to "now" when omitted, which is correct for a fresh login. Flows
   * that re-issue tokens on behalf of an earlier authentication (most notably
   * refreshToken) must forward the original value, otherwise every refresh
   * would silently make the session look freshly authenticated and defeat any
   * downstream max_age / re-authentication check.
   *
   * Pass null to omit the claim entirely. This is what refreshToken does when
   * the incoming token predates the claim: a token whose authentication time is
   * unknown must not be presented as freshly authenticated, so the claim is
   * left absent and downstream checks fail closed.
   */
  authTime?: number | null;

  /**
   * The session this token belongs to.
   *
   * `signAccessToken` stamps its `sid`; without it the access token simply
   * carries none. `signRefreshToken` binds the token to it; without it a new
   * session is opened for the token, since a refresh token that names no
   * session cannot be refreshed.
   */
  session?: SessionTokenBinding;

  /**
   * Request details stored on the session `signRefreshToken` opens when no
   * `session` is given. Ignored otherwise.
   */
  sessionContext?: Omit<SessionContext, 'domain'>;

  /**
   * How the member authenticated, as RFC 8176 values ('pwd', 'otp', 'mfa', ...).
   *
   * Stamped as the `amr` claim, and carried forward by a refresh. Left out, no
   * claim is written. Required once multi-factor authentication is on; what
   * `authorizeLogin` resolves to is the value to pass.
   */
  amr?: readonly string[];

  /**
   * Issue without `amr` although multi-factor authentication is on. The token
   * then never satisfies `@RequireMultiFactor()`. For tokens that are not a
   * login: a service account, an impersonation an administrator asked for.
   */
  multiFactor?: 'bypass';
}
