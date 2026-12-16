import { createHash, randomBytes } from 'node:crypto';
import { encodeBase32 } from './totp';

/** 80 bits: beyond guessing, online or off, which is what allows a fast hash. */
const CODE_BYTES = 10;

/** XXXX-XXXX-XXXX-XXXX */
export const generateRecoveryCodes = (count: number): string[] =>
  Array.from({ length: count }, () => (encodeBase32(randomBytes(CODE_BYTES)).match(/.{4}/g) ?? []).join('-'));

/** Case, spaces and dashes are how a person copies it, not part of it. */
export const hashRecoveryCode = (memberId: string, code: unknown): string =>
  createHash('sha256')
    .update(
      `${memberId}:${String(code)
        .toUpperCase()
        .replace(/[^A-Z2-7]/g, '')}`,
    )
    .digest('hex');
