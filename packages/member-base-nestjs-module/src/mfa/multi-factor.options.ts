import type { ModuleMetadata, Type } from '@nestjs/common';
import type { BaseMemberEntity } from '../models/base-member.entity';
import type { AuthenticatedIdentity } from '../typings/authentication-provider.interface';
import type { MultiFactorMethodName, MultiFactorPurpose } from '../typings/login-gate';

/**
 * - `never`: the first factor is enough.
 * - `enrolled`: a second factor is asked for if the member has one.
 * - `always`: a second factor is asked for; a member without one enrols during
 *   the login.
 */
export type MultiFactorRequirement = 'never' | 'enrolled' | 'always';

export interface MultiFactorPolicyContext {
  member: BaseMemberEntity;
  channel: string;
  /** What the channel reported. An upstream issuer's `amr` is in `identity.attributes`. */
  identity?: AuthenticatedIdentity;
  ip?: string;
  userAgent?: string;
}

export interface MultiFactorPolicyOptions {
  /**
   * Requirement per channel.
   * default: `{ password: 'enrolled' }`. A passkey login is multi-factor by
   * itself and is never asked for more, whatever is set here.
   */
  channels?: Record<string, MultiFactorRequirement>;
  /**
   * Requirement for channels `channels` does not name: LDAP, Entra, an OIDC
   * issuer, OAuth2.
   * default: 'never' — such a source is expected to apply its own. A member
   * with TOTP who signs in that way is then not asked for it. The exception is
   * a provider that authenticated a local member itself (it reported a
   * `memberId`), which is treated like the password channel.
   */
  otherChannels?: MultiFactorRequirement;
  /**
   * Decide per login — by role, network, or a preference the member set.
   * Return undefined to fall back to the two options above.
   */
  resolve?: (
    context: MultiFactorPolicyContext,
  ) => MultiFactorRequirement | undefined | Promise<MultiFactorRequirement | undefined>;
  /**
   * What a refresh does with a session that never passed a second factor
   * although the policy would now ask for one: sessions from before this module
   * was added, or before the member enrolled. Sessions from a channel that was
   * 'never' asked are left alone, and one from a channel since moved from
   * 'enrolled' to 'always' lasts until the member enrols: the session does not
   * name its channel. Revoke such sessions when tightening the policy. The
   * password channel is always held to its current setting.
   * default: 'allow'. Such a session otherwise lives for as long as it keeps
   * refreshing. 'enforce' refuses it and the user signs in again.
   */
  existingSessions?: 'allow' | 'enforce';
}

export interface TotpOptions {
  /** Shown by the authenticator app. */
  issuer: string;
  /** default: `member.account` */
  accountLabel?: (member: BaseMemberEntity) => string;
  /** 30-second steps accepted either side of now, for clock drift. 0 to 2. default: 1 */
  window?: number;
  /** Authenticators one member may have. Each adds to what a guess can hit. 1 to 5. default: 1 */
  maxCredentials?: number;
}

export interface RecoveryCodeOptions {
  /** default: 10 */
  count?: number;
}

export interface PasskeyOptions {
  /** Relying party id: the registrable domain, without scheme or port. */
  rpId: string;
  /** Shown by the browser. */
  rpName: string;
  /**
   * Every origin a passkey may be used from, scheme and port included. Native
   * Android apps have an `android:apk-key-hash:` one.
   */
  origins: readonly string[];
  /** Sign in with a passkey alone, through the 'passkey' channel. default: true */
  passwordless?: boolean;
  /** Accept a passkey as the second factor. default: true */
  secondFactor?: boolean;
  /**
   * Biometrics or PIN when used as a second factor. default: 'preferred'.
   * A passwordless login always requires it.
   */
  userVerification?: 'required' | 'preferred' | 'discouraged';
  /** default: 10 */
  maxCredentials?: number;
  /** How long the browser waits for the user, in milliseconds. default: 60000 */
  timeout?: number;
}

/**
 * Wrong TOTP codes are counted apart from wrong passwords, because a right
 * password clears that counter: sharing it would give whoever knows the
 * password unlimited guesses at the code.
 *
 * Only a success clears this one. Passkeys and recovery codes cannot be
 * guessed, are not counted, and stay usable while codes are locked.
 */
export interface MultiFactorLockoutOptions {
  /** Wrong codes before a lock, and between the ones after it. default: 5 */
  attempts?: number;
  /** First lock, in seconds. Each further one doubles. default: 900 */
  seconds?: number;
  /** Longest lock, in seconds. default: 86400 */
  maxSeconds?: number;
  /**
   * Consecutive wrong codes after which codes stay locked until a passkey, a
   * recovery code or an administrator unlocks them. default: 100
   */
  maxConsecutiveFailures?: number;
}

/**
 * Encrypts TOTP secrets at rest, in place of `encryptionKey`. Either may be
 * async, so KMS or Vault Transit will do. Bind the ciphertext to `memberId`
 * where the backend supports additional authenticated data.
 */
export interface MultiFactorSecretCipher {
  encrypt(plain: string, memberId: string): string | Promise<string>;
  decrypt(stored: string, memberId: string): string | Promise<string>;
}

export interface MultiFactorEvent {
  type:
    | 'challenged'
    | 'verified'
    | 'failed'
    | 'locked'
    | 'enrolled'
    | 'removed'
    | 'recovery_codes_regenerated'
    | 'reset';
  memberId: string;
  method?: MultiFactorMethodName;
  purpose?: MultiFactorPurpose;
  channel?: string;
}

export interface MemberBaseMultiFactorOptions {
  /**
   * Encrypts TOTP secrets. Any random string of at least 32 characters.
   *
   * Required for `totp` unless `secretCipher` is given, and never generated:
   * a key lost on restart would lock every member out. To rotate, put the new
   * key first and keep the old one after it.
   */
  encryptionKey?: string | readonly string[];
  secretCipher?: MultiFactorSecretCipher;
  /** Seconds a member has to answer. default: 300 */
  challengeExpiration?: number;
  policy?: MultiFactorPolicyOptions;
  /** Omit to turn authenticator apps off. */
  totp?: TotpOptions;
  /** Omit to turn passkeys off. Requires `@simplewebauthn/server`. */
  passkey?: PasskeyOptions;
  /** default: on, 10 codes, handed out when the first second factor is enrolled. */
  recoveryCodes?: false | RecoveryCodeOptions;
  lockout?: MultiFactorLockoutOptions;
  management?: {
    /** Seconds since signing in within which factors may be changed. default: 600 */
    maxAuthAge?: number;
    /** Sign the member's other sessions out when their factors change. default: true */
    revokeOtherSessions?: boolean;
  };
  /**
   * Told about everything that happens, for an audit trail or a "your sign-in
   * methods changed" email. Not awaited; a failure is logged.
   */
  onEvent?: (event: MultiFactorEvent) => void | Promise<void>;
}

export interface MemberBaseMultiFactorOptionsFactory {
  createMultiFactorOptions(): Promise<MemberBaseMultiFactorOptions> | MemberBaseMultiFactorOptions;
}

export interface MemberBaseMultiFactorAsyncOptions extends Pick<ModuleMetadata, 'imports'> {
  useFactory?: (...args: never[]) => Promise<MemberBaseMultiFactorOptions> | MemberBaseMultiFactorOptions;
  inject?: unknown[];
  useClass?: Type<MemberBaseMultiFactorOptionsFactory>;
  useExisting?: Type<MemberBaseMultiFactorOptionsFactory>;
}

export const MEMBER_BASE_MULTI_FACTOR_OPTIONS = Symbol('MEMBER_BASE_MULTI_FACTOR_OPTIONS');

const assertInteger = (name: string, value: number | undefined, min: number, max: number): void => {
  if (value === undefined || (Number.isInteger(value) && value >= min && value <= max)) return;

  throw new Error(`[MemberBase] ${name} must be a whole number from ${min} to ${max}, but got: ${value}`);
};

const REQUIREMENTS: readonly unknown[] = ['never', 'enrolled', 'always'] satisfies MultiFactorRequirement[];

/** Compared to the browser's as a string, so it has to be written exactly as a browser writes it. */
const isOrigin = (value: string): boolean => {
  if (/^android:apk-key-hash:\S+$/.test(value)) return true;

  try {
    return new URL(value).origin === value;
  } catch {
    return false;
  }
};

const assertPolicy = ({ policy, totp, passkey }: MemberBaseMultiFactorOptions): void => {
  if (!policy) return;

  const requirements = [
    ...Object.entries(policy.channels ?? {}).map(([channel, value]) => [`policy.channels.${channel}`, value] as const),
    ...(policy.otherChannels === undefined ? [] : [['policy.otherChannels', policy.otherChannels] as const]),
  ];

  requirements.forEach(([name, value]) => {
    if (!REQUIREMENTS.includes(value)) {
      throw new Error(`[MemberBase] ${name} must be 'never', 'enrolled' or 'always', but got: ${value}`);
    }

    if (value === 'always' && !totp && passkey?.secondFactor === false) {
      throw new Error(`[MemberBase] ${name} is 'always', but no configured method can be enrolled as a second factor.`);
    }
  });

  if (policy.existingSessions !== undefined && !['allow', 'enforce'].includes(policy.existingSessions)) {
    throw new Error(
      `[MemberBase] policy.existingSessions must be 'allow' or 'enforce', but got: ${policy.existingSessions}`,
    );
  }
};

/** Fails at boot what would otherwise fail at somebody's login. */
export const assertMultiFactorOptions = (options: MemberBaseMultiFactorOptions): void => {
  const { totp, passkey, lockout } = options;

  if (!totp && !passkey) {
    throw new Error('[MemberBase] MemberBaseMultiFactorModule needs totp, passkey, or both configured.');
  }

  if (totp && !options.encryptionKey && !options.secretCipher) {
    throw new Error('[MemberBase] totp needs encryptionKey (or secretCipher) to store its secrets encrypted.');
  }

  if (totp && !totp.issuer) throw new Error('[MemberBase] totp.issuer is required.');

  if (passkey) {
    if (!passkey.rpId || /[/:]/.test(passkey.rpId)) {
      throw new Error(`[MemberBase] passkey.rpId must be a bare domain, but got: ${passkey.rpId}`);
    }

    if (!Array.isArray(passkey.origins) || !passkey.origins.length) {
      throw new Error('[MemberBase] passkey.origins must list at least one origin.');
    }

    const malformed = passkey.origins.find(origin => !isOrigin(origin));

    if (malformed !== undefined) {
      throw new Error(
        `[MemberBase] passkey.origins must hold scheme, host and port only, like https://app.example.com, but got: ${malformed}`,
      );
    }

    if (passkey.passwordless === false && passkey.secondFactor === false) {
      throw new Error('[MemberBase] passkey is configured but both passwordless and secondFactor are off.');
    }
  }

  assertPolicy(options);

  assertInteger('totp.window', totp?.window, 0, 2);
  assertInteger('totp.maxCredentials', totp?.maxCredentials, 1, 5);
  assertInteger('passkey.maxCredentials', passkey?.maxCredentials, 1, 100);
  assertInteger('recoveryCodes.count', options.recoveryCodes ? options.recoveryCodes.count : undefined, 1, 50);
  assertInteger('challengeExpiration', options.challengeExpiration, 30, 3600);
  assertInteger('management.maxAuthAge', options.management?.maxAuthAge, 1, 86400);
  assertInteger('lockout.attempts', lockout?.attempts, 1, 100);
  assertInteger('lockout.seconds', lockout?.seconds, 1, 86400);
  assertInteger('lockout.maxSeconds', lockout?.maxSeconds, 1, 31536000);
  assertInteger('lockout.maxConsecutiveFailures', lockout?.maxConsecutiveFailures, 1, 1000);
};
