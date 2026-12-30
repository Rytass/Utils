import jwt from 'jsonwebtoken';
import type { TokenPairDto } from '../dto/token-pair.dto';
import { resolveCookieOptions, type CookieOptionsConfig } from './resolve-cookie-options';

/** Everything needed to write a pair the way the rest of the module reads it. */
export interface TokenCookieSettings {
  accessTokenCookieName: string;
  refreshTokenCookieName: string;
  cookieOptions: CookieOptionsConfig;
  /** Seconds. default: how long the token itself lasts. */
  accessTokenExpiration?: number;
  /** Seconds. default: how long the token itself lasts. */
  refreshTokenExpiration?: number;
}

interface CookieWriter {
  cookie(name: string, value: string, options: Record<string, unknown>): unknown;
}

/** `Max-Age` in milliseconds, or nothing for a token that does not say when it ends. */
const maxAgeOf = (token: string, seconds?: number): { maxAge?: number } => {
  if (seconds !== undefined) return { maxAge: seconds * 1000 };

  const claims = jwt.decode(token, { json: true });

  return typeof claims?.exp === 'number' && typeof claims.iat === 'number'
    ? { maxAge: (claims.exp - claims.iat) * 1000 }
    : {};
};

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
    ...maxAgeOf(tokenPair.accessToken, settings.accessTokenExpiration),
  });

  res.cookie(settings.refreshTokenCookieName, tokenPair.refreshToken, {
    ...common,
    ...maxAgeOf(tokenPair.refreshToken, settings.refreshTokenExpiration),
  });
};
