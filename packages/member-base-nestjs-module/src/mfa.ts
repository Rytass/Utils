// Multi-factor authentication: TOTP, recovery codes and passkeys.
//
// Isolated behind its own entry point so that its tables, and
// `@simplewebauthn/server`, only exist for applications that turn it on.
// Importing the package root never reaches this module.
export { MemberBaseMultiFactorModule, MULTI_FACTOR_ENTITIES } from './mfa/multi-factor.module';
export { MultiFactorService, type ActiveSession, type MultiFactorLoginResult } from './mfa/multi-factor.service';
export {
  MultiFactorEnrollmentService,
  type EnrolledFactor,
  type MultiFactorActor,
  type MultiFactorCredentialView,
  type MultiFactorOverview,
  type PasskeyEnrollment,
  type TotpEnrollment,
} from './mfa/multi-factor-enrollment.service';
export { PASSKEY_CHANNEL, type PasskeyCredentials } from './mfa/passkey-auth.provider';
export {
  RequireMultiFactor,
  MultiFactorGuard,
  type RequireMultiFactorOptions,
} from './mfa/require-multi-factor.decorator';
export { MEMBER_BASE_MULTI_FACTOR_OPTIONS } from './mfa/multi-factor.options';

export { MemberTotpCredentialEntity } from './mfa/models/member-totp-credential.entity';
export { MemberPasskeyEntity } from './mfa/models/member-passkey.entity';
export { MemberRecoveryCodeEntity } from './mfa/models/member-recovery-code.entity';
export { MemberMultiFactorStateEntity } from './mfa/models/member-multi-factor-state.entity';
export { MultiFactorConsumedTokenEntity } from './mfa/models/multi-factor-consumed-token.entity';

export type {
  MemberBaseMultiFactorOptions,
  MemberBaseMultiFactorAsyncOptions,
  MemberBaseMultiFactorOptionsFactory,
  MultiFactorEvent,
  MultiFactorLockoutOptions,
  MultiFactorPolicyContext,
  MultiFactorPolicyOptions,
  MultiFactorRequirement,
  MultiFactorSecretCipher,
  PasskeyOptions,
  RecoveryCodeOptions,
  TotpOptions,
} from './mfa/multi-factor.options';
