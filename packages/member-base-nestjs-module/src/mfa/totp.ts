import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

/**
 * RFC 6238 with the parameters every authenticator app agrees on. Several
 * ignore the others and quietly produce codes that never match, so they are
 * not configurable.
 */
export const TOTP_DIGITS = 6;
export const TOTP_PERIOD_SECONDS = 30;

const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
/** The length RFC 4226 recommends: that of the HMAC-SHA1 output. */
const SECRET_BYTES = 20;

export const encodeBase32 = (input: Buffer): string => {
  const bits = [...input].map(byte => byte.toString(2).padStart(8, '0')).join('');

  return (bits.match(/.{1,5}/g) ?? []).map(chunk => BASE32[parseInt(chunk.padEnd(5, '0'), 2)]).join('');
};

export const decodeBase32 = (input: string): Buffer => {
  const bits = [...input.toUpperCase().replace(/[\s=]/g, '')]
    .map(character => {
      const value = BASE32.indexOf(character);

      if (value === -1) throw new Error('Not a base32 string');

      return value.toString(2).padStart(5, '0');
    })
    .join('');

  return Buffer.from((bits.match(/.{8}/g) ?? []).map(byte => parseInt(byte, 2)));
};

export const generateTotpSecret = (): string => encodeBase32(randomBytes(SECRET_BYTES));

export const totpStepAt = (epochMs: number): number => Math.floor(epochMs / 1000 / TOTP_PERIOD_SECONDS);

export const totpCodeFor = (secret: string, step: number): string => {
  const counter = Buffer.alloc(8);

  counter.writeBigUInt64BE(BigInt(step));

  const digest = createHmac('sha1', decodeBase32(secret)).update(counter).digest();
  const offset = digest[digest.length - 1] & 0x0f;
  const truncated = digest.readUInt32BE(offset) & 0x7fffffff;

  return String(truncated % 10 ** TOTP_DIGITS).padStart(TOTP_DIGITS, '0');
};

/**
 * The time step a code belongs to, or null. `window` is how many steps either
 * side of now are accepted, for a phone whose clock is off.
 */
export const matchTotpStep = (
  secret: string,
  code: unknown,
  window: number,
  now: number = Date.now(),
): number | null => {
  const normalized = typeof code === 'string' ? code.replace(/\s/g, '') : '';

  if (!/^\d{6}$/.test(normalized)) return null;

  const presented = Buffer.from(normalized);
  const current = totpStepAt(now);

  // Every candidate is computed whichever matches, so timing says nothing.
  const matches = Array.from({ length: window * 2 + 1 }, (_, index) => current - window + index).filter(step =>
    timingSafeEqual(Buffer.from(totpCodeFor(secret, step)), presented),
  );

  return matches.length ? matches[matches.length - 1] : null;
};

export const buildOtpauthUri = (params: { issuer: string; account: string; secret: string }): string => {
  const issuer = encodeURIComponent(params.issuer);

  return (
    `otpauth://totp/${issuer}:${encodeURIComponent(params.account)}?secret=${params.secret}&issuer=${issuer}` +
    `&algorithm=SHA1&digits=${TOTP_DIGITS}&period=${TOTP_PERIOD_SECONDS}`
  );
};
