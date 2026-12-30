import { Inject, Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { Repository } from 'typeorm';
import { Enforcer } from 'casbin';
import { BaseMemberEntity } from '../models/base-member.entity';
import { MemberBaseService } from './member-base.service';
import {
  CASBIN_ENFORCER,
  DEFAULT_ADMIN_ACCOUNT,
  DEFAULT_ADMIN_PASSWORD,
  DEFAULT_CASBIN_DOMAIN_NAME,
  RESOLVED_MEMBER_REPO,
  SUPER_ADMIN_ROLE_NAME,
} from '../typings/member-base.tokens';
import { MemberAlreadyExistedError, PasswordDoesNotMeetPolicyError } from '../constants/errors/base.error';

// Seeds a default administrator on application startup when `defaultAdminAccount`
// is configured. Idempotent: if the account already exists it does nothing. When
// no `defaultAdminPassword` is supplied, no account is created: a generated
// password could only reach the operator through the log.
@Injectable()
export class DefaultAdminBootstrapService implements OnApplicationBootstrap {
  constructor(
    @Inject(DEFAULT_ADMIN_ACCOUNT)
    private readonly defaultAdminAccount: string | null,
    @Inject(DEFAULT_ADMIN_PASSWORD)
    private readonly defaultAdminPassword: string | null,
    @Inject(RESOLVED_MEMBER_REPO)
    private readonly baseMemberRepo: Repository<BaseMemberEntity>,
    @Inject(CASBIN_ENFORCER)
    private readonly enforcer: Enforcer | null,
    @Inject(MemberBaseService)
    private readonly memberBaseService: MemberBaseService,
    @Inject(SUPER_ADMIN_ROLE_NAME)
    private readonly superAdminRole: string,
    @Inject(DEFAULT_CASBIN_DOMAIN_NAME)
    private readonly defaultCasbinDomain: string,
  ) {}

  private readonly logger = new Logger(DefaultAdminBootstrapService.name);

  async onApplicationBootstrap(): Promise<void> {
    const account = this.defaultAdminAccount;

    if (!account) return;

    const existing = await this.baseMemberRepo.findOne({ where: { account } });

    if (existing) {
      this.logger.log(`Default admin account "${account}" already exists, skipping creation.`);

      return;
    }

    const password = this.defaultAdminPassword;

    if (!password) {
      this.logger.error(
        `Default admin account "${account}" was not created: set defaultAdminPassword (from a secret store) and restart.`,
      );

      return;
    }

    let member: BaseMemberEntity;

    try {
      // register() re-validates the password and throws PasswordDoesNotMeetPolicyError
      // for a non-compliant supplied password, aborting startup by design.
      member = await this.memberBaseService.register(account, password);
    } catch (ex) {
      if (ex instanceof MemberAlreadyExistedError) {
        this.logger.log(`Default admin account "${account}" already exists, skipping creation.`);

        return;
      }

      if (ex instanceof PasswordDoesNotMeetPolicyError) throw ex;

      // Not worth keeping the application from starting: it may well run
      // without this account, as it has on every start that failed before.
      this.logger.error(
        `Failed to create default admin account "${account}": ${ex instanceof Error ? ex.message : String(ex)}`,
      );

      return;
    }

    if (this.enforcer) {
      await this.enforcer.addGroupingPolicy(member.id, this.superAdminRole, this.defaultCasbinDomain);

      this.logger.log(`Default admin account "${account}" created with super-admin permissions.`);
    } else {
      this.logger.warn(
        `Default admin account "${account}" created, but Casbin is not configured (no casbinAdapterOptions); super-admin permissions were NOT granted.`,
      );
    }
  }
}
