import { createSecretCipher } from '../src/mfa/secret-cipher';
import { generateRecoveryCodes, hashRecoveryCode } from '../src/mfa/recovery-code';
import {
  buildOtpauthUri,
  decodeBase32,
  encodeBase32,
  generateTotpSecret,
  matchTotpStep,
  totpCodeFor,
  totpStepAt,
} from '../src/mfa/totp';
import { assertMultiFactorOptions, type MemberBaseMultiFactorOptions } from '../src/mfa/multi-factor.options';
import {
  isBrokenInstallation,
  SIMPLEWEBAUTHN_MISSING_MESSAGE,
  toSimpleWebAuthnLoadError,
} from '../src/mfa/load-simplewebauthn';

const KEY = 'a-random-string-of-at-least-32-characters';

describe('totp', () => {
  const RFC_SECRET = encodeBase32(Buffer.from('12345678901234567890'));

  // RFC 6238 appendix B, SHA-1 rows, cut to the six digits used here.
  it.each([
    [59, '287082'],
    [1111111109, '081804'],
    [1111111111, '050471'],
    [1234567890, '005924'],
    [2000000000, '279037'],
    [20000000000, '353130'],
  ])('should match the RFC 6238 vector at %i seconds', (seconds, code) => {
    expect(totpCodeFor(RFC_SECRET, totpStepAt(seconds * 1000))).toBe(code);
  });

  it('should round-trip base32 and produce a 160-bit secret', () => {
    expect(RFC_SECRET).toBe('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ');
    expect(decodeBase32(RFC_SECRET).toString()).toBe('12345678901234567890');
    expect(decodeBase32(generateTotpSecret())).toHaveLength(20);
  });

  it('should accept the neighbouring steps the window allows, and no others', () => {
    const now = 1_700_000_000_000;
    const step = totpStepAt(now);
    const match = (offset: number, window: number): number | null =>
      matchTotpStep(RFC_SECRET, totpCodeFor(RFC_SECRET, step + offset), window, now);

    expect(match(-1, 1)).toBe(step - 1);
    expect(match(1, 1)).toBe(step + 1);
    expect(match(2, 1)).toBeNull();
    expect(match(1, 0)).toBeNull();
  });

  it.each([[''], ['12345'], ['1234567'], ['abcdef'], [undefined], [{ $ne: null }]])('should refuse %p', code => {
    expect(matchTotpStep(RFC_SECRET, code, 1)).toBeNull();
  });

  it('should accept the space an authenticator app shows in the middle', () => {
    const now = 1_700_000_000_000;
    const code = totpCodeFor(RFC_SECRET, totpStepAt(now));

    expect(matchTotpStep(RFC_SECRET, `${code.slice(0, 3)} ${code.slice(3)}`, 0, now)).toBe(totpStepAt(now));
  });

  it('should escape the issuer and the account in the otpauth uri', () => {
    const uri = new URL(buildOtpauthUri({ issuer: 'Acme & Co', account: 'a:b@example.com', secret: RFC_SECRET }));

    expect(uri.pathname).toContain('Acme%20%26%20Co:a%3Ab%40example.com');
    expect(uri.searchParams.get('issuer')).toBe('Acme & Co');
    expect(uri.searchParams.get('secret')).toBe(RFC_SECRET);
  });
});

describe('secret cipher', () => {
  it('should decrypt what it encrypted, and never encrypt the same way twice', async () => {
    const cipher = createSecretCipher(KEY);
    const first = await cipher.encrypt('SECRET', 'member-1');

    expect(first).not.toContain('SECRET');
    expect(first).not.toBe(await cipher.encrypt('SECRET', 'member-1'));
    expect(await cipher.decrypt(first, 'member-1')).toBe('SECRET');
  });

  it('should refuse a ciphertext moved to another member, or altered', async () => {
    const cipher = createSecretCipher(KEY);
    const stored = await cipher.encrypt('SECRET', 'member-1');
    const parts = stored.split('.');
    const altered = [...parts.slice(0, 4), Buffer.from('FORGED').toString('base64url')].join('.');

    expect(() => cipher.decrypt(stored, 'member-2')).toThrow();
    expect(() => cipher.decrypt(altered, 'member-1')).toThrow();
  });

  it('should keep reading under a retired key while writing under the new one', async () => {
    const retired = `${KEY}-retired`;
    const stored = await createSecretCipher(retired).encrypt('SECRET', 'member-1');
    const rotated = createSecretCipher([KEY, retired]);

    expect(await rotated.decrypt(stored, 'member-1')).toBe('SECRET');
    expect(await createSecretCipher(KEY).decrypt(await rotated.encrypt('NEW', 'm'), 'm')).toBe('NEW');
    expect(() => createSecretCipher(KEY).decrypt(stored, 'member-1')).toThrow(/key that is not configured/);
  });

  it('should refuse a key too short to be random', () => {
    expect(() => createSecretCipher('short')).toThrow(/at least 32/);
    expect(() => createSecretCipher([])).toThrow(/at least one key/);
  });
});

describe('recovery codes', () => {
  it('should be distinct, readable, and indifferent to how they are typed', () => {
    const codes = generateRecoveryCodes(10);

    expect(new Set(codes).size).toBe(10);
    expect(codes[0]).toMatch(/^([A-Z2-7]{4}-){3}[A-Z2-7]{4}$/);
    expect(hashRecoveryCode('m', codes[0].toLowerCase().replace(/-/g, ' '))).toBe(hashRecoveryCode('m', codes[0]));
    expect(hashRecoveryCode('m', codes[0])).not.toBe(hashRecoveryCode('other', codes[0]));
  });
});

describe('multi-factor options', () => {
  const totp = { issuer: 'Acme' };
  const passkey = { rpId: 'example.com', rpName: 'Acme', origins: ['https://example.com'] };

  it.each<[string, MemberBaseMultiFactorOptions, RegExp]>([
    ['nothing turned on', {}, /needs totp, passkey/],
    ['totp without a key', { totp }, /encryptionKey/],
    ['a url for an rpId', { passkey: { ...passkey, rpId: 'https://example.com' } }, /bare domain/],
    ['no origins', { passkey: { ...passkey, origins: [] } }, /at least one origin/],
    ['a passkey good for nothing', { passkey: { ...passkey, passwordless: false, secondFactor: false } }, /both/],
    ['a wide window', { totp: { ...totp, window: 10 }, encryptionKey: KEY }, /totp\.window/],
    ['a lockout that never locks', { passkey, lockout: { attempts: 0 } }, /lockout\.attempts/],
    ['an origin with a slash', { passkey: { ...passkey, origins: ['https://example.com/'] } }, /passkey\.origins/],
    ['an origin without a scheme', { passkey: { ...passkey, origins: ['example.com'] } }, /passkey\.origins/],
    ['a misspelt policy', { passkey, policy: { channels: { ldap: 'required' as never } } }, /policy\.channels\.ldap/],
    [
      'a second factor nobody can enrol',
      { passkey: { ...passkey, secondFactor: false }, policy: { channels: { password: 'always' } } },
      /can be enrolled/,
    ],
  ])('should refuse to boot with %s', (_name, options, message) => {
    expect(() => assertMultiFactorOptions(options)).toThrow(message);
  });

  it('should accept either factor alone', () => {
    expect(() => assertMultiFactorOptions({ totp, encryptionKey: KEY })).not.toThrow();
    expect(() => assertMultiFactorOptions({ passkey })).not.toThrow();

    const origins = ['http://localhost:3000', 'android:apk-key-hash:abc_DEF-123'];

    expect(() => assertMultiFactorOptions({ passkey: { ...passkey, origins } })).not.toThrow();
  });
});

describe('loading @simplewebauthn/server', () => {
  const notFound = (message: string): Error => Object.assign(new Error(message), { code: 'MODULE_NOT_FOUND' });

  it('should say what to install when the package is missing', () => {
    expect(toSimpleWebAuthnLoadError(notFound("Cannot find module '@simplewebauthn/server'"))).toMatchObject({
      message: SIMPLEWEBAUTHN_MISSING_MESSAGE,
    });
  });

  it('should tell a duplicated dependency from a wrong signature', () => {
    expect(isBrokenInstallation(new Error("Cannot get schema for 'ECDSASigValue' target"))).toBe(true);
    expect(isBrokenInstallation(new Error('Unexpected RP ID hash'))).toBe(false);
  });

  it('should not blame it for a dependency of its own', () => {
    const inner = notFound("Cannot find module 'other'\nRequire stack:\n- '@simplewebauthn/server'");

    expect(toSimpleWebAuthnLoadError(inner)).toBe(inner);
  });
});
