import { Inject, Injectable, Logger, OnApplicationBootstrap, Optional } from '@nestjs/common';
import jwt from 'jsonwebtoken';
import { MemberBaseService } from '../services/member-base.service';
import {
  ACCESS_TOKEN_COOKIE_NAME,
  ACCESS_TOKEN_EXPIRATION,
  ACCESS_TOKEN_SECRET,
  COOKIE_MODE,
  COOKIE_OPTIONS,
  REFRESH_TOKEN_COOKIE_NAME,
  REFRESH_TOKEN_EXPIRATION,
} from '../typings/member-base.tokens';
import {
  resolveCookieOptions,
  type CookieOptionsConfig,
  type ResolvedCookieOptions,
} from '../utils/resolve-cookie-options';
import { readCookies } from '../utils/read-cookie';
import { MEMBER_BASE_OIDC_OPTIONS } from './oidc.tokens';
import type { MemberBaseOidcProviderOptions } from './oidc-provider.options';
import type { BaseMemberEntity } from '../models/base-member.entity';
import type { TokenPairDto } from '../dto/token-pair.dto';
import type { LoginAuthorization } from '../typings/login-gate';
import { MultiFactorSessionRejectedError } from '../constants/errors/base.error';

interface CookieCapableResponse {
  cookie?(name: string, value: string, options: Record<string, unknown>): unknown;
  clearCookie?(name: string, options: Record<string, unknown>): unknown;
  /** Express hangs the request off the response, which is where the host lives. */
  req?: {
    headers?: Record<string, string | string[] | undefined>;
    hostname?: string;
    cookies?: Record<string, string>;
    ip?: string;
  };
}

interface CookieCapableRequest {
  cookies?: Record<string, string>;
  headers?: Record<string, string | string[] | undefined>;
}

export interface LocalSessionClaims {
  id: string;
  authTime?: number;
  /** The member-base session the access token was issued for. */
  sid?: string;
  /** How the member authenticated. Absent without multi-factor authentication. */
  amr?: string[];
}

/**
 * Bridges the provider's own session with the member-base session.
 *
 * An application that is both an issuer and a resource server ends up with two
 * session concepts. Without a bridge, logging in at the interaction page leaves
 * the application's own API believing nobody is signed in, and signing in at
 * the application's login page still forces a second login when a service
 * provider asks for authorization.
 */
@Injectable()
export class OidcSsoBridge implements OnApplicationBootstrap {
  private readonly logger = new Logger(OidcSsoBridge.name);

  constructor(
    @Inject(MEMBER_BASE_OIDC_OPTIONS)
    private readonly options: MemberBaseOidcProviderOptions,
    @Inject(MemberBaseService)
    private readonly memberBaseService: MemberBaseService,
    @Inject(COOKIE_MODE)
    private readonly cookieMode: boolean,
    @Inject(ACCESS_TOKEN_SECRET)
    private readonly accessTokenSecret: string,
    @Inject(ACCESS_TOKEN_EXPIRATION)
    private readonly accessTokenExpiration: number,
    @Inject(REFRESH_TOKEN_EXPIRATION)
    private readonly refreshTokenExpiration: number,
    @Optional()
    @Inject(ACCESS_TOKEN_COOKIE_NAME)
    private readonly accessTokenCookieName: string = 'access_token',
    @Optional()
    @Inject(REFRESH_TOKEN_COOKIE_NAME)
    private readonly refreshTokenCookieName: string = 'refresh_token',
    @Optional()
    @Inject(COOKIE_OPTIONS)
    private readonly cookieOptions: CookieOptionsConfig = { path: '/', sameSite: 'lax' },
  ) {}

  onApplicationBootstrap(): void {
    if (!this.enabled) return;

    if (this.issueLocalSession && !this.cookieMode) {
      this.logger.warn(
        'ssoBridge.issueLocalSession is enabled but cookieMode is off. A redirect-based login cannot hand a ' +
          'header-bearer token to the browser, so local session issuance is disabled. Enable cookieMode to use it.',
      );
    }
  }

  get enabled(): boolean {
    return this.options.ssoBridge?.enabled ?? true;
  }

  get issueLocalSession(): boolean {
    return this.enabled && (this.options.ssoBridge?.issueLocalSession ?? true);
  }

  get acceptLocalSession(): boolean {
    return this.enabled && (this.options.ssoBridge?.acceptLocalSession ?? true);
  }

  get unifiedLogout(): boolean {
    return this.enabled && (this.options.ssoBridge?.unifiedLogout ?? true);
  }

  /**
   * Issue member-base cookies after a successful interaction login, so the
   * application's own API recognises the same browser.
   *
   * `amr` is what the login proved. Required once multi-factor authentication
   * is on, like everywhere else a token pair is issued.
   */
  issueSession(res: unknown, member: BaseMemberEntity, options?: { amr?: readonly string[] }): void {
    const response = res as CookieCapableResponse;

    if (!this.issuesCookiesOn(response)) return;

    // Synchronous on purpose: this method always was, and a caller that does
    // not await it must still find the cookies on the response.
    const tokenPair = this.memberBaseService.issueTokenPairDetached(member, {
      ...this.sessionContextOf(response),
      ...(options?.amr ? { amr: options.amr } : {}),
    });

    this.writeCookies(response, tokenPair);
  }

  /**
   * `issueSession` for a login multi-factor authentication decided on. Waits for
   * the session, and refuses it when the member's factors changed meanwhile.
   */
  async issueAuthorizedSession(
    res: unknown,
    member: BaseMemberEntity,
    authorization: LoginAuthorization,
  ): Promise<void> {
    const response = res as CookieCapableResponse;

    if (!this.issuesCookiesOn(response)) return;

    const tokenPair = await this.memberBaseService.issueTokenPair(member, {
      ...this.sessionContextOf(response),
      amr: authorization.amr,
      stillHolds: authorization.stillHolds,
    });

    this.writeCookies(response, tokenPair);
  }

  private issuesCookiesOn(response: CookieCapableResponse): boolean {
    return this.issueLocalSession && this.cookieMode && typeof response.cookie === 'function';
  }

  private sessionContextOf(response: CookieCapableResponse): { ip?: string; userAgent?: string } {
    const userAgent = response.req?.headers?.['user-agent'];

    return { ip: response.req?.ip, ...(typeof userAgent === 'string' ? { userAgent } : {}) };
  }

  private writeCookies(response: CookieCapableResponse, tokenPair: TokenPairDto): void {
    const common = this.cookieAttributes(response);

    response.cookie?.(this.accessTokenCookieName, tokenPair.accessToken, {
      ...common,
      maxAge: this.accessTokenExpiration * 1000,
    });

    response.cookie?.(this.refreshTokenCookieName, tokenPair.refreshToken, {
      ...common,
      maxAge: this.refreshTokenExpiration * 1000,
    });
  }

  /**
   * End the member-base session and clear its cookies.
   *
   * Clearing the cookies alone only makes this browser forget the token; a copy
   * of it, or a refresh already in flight, would carry on working. So the
   * session behind the refresh cookie is revoked as well.
   *
   * Still synchronous, as it always was: the cookies are cleared before this
   * returns, and the revocation is started but not waited for. If it fails it
   * is logged — the browser is signed out either way. A logout route that must
   * know the session is gone before it answers should await
   * `memberBaseService.revokeSessionByRefreshToken()` itself.
   */
  clearSession(res: unknown): void {
    if (!this.unifiedLogout) return;

    const response = res as CookieCapableResponse;

    // Every refresh cookie the browser sent, not just the first: a sibling
    // subdomain can plant a second one of the same name, and revoking only that
    // would leave the member's own session open.
    const refreshTokens = response.req ? readCookies(response.req, this.refreshTokenCookieName) : [];

    for (const refreshToken of refreshTokens) {
      this.memberBaseService.revokeSessionByRefreshToken(refreshToken, 'logout').catch((error: unknown) => {
        this.logger.error(
          `Cookies were cleared but the session could not be revoked: ${error instanceof Error ? error.message : error}`,
        );
      });
    }

    this.clearCookies(response);
  }

  private clearCookies(response: CookieCapableResponse): void {
    if (typeof response.clearCookie !== 'function') return;

    // Path and domain have to match what the cookie was set with, or the
    // browser treats this as a different cookie and leaves the session in place.
    const { path, domain } = this.cookieAttributes(response);

    response.clearCookie(this.accessTokenCookieName, { path, ...(domain ? { domain } : {}) });
    response.clearCookie(this.refreshTokenCookieName, { path, ...(domain ? { domain } : {}) });
  }

  /**
   * The issuer decides `secure`, not the request.
   *
   * This module is configured with its own public URL, which is a far more
   * reliable signal than the Host header: a reverse proxy that does not rewrite
   * Host — nginx's default when `proxy_set_header Host` is omitted — hands the
   * application `localhost`, and deriving the flag from that would silently
   * stop marking session cookies Secure on an https deployment.
   *
   * An explicit `cookieSecure` still wins, for a deployment where TLS
   * terminates somewhere the issuer does not describe.
   */
  private cookieAttributes(response: CookieCapableResponse): ResolvedCookieOptions {
    return resolveCookieOptions(response.req, {
      ...this.cookieOptions,
      secure: this.cookieOptions.secure ?? this.isSecure(),
    });
  }

  /**
   * Decide whether an existing member-base session may stand in for an
   * interactive login.
   *
   * Two request parameters must be honoured or the relying party's own security
   * decisions are silently voided:
   *
   *   prompt=login — the client is explicitly demanding a fresh authentication
   *   max_age      — the client will not accept an authentication older than N
   *
   * A token predating the authTime claim carries no authentication time, so it
   * can never satisfy max_age and correctly falls through to the login page.
   */
  async resolveSkippableLogin(
    req: unknown,
    params: Record<string, unknown>,
  ): Promise<{ member: BaseMemberEntity; authTime?: number; amr?: string[] } | null> {
    if (!this.acceptLocalSession) return null;

    const prompt = typeof params.prompt === 'string' ? params.prompt.split(' ') : [];

    if (prompt.includes('login')) return null;

    const claims = await this.readActiveLocalSession(req);

    if (!claims) return null;

    if (claims.authTime === undefined) return null;

    const maxAge = this.parseMaxAge(params.max_age);

    if (maxAge !== null) {
      // max_age=0 means the client accepts no prior authentication at all,
      // which the specification equates to prompt=login. Comparing timestamps
      // would let a session authenticated within the same second slip through.
      if (maxAge === 0) return null;

      if (claims.authTime === undefined) return null;

      if (claims.authTime < Math.floor(Date.now() / 1000) - maxAge) return null;
    }

    const member = await this.memberBaseService.findById(claims.id);

    return member ? { member, authTime: claims.authTime, ...(claims.amr ? { amr: claims.amr } : {}) } : null;
  }

  /**
   * The claims of the member-base access token on this request, verified by
   * signature and expiry only.
   *
   * It does not know whether the session behind the token has since been
   * ended. Anything that turns the answer into a longer-lived credential — an
   * OIDC login — must use `readActiveLocalSession` instead.
   */
  readLocalSession(req: unknown): LocalSessionClaims | null {
    const token = this.extractToken(req);

    if (!token) return null;

    try {
      const payload = jwt.verify(token, this.accessTokenSecret) as {
        id?: string;
        authTime?: number;
        sid?: string;
        amr?: unknown;
      };

      return typeof payload.id === 'string'
        ? {
            id: payload.id,
            authTime: payload.authTime,
            ...(typeof payload.sid === 'string' ? { sid: payload.sid } : {}),
            // Without a gate the claim, if any, is the application's own.
            ...(this.memberBaseService.loginGate && Array.isArray(payload.amr)
              ? { amr: payload.amr.filter((method): method is string => typeof method === 'string') }
              : {}),
          }
        : null;
    } catch {
      return null;
    }
  }

  /**
   * `readLocalSession`, and the session it names is still open.
   *
   * An access token outlives a logout by up to its own lifetime; that window is
   * accepted for ordinary requests. It is not accepted here, because an OIDC
   * login started from it yields an issuer session and relying-party tokens
   * that live far longer than 15 minutes and that no member-base revocation can
   * reach. A token without a `sid` names no session and is refused.
   */
  async readActiveLocalSession(req: unknown): Promise<LocalSessionClaims | null> {
    const claims = this.readLocalSession(req);

    if (!claims?.sid) return null;

    if (!(await this.memberBaseService.isSessionActive(claims.id, claims.sid))) return null;

    return (await this.satisfiesPolicy(claims)) ? claims : null;
  }

  /** A session the policy would no longer refresh must not become a longer-lived one at the issuer. */
  private async satisfiesPolicy(claims: LocalSessionClaims): Promise<boolean> {
    const { loginGate } = this.memberBaseService;

    if (!loginGate) return true;

    const member = await this.memberBaseService.findByIdOnPrimary(claims.id);

    if (!member) return false;

    try {
      await loginGate.authorizeRefresh(member, { amr: claims.amr });

      return true;
    } catch (error) {
      if (error instanceof MultiFactorSessionRejectedError) return false;

      throw error;
    }
  }

  private extractToken(req: unknown): string | null {
    const request = req as CookieCapableRequest;
    const authorization = request.headers?.authorization;
    const header = Array.isArray(authorization) ? authorization[0] : authorization;

    if (typeof header === 'string' && /^bearer /i.test(header)) {
      return header.slice(7);
    }

    return request.cookies?.[this.accessTokenCookieName] ?? null;
  }

  private parseMaxAge(value: unknown): number | null {
    if (value === undefined || value === null || value === '') return null;

    const parsed = Number(value);

    // An unparseable max_age is treated as "re-authenticate": failing open here
    // would hand the client a session older than it was willing to accept.
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
  }

  private isSecure(): boolean {
    return this.options.issuer.startsWith('https://');
  }
}
