import { ExecutionContext } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DataSource, getMetadataArgsStorage } from 'typeorm';
import { verify as verifyJWT } from 'jsonwebtoken';
import { MemberBaseModule } from '../src/member-base.module';
import { MemberBaseService } from '../src/services/member-base.service';
import { AuthenticationGateway } from '../src/services/authentication-gateway.service';
import { BaseMemberEntity } from '../src/models/base-member.entity';
import { MemberLoginLogEntity } from '../src/models/member-login-log.entity';
import { MemberPasswordHistoryEntity } from '../src/models/member-password-history.entity';
import { MemberOAuthRecordEntity } from '../src/models/member-oauth-record.entity';
import { MemberSessionEntity } from '../src/models/member-session.entity';
import type { MemberBaseModuleOptionsDTO } from '../src/typings/member-base-module-options.dto';
import type { AuthTokenPayloadBase } from '../src/typings/auth-token-payload';
import type { MultiFactorChallenge, MultiFactorProof } from '../src/typings/login-gate';
import type { AuthenticationProvider } from '../src/typings/authentication-provider.interface';
import {
  MemberBaseMultiFactorModule,
  MemberMultiFactorStateEntity,
  MemberPasskeyEntity,
  MemberRecoveryCodeEntity,
  MemberTotpCredentialEntity,
  MULTI_FACTOR_ENTITIES,
  MultiFactorEnrollmentService,
  MultiFactorGuard,
  MultiFactorService,
  type MemberBaseMultiFactorOptions,
  type MultiFactorEvent,
} from '../src/mfa';
import { MultiFactorInventoryService } from '../src/mfa/multi-factor-inventory.service';
import { totpCodeFor, totpStepAt } from '../src/mfa/totp';
import {
  ExternalIdentityNotLinkedError,
  InvalidPasswordError,
  MultiFactorCredentialLimitError,
  MultiFactorCredentialNotFoundError,
  MultiFactorFailedError,
  MultiFactorLockedError,
  MultiFactorMethodUnavailableError,
  MultiFactorNotConsideredError,
  MultiFactorRequiredError,
  MultiFactorSessionRejectedError,
  MultiFactorStepUpRequiredError,
  MultiFactorTokenError,
  SessionNotFoundError,
} from '../src/constants/errors/base.error';
import { SoftwareAuthenticator } from './__utils__/software-authenticator';

const ACCESS_TOKEN_SECRET = 'access-secret';
const REFRESH_TOKEN_SECRET = 'refresh-secret';
const ENCRYPTION_KEY = 'a-random-string-of-at-least-32-characters';
const PASSWORD = 'Passw0rd-one';
const ORIGIN = 'https://app.example.com';
const RP_ID = 'example.com';

// The package's entities declare Postgres types; give sqlite ones it accepts.
const SQLITE_TYPES: Record<string, string> = { timestamptz: 'datetime', cidr: 'varchar', int2: 'smallint' };

for (const column of getMetadataArgsStorage().columns) {
  if (typeof column.options.type === 'string' && column.options.type in SQLITE_TYPES) {
    column.options.type = SQLITE_TYPES[column.options.type] as typeof column.options.type;
  }

  if (column.options.default === 'now()') {
    column.options.default = (): string => 'CURRENT_TIMESTAMP';
  }
}

const CORE_ENTITIES = [
  BaseMemberEntity,
  MemberLoginLogEntity,
  MemberPasswordHistoryEntity,
  MemberOAuthRecordEntity,
  MemberSessionEntity,
];

const DIRECTORY: AuthenticationProvider = {
  channel: 'directory',
  kind: 'credential',
  authenticate: async (credentials: unknown) => ({
    channel: 'directory',
    identifier: (credentials as { account: string }).account,
    identifierVerified: true,
    amr: ['mfa'],
  }),
};

interface Harness {
  moduleRef: TestingModule;
  dataSource: DataSource;
  service: MemberBaseService;
  gateway: AuthenticationGateway;
  mfa: MultiFactorService;
  enrollment: MultiFactorEnrollmentService;
  events: MultiFactorEvent[];
}

let offsetMs = 0;
const open: TestingModule[] = [];

const boot = async (
  multiFactor: Partial<MemberBaseMultiFactorOptions> = {},
  base: MemberBaseModuleOptionsDTO = {},
): Promise<Harness> => {
  const events: MultiFactorEvent[] = [];

  const moduleRef = await Test.createTestingModule({
    imports: [
      TypeOrmModule.forRoot({
        type: 'better-sqlite3',
        database: ':memory:',
        entities: [...CORE_ENTITIES, ...MULTI_FACTOR_ENTITIES],
        synchronize: true,
      }),
      MemberBaseModule.forRoot({
        accessTokenSecret: ACCESS_TOKEN_SECRET,
        refreshTokenSecret: REFRESH_TOKEN_SECRET,
        enableGlobalGuard: false,
        loginLogEnabled: false,
        linkExistingAccount: true,
        authProviders: [DIRECTORY],
        requireLoginGate: true,
        ...base,
      }),
      MemberBaseMultiFactorModule.forRoot({
        encryptionKey: ENCRYPTION_KEY,
        totp: { issuer: 'Acme' },
        passkey: { rpId: RP_ID, rpName: 'Acme', origins: [ORIGIN] },
        onEvent: event => {
          events.push(event);
        },
        ...multiFactor,
      }),
    ],
  }).compile();

  await moduleRef.init();
  open.push(moduleRef);

  return {
    moduleRef,
    dataSource: moduleRef.get(DataSource),
    service: moduleRef.get(MemberBaseService),
    gateway: moduleRef.get(AuthenticationGateway),
    mfa: moduleRef.get(MultiFactorService),
    enrollment: moduleRef.get(MultiFactorEnrollmentService),
    events,
  };
};

const payloadOf = (pair: { accessToken: string }): AuthTokenPayloadBase =>
  verifyJWT(pair.accessToken, ACCESS_TOKEN_SECRET, {
    clockTimestamp: Math.floor(Date.now() / 1000),
  }) as AuthTokenPayloadBase;

const challengeOf = async (login: Promise<unknown>): Promise<MultiFactorChallenge> => {
  const error = await login.then(
    () => null,
    (reason: unknown) => reason,
  );

  expect(error).toBeInstanceOf(MultiFactorRequiredError);

  return (error as MultiFactorRequiredError).challenge;
};

/** The current code, a step later than any used before it. */
const nextCode = (secret: string): string => {
  offsetMs += 30_000;

  return totpCodeFor(secret, totpStepAt(Date.now()));
};

const currentCode = (secret: string): string => totpCodeFor(secret, totpStepAt(Date.now()));

const wrongCode = (secret: string): string => {
  const near = [-1, 0, 1].map(step => totpCodeFor(secret, totpStepAt(Date.now()) + step));

  return ['000000', '111111', '222222', '333333'].find(code => !near.includes(code)) as string;
};

interface Enrolled {
  member: BaseMemberEntity;
  secret: string;
  recoveryCodes: readonly string[];
  id: string;
}

const withTotp = async (harness: Harness, account = 'alice'): Promise<Enrolled> => {
  const member = await harness.service.register(account, PASSWORD);
  const pair = await harness.service.login(account, PASSWORD);

  const { enrollmentToken, secret } = await harness.enrollment.beginTotpEnrollment({
    payload: payloadOf(pair),
    password: PASSWORD,
  });

  const { recoveryCodes, id } = await harness.enrollment.confirmTotpEnrollment(enrollmentToken, currentCode(secret));

  return { member, secret, recoveryCodes: recoveryCodes ?? [], id };
};

const loginWithTotp = async (harness: Harness, secret: string, account = 'alice'): Promise<AuthTokenPayloadBase> => {
  const { mfaToken } = await challengeOf(harness.service.login(account, PASSWORD));

  return payloadOf(await harness.mfa.completeMultiFactor(mfaToken, { method: 'totp', code: nextCode(secret) }));
};

const withPasskey = async (
  harness: Harness,
  actor: Parameters<MultiFactorEnrollmentService['beginPasskeyEnrollment']>[0],
  options: Partial<SoftwareAuthenticator['options']> = {},
): Promise<{ authenticator: SoftwareAuthenticator; id: string }> => {
  const authenticator = new SoftwareAuthenticator({ origin: ORIGIN, rpId: RP_ID, ...options });
  const begun = await harness.enrollment.beginPasskeyEnrollment(actor, { name: 'Laptop' });

  const { id } = await harness.enrollment.confirmPasskeyEnrollment(
    begun.enrollmentToken,
    authenticator.create(begun.options),
  );

  return { authenticator, id };
};

beforeEach(() => {
  const real = Date.now.bind(Date);

  offsetMs = 0;
  jest.spyOn(Date, 'now').mockImplementation(() => real() + offsetMs);
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
});

afterEach(async () => {
  await Promise.all(open.splice(0).map(moduleRef => moduleRef.close()));
  jest.restoreAllMocks();
});

describe('a password login', () => {
  it('should stay a single step for a member without a second factor, and say so in amr', async () => {
    const { service } = await boot();

    await service.register('alice', PASSWORD);

    expect(payloadOf(await service.login('alice', PASSWORD)).amr).toEqual(['pwd']);
  });

  it('should stop at a challenge that carries no tokens, and finish with a code', async () => {
    const harness = await boot();
    const { secret, member } = await withTotp(harness);
    const challenge = await challengeOf(harness.service.login('alice', PASSWORD, { domain: 'tenant-a' }));

    expect(challenge).toMatchObject({ methods: ['totp', 'recovery_code'], enrollmentRequired: false });
    expect(JSON.stringify(challenge)).not.toMatch(/accessToken|refreshToken/);

    const pair = await harness.mfa.completeMultiFactor(challenge.mfaToken, { method: 'totp', code: nextCode(secret) });

    expect(payloadOf(pair)).toMatchObject({ id: member.id, domain: 'tenant-a', amr: ['pwd', 'otp', 'mfa'] });

    const refreshed = await harness.service.refreshToken(pair.refreshToken);

    expect(payloadOf(refreshed).amr).toEqual(['pwd', 'otp', 'mfa']);
  });

  it('should not accept a challenge token as an access token, nor the reverse', async () => {
    const harness = await boot();

    await withTotp(harness);

    const { mfaToken } = await challengeOf(harness.service.login('alice', PASSWORD));

    expect(() => verifyJWT(mfaToken, ACCESS_TOKEN_SECRET)).toThrow();

    await harness.service.register('bob', PASSWORD);

    const { accessToken } = await harness.service.login('bob', PASSWORD);

    await expect(
      harness.mfa.completeMultiFactor(accessToken, { method: 'totp', code: '000000' }),
    ).rejects.toBeInstanceOf(MultiFactorTokenError);
  });

  it('should still call a wrong password a wrong password', async () => {
    const harness = await boot();

    await withTotp(harness);

    await expect(harness.service.login('alice', 'Wrong-pass1')).rejects.toBeInstanceOf(InvalidPasswordError);
  });

  it('should refuse a code seen before, and a challenge answered before', async () => {
    const harness = await boot();
    const { secret } = await withTotp(harness);
    const first = await challengeOf(harness.service.login('alice', PASSWORD));
    const second = await challengeOf(harness.service.login('alice', PASSWORD));
    const proof: MultiFactorProof = { method: 'totp', code: nextCode(secret) };

    await harness.mfa.completeMultiFactor(first.mfaToken, proof);

    await expect(harness.mfa.completeMultiFactor(second.mfaToken, proof)).rejects.toBeInstanceOf(
      MultiFactorFailedError,
    );

    await expect(
      harness.mfa.completeMultiFactor(first.mfaToken, { method: 'totp', code: nextCode(secret) }),
    ).rejects.toBeInstanceOf(MultiFactorTokenError);
  });

  it('should let a challenge expire, and void it when the password changes', async () => {
    const harness = await boot();
    const { secret, member } = await withTotp(harness);
    const late = await challengeOf(harness.service.login('alice', PASSWORD));

    offsetMs += 301_000;

    await expect(
      harness.mfa.completeMultiFactor(late.mfaToken, { method: 'totp', code: nextCode(secret) }),
    ).rejects.toBeInstanceOf(MultiFactorTokenError);

    const stale = await challengeOf(harness.service.login('alice', PASSWORD));

    await harness.dataSource
      .getRepository(BaseMemberEntity)
      .update({ id: member.id }, { passwordChangedAt: new Date('2030-01-01T00:00:00.000Z') });

    await expect(
      harness.mfa.completeMultiFactor(stale.mfaToken, { method: 'totp', code: nextCode(secret) }),
    ).rejects.toBeInstanceOf(MultiFactorTokenError);
  });

  it('should take each recovery code once', async () => {
    const harness = await boot();
    const { recoveryCodes } = await withTotp(harness);

    expect(recoveryCodes).toHaveLength(10);

    const proof: MultiFactorProof = { method: 'recovery_code', code: recoveryCodes[0].toLowerCase() };
    const first = await challengeOf(harness.service.login('alice', PASSWORD));

    expect(payloadOf(await harness.mfa.completeMultiFactor(first.mfaToken, proof)).amr).toContain('mfa');

    const second = await challengeOf(harness.service.login('alice', PASSWORD));

    await expect(harness.mfa.completeMultiFactor(second.mfaToken, proof)).rejects.toBeInstanceOf(
      MultiFactorFailedError,
    );
  });
});

describe('guessing codes', () => {
  const guess = async (harness: Harness, secret: string): Promise<unknown> => {
    // A fresh challenge every time: the right password must not buy more guesses.
    const { mfaToken } = await challengeOf(harness.service.login('alice', PASSWORD));

    return harness.mfa.completeMultiFactor(mfaToken, { method: 'totp', code: wrongCode(secret) }).then(
      () => null,
      (error: unknown) => error,
    );
  };

  it('should lock after five, across logins, and refuse the right code while locked', async () => {
    const harness = await boot();
    const { secret } = await withTotp(harness);

    for (let attempt = 0; attempt < 5; attempt += 1) {
      expect(await guess(harness, secret)).toBeInstanceOf(MultiFactorFailedError);
    }

    const { mfaToken } = await challengeOf(harness.service.login('alice', PASSWORD));

    await expect(
      harness.mfa.completeMultiFactor(mfaToken, { method: 'totp', code: nextCode(secret) }),
    ).rejects.toBeInstanceOf(MultiFactorLockedError);

    expect(harness.events.filter(({ type }) => type === 'locked')).toHaveLength(1);
  });

  it('should double the lock each time', async () => {
    const harness = await boot({ lockout: { attempts: 1, seconds: 100, maxSeconds: 250 } });
    const { secret } = await withTotp(harness);

    const lockSeconds = async (): Promise<number> => {
      await guess(harness, secret);

      const state = await harness.dataSource.getRepository(MemberMultiFactorStateEntity).findOneByOrFail({});
      const seconds = Math.round((new Date(state.lockedUntil as Date).getTime() - Date.now()) / 1000);

      offsetMs += seconds * 1000 + 1000;

      return seconds;
    };

    expect([await lockSeconds(), await lockSeconds(), await lockSeconds()]).toEqual([100, 200, 250]);
  });

  it('should leave a recovery code usable, which also unlocks', async () => {
    const harness = await boot({ lockout: { attempts: 1, maxConsecutiveFailures: 1 } });
    const { secret, recoveryCodes } = await withTotp(harness);

    await guess(harness, secret);

    expect(await guess(harness, secret)).toMatchObject({ retryAt: null });

    const { mfaToken } = await challengeOf(harness.service.login('alice', PASSWORD));

    await harness.mfa.completeMultiFactor(mfaToken, { method: 'recovery_code', code: recoveryCodes[0] });

    expect((await loginWithTotp(harness, secret)).amr).toContain('mfa');
  });
});

describe('enrolling', () => {
  it('should store nothing before the first code is confirmed, and only ciphertext after', async () => {
    const harness = await boot();

    await harness.service.register('alice', PASSWORD);

    const payload = payloadOf(await harness.service.login('alice', PASSWORD));
    const rows = harness.dataSource.getRepository(MemberTotpCredentialEntity);
    const { enrollmentToken, secret } = await harness.enrollment.beginTotpEnrollment({ payload, password: PASSWORD });

    expect(await rows.count()).toBe(0);
    expect(Buffer.from(enrollmentToken.split('.')[1], 'base64url').toString()).not.toContain(secret);

    await expect(harness.enrollment.confirmTotpEnrollment(enrollmentToken, wrongCode(secret))).rejects.toBeInstanceOf(
      MultiFactorFailedError,
    );

    await harness.enrollment.confirmTotpEnrollment(enrollmentToken, currentCode(secret));

    expect((await rows.findOneByOrFail({})).secret).not.toContain(secret);

    await expect(harness.enrollment.confirmTotpEnrollment(enrollmentToken, nextCode(secret))).rejects.toBeInstanceOf(
      MultiFactorTokenError,
    );
  });

  it('should not let an access token alone plant a first factor', async () => {
    const harness = await boot();

    await harness.service.register('alice', PASSWORD);

    const payload = payloadOf(await harness.service.login('alice', PASSWORD));

    await expect(harness.enrollment.beginTotpEnrollment({ payload })).rejects.toBeInstanceOf(
      MultiFactorStepUpRequiredError,
    );

    await expect(harness.enrollment.beginTotpEnrollment({ payload, password: 'Wrong-pass1' })).rejects.toBeInstanceOf(
      InvalidPasswordError,
    );

    await harness.service.revokeAllSessions(payload.id, { reason: 'logout' });

    await expect(harness.enrollment.beginTotpEnrollment({ payload, password: PASSWORD })).rejects.toBeInstanceOf(
      SessionNotFoundError,
    );
  });

  it('should ask for the existing factor, recently, before another is added', async () => {
    const harness = await boot({ totp: { issuer: 'Acme', maxCredentials: 2 } });
    const { secret } = await withTotp(harness);
    const strong = await loginWithTotp(harness, secret);

    await expect(
      harness.enrollment.beginTotpEnrollment({ payload: { ...strong, amr: ['pwd'] }, password: PASSWORD }),
    ).rejects.toBeInstanceOf(MultiFactorStepUpRequiredError);

    await expect(harness.enrollment.beginTotpEnrollment({ payload: strong })).resolves.toBeDefined();

    offsetMs += 601_000;

    await expect(harness.enrollment.beginTotpEnrollment({ payload: strong })).rejects.toBeInstanceOf(
      MultiFactorStepUpRequiredError,
    );
  });

  it('should hold to the limit', async () => {
    const harness = await boot();
    const { secret } = await withTotp(harness);
    const payload = await loginWithTotp(harness, secret);
    const begun = await harness.enrollment.beginTotpEnrollment({ payload });

    await expect(
      harness.enrollment.confirmTotpEnrollment(begun.enrollmentToken, currentCode(begun.secret)),
    ).rejects.toBeInstanceOf(MultiFactorCredentialLimitError);
  });

  it('should let only the first of two enrolments started side by side through', async () => {
    const harness = await boot({ totp: { issuer: 'Acme', maxCredentials: 5 } });

    await harness.service.register('alice', PASSWORD);

    const actor = { payload: payloadOf(await harness.service.login('alice', PASSWORD)), password: PASSWORD };
    const mine = await harness.enrollment.beginTotpEnrollment(actor);
    const theirs = await harness.enrollment.beginTotpEnrollment(actor);

    await harness.enrollment.confirmTotpEnrollment(mine.enrollmentToken, currentCode(mine.secret));

    await expect(
      harness.enrollment.confirmTotpEnrollment(theirs.enrollmentToken, currentCode(theirs.secret)),
    ).rejects.toBeInstanceOf(MultiFactorTokenError);
  });

  it('should sign out the other sessions and keep the one it was done from', async () => {
    const harness = await boot();

    await harness.service.register('alice', PASSWORD);

    const other = payloadOf(await harness.service.login('alice', PASSWORD));
    const mine = payloadOf(await harness.service.login('alice', PASSWORD));
    const begun = await harness.enrollment.beginTotpEnrollment({ payload: mine, password: PASSWORD });

    await harness.enrollment.confirmTotpEnrollment(begun.enrollmentToken, currentCode(begun.secret));

    expect(await harness.service.isSessionActive(other.id, other.sid as string)).toBe(false);
    expect(await harness.service.isSessionActive(mine.id, mine.sid as string)).toBe(true);
  });

  it("should void a member's challenges when their factors change", async () => {
    const harness = await boot();
    const { secret, member } = await withTotp(harness);
    const { mfaToken } = await challengeOf(harness.service.login('alice', PASSWORD));

    await harness.enrollment.resetMember(member.id);

    await expect(
      harness.mfa.completeMultiFactor(mfaToken, { method: 'totp', code: nextCode(secret) }),
    ).rejects.toBeInstanceOf(MultiFactorTokenError);
  });
});

describe('a policy that always demands a second factor', () => {
  const always = { policy: { channels: { password: 'always' as const } } };

  it('should have the member enrol within the login, and not ask for a second code', async () => {
    const harness = await boot(always);

    await harness.service.register('alice', PASSWORD);

    const challenge = await challengeOf(harness.service.login('alice', PASSWORD));

    expect(challenge).toMatchObject({
      methods: [],
      enrollmentRequired: true,
      enrollableMethods: ['totp', 'passkey'],
    });

    const { mfaToken } = challenge;
    const begun = await harness.enrollment.beginTotpEnrollment({ mfaToken });
    const enrolled = await harness.enrollment.confirmTotpEnrollment(begun.enrollmentToken, currentCode(begun.secret));

    expect(enrolled.recoveryCodes).toHaveLength(10);

    const proof: MultiFactorProof = { method: 'enrollment', proofToken: enrolled.proofToken as string };

    expect(payloadOf(await harness.mfa.completeMultiFactor(mfaToken, proof)).amr).toEqual(['pwd', 'otp', 'mfa']);
    await expect(harness.mfa.completeMultiFactor(mfaToken, proof)).rejects.toBeInstanceOf(MultiFactorTokenError);
  });

  it('should not let a member who has a factor enrol another with only a password', async () => {
    const harness = await boot(always);

    await harness.service.register('alice', PASSWORD);

    const first = await challengeOf(harness.service.login('alice', PASSWORD));
    const begun = await harness.enrollment.beginTotpEnrollment({ mfaToken: first.mfaToken });

    await harness.enrollment.confirmTotpEnrollment(begun.enrollmentToken, currentCode(begun.secret));

    const { mfaToken } = await challengeOf(harness.service.login('alice', PASSWORD));

    await expect(harness.enrollment.beginPasskeyEnrollment({ mfaToken })).rejects.toBeInstanceOf(
      MultiFactorStepUpRequiredError,
    );
  });

  it("should not accept one member's enrolment for another's challenge", async () => {
    const harness = await boot(always);

    await harness.service.register('alice', PASSWORD);
    await harness.service.register('mallory', PASSWORD);

    const victim = await challengeOf(harness.service.login('alice', PASSWORD));
    const own = await challengeOf(harness.service.login('mallory', PASSWORD));
    const begun = await harness.enrollment.beginTotpEnrollment({ mfaToken: own.mfaToken });
    const { proofToken } = await harness.enrollment.confirmTotpEnrollment(
      begun.enrollmentToken,
      currentCode(begun.secret),
    );

    await expect(
      harness.mfa.completeMultiFactor(victim.mfaToken, { method: 'enrollment', proofToken: proofToken as string }),
    ).rejects.toBeInstanceOf(MultiFactorTokenError);
  });
});

describe('a factor enrolled while somebody else is signing in', () => {
  /** Runs `meanwhile` right after the login in progress has read the member's factors. */
  const afterFactorsAreRead = (harness: Harness, meanwhile: () => Promise<unknown>): void => {
    const inventories = harness.moduleRef.get(MultiFactorInventoryService, { strict: false });
    const read = inventories.of.bind(inventories);

    jest.spyOn(inventories, 'of').mockImplementationOnce(async memberId => {
      const before = await read(memberId);

      await meanwhile();

      return before;
    });
  };

  it('should not leave behind a session that only proved the password', async () => {
    const harness = await boot();

    await harness.service.register('alice', PASSWORD);

    const payload = payloadOf(await harness.service.login('alice', PASSWORD));
    const begun = await harness.enrollment.beginTotpEnrollment({ payload, password: PASSWORD });

    afterFactorsAreRead(harness, () =>
      harness.enrollment.confirmTotpEnrollment(begun.enrollmentToken, currentCode(begun.secret)),
    );

    await expect(harness.service.login('alice', PASSWORD)).rejects.toBeInstanceOf(MultiFactorTokenError);

    const sessions = await harness.dataSource.getRepository(MemberSessionEntity).find();

    expect(sessions.filter(({ revokedAt }) => revokedAt === null).map(({ id }) => id)).toEqual([payload.sid]);
  });

  it('should not let the password alone enrol another one', async () => {
    const harness = await boot({ policy: { channels: { password: 'always' } } });

    await harness.service.register('alice', PASSWORD);

    const victim = await challengeOf(harness.service.login('alice', PASSWORD));
    const begun = await harness.enrollment.beginTotpEnrollment({ mfaToken: victim.mfaToken });

    afterFactorsAreRead(harness, () =>
      harness.enrollment.confirmTotpEnrollment(begun.enrollmentToken, currentCode(begun.secret)),
    );

    const attacker = await challengeOf(harness.service.login('alice', PASSWORD));

    await expect(harness.enrollment.beginPasskeyEnrollment({ mfaToken: attacker.mfaToken })).rejects.toBeInstanceOf(
      MultiFactorTokenError,
    );
  });

  it('should refuse a second factor proven just before a reset', async () => {
    const harness = await boot();
    const { secret, member } = await withTotp(harness);
    const { mfaToken } = await challengeOf(harness.service.login('alice', PASSWORD));
    const verify = harness.mfa.verify.bind(harness.mfa);

    jest.spyOn(harness.mfa, 'verify').mockImplementationOnce(async (...args) => {
      const verified = await verify(...args);

      await harness.enrollment.resetMember(member.id);

      return verified;
    });

    await expect(
      harness.mfa.completeMultiFactor(mfaToken, { method: 'totp', code: nextCode(secret) }),
    ).rejects.toBeInstanceOf(MultiFactorTokenError);
  });
});

describe('an application that verifies the first factor itself', () => {
  it('should be held to the password policy unless it shows that another system vouched', async () => {
    const harness = await boot();
    const { member } = await withTotp(harness);

    await challengeOf(harness.service.completeLogin(member, { channel: 'sms' }));
    await challengeOf(
      harness.service.completeLogin(member, {
        channel: 'sms',
        identity: { channel: 'sms', identifier: 'alice', memberId: member.id },
      }),
    );

    const external = { channel: 'directory', identifier: 'alice' };

    await expect(
      harness.service.completeLogin(member, { channel: 'directory', identity: external }),
    ).resolves.toBeDefined();
  });
});

describe('turning a method off', () => {
  it('should refuse a member who has nothing else, rather than let the password through', async () => {
    const harness = await boot({ recoveryCodes: false });
    const { member } = await withTotp(harness);
    const reduced = await boot({ totp: undefined, recoveryCodes: false });

    await reduced.service.register('alice', PASSWORD);

    const { id } = await reduced.service.login('alice', PASSWORD).then(pair => payloadOf(pair));

    await reduced.dataSource.getRepository(MemberTotpCredentialEntity).insert({
      memberId: id,
      name: null,
      secret: 'irrelevant',
      lastUsedStep: 0,
      lastUsedAt: null,
    });

    expect(member.id).toBeDefined();

    await expect(reduced.service.login('alice', PASSWORD)).rejects.toBeInstanceOf(MultiFactorMethodUnavailableError);
  });
});

describe('other channels', () => {
  const credentials = { account: 'alice' };

  it('should leave an external source alone by default, and record nothing it claims', async () => {
    const harness = await boot();

    const payload = payloadOf(await harness.gateway.login('directory', { account: 'remote' }));

    // The provider reported amr: ['mfa']. That is its statement, not ours.
    expect(payload.amr).toEqual([]);
  });

  it('should not attach an external identity to a member with a second factor by name alone', async () => {
    const harness = await boot();
    const { member } = await withTotp(harness);

    await expect(harness.gateway.login('directory', credentials)).rejects.toBeInstanceOf(
      ExternalIdentityNotLinkedError,
    );

    // Not on a second attempt either.
    await expect(harness.gateway.login('directory', credentials)).rejects.toBeInstanceOf(
      ExternalIdentityNotLinkedError,
    );

    await harness.gateway.linkIdentity(member.id, { channel: 'directory', identifier: 'alice' });

    expect(payloadOf(await harness.gateway.login('directory', credentials)).id).toBe(member.id);
  });

  it('should follow the policy for the channel, with resolve having the last word', async () => {
    const resolve = jest.fn(({ channel }: { channel: string }) => (channel === 'password' ? 'never' : undefined));
    const harness = await boot({ policy: { otherChannels: 'enrolled', resolve: resolve as never } });
    const { member } = await withTotp(harness);

    await harness.gateway.linkIdentity(member.id, { channel: 'directory', identifier: 'alice' });

    await challengeOf(harness.gateway.login('directory', credentials));
    expect(payloadOf(await harness.service.login('alice', PASSWORD)).amr).toEqual(['pwd']);
  });
});

describe('passkeys', () => {
  const enrolled = async (
    harness: Harness,
    options: Partial<SoftwareAuthenticator['options']> = {},
  ): Promise<{ member: BaseMemberEntity; authenticator: SoftwareAuthenticator }> => {
    const member = await harness.service.register('alice', PASSWORD);
    const payload = payloadOf(await harness.service.login('alice', PASSWORD));
    const { authenticator } = await withPasskey(harness, { payload, password: PASSWORD }, options);

    return { member, authenticator };
  };

  it('should sign in with nothing else, as multi-factor', async () => {
    const harness = await boot();
    const { member, authenticator } = await enrolled(harness);
    const { options, challengeToken } = await harness.mfa.beginPasskeyLogin();

    // Nobody has been named yet, so nobody's passkeys may be listed.
    expect((options as { allowCredentials?: unknown }).allowCredentials).toBeUndefined();

    const credentials = { challengeToken, response: authenticator.get(options) };

    expect(payloadOf(await harness.gateway.login('passkey', credentials))).toMatchObject({
      id: member.id,
      amr: ['swk', 'mfa'],
    });

    await expect(harness.gateway.login('passkey', credentials)).rejects.toBeInstanceOf(MultiFactorTokenError);
  });

  it('should serve as the second factor of a password login', async () => {
    const harness = await boot();
    const { authenticator } = await enrolled(harness, { synced: false });
    const { mfaToken, methods } = await challengeOf(harness.service.login('alice', PASSWORD));

    expect(methods).toContain('passkey');

    const { options, challengeToken } = await harness.mfa.beginPasskeyAssertion(mfaToken);

    const pair = await harness.mfa.completeMultiFactor(mfaToken, {
      method: 'passkey',
      challengeToken,
      response: authenticator.get(options),
    });

    expect(payloadOf(pair).amr).toEqual(['pwd', 'hwk', 'mfa']);
    expect((await harness.dataSource.getRepository(MemberPasskeyEntity).findOneByOrFail({})).counter).toBe(1);
  });

  it('should refuse a challenge made for the other flow', async () => {
    const harness = await boot();
    const { authenticator } = await enrolled(harness);
    const { mfaToken } = await challengeOf(harness.service.login('alice', PASSWORD));
    const passwordless = await harness.mfa.beginPasskeyLogin();
    const second = await harness.mfa.beginPasskeyAssertion(mfaToken);

    await expect(
      harness.mfa.completeMultiFactor(mfaToken, {
        method: 'passkey',
        challengeToken: passwordless.challengeToken,
        response: authenticator.get(passwordless.options),
      }),
    ).rejects.toBeInstanceOf(MultiFactorTokenError);

    await expect(
      harness.gateway.login('passkey', {
        challengeToken: second.challengeToken,
        response: authenticator.get(second.options),
      }),
    ).rejects.toBeInstanceOf(MultiFactorTokenError);
  });

  it.each([
    ['another origin', { origin: 'https://evil.example.org' }, {}],
    ['another relying party', { rpId: 'evil.example.org' }, {}],
    ['no user verification', { userVerified: false }, {}],
    ["somebody else's user handle", {}, { userHandle: Buffer.from('someone').toString('base64url') }],
    ['no user handle', {}, { userHandle: null }],
  ])('should refuse a passwordless login from %s', async (_name, changed, overrides) => {
    const harness = await boot();
    const { authenticator } = await enrolled(harness);
    const { options, challengeToken } = await harness.mfa.beginPasskeyLogin();

    Object.assign(authenticator.options, changed);

    await expect(
      harness.gateway.login('passkey', { challengeToken, response: authenticator.get(options, overrides) }),
    ).rejects.toBeInstanceOf(MultiFactorFailedError);
  });

  it("should refuse another member's passkey as the second factor", async () => {
    const harness = await boot();

    await enrolled(harness);
    await withTotp(harness, 'bob');
    await harness.service.register('mallory', PASSWORD);

    const payload = payloadOf(await harness.service.login('mallory', PASSWORD));
    const { authenticator } = await withPasskey(harness, { payload, password: PASSWORD });
    const { mfaToken } = await challengeOf(harness.service.login('alice', PASSWORD));
    const { options, challengeToken } = await harness.mfa.beginPasskeyAssertion(mfaToken);

    await expect(
      harness.mfa.completeMultiFactor(mfaToken, {
        method: 'passkey',
        challengeToken,
        response: authenticator.get(options, { userHandle: null }),
      }),
    ).rejects.toBeInstanceOf(MultiFactorFailedError);
  });

  it('should refuse a counter that went backwards', async () => {
    const harness = await boot();
    const { authenticator } = await enrolled(harness, { synced: false });

    await harness.dataSource.createQueryBuilder().update(MemberPasskeyEntity).set({ counter: 50 }).execute();

    const { options, challengeToken } = await harness.mfa.beginPasskeyLogin();

    await expect(
      harness.gateway.login('passkey', { challengeToken, response: authenticator.get(options) }),
    ).rejects.toBeInstanceOf(MultiFactorFailedError);
  });

  it('should not exist where passkeys are off, or passwordless is', async () => {
    const off = await boot({ passkey: undefined });

    expect(off.gateway.listProviders().map(({ channel }) => channel)).toEqual(['password', 'directory']);
    expect(() => off.mfa.beginPasskeyLogin()).toThrow(MultiFactorMethodUnavailableError);

    const secondOnly = await boot({
      passkey: { rpId: RP_ID, rpName: 'Acme', origins: [ORIGIN], passwordless: false },
    });

    expect(secondOnly.gateway.listProviders().map(({ channel }) => channel)).not.toContain('passkey');
  });

  it('should not turn a sign-in-only passkey into a demand for a second factor', async () => {
    const harness = await boot({
      passkey: { rpId: RP_ID, rpName: 'Acme', origins: [ORIGIN], secondFactor: false },
    });

    await enrolled(harness);

    expect(payloadOf(await harness.service.login('alice', PASSWORD)).amr).toEqual(['pwd']);
  });
});

describe('managing factors', () => {
  it('should list without secrets, rename, and remove the codes with the last factor', async () => {
    const harness = await boot();
    const { secret, member, id } = await withTotp(harness);
    const payload = await loginWithTotp(harness, secret);

    await harness.enrollment.renameFactor(member.id, { method: 'totp', id }, 'Phone');

    const overview = await harness.enrollment.listFactors(member.id);

    expect(overview).toMatchObject({
      credentials: [{ id, method: 'totp', name: 'Phone' }],
      recoveryCodesRemaining: 10,
    });

    expect(overview.credentials[0]).not.toHaveProperty('secret');

    await harness.enrollment.removeFactor({ payload }, { method: 'totp', id });

    expect(await harness.dataSource.getRepository(MemberRecoveryCodeEntity).count()).toBe(0);
    expect(payloadOf(await harness.service.login('alice', PASSWORD)).amr).toEqual(['pwd']);
  });

  it("should report somebody else's factor as not found", async () => {
    const harness = await boot();
    const { secret } = await withTotp(harness);
    const theirs = await withTotp(harness, 'bob');
    const payload = await loginWithTotp(harness, secret);
    const factor = { method: 'totp' as const, id: theirs.id };

    await expect(harness.enrollment.renameFactor(payload.id, factor, 'x')).rejects.toBeInstanceOf(
      MultiFactorCredentialNotFoundError,
    );

    await expect(harness.enrollment.removeFactor({ payload }, factor)).rejects.toBeInstanceOf(
      MultiFactorCredentialNotFoundError,
    );
  });

  it('should replace every recovery code', async () => {
    const harness = await boot();
    const { secret, recoveryCodes } = await withTotp(harness);
    const payload = await loginWithTotp(harness, secret);
    const fresh = await harness.enrollment.regenerateRecoveryCodes({ payload });

    expect(fresh).toHaveLength(10);

    const { mfaToken } = await challengeOf(harness.service.login('alice', PASSWORD));

    await expect(
      harness.mfa.completeMultiFactor(mfaToken, { method: 'recovery_code', code: recoveryCodes[0] }),
    ).rejects.toBeInstanceOf(MultiFactorFailedError);
  });

  it('should end every session on a reset, and leave a password login working', async () => {
    const harness = await boot();
    const { secret, member } = await withTotp(harness);
    const payload = await loginWithTotp(harness, secret);

    await harness.enrollment.resetMember(member.id);

    expect(await harness.service.isSessionActive(payload.id, payload.sid as string)).toBe(false);
    expect(payloadOf(await harness.service.login('alice', PASSWORD)).amr).toEqual(['pwd']);
    expect(harness.events.map(({ type }) => type)).toContain('reset');
  });
});

describe('step-up', () => {
  it('should raise the session in place', async () => {
    const harness = await boot({ policy: { channels: { password: 'never' } } });
    const { secret } = await withTotp(harness);
    const payload = payloadOf(await harness.service.login('alice', PASSWORD));

    offsetMs += 100_000;

    const { mfaToken } = await harness.mfa.beginStepUp(payload);
    const raised = await harness.mfa.completeStepUp(payload, mfaToken, { method: 'totp', code: nextCode(secret) });
    const claims = payloadOf(raised);

    expect(claims).toMatchObject({ id: payload.id, sid: payload.sid, amr: ['pwd', 'otp', 'mfa'] });
    expect(claims.authTime).toBeGreaterThan(payload.authTime as number);
  });

  it('should not be possible from an ended session, another session, or a login challenge', async () => {
    const harness = await boot({ policy: { channels: { password: 'never' }, otherChannels: 'enrolled' } });
    const { secret, member } = await withTotp(harness);
    const mine = payloadOf(await harness.service.login('alice', PASSWORD));
    const other = payloadOf(await harness.service.login('alice', PASSWORD));
    const { mfaToken } = await harness.mfa.beginStepUp(mine);
    const proof = (): MultiFactorProof => ({ method: 'totp', code: nextCode(secret) });

    await expect(harness.mfa.completeStepUp(other, mfaToken, proof())).rejects.toBeInstanceOf(MultiFactorTokenError);
    await expect(harness.mfa.completeMultiFactor(mfaToken, proof())).rejects.toBeInstanceOf(MultiFactorTokenError);

    await harness.gateway.linkIdentity(member.id, { channel: 'directory', identifier: 'alice' });

    const login = await challengeOf(harness.gateway.login('directory', { account: 'alice' }));

    await expect(harness.mfa.completeStepUp(mine, login.mfaToken, proof())).rejects.toBeInstanceOf(
      MultiFactorTokenError,
    );

    await harness.service.revokeAllSessions(mine.id, { reason: 'logout' });

    await expect(harness.mfa.completeStepUp(mine, mfaToken, proof())).rejects.toBeInstanceOf(SessionNotFoundError);
  });

  it('should have nothing to offer a member without a factor', async () => {
    const harness = await boot();

    await harness.service.register('alice', PASSWORD);

    const payload = payloadOf(await harness.service.login('alice', PASSWORD));

    await expect(harness.mfa.beginStepUp(payload)).rejects.toBeInstanceOf(MultiFactorMethodUnavailableError);
  });
});

describe('issuing tokens around the gate', () => {
  it('should refuse to, unless told it is deliberate', async () => {
    const { service } = await boot();
    const member = await service.register('alice', PASSWORD);

    await expect(service.issueTokenPair(member)).rejects.toBeInstanceOf(MultiFactorNotConsideredError);
    expect(() => service.issueTokenPairDetached(member)).toThrow(MultiFactorNotConsideredError);
    expect(() => service.signAccessToken(member)).toThrow(MultiFactorNotConsideredError);

    const pair = await service.issueTokenPair(member, { multiFactor: 'bypass' });

    expect(payloadOf(pair)).not.toHaveProperty('amr');
  });

  it('should not let a customized payload claim a second factor', async () => {
    const { service } = await boot(
      {},
      { customizedJwtPayload: member => ({ id: member.id, account: member.account, amr: ['mfa'] }) },
    );

    const member = await service.register('alice', PASSWORD);

    expect(payloadOf(await service.login('alice', PASSWORD)).amr).toEqual(['pwd']);
    expect(payloadOf(await service.issueTokenPair(member, { multiFactor: 'bypass' }))).not.toHaveProperty('amr');
  });
});

describe('sessions from before', () => {
  const sessionBefore = async (harness: Harness): Promise<string> => {
    const member = await harness.service.register('alice', PASSWORD);
    const before = await harness.service.issueTokenPair(member, { multiFactor: 'bypass' });

    await harness.dataSource.getRepository(MemberTotpCredentialEntity).insert({
      memberId: member.id,
      name: null,
      secret: 'irrelevant',
      lastUsedStep: 0,
      lastUsedAt: null,
    });

    return before.refreshToken;
  };

  it('should keep refreshing by default, without gaining a claim', async () => {
    const harness = await boot();
    const refreshed = await harness.service.refreshToken(await sessionBefore(harness));

    expect(payloadOf(refreshed)).not.toHaveProperty('amr');
  });

  it.each([
    ['a local provider other than the password', {}, true],
    ['an external channel the policy covers', { otherChannels: 'enrolled' as const }, false],
  ])('should be refused when enforced, for %s', async (_name, policy, local) => {
    const harness = await boot({ policy: { ...policy, existingSessions: 'enforce' } });
    const member = await harness.service.register('alice', PASSWORD);

    const before = await harness.service.completeLogin(member, {
      channel: 'sms',
      identity: { channel: 'sms', identifier: 'alice', ...(local ? { memberId: member.id } : {}) },
    });

    const { refreshToken } = await harness.service.refreshToken(before.refreshToken);

    await harness.dataSource.getRepository(MemberTotpCredentialEntity).insert({
      memberId: member.id,
      name: null,
      secret: 'irrelevant',
      lastUsedStep: 0,
      lastUsedAt: null,
    });

    await expect(harness.service.refreshToken(refreshToken)).rejects.toBeInstanceOf(MultiFactorSessionRejectedError);
  });

  it('should be refused when the policy is enforced', async () => {
    const harness = await boot({ policy: { existingSessions: 'enforce' } });

    const error = await harness.service.refreshToken(await sessionBefore(harness)).catch((reason: unknown) => reason);

    expect(error).toBeInstanceOf(MultiFactorSessionRejectedError);
    expect((error as MultiFactorSessionRejectedError).getResponse()).toMatchObject({ statusCode: 400, code: 141 });
  });
});

describe('@RequireMultiFactor', () => {
  const contextWith = (payload: unknown, maxAge?: number): ExecutionContext => {
    const handler = (): void => undefined;

    Reflect.defineMetadata('MEMBER_BASE_REQUIRE_MULTI_FACTOR', { maxAge }, handler);

    return {
      getType: () => 'http',
      getHandler: () => handler,
      switchToHttp: () => ({ getRequest: () => ({ payload }) }),
    } as unknown as ExecutionContext;
  };

  const guard = new MultiFactorGuard();
  const now = (): number => Math.floor(Date.now() / 1000);

  it('should only let a multi-factor session through, and only a recent one', () => {
    expect(guard.canActivate(contextWith({ id: 'm', amr: ['pwd', 'mfa'] }))).toBe(true);
    expect(guard.canActivate(contextWith({ id: 'm', amr: ['mfa'], authTime: now() - 10 }, 60))).toBe(true);

    expect(() => guard.canActivate(contextWith(undefined))).toThrow();

    for (const [payload, maxAge] of [
      [{ id: 'm' }, undefined],
      [{ id: 'm', amr: ['pwd'] }, undefined],
      [{ id: 'm', amr: 'mfa' }, undefined],
      [{ id: 'm', amr: ['mfa'] }, 60],
      [{ id: 'm', amr: ['mfa'], authTime: now() - 61 }, 60],
    ] as const) {
      expect(() => guard.canActivate(contextWith(payload, maxAge))).toThrow(MultiFactorStepUpRequiredError);
    }
  });
});

describe('wiring', () => {
  it('should refuse to boot when a gate is required and none is there', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        TypeOrmModule.forRoot({
          type: 'better-sqlite3',
          database: ':memory:',
          entities: CORE_ENTITIES,
          synchronize: true,
        }),
        MemberBaseModule.forRoot({ enableGlobalGuard: false, requireLoginGate: true }),
      ],
    }).compile();

    await expect(moduleRef.init()).rejects.toThrow(/requireLoginGate/);

    await moduleRef.get(DataSource).destroy();
  });

  it("should ask for an application's own amr again at every refresh, as before", async () => {
    let own = ['a'];

    const moduleRef = await Test.createTestingModule({
      imports: [
        TypeOrmModule.forRoot({
          type: 'better-sqlite3',
          database: ':memory:',
          entities: CORE_ENTITIES,
          synchronize: true,
        }),
        MemberBaseModule.forRoot({
          accessTokenSecret: ACCESS_TOKEN_SECRET,
          enableGlobalGuard: false,
          customizedJwtPayload: member => ({ id: member.id, account: member.account, amr: own }),
        }),
      ],
    }).compile();

    await moduleRef.init();
    open.push(moduleRef);

    const service = moduleRef.get(MemberBaseService);

    await service.register('alice', PASSWORD);

    const pair = await service.login('alice', PASSWORD);

    own = ['b'];

    expect(payloadOf(pair).amr).toEqual(['a']);
    expect(payloadOf(await service.refreshToken(pair.refreshToken)).amr).toEqual(['b']);
  });

  it('should change nothing for an application that does not import it', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        TypeOrmModule.forRoot({
          type: 'better-sqlite3',
          database: ':memory:',
          entities: CORE_ENTITIES,
          synchronize: true,
        }),
        MemberBaseModule.forRoot({ accessTokenSecret: ACCESS_TOKEN_SECRET, enableGlobalGuard: false }),
      ],
    }).compile();

    await moduleRef.init();
    open.push(moduleRef);

    const service = moduleRef.get(MemberBaseService);
    const member = await service.register('alice', PASSWORD);

    expect(payloadOf(await service.login('alice', PASSWORD))).not.toHaveProperty('amr');
    expect(payloadOf(await service.issueTokenPair(member))).not.toHaveProperty('amr');
  });
});
