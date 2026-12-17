import { isModuleNotFound } from '../constants/load-typeorm-adapter';

export type SimpleWebAuthn = typeof import('@simplewebauthn/server');

export const SIMPLEWEBAUTHN_MISSING_MESSAGE =
  '[MemberBase] passkey is configured but "@simplewebauthn/server" could not be resolved. ' +
  'Install it (npm i @simplewebauthn/server). It is an optional peer dependency: only passkeys need it. ' +
  'Version 14 requires Node 22; use version 13 on Node 20.';

/** Only what is missing is reported as missing; its own failures pass through. */
export const toSimpleWebAuthnLoadError = (error: unknown): unknown =>
  isModuleNotFound(error) && /['"]@simplewebauthn\/server['"]/.test(String((error as Error).message).split('\n')[0])
    ? new Error(SIMPLEWEBAUTHN_MISSING_MESSAGE, { cause: error })
    : error;

/**
 * `@peculiar/asn1-schema` keeps a registry per installed copy. With two copies
 * one is filled and the other read, and no ECDSA signature can be checked.
 */
export const isBrokenInstallation = (error: unknown): boolean =>
  error instanceof Error && /^Cannot get schema for /.test(error.message);

export const BROKEN_INSTALLATION_MESSAGE =
  '[MemberBase] Passkey signatures cannot be verified because more than one version of "@peculiar/asn1-schema" is ' +
  'installed below "@simplewebauthn/server". Deduplicate it (npm dedupe, or yarn dedupe "@peculiar/*").';

export const loadSimpleWebAuthn = async (): Promise<SimpleWebAuthn> => {
  try {
    return await import('@simplewebauthn/server');
  } catch (error) {
    throw toSimpleWebAuthnLoadError(error);
  }
};
