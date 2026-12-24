import type { Repository } from 'typeorm';
import { MemberBaseService } from '../src/services/member-base.service';
import { MemberBaseAdminService } from '../src/services/member-base-admin.service';
import { AuthenticationGateway } from '../src/services/authentication-gateway.service';
import { OAuthService } from '../src/services/oauth.service';
import { OidcClientService } from '../src/oidc/oidc-client.service';
import { MultiFactorEnrollmentService } from '../src/mfa/multi-factor-enrollment.service';
import type { BaseMemberEntity } from '../src/models/base-member.entity';
import {
  ExternalIdentityNotLinkedError,
  MemberNotFoundError,
  OidcClientNotFoundError,
} from '../src/constants/errors/base.error';

// TypeORM answers a `where` whose only value is undefined with the first row,
// so these doubles hand out the administrator to any read that reaches them.
const admin = { id: 'admin-id', account: 'admin', loginFailedCounter: 0 } as BaseMemberEntity;

const firstRowRepo = (): { findOne: jest.Mock; find: jest.Mock; update: jest.Mock; softRemove: jest.Mock } => ({
  findOne: jest.fn(async () => admin),
  find: jest.fn(async () => [admin]),
  update: jest.fn(async () => ({ affected: 1 })),
  softRemove: jest.fn(async () => admin),
});

const missing = undefined as unknown as string;

/** A service with only the collaborators a refused lookup could reach. */
const memberService = (repo: ReturnType<typeof firstRowRepo>): MemberBaseService => {
  const args: unknown[] = Array.from({ length: 23 }, () => undefined);

  args[1] = repo;

  return new (MemberBaseService as unknown as new (...values: unknown[]) => MemberBaseService)(...args);
};

describe('lookups by a missing key', () => {
  it('should not find a member for a missing id or account', async () => {
    const repo = firstRowRepo();
    const service = memberService(repo);

    await expect(service.findById(missing)).resolves.toBeNull();
    await expect(service.findByAccount(missing)).resolves.toBeNull();
    await expect(service.findByIdOnPrimary(missing)).resolves.toBeNull();
    await expect(service.getResetPasswordToken(missing)).rejects.toBeInstanceOf(MemberNotFoundError);
    await expect(service.verifyCredentials(missing, 'password')).rejects.toBeInstanceOf(MemberNotFoundError);
    await expect(service.resetLoginFailedCounter(missing)).rejects.toBeInstanceOf(MemberNotFoundError);
    expect(repo.findOne).not.toHaveBeenCalled();
    expect(repo.update).not.toHaveBeenCalled();
  });

  it('should not archive or reset whoever comes first', async () => {
    const repo = firstRowRepo();
    const service = new MemberBaseAdminService(
      repo as unknown as Repository<BaseMemberEntity>,
      {} as never,
      {} as never,
      {},
      {} as never,
    );

    await expect(service.archiveMember(missing)).rejects.toBeInstanceOf(MemberNotFoundError);
    await expect(service.resetMemberPassword(missing, 'Passw0rd!', true)).rejects.toBeInstanceOf(MemberNotFoundError);
    expect(repo.softRemove).not.toHaveBeenCalled();
    expect(repo.update).not.toHaveBeenCalled();
  });

  it('should not remove or restore the first oidc client', async () => {
    const repo = firstRowRepo();
    const service = new OidcClientService(repo as never, {} as never);

    await expect(service.findOne(missing)).resolves.toBeNull();
    await expect(service.remove(missing)).rejects.toBeInstanceOf(OidcClientNotFoundError);
    await expect(service.restore(missing)).rejects.toBeInstanceOf(OidcClientNotFoundError);
    expect(repo.softRemove).not.toHaveBeenCalled();
  });

  it("should not list every member's factors", async () => {
    const service = Object.create(MultiFactorEnrollmentService.prototype) as MultiFactorEnrollmentService;

    await expect(service.listFactors(missing)).resolves.toEqual({ credentials: [], recoveryCodesRemaining: 0 });
  });

  it.each([undefined, null, ''])('should not link a provider identity of %p to anyone', async identifier => {
    const members = firstRowRepo();
    const bindings = { findOne: jest.fn(async () => ({ memberId: admin.id })), save: jest.fn() };
    const gateway = new AuthenticationGateway(
      [],
      members as unknown as Repository<BaseMemberEntity>,
      bindings as never,
      { findById: jest.fn(async () => admin), loginGate: null } as never,
      true,
      true,
      null,
    );

    await expect(gateway.resolve({ channel: 'custom', identifier: identifier as string })).rejects.toBeInstanceOf(
      ExternalIdentityNotLinkedError,
    );

    expect(bindings.findOne).not.toHaveBeenCalled();
    expect(members.findOne).not.toHaveBeenCalled();
    expect(bindings.save).not.toHaveBeenCalled();
  });

  it('should refuse an OAuth2 provider that returns no account', async () => {
    const members = firstRowRepo();
    const completeLogin = jest.fn();
    const service = new OAuthService(
      [
        {
          channel: 'custom',
          getAccessTokenFromCode: async (): Promise<string> => 'token',
          getAccountFromAccessToken: async (): Promise<string> => missing,
        } as never,
      ],
      members as unknown as Repository<BaseMemberEntity>,
      {} as never,
      { completeLogin } as never,
    );

    await expect(service.loginWithCustomOAuth2Code('custom', 'code')).rejects.toThrow('no account identifier');
    expect(completeLogin).not.toHaveBeenCalled();
    expect(members.findOne).not.toHaveBeenCalled();
  });
});
