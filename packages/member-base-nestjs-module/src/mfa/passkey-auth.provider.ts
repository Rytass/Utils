import type {
  AuthenticatedIdentity,
  AuthenticationProvider,
  AuthProviderKind,
} from '../typings/authentication-provider.interface';
import type { PasskeyService } from './passkey.service';

export const PASSKEY_CHANNEL = 'passkey';

export interface PasskeyCredentials {
  /** From `beginPasskeyLogin()`. */
  challengeToken: string;
  /** `AuthenticationResponseJSON`, as the browser returned it. */
  response: unknown;
}

/** Signing in with a passkey and nothing else. */
export class PasskeyAuthProvider implements AuthenticationProvider<PasskeyCredentials> {
  readonly channel = PASSKEY_CHANNEL;
  readonly kind: AuthProviderKind = 'credential';
  readonly credentialType = 'webauthn' as const;

  constructor(private readonly passkeys: PasskeyService) {}

  async authenticate(credentials: PasskeyCredentials): Promise<AuthenticatedIdentity> {
    const { memberId, amr } = await this.passkeys.verifyAssertion(
      'anyone',
      credentials?.challengeToken,
      credentials?.response,
    );

    return {
      channel: this.channel,
      identifier: memberId,
      memberId,
      identifierVerified: true,
      // Something the member has, unlocked by something they know or are.
      amr: [...amr, 'mfa'],
    };
  }
}
