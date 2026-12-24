import { Inject, Injectable, OnApplicationBootstrap } from '@nestjs/common';
import { DeepPartial, Repository } from 'typeorm';
import { BaseMemberEntity } from '../models/base-member.entity';
import { MemberOAuthRecordEntity, MemberOAuthRecordRepo } from '../models/member-oauth-record.entity';
import { MemberBaseService } from './member-base.service';
import {
  AUTH_PROVIDERS,
  AUTO_PROVISION,
  LINK_EXISTING_ACCOUNT,
  RESOLVED_MEMBER_REPO,
  SYNC_ON_AUTHENTICATE,
} from '../typings/member-base.tokens';
import type {
  AuthContext,
  AuthenticatedIdentity,
  AuthenticationProvider,
  AutoProvisionStrategy,
  IdentitySyncHandler,
  LinkExistingAccountStrategy,
} from '../typings/authentication-provider.interface';
import {
  AuthProviderMisconfiguredError,
  AuthProviderNotFoundError,
  ExternalIdentityNotLinkedError,
} from '../constants/errors/base.error';
import { TokenPairDto } from '../dto/token-pair.dto';
import { isMissing } from '../utils/is-missing';

export { PASSWORD_CHANNEL } from '../constants/password-channel';

export interface AuthenticationResult<MemberEntity extends BaseMemberEntity = BaseMemberEntity> {
  readonly member: MemberEntity;
  readonly identity: AuthenticatedIdentity;
}

/**
 * Single entry point for authenticating a member, whatever proved its identity.
 *
 * Providers answer "who is this subject"; the gateway maps that answer onto a
 * local member — the record every Casbin rule, token and audit trail hangs off
 * — and applies the provisioning and account-linking policy.
 */
@Injectable()
export class AuthenticationGateway<
  MemberEntity extends BaseMemberEntity = BaseMemberEntity,
> implements OnApplicationBootstrap {
  constructor(
    @Inject(AUTH_PROVIDERS)
    private readonly providers: AuthenticationProvider[],
    @Inject(RESOLVED_MEMBER_REPO)
    private readonly baseMemberRepo: Repository<BaseMemberEntity>,
    @Inject(MemberOAuthRecordRepo)
    private readonly externalIdentityRepo: Repository<MemberOAuthRecordEntity>,
    @Inject(MemberBaseService)
    private readonly memberBaseService: MemberBaseService<MemberEntity>,
    @Inject(AUTO_PROVISION)
    private readonly autoProvision: AutoProvisionStrategy,
    @Inject(LINK_EXISTING_ACCOUNT)
    private readonly linkExistingAccount: LinkExistingAccountStrategy,
    @Inject(SYNC_ON_AUTHENTICATE)
    private readonly syncOnAuthenticate: IdentitySyncHandler<MemberEntity> | null,
  ) {}

  onApplicationBootstrap(): void {
    if (this.linkExistingAccount === false) return;

    const qualifier = this.linkExistingAccount === 'verified-only' ? "'verified-only'" : 'true';

    // Deliberately console.warn rather than the Nest logger: this has to be
    // visible even when the host application silences or replaces the logger.
    console.warn(
      [
        `[MemberBase] linkExistingAccount is enabled (${qualifier}).`,
        'An external identity whose identifier matches an existing local account will take over that account.',
        this.linkExistingAccount === true
          ? 'Any provider that does not verify its identifier (an unverified email, for example) therefore allows account takeover.'
          : 'Only identities the provider reported as verified may link.',
        "Set linkExistingAccount: 'verified-only' to require verification, or false to disable linking entirely.",
      ].join(' '),
    );
  }

  getProvider(channel: string): AuthenticationProvider {
    const provider = this.providers.find(candidate => candidate.channel === channel);

    if (!provider) {
      throw new AuthProviderNotFoundError(channel);
    }

    return provider;
  }

  /**
   * Add a provider after the module was configured, as the passkey login does.
   * A channel can be registered once.
   */
  registerProvider(provider: AuthenticationProvider): void {
    if (this.providers.some(({ channel }) => channel === provider.channel)) {
      throw new AuthProviderMisconfiguredError(`Provider "${provider.channel}" is already registered`);
    }

    this.providers.push(provider);
  }

  listProviders(): readonly AuthenticationProvider[] {
    return this.providers;
  }

  /**
   * Authenticate through a credential provider and resolve the local member.
   */
  async authenticate(
    channel: string,
    credentials: unknown,
    context?: AuthContext,
  ): Promise<AuthenticationResult<MemberEntity>> {
    const provider = this.getProvider(channel);

    if (!provider.authenticate) {
      throw new AuthProviderMisconfiguredError(`Provider "${channel}" does not support direct authentication`);
    }

    const identity = await provider.authenticate(credentials, context);

    return this.resolve(identity);
  }

  /**
   * Complete a redirect provider's callback and resolve the local member.
   */
  async handleCallback(
    channel: string,
    params: Record<string, string>,
    context?: AuthContext,
  ): Promise<AuthenticationResult<MemberEntity>> {
    const provider = this.getProvider(channel);

    if (!provider.handleCallback) {
      throw new AuthProviderMisconfiguredError(`Provider "${channel}" does not support callbacks`);
    }

    const identity = await provider.handleCallback(params, context);

    return this.resolve(identity);
  }

  async getAuthorizationUrl(channel: string, state: string, context?: AuthContext): Promise<string> {
    const provider = this.getProvider(channel);

    if (!provider.getAuthorizationUrl) {
      throw new AuthProviderMisconfiguredError(`Provider "${channel}" does not support authorization urls`);
    }

    return provider.getAuthorizationUrl(state, context);
  }

  /**
   * Authenticate and issue a member-base token pair.
   *
   * Throws `MultiFactorRequiredError` when the policy wants a second factor.
   */
  async login(channel: string, credentials: unknown, context?: AuthContext): Promise<TokenPairDto> {
    const { member, identity } = await this.authenticate(channel, credentials, context);

    return this.memberBaseService.completeLogin(member, {
      channel,
      identity,
      domain: context?.domain,
      ip: context?.ip,
      userAgent: context?.userAgent,
    });
  }

  /**
   * Map an authenticated identity onto a local member, provisioning or linking
   * along the way when policy allows it.
   */
  async resolve(identity: AuthenticatedIdentity): Promise<AuthenticationResult<MemberEntity>> {
    const before = await this.countKnownMember(identity);
    const member = await this.resolveMember(identity);

    // Opt-in: nothing is written back unless the application asked for it.
    await this.syncOnAuthenticate?.({ identity, member, provisioned: !before });

    return { member, identity };
  }

  /**
   * Attach an external identity to a member deliberately.
   *
   * For a signed-in member linking another way to sign in. The caller has to
   * have established both halves: who the member is, and — through
   * `getProvider(channel).handleCallback()` — that the identity is theirs.
   */
  async linkIdentity(memberId: string, identity: AuthenticatedIdentity): Promise<void> {
    await this.bind(memberId, identity);
  }

  /** Whether this identity already mapped to a member before resolution. */
  private async countKnownMember(identity: AuthenticatedIdentity): Promise<boolean> {
    if (!this.syncOnAuthenticate) return true;

    if (identity.memberId) return true;

    const record = await this.externalIdentityRepo.findOne({
      where: { channel: identity.channel, channelIdentifier: identity.identifier },
    });

    return Boolean(record);
  }

  private async resolveMember(identity: AuthenticatedIdentity): Promise<MemberEntity> {
    // The password provider authenticates the member record itself, so there is
    // nothing to map: no external binding row, no provisioning decision.
    if (identity.memberId) {
      const member = await this.memberBaseService.findById(identity.memberId);

      if (!member) {
        throw new ExternalIdentityNotLinkedError();
      }

      return member;
    }

    // A provider that could not tell who this is must not match anyone: an
    // undefined identifier drops the condition from every lookup below.
    if (isMissing(identity.identifier) || identity.identifier === '') {
      throw new ExternalIdentityNotLinkedError();
    }

    const bound = await this.findBoundMember(identity);

    if (bound) return bound;

    const linked = await this.linkToExistingAccount(identity);

    if (linked) return linked;

    return this.provisionMember(identity);
  }

  private async findBoundMember(identity: AuthenticatedIdentity): Promise<MemberEntity | null> {
    const record = await this.externalIdentityRepo.findOne({
      where: { channel: identity.channel, channelIdentifier: identity.identifier },
    });

    if (!record) return null;

    const member = await this.memberBaseService.findById(record.memberId);

    if (!member) {
      throw new ExternalIdentityNotLinkedError();
    }

    return member;
  }

  private async linkToExistingAccount(identity: AuthenticatedIdentity): Promise<MemberEntity | null> {
    if (this.linkExistingAccount === false) return null;

    if (this.linkExistingAccount === 'verified-only' && identity.identifierVerified !== true) {
      return null;
    }

    const existing = await this.baseMemberRepo.findOne({ where: { account: identity.identifier } });

    if (!existing) return null;

    // Matching an account name must not be a way around a second factor the
    // member set up. Refused before the binding is written: written first, an
    // abandoned attempt would leave the next one already linked.
    if (
      this.memberBaseService.loginGate &&
      !(await this.memberBaseService.loginGate.allowsAutomaticLink(existing.id))
    ) {
      throw new ExternalIdentityNotLinkedError();
    }

    await this.bind(existing.id, identity);

    console.warn(
      `[MemberBase] External identity linked to existing account: channel=${identity.channel} ` +
        `identifier=${identity.identifier} memberId=${existing.id} verified=${identity.identifierVerified === true}`,
    );

    return existing as MemberEntity;
  }

  private async provisionMember(identity: AuthenticatedIdentity): Promise<MemberEntity> {
    if (this.autoProvision === false) {
      throw new ExternalIdentityNotLinkedError();
    }

    if (typeof this.autoProvision === 'function') {
      const memberId = await this.autoProvision(identity);

      if (!memberId) {
        throw new ExternalIdentityNotLinkedError();
      }

      const member = await this.memberBaseService.findById(memberId);

      if (!member) {
        throw new ExternalIdentityNotLinkedError();
      }

      await this.bind(member.id, identity);

      return member;
    }

    // The account name is taken by a member this identity was not allowed to
    // claim. Registering would only fail on the unique index, as a fault.
    if (await this.baseMemberRepo.findOne({ where: { account: identity.identifier } })) {
      throw new ExternalIdentityNotLinkedError();
    }

    // shouldUpdatePassword is declared on BaseMemberEntity, but MemberEntity is
    // an unresolved type parameter here so the compiler cannot see it through
    // DeepPartial<Omit<MemberEntity, ...>>.
    const memberOptions = { shouldUpdatePassword: false } as DeepPartial<Omit<MemberEntity, 'account' | 'password'>>;

    const [member] = await this.memberBaseService.registerWithoutPassword(identity.identifier, memberOptions);

    await this.bind(member.id, identity);

    return member;
  }

  private async bind(memberId: string, identity: AuthenticatedIdentity): Promise<void> {
    await this.externalIdentityRepo.save({
      memberId,
      channel: identity.channel,
      channelIdentifier: identity.identifier,
    });
  }
}
