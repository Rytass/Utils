import { Inject, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { DataSource } from 'typeorm';
import type { AuthenticationResponseJSON, RegistrationResponseJSON } from '@simplewebauthn/server';
import {
  MultiFactorFailedError,
  MultiFactorMethodUnavailableError,
  MultiFactorTokenError,
} from '../constants/errors/base.error';
import type { BaseMemberEntity } from '../models/base-member.entity';
import type { PasskeyAssertionChallenge } from '../typings/login-gate';
import { MultiFactorFlowTokenService } from './flow-token.service';
import {
  BROKEN_INSTALLATION_MESSAGE,
  isBrokenInstallation,
  loadSimpleWebAuthn,
  type SimpleWebAuthn,
} from './load-simplewebauthn';
import {
  MEMBER_BASE_MULTI_FACTOR_OPTIONS,
  type MemberBaseMultiFactorOptions,
  type PasskeyOptions,
} from './multi-factor.options';
import { MemberPasskeyEntity } from './models/member-passkey.entity';
import { affectedRows, onPrimary } from './on-primary';

const DEFAULT_TIMEOUT_MS = 60_000;

/** Who an assertion has to come from: a member being challenged, or anyone with a passkey. */
export type AssertionSubject = { readonly memberId: string; readonly challengeId: string } | 'anyone';

export type NewPasskey = Omit<MemberPasskeyEntity, 'id' | 'memberId' | 'name' | 'createdAt' | 'lastUsedAt'>;

/** WebAuthn itself. Who may enrol, and what a success is worth, is decided elsewhere. */
@Injectable()
export class PasskeyService implements OnModuleInit {
  private readonly logger = new Logger(PasskeyService.name);
  private library: SimpleWebAuthn | null = null;

  constructor(
    @Inject(DataSource)
    private readonly dataSource: DataSource,
    @Inject(MEMBER_BASE_MULTI_FACTOR_OPTIONS)
    private readonly options: MemberBaseMultiFactorOptions,
    @Inject(MultiFactorFlowTokenService)
    private readonly flowTokens: MultiFactorFlowTokenService,
  ) {}

  async onModuleInit(): Promise<void> {
    if (this.options.passkey) this.library = await loadSimpleWebAuthn();
  }

  get passwordless(): boolean {
    return Boolean(this.options.passkey) && this.options.passkey?.passwordless !== false;
  }

  async registrationOptions(member: BaseMemberEntity): Promise<{ options: unknown; challenge: string }> {
    const { library, passkey } = this.require();
    const existing = await this.passkeysOf(member.id);

    const options = await library.generateRegistrationOptions({
      rpName: passkey.rpName,
      rpID: passkey.rpId,
      userName: member.account,
      // Comes back as the user handle of a passwordless login. A random id,
      // as the specification asks for: never an account name or an email.
      userID: new Uint8Array(Buffer.from(member.id, 'utf8')),
      attestationType: 'none',
      timeout: passkey.timeout ?? DEFAULT_TIMEOUT_MS,
      excludeCredentials: existing.map(({ credentialId, transports }) => ({
        id: credentialId,
        ...(transports ? { transports: transports as never } : {}),
      })),
      authenticatorSelection: {
        // A login that names no account only finds discoverable passkeys.
        residentKey: this.passwordless ? 'required' : 'preferred',
        userVerification: this.passwordless ? 'required' : (passkey.userVerification ?? 'preferred'),
      },
    });

    return { options, challenge: options.challenge };
  }

  async verifyRegistration(challenge: string, response: unknown): Promise<NewPasskey> {
    const { library, passkey } = this.require();

    const verification = await this.refuseInvalid(() =>
      library.verifyRegistrationResponse({
        response: response as RegistrationResponseJSON,
        expectedChallenge: challenge,
        expectedOrigin: [...passkey.origins],
        expectedRPID: passkey.rpId,
        // Spelled out: the library defaults to true whatever the options asked for.
        requireUserVerification: this.passwordless || passkey.userVerification === 'required',
      }),
    );

    if (!verification.verified || !verification.registrationInfo) throw new MultiFactorFailedError();

    const { credential, credentialDeviceType, credentialBackedUp, aaguid } = verification.registrationInfo;

    return {
      credentialId: credential.id,
      publicKey: Buffer.from(credential.publicKey).toString('base64url'),
      counter: credential.counter,
      transports: credential.transports?.length ? [...credential.transports] : null,
      deviceType: credentialDeviceType,
      backedUp: credentialBackedUp,
      aaguid,
    };
  }

  async beginAssertion(subject: AssertionSubject): Promise<PasskeyAssertionChallenge> {
    const { library, passkey } = this.require();
    const owned = subject === 'anyone' ? null : await this.passkeysOf(subject.memberId);

    if (owned && !owned.length) throw new MultiFactorMethodUnavailableError();

    const options = await library.generateAuthenticationOptions({
      rpID: passkey.rpId,
      timeout: passkey.timeout ?? DEFAULT_TIMEOUT_MS,
      userVerification: subject === 'anyone' ? 'required' : (passkey.userVerification ?? 'preferred'),
      ...(owned
        ? {
            allowCredentials: owned.map(({ credentialId, transports }) => ({
              id: credentialId,
              ...(transports ? { transports: transports as never } : {}),
            })),
          }
        : {}),
    });

    return {
      options,
      challengeToken: this.flowTokens.sign('passkey-assertion', {
        challenge: options.challenge,
        challengeId: subject === 'anyone' ? null : subject.challengeId,
      }),
    };
  }

  /** Check an assertion and spend its challenge. Resolves to whose it is. */
  async verifyAssertion(
    subject: AssertionSubject,
    challengeToken: string,
    response: unknown,
  ): Promise<{ memberId: string; amr: readonly string[] }> {
    const { library, passkey: configuration } = this.require();
    const token = this.flowTokens.verify('passkey-assertion', challengeToken);

    if (token.challengeId !== (subject === 'anyone' ? null : subject.challengeId)) throw new MultiFactorTokenError();

    const presented = response as Partial<AuthenticationResponseJSON> | null | undefined;

    if (typeof presented?.id !== 'string') throw new MultiFactorFailedError();

    const credentialId = presented.id;

    const passkey = await onPrimary(this.dataSource, manager =>
      manager.findOneBy(MemberPasskeyEntity, { credentialId }),
    );

    if (!passkey || (subject !== 'anyone' && passkey.memberId !== subject.memberId)) throw new MultiFactorFailedError();

    const userHandle = presented.response?.userHandle;

    // Optional when the member is known already; when they are not, it is the
    // authenticator's own statement of whose passkey this is.
    if (userHandle || subject === 'anyone') {
      if (Buffer.from(String(userHandle ?? ''), 'base64url').toString('utf8') !== passkey.memberId) {
        throw new MultiFactorFailedError();
      }
    }

    const { verified, authenticationInfo } = await this.refuseInvalid(() =>
      library.verifyAuthenticationResponse({
        response: presented as AuthenticationResponseJSON,
        expectedChallenge: token.challenge,
        expectedOrigin: [...configuration.origins],
        expectedRPID: configuration.rpId,
        requireUserVerification: subject === 'anyone' || configuration.userVerification === 'required',
        credential: {
          id: passkey.credentialId,
          publicKey: new Uint8Array(Buffer.from(passkey.publicKey, 'base64url')),
          counter: passkey.counter,
          ...(passkey.transports ? { transports: passkey.transports as never } : {}),
        },
      }),
    );

    if (!verified) throw new MultiFactorFailedError();

    // The challenge is what stops a replay: synced passkeys keep a counter of 0.
    await this.flowTokens.consume(token);

    const recorded = affectedRows(
      await this.dataSource.manager.update(
        MemberPasskeyEntity,
        { id: passkey.id, counter: passkey.counter },
        {
          counter: authenticationInfo.newCounter,
          backedUp: authenticationInfo.credentialBackedUp,
          lastUsedAt: new Date(),
        },
      ),
    );

    // Removed, or used somewhere else, since it was read.
    if (recorded !== 1) throw new MultiFactorFailedError();

    return {
      memberId: passkey.memberId,
      amr: [authenticationInfo.credentialDeviceType === 'singleDevice' ? 'hwk' : 'swk'],
    };
  }

  private passkeysOf(memberId: string): Promise<MemberPasskeyEntity[]> {
    return onPrimary(this.dataSource, manager => manager.findBy(MemberPasskeyEntity, { memberId }));
  }

  private require(): { library: SimpleWebAuthn; passkey: PasskeyOptions } {
    if (!this.options.passkey || !this.library) throw new MultiFactorMethodUnavailableError();

    return { library: this.library, passkey: this.options.passkey };
  }

  /** The library throws for every way a response can be wrong; the client learns only that it is. */
  private async refuseInvalid<T>(verify: () => Promise<T>): Promise<T> {
    try {
      return await verify();
    } catch (error) {
      // Not the client's doing: registering worked, so every member would find
      // out at their next login that their passkey is "wrong".
      if (isBrokenInstallation(error)) {
        throw new Error(BROKEN_INSTALLATION_MESSAGE, { cause: error });
      }

      this.logger.warn(`Passkey response refused: ${error instanceof Error ? error.message : error}`);

      throw new MultiFactorFailedError();
    }
  }
}
