import type { BaseMemberEntity } from '../models/base-member.entity';
import type { AuthenticatedIdentity } from './authentication-provider.interface';

/** What a member can answer a second-factor challenge with. */
export type MultiFactorMethodName = 'totp' | 'passkey' | 'recovery_code';

/** The factors a member can enrol. A recovery code is derived from them, not enrolled. */
export type MultiFactorEnrollableMethod = Exclude<MultiFactorMethodName, 'recovery_code'>;

/**
 * Which flow a challenge was issued for. A token from one is refused by the
 * others: an OIDC interaction must not be completed with a challenge taken from
 * the application's own login, nor the other way round.
 */
export type MultiFactorPurpose = 'login' | 'oidc' | 'step_up';

/** What the client is told when the first factor alone is not enough. */
export interface MultiFactorChallenge {
  /**
   * Short-lived. Not an access token, and signed with another key.
   *
   * Useless without a factor of the member's — unless `enrollmentRequired`,
   * when it is enough to enrol one and sign in. Treat it as a credential then.
   */
  readonly mfaToken: string;
  /** Seconds. */
  readonly expiresIn: number;
  readonly methods: readonly MultiFactorMethodName[];
  /** True when the policy demands a second factor and the member has none yet. */
  readonly enrollmentRequired: boolean;
  /** What may be enrolled with this very token. Empty unless `enrollmentRequired`. */
  readonly enrollableMethods: readonly MultiFactorEnrollableMethod[];
}

/** A login whose first factor has been proven. */
export interface LoginContext {
  /** Channel that proved it: 'password', 'ldap', 'google', ... */
  channel: string;
  /**
   * What the channel reported. Pass it on for an external channel: without it
   * nothing shows that another system vouched for the member, and the login is
   * held to the same policy as a local password.
   */
  identity?: AuthenticatedIdentity;
  /** Casbin domain to stamp on the tokens. */
  domain?: string;
  ip?: string;
  userAgent?: string;
  /** default: 'login' */
  purpose?: Exclude<MultiFactorPurpose, 'step_up'>;
  /** Ties the challenge to one flow; the interaction uid, for OIDC. */
  binding?: string;
  /** An already validated destination, carried inside the signed challenge. */
  returnTo?: string;
}

/** The answer to a challenge. */
export type MultiFactorProof =
  | { readonly method: 'totp'; readonly code: string }
  | { readonly method: 'recovery_code'; readonly code: string }
  | { readonly method: 'passkey'; readonly challengeToken: string; readonly response: unknown }
  /** The factor just enrolled with this same challenge, so it need not be asked for twice. */
  | { readonly method: 'enrollment'; readonly proofToken: string };

/** The flow the caller is completing, so that a token issued for another is refused. */
export interface MultiFactorExpectation {
  readonly purpose: MultiFactorPurpose;
  readonly binding?: string;
}

/** A login that may go ahead, as far as was known when it was decided. */
export interface LoginAuthorization {
  /** RFC 8176 values proven so far. */
  readonly amr?: readonly string[];
  /**
   * Whether the decision still stands. Asked once the session exists: factors
   * enrolled between the decision and that moment sign out the sessions they
   * can see, and this one was not there yet. Absent when nothing can change it.
   */
  readonly stillHolds?: () => Promise<boolean>;
}

export interface VerifiedMultiFactor extends LoginAuthorization {
  readonly member: BaseMemberEntity;
  /** RFC 8176 values, always including 'mfa'. */
  readonly amr: readonly string[];
  readonly channel: string;
  readonly domain?: string;
  readonly returnTo?: string;
  /** Set for a step-up: the session being raised. */
  readonly sessionId?: string;
}

/** WebAuthn request options, plus the token that has to come back with the answer. */
export interface PasskeyAssertionChallenge {
  /** `PublicKeyCredentialRequestOptionsJSON`, to hand to the browser as is. */
  readonly options: unknown;
  readonly challengeToken: string;
}

/**
 * Stands between "the first factor was right" and "here are your tokens".
 *
 * Declared here and implemented by `/mfa`, so that every login path of this
 * package — the OIDC provider entry included — can be held to it without any of
 * them depending on that entry.
 */
export interface LoginGate {
  /** Resolves with the methods used so far, or throws `MultiFactorRequiredError`. */
  authorize(
    member: BaseMemberEntity,
    context: LoginContext,
  ): Promise<LoginAuthorization & { readonly amr: readonly string[] }>;

  /** Throws when a session may no longer be refreshed under the current policy. */
  authorizeRefresh(member: BaseMemberEntity, claims: { readonly amr?: readonly string[] }): Promise<void>;

  /**
   * Whether an external identity may be attached to this member merely because
   * its identifier equals the account name.
   */
  allowsAutomaticLink(memberId: string): Promise<boolean>;

  /** Prepare a method the server has to speak first for. */
  beginPasskeyAssertion(mfaToken: string, expected: MultiFactorExpectation): Promise<PasskeyAssertionChallenge>;

  /** Start a passwordless login. Names no member, so it discloses none. */
  beginPasskeyLogin(): Promise<PasskeyAssertionChallenge>;

  /** Settle a challenge, once. Issues no token. */
  verify(mfaToken: string, proof: MultiFactorProof, expected: MultiFactorExpectation): Promise<VerifiedMultiFactor>;
}
