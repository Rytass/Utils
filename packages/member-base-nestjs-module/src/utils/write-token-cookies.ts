import type { TokenPairDto } from '../dto/token-pair.dto';
import { resolveCookieOptions, type CookieOptionsConfig } from './resolve-cookie-options';

/** Everything needed to write a pair the way the rest of the module reads it. */
export interface TokenCookieSettings {
  accessTokenCookieName: string;
  refreshTokenCookieName: string;
  cookieOptions: CookieOptionsConfig;
  /** Seconds. */
  accessTokenExpiration: number;
  /** Seconds. */
  refreshTokenExpiration: number;
}

interface CookieWriter {
  cookie(name: string, value: string, options: Record<string, unknown>): unknown;
}

/**
 * Write a token pair as cookies.
 *
 * One function for every route that does it, so that attributes cannot drift —
 * a cookie is only ever cleared by the path and domain it was set with.
 */
export const writeTokenCookies = (
  req: Parameters<typeof resolveCookieOptions>[0],
  res: CookieWriter,
  tokenPair: Pick<TokenPairDto, 'accessToken' | 'refreshToken'>,
  settings: TokenCookieSettings,
): void => {
  const common = resolveCookieOptions(req, settings.cookieOptions);

  res.cookie(settings.accessTokenCookieName, tokenPair.accessToken, {
    ...common,
    maxAge: settings.accessTokenExpiration * 1000,
  });

  res.cookie(settings.refreshTokenCookieName, tokenPair.refreshToken, {
    ...common,
    maxAge: settings.refreshTokenExpiration * 1000,
  });
};
