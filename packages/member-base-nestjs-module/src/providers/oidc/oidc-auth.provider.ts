import { createHash, randomBytes } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { OidcMetadataResolver } from './oidc-discovery';
import { AuthProviderMisconfiguredError, InvalidToken } from '../../constants/errors/base.error';
import { assertUsableCertificate, clientAssertionParams, type ClientCertificate } from '../../utils/client-assertion';
import type {
  AuthContext,
  AuthenticatedIdentity,
  AuthenticationProvider,
  AuthorizationRequest,
  AuthProviderKind,
} from '../../typings/authentication-provider.interface';

/** A PEM certificate and its matching PEM private key. */
export type OidcClientCertificate = ClientCertificate;

export interface OidcAuthProviderOptions {
  /** Channel name this provider registers under. */
  channel: string;
  /** Issuer identifier; discovery is performed against `${issuer}/.well-known/openid-configuration`. */
  issuer: string;

  /**
   * Base URL to use for back-channel calls (discovery, token, JWKS, userinfo)
   * in place of the issuer's public origin.
   *
   * The issuer identifier is a stable public name that also appears in the id
   * token, so it cannot be swapped for an internal address without breaking
   * verification. But when the provider runs next to the issuer — a sidecar
   * container, a service on the same cluster — routing server-to-server calls
   * through the public hostname means leaving and re-entering the network for
   * no reason, and often does not resolve at all.
   *
   * Endpoints are rewritten by replacing the issuer prefix, so
   * `https://idp.example.com/oidc/token` becomes
   * `http://localhost:4530/oidc/token`. The user-facing authorization URL is
   * never rewritten: the browser has to reach the public address.
   */
  internalBaseUrl?: string;

  clientId: string;
  /**
   * Shared-secret client authentication. Mutually exclusive with
   * `clientCertificate`.
   */
  clientSecret?: string;
  /**
   * Certificate client authentication — `private_key_jwt` (RFC 7523).
   *
   * Mutually exclusive with `clientSecret`. Preferred wherever the issuer
   * supports it, and on Microsoft Entra effectively required for anything
   * long-lived: a client secret there
   * [cannot be given a lifetime beyond 24 months](https://learn.microsoft.com/en-us/entra/identity-platform/how-to-add-credentials),
   * so a secret-based integration has a scheduled outage built into it.
   *
   * A fresh assertion is signed per token request. Nothing is cached, so the
   * provider stays as stateless as it is with a secret.
   */
  clientCertificate?: OidcClientCertificate;
  redirectUri: string;
  /** default: ['openid', 'profile', 'email'] */
  scope?: string[];
  /** default: true. RFC 7636 is mandatory for public clients and harmless otherwise. */
  usePKCE?: boolean;
  /**
   * Claim used as the stable identifier for the local binding.
   * default: 'sub' — the only claim an issuer guarantees is stable.
   */
  identifierClaim?: string;
  /**
   * Fetch the userinfo endpoint and merge its claims into the identity.
   * default: false — the id token usually carries everything needed.
   */
  fetchUserinfo?: boolean;
  /** Extra authorization request parameters (prompt, login_hint, acr_values...). */
  extraAuthorizationParams?: Record<string, string>;
}

interface TokenResponse {
  readonly access_token: string;
  readonly id_token?: string;
  readonly refresh_token?: string;
}

interface IdTokenClaims {
  readonly sub: string;
  readonly aud: string | string[];
  readonly iss: string;
  readonly nonce?: string;
  readonly email?: string;
  readonly email_verified?: boolean;
  readonly [claim: string]: unknown;
}

const base64url = (input: Buffer): string => input.toString('base64url');

const decodeProtectedHeader = (token: string): { kid?: string; alg?: string } => {
  const [encodedHeader] = token.split('.');

  if (!encodedHeader) {
    throw new InvalidToken();
  }

  try {
    return JSON.parse(Buffer.from(encodedHeader, 'base64url').toString('utf8')) as { kid?: string; alg?: string };
  } catch {
    throw new InvalidToken();
  }
};

/**
 * Authenticates against any standards-compliant OIDC issuer.
 *
 * Unlike the bundled OAuth2 flows this performs discovery, uses PKCE, and
 * actually verifies the id token signature, issuer, audience and nonce before
 * trusting a single claim.
 *
 * The provider is stateless: the PKCE verifier and nonce are handed back to the
 * caller in the authorization request and must be returned through
 * handleCallback, so the application can run more than one instance.
 */
export class OidcAuthProvider implements AuthenticationProvider {
  readonly channel: string;
  readonly kind: AuthProviderKind = 'redirect';

  private readonly metadata: OidcMetadataResolver;

  constructor(private readonly options: OidcAuthProviderOptions) {
    if (options.clientSecret && options.clientCertificate) {
      // Choosing one silently would make "which credential is in use"
      // answerable only by reading this file — and the two fail in different
      // ways at the issuer.
      throw new AuthProviderMisconfiguredError(
        `Provider "${options.channel}" was given both clientSecret and clientCertificate; supply exactly one`,
      );
    }

    // Checked at construction rather than at the first login: a mismatched pair
    // is a deployment mistake, and the issuer only ever reports it as a bare
    // invalid_client hours later.
    if (options.clientCertificate) assertUsableCertificate(options.clientCertificate);

    this.channel = options.channel;
    this.metadata = new OidcMetadataResolver(options.issuer, options.internalBaseUrl);
  }

  async createAuthorizationRequest(_context?: AuthContext): Promise<AuthorizationRequest> {
    const { authorization_endpoint: authorizationEndpoint } = await this.metadata.getDiscovery();

    const state = base64url(randomBytes(16));
    const nonce = base64url(randomBytes(16));
    const usePKCE = this.options.usePKCE ?? true;
    const codeVerifier = usePKCE ? base64url(randomBytes(32)) : undefined;

    const params = new URLSearchParams({
      client_id: this.options.clientId,
      response_type: 'code',
      redirect_uri: this.options.redirectUri,
      scope: (this.options.scope ?? ['openid', 'profile', 'email']).join(' '),
      state,
      nonce,
      ...this.options.extraAuthorizationParams,
    });

    if (codeVerifier) {
      params.set('code_challenge', base64url(createHash('sha256').update(codeVerifier).digest()));
      params.set('code_challenge_method', 'S256');
    }

    return {
      url: `${authorizationEndpoint}?${params.toString()}`,
      state,
      nonce,
      codeVerifier,
    };
  }

  async getAuthorizationUrl(): Promise<string> {
    // PKCE and nonce demand that the caller retain per-attempt secrets, which a
    // bare url cannot express.
    throw new AuthProviderMisconfiguredError(
      `Provider "${this.channel}" requires createAuthorizationRequest so the PKCE verifier and nonce can be retained`,
    );
  }

  /**
   * Complete the callback.
   *
   * Expects `code`, plus the `codeVerifier` and `nonce` the caller stored when
   * the authorization request was created. State validation belongs to the
   * caller, which is the side that persisted it.
   */
  async handleCallback(params: Record<string, string>): Promise<AuthenticatedIdentity> {
    const { code, codeVerifier, nonce } = params;

    if (!code) {
      throw new InvalidToken();
    }

    const tokens = await this.exchangeCode(code, codeVerifier);

    if (!tokens.id_token) {
      throw new AuthProviderMisconfiguredError(`Issuer for "${this.channel}" returned no id token`);
    }

    const claims = await this.verifyIdToken(tokens.id_token, nonce);
    const attributes: Record<string, unknown> = this.options.fetchUserinfo
      ? this.mergeUserinfo(claims, await this.fetchUserinfo(tokens.access_token))
      : claims;

    const identifierClaim = this.options.identifierClaim ?? 'sub';
    const identifier = attributes[identifierClaim];

    if (typeof identifier !== 'string' || identifier === '') {
      throw new AuthProviderMisconfiguredError(
        `Claim "${identifierClaim}" is missing from the identity returned by "${this.channel}"`,
      );
    }

    return {
      channel: this.channel,
      identifier,
      // Only meaningful when the identifier is an email; for a sub-based
      // identifier the issuer is authoritative by definition.
      identifierVerified: identifierClaim === 'sub' ? true : attributes.email_verified === true,
      attributes,
    };
  }

  /**
   * Add the userinfo claims to the verified ones.
   *
   * A `sub` naming somebody else means the response is not about the person the
   * id token is (OIDC Core 5.3.2). And `email_verified` speaks for one address:
   * it is not carried over to a different one userinfo reports.
   */
  private mergeUserinfo(claims: IdTokenClaims, userinfo: Record<string, unknown> | undefined): Record<string, unknown> {
    if (!userinfo) return claims;

    if (userinfo.sub !== claims.sub) throw new InvalidToken();

    const normalize = (email: unknown): unknown => (typeof email === 'string' ? email.toLowerCase() : email);
    const replacesEmail = userinfo.email !== undefined && normalize(userinfo.email) !== normalize(claims.email);

    return {
      ...claims,
      ...userinfo,
      // What the id token was verified against is not userinfo's to change.
      iss: claims.iss,
      aud: claims.aud,
      nonce: claims.nonce,
      ...(replacesEmail && userinfo.email_verified === undefined ? { email_verified: false } : {}),
    };
  }

  private async exchangeCode(code: string, codeVerifier?: string): Promise<TokenResponse> {
    const { token_endpoint: tokenEndpoint } = await this.metadata.getDiscovery();

    const body = new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      redirect_uri: this.options.redirectUri,
      client_id: this.options.clientId,
      ...(codeVerifier ? { code_verifier: codeVerifier } : {}),
    });

    const headers: Record<string, string> = { 'content-type': 'application/x-www-form-urlencoded' };

    if (this.options.clientCertificate) {
      // `aud` is the endpoint the issuer PUBLISHES, never the internal address
      // the request is actually sent to: it is what the issuer verifies the
      // assertion against, so a back-channel rewrite must not reach it.
      Object.entries(
        clientAssertionParams({
          clientId: this.options.clientId,
          audience: tokenEndpoint,
          credential: this.options.clientCertificate,
        }),
      ).forEach(([key, value]) => body.set(key, value));
    } else if (this.options.clientSecret) {
      const credentials = `${this.options.clientId}:${this.options.clientSecret}`;

      headers.authorization = `Basic ${Buffer.from(credentials).toString('base64')}`;
    }

    const response = await fetch(this.metadata.toInternalUrl(tokenEndpoint), {
      method: 'POST',
      headers,
      body: body.toString(),
    });

    if (!response.ok) {
      throw new InvalidToken();
    }

    return (await response.json()) as TokenResponse;
  }

  private async verifyIdToken(idToken: string, expectedNonce?: string): Promise<IdTokenClaims> {
    const { kid } = decodeProtectedHeader(idToken);
    const key = await this.metadata.getSigningKey(kid);
    const { issuer } = await this.metadata.getDiscovery();

    let claims: IdTokenClaims;

    try {
      claims = jwt.verify(idToken, key, {
        issuer,
        audience: this.options.clientId,
        // Pinned to asymmetric algorithms: accepting the token's own alg would
        // let an issuer (or an attacker who can reach this endpoint) downgrade
        // to HMAC and have the public key treated as a shared secret.
        algorithms: ['RS256', 'RS384', 'RS512', 'PS256', 'PS384', 'PS512', 'ES256', 'ES384', 'ES512'],
      }) as IdTokenClaims;
    } catch {
      throw new InvalidToken();
    }

    // A nonce is only enforced when the caller retained one; an issuer echoing
    // a different value means the response was replayed from another session.
    if (expectedNonce !== undefined && claims.nonce !== expectedNonce) {
      throw new InvalidToken();
    }

    return claims;
  }

  /** Undefined when the issuer publishes no userinfo endpoint; the id token then stands alone. */
  private async fetchUserinfo(accessToken: string): Promise<Record<string, unknown> | undefined> {
    const { userinfo_endpoint: userinfoEndpoint } = await this.metadata.getDiscovery();

    if (!userinfoEndpoint) return undefined;

    const response = await fetch(this.metadata.toInternalUrl(userinfoEndpoint), {
      headers: { authorization: `Bearer ${accessToken}` },
    });

    if (!response.ok) {
      throw new InvalidToken();
    }

    return (await response.json()) as Record<string, unknown>;
  }
}
