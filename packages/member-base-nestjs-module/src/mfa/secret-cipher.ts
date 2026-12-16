import { createCipheriv, createDecipheriv, createHash, hkdfSync, randomBytes } from 'node:crypto';
import type { MultiFactorSecretCipher } from './multi-factor.options';

const MIN_KEY_LENGTH = 32;
const VERSION = 'v1';

interface DerivedKey {
  readonly id: string;
  readonly key: Buffer;
}

const deriveKey = (configured: string): DerivedKey => {
  if (typeof configured !== 'string' || configured.length < MIN_KEY_LENGTH) {
    throw new Error(`[MemberBase] encryptionKey must be a random string of at least ${MIN_KEY_LENGTH} characters.`);
  }

  const key = Buffer.from(hkdfSync('sha256', configured, '', 'member-base/totp-secret', 32));

  return { id: createHash('sha256').update(key).digest('hex').slice(0, 8), key };
};

/**
 * AES-256-GCM for TOTP secrets, which have to be read back and so cannot be
 * hashed.
 *
 * The first key encrypts; all of them decrypt, which is how a key is rotated.
 * The member id is authenticated along with the secret, so a ciphertext copied
 * onto another member's row does not decrypt there.
 */
export const createSecretCipher = (configured: string | readonly string[]): MultiFactorSecretCipher => {
  const keys = (typeof configured === 'string' ? [configured] : configured).map(deriveKey);
  const [current] = keys;

  if (!current) throw new Error('[MemberBase] encryptionKey must name at least one key.');

  return {
    encrypt: (plain: string, memberId: string): string => {
      const iv = randomBytes(12);
      const cipher = createCipheriv('aes-256-gcm', current.key, iv).setAAD(Buffer.from(memberId));
      const encrypted = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
      const parts = [iv, cipher.getAuthTag(), encrypted].map(part => part.toString('base64url'));

      return [VERSION, current.id, ...parts].join('.');
    },
    decrypt: (stored: string, memberId: string): string => {
      const [version, keyId, iv, tag, encrypted] = stored.split('.');
      const found = keys.find(({ id }) => id === keyId);

      if (version !== VERSION || !found) {
        throw new Error(
          '[MemberBase] A TOTP secret was encrypted with a key that is not configured. ' +
            'Keep retired keys in encryptionKey, after the current one.',
        );
      }

      const decipher = createDecipheriv('aes-256-gcm', found.key, Buffer.from(iv, 'base64url'), { authTagLength: 16 })
        .setAAD(Buffer.from(memberId))
        .setAuthTag(Buffer.from(tag, 'base64url'));

      return Buffer.concat([decipher.update(Buffer.from(encrypted, 'base64url')), decipher.final()]).toString('utf8');
    },
  };
};
