import * as argon2 from 'argon2';
import { MemberBannedError, MemberNotFoundError, PasswordExpiredError } from '../src/constants/errors/base.error';
import { BaseMemberEntity } from '../src/models/base-member.entity';
import type { MemberLoginLogEntity } from '../src/models/member-login-log.entity';
import type { MemberSessionService } from '../src/services/member-session.service';
import { MemberBaseService } from '../src/services/member-base.service';
import type { PasswordValidatorService } from '../src/services/password-validator.service';
import { memberRepoWrites, readCopy, withLoginLogTransactions } from './__utils__/member-repo-writes';

jest.mock('argon2', () => {
  const actual = jest.requireActual<typeof argon2>('argon2');

  return { ...actual, hash: jest.fn(actual.hash), verify: jest.fn(actual.verify) };
});

const verify = jest.mocked(argon2.verify);
const hash = jest.mocked(argon2.hash);

const THRESHOLD = 3;
const PASSWORD = 'Passw0rd-one';
const CHEAP = { memoryCost: 1024, timeCost: 2, parallelism: 1 };

interface Setup {
  readonly failures?: number;
  readonly autoUnlockSeconds?: number | null;
  readonly expired?: boolean;
  readonly password?: string;
  readonly refuseClaim?: boolean;
}

const createService = async (setup: Setup = {}): Promise<{ service: MemberBaseService; member: BaseMemberEntity }> => {
  const member = Object.assign(new BaseMemberEntity(), {
    id: '00000000-0000-0000-0000-000000000001',
    account: 'alice',
    password: setup.password ?? (await argon2.hash(PASSWORD, CHEAP)),
    passwordChangedAt: new Date(),
    loginFailedCounter: setup.failures ?? 0,
    shouldUpdatePassword: false,
  });

  const memberRepo = {
    findOne: jest.fn(async ({ where }: { where: { account: string } }) =>
      where.account === member.account ? readCopy(member) : null,
    ),
    ...memberRepoWrites(() => [member]),
    ...(setup.refuseClaim ? { increment: jest.fn(async () => ({ affected: 0, raw: [], generatedMaps: [] })) } : {}),
  };

  const loginLogRepo = {
    findOne: jest.fn(async () => ({ createdAt: new Date() }) as MemberLoginLogEntity),
    save: jest.fn(async (entity: unknown) => entity),
    create: jest.fn((entity: unknown) => entity),
  };

  withLoginLogTransactions(memberRepo, loginLogRepo);

  const service = new MemberBaseService(
    undefined,
    memberRepo as never,
    loginLogRepo as never,
    THRESHOLD,
    3600,
    'reset-secret',
    'access-secret',
    900,
    'refresh-secret',
    86_400,
    false,
    {} as never,
    setup.expired ? 1 : undefined,
    setup.expired ?? false,
    { shouldUpdatePassword: () => setup.expired ?? false } as unknown as PasswordValidatorService,
    ({ id, account }: BaseMemberEntity) => ({ id, account }),
    setup.autoUnlockSeconds ?? null,
    CHEAP,
    true,
    false,
    {} as MemberSessionService,
  );

  verify.mockClear();
  hash.mockClear();

  return { service, member };
};

/**
 * What tells an attacker whether an account exists is how long the refusal
 * takes, and argon2 is all but a few milliseconds of that. Counting the work
 * says the same as timing it, without depending on the machine.
 */
describe('a login refused without checking the password', () => {
  it('should do the work of one check for an account that does not exist', async () => {
    const { service } = await createService();

    await expect(service.login('nobody', PASSWORD)).rejects.toBeInstanceOf(MemberNotFoundError);

    expect(verify).toHaveBeenCalledTimes(1);
    // At the cost members' own passwords are hashed with.
    expect(verify.mock.calls[0][0]).toContain('$m=1024,t=2,p=1$');
  });

  it('should make the hash it checks against only once', async () => {
    const { service } = await createService();

    service.onApplicationBootstrap();
    await service.login('nobody', PASSWORD).catch(() => undefined);
    await service.login('nobody-else', PASSWORD).catch(() => undefined);

    expect(hash).toHaveBeenCalledTimes(1);
    expect(verify).toHaveBeenCalledTimes(2);
  });

  it.each<[string, Setup, new () => Error]>([
    ['locked', { failures: THRESHOLD }, MemberBannedError],
    ['locked until later', { failures: THRESHOLD, autoUnlockSeconds: 600 }, MemberBannedError],
    ['locked by an attempt made at the same moment', { failures: 1, refuseClaim: true }, MemberBannedError],
    ['held to an expired password', { expired: true }, PasswordExpiredError],
  ])('should check once against the own hash of a member %s, and still refuse', async (_, setup, refusal) => {
    const { service, member } = await createService(setup);

    // With the right password: having checked it must not let it through.
    await expect(service.login('alice', PASSWORD)).rejects.toBeInstanceOf(refusal);

    expect(verify.mock.calls).toEqual([[member.password, PASSWORD]]);
  });

  it('should give the same refusal when the stored value is not a hash', async () => {
    const { service } = await createService({ failures: THRESHOLD, password: 'imported-from-elsewhere' });

    await expect(service.login('alice', PASSWORD)).rejects.toBeInstanceOf(MemberBannedError);
  });

  it('should check the password of an ordinary login once, as before', async () => {
    const { service } = await createService();

    await service.login('alice', 'wrong').catch(() => undefined);

    expect(verify).toHaveBeenCalledTimes(1);
  });
});
