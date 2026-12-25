import { randomBytes, timingSafeEqual } from 'node:crypto';
import {
  BadRequestException,
  Controller,
  Get,
  Inject,
  NotFoundException,
  Optional,
  Param,
  Query,
  Res,
} from '@nestjs/common';
import { IsPublic } from '../decorators/is-public.decorator';
import { OAuth2Provider } from '../typings/oauth2-provider.interface';
import {
  ACCESS_TOKEN_EXPIRATION,
  COOKIE_MODE,
  COOKIE_OPTIONS,
  OAUTH2_CLIENT_DEST_URL,
  OAUTH2_MULTI_FACTOR_URL,
  OAUTH2_PROVIDERS,
  ACCESS_TOKEN_COOKIE_NAME,
  REFRESH_TOKEN_COOKIE_NAME,
  REFRESH_TOKEN_EXPIRATION,
} from '../typings/member-base.tokens';
import { OAuthService } from '../services/oauth.service';
import type { CookieOptionsConfig } from '../utils/resolve-cookie-options';
import { writeTokenCookies } from '../utils/write-token-cookies';
import { multiFactorFragment, withFragmentParams } from '../utils/fragment-params';
import {
  MultiFactorRequiredError,
  RedirectAuthDeniedError,
  RedirectAuthTransactionError,
} from '../constants/errors/base.error';
import { readCookie } from '../utils/read-cookie';
import { resolveCookieOptions, type ResolvedCookieOptions } from '../utils/resolve-cookie-options';
import { RELATIVE_BASE } from '../utils/fragment-params';
import type { Response } from 'express';
import type { TokenPairDto } from '../dto/token-pair.dto';

const STATE_COOKIE_NAME = 'member_oauth_state';
const STATE_COOKIE_MAX_AGE_MS = 10 * 60 * 1000;
/** 32 random bytes in base64url. */
const NONCE_LENGTH = 43;

@Controller('/auth')
export class OAuthCallbacksController {
  constructor(
    @Inject(OAUTH2_PROVIDERS)
    private readonly providers: OAuth2Provider[],
    @Inject(OAUTH2_CLIENT_DEST_URL)
    private readonly clientDestUrl: string,
    @Inject(COOKIE_MODE)
    private readonly cookieMode: boolean,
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
    @Inject(OAuthService)
    private readonly oauthService: OAuthService,
    @Optional()
    @Inject(OAUTH2_MULTI_FACTOR_URL)
    private readonly multiFactorUrl: string | null = null,
  ) {}

  /**
   * Write the pair as cookies.
   *
   * Shared by all three channels so they cannot drift, and resolved through the
   * same helper as the OIDC session bridge. Each channel previously passed only
   * `httpOnly` and `secure: true`, which left two problems: the hardcoded Secure
   * flag meant nothing was stored at all over plain http during local
   * development, and with no `maxAge` these were session cookies that vanished
   * when the browser closed, unlike the ones the session bridge wrote.
   *
   * `path` was never actually broken — Express fills in `/` when it is omitted —
   * but it is written explicitly now so that `cookiePath` can move it and so
   * that clearing uses the same value.
   */
  private setTokenCookies(res: Response, tokenPair: TokenPairDto): void {
    writeTokenCookies(res.req, res, tokenPair, {
      accessTokenCookieName: this.accessTokenCookieName,
      refreshTokenCookieName: this.refreshTokenCookieName,
      cookieOptions: this.cookieOptions,
      accessTokenExpiration: this.accessTokenExpiration,
      refreshTokenExpiration: this.refreshTokenExpiration,
    });
  }

  /**
   * Not `cookiePath`, which scopes the token cookies and may exclude `/auth`,
   * and never `strict`, which is not sent on the way back from the provider.
   */
  private stateCookieOptions(res: Response): ResolvedCookieOptions {
    return { ...resolveCookieOptions(res.req, this.cookieOptions), path: '/', sameSite: 'lax' };
  }

  /**
   * Tie the authorization request to this browser: a nonce goes both into a
   * cookie and onto the end of `state`. Appended rather than replacing, so an
   * application's own `getState` value, constant or not, survives. The cookie
   * names the channel too, so one provider cannot complete another's flow.
   */
  private redirectWithState(res: Response, channel: string, loginUrl: string): void {
    const nonce = randomBytes(32).toString('base64url');
    const url = new URL(loginUrl, RELATIVE_BASE);
    const appState = url.searchParams.get('state');

    url.searchParams.set('state', appState ? `${appState}.${nonce}` : nonce);

    res.cookie(STATE_COOKIE_NAME, `${nonce}.${channel}`, {
      ...this.stateCookieOptions(res),
      maxAge: STATE_COOKIE_MAX_AGE_MS,
    });

    res.redirect(url.origin === RELATIVE_BASE ? `${url.pathname}${url.search}${url.hash}` : url.href);
  }

  /** Verify the callback's `state` and hand back the application's part of it. */
  private consumeState(res: Response, channel: string, state: unknown): string | undefined {
    const bound = readCookie(res.req, STATE_COOKIE_NAME);

    res.clearCookie(STATE_COOKIE_NAME, this.stateCookieOptions(res));

    const received = typeof state === 'string' ? state : '';
    const boundary = received.length - NONCE_LENGTH;
    const expected = Buffer.from(bound ?? '');
    const actual = Buffer.from(`${received.slice(Math.max(boundary, 0))}.${channel}`);

    if (
      boundary < 0 ||
      actual.length !== expected.length ||
      !timingSafeEqual(actual, expected) ||
      (boundary > 0 && received[boundary - 1] !== '.')
    ) {
      throw new RedirectAuthTransactionError('OAuth2 state is missing or does not match this browser');
    }

    return boundary > 0 ? received.slice(0, boundary - 1) : undefined;
  }

  /** Without cookies the pair could only travel in the URL, into logs and history. */
  private requireCookieMode(): void {
    if (!this.cookieMode) {
      throw new BadRequestException('Browser OAuth2 login requires cookieMode');
    }
  }

  @Get('/login/:channel')
  @IsPublic()
  async redirectURL(@Param('channel') channel: string, @Res() res: Response): Promise<void> {
    const provider = this.providers.find(p => p.channel === channel);

    if (!provider) {
      throw new NotFoundException();
    }

    this.requireCookieMode();

    switch (provider.channel) {
      case 'google':
        this.redirectWithState(res, channel, await this.oauthService.getGoogleOAuthLoginUrl());

        break;

      case 'facebook':
        this.redirectWithState(res, channel, await this.oauthService.getFacebookOAuthLoginUrl());

        break;

      default:
        this.redirectWithState(res, channel, await this.oauthService.getCustomOAuthLoginUrl(channel));

        break;
    }
  }

  @Get('/callbacks/:channel')
  @IsPublic()
  async callback(
    @Query('code') code: string,
    @Query('state') state: string,
    @Param('channel') channel: string,
    @Res() res: Response,
    @Query('error') error?: string,
    @Query('error_description') errorDescription?: string,
  ): Promise<void> {
    const provider = this.providers.find(p => p.channel === channel);

    if (!provider) {
      throw new NotFoundException();
    }

    this.requireCookieMode();

    const appState = this.consumeState(res, channel, state);

    // Read only once the state matches, as in RedirectAuthController.
    if (typeof error === 'string' && error) {
      throw new RedirectAuthDeniedError(error, errorDescription);
    }

    if (typeof code !== 'string' || !code) {
      throw new RedirectAuthTransactionError('Callback carried no authorization code');
    }

    try {
      await this.completeCallback(code, appState, provider, res);
    } catch (failure) {
      if (!(failure instanceof MultiFactorRequiredError)) throw failure;

      res.redirect(
        withFragmentParams(this.multiFactorUrl ?? this.clientDestUrl, {
          ...multiFactorFragment(failure.challenge),
          ...(appState ? { state: appState } : {}),
        }),
      );
    }
  }

  private async completeCallback(
    code: string,
    state: string | undefined,
    provider: OAuth2Provider,
    res: Response,
  ): Promise<void> {
    const tokenPair =
      provider.channel === 'google'
        ? await this.oauthService.loginWithGoogleOAuth2Code(code, state)
        : provider.channel === 'facebook'
          ? await this.oauthService.loginWithFacebookOAuth2Code(code, state)
          : await this.oauthService.loginWithCustomOAuth2Code(provider.channel, code, state);

    this.setTokenCookies(res, tokenPair);
    res.redirect(this.clientDestUrl);
  }
}
