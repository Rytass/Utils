import type { MultiFactorChallenge } from '../typings/login-gate';

/**
 * Placeholder origin for parsing a same-origin destination. Never emitted.
 */
export const RELATIVE_BASE = 'https://return-to.invalid';

/**
 * Put parameters in a destination's **fragment**.
 *
 * A fragment is never sent to the server, so it stays out of access logs, out
 * of `Referer`, and out of anything a reverse proxy records — and the operating
 * system hands a custom-scheme url to a native app whole, fragment included.
 * That is what makes it the right carrier for a native app's token pair, and
 * why this is a separate path from the query-string form below rather than a
 * change to it: that form is what `cookieMode: false` and
 * `OAuthCallbacksController` have always emitted.
 *
 * An existing fragment is appended to rather than replaced. It is the caller's
 * data, and discarding it to make room is not this route's decision.
 */
export const withFragmentParams = (destination: string, params: Record<string, string>): string => {
  const isRelative = destination.startsWith('/');
  const encoded = new URLSearchParams(params).toString();

  let url: URL;

  try {
    url = new URL(destination, isRelative ? RELATIVE_BASE : undefined);
  } catch {
    // Unreachable in practice — resolveReturnToTarget emits only re-serialised
    // urls — but a misconfigured successRedirect should still redirect.
    return `${destination}${destination.includes('#') ? '&' : '#'}${encoded}`;
  }

  const existing = url.hash.replace(/^#/, '');

  url.hash = existing ? `${existing}&${encoded}` : encoded;

  return isRelative ? `${url.pathname}${url.search}${url.hash}` : url.href;
};

/**
 * A second-factor challenge as fragment parameters.
 *
 * `mfaEnroll` is present only when the member has to enrol a factor first.
 * Where the login was headed is not here: an unsigned destination handed to a
 * page that follows it is an open redirect. It travels inside `mfaToken`, and
 * comes back from completing the challenge.
 */
export const multiFactorFragment = (
  challenge: Omit<MultiFactorChallenge, 'expiresIn'> & { readonly expiresIn?: number },
): Record<string, string> => ({
  mfaToken: challenge.mfaToken,
  ...(challenge.expiresIn === undefined ? {} : { mfaExpiresIn: String(challenge.expiresIn) }),
  mfaMethods: challenge.methods.join(','),
  ...(challenge.enrollmentRequired ? { mfaEnroll: challenge.enrollableMethods.join(',') } : {}),
});
