import { Test, type TestingModule } from '@nestjs/testing';
import { TypeOrmModule } from '@nestjs/typeorm';
import { verify as verifyJWT } from 'jsonwebtoken';
import { DataSource, getMetadataArgsStorage } from 'typeorm';
import { InvalidToken, MemberAlreadyExistedError } from '../src/constants/errors/base.error';
import { MemberBaseModule } from '../src/member-base.module';
import { BaseMemberEntity } from '../src/models/base-member.entity';
import { MemberLoginLogEntity } from '../src/models/member-login-log.entity';
import { MemberOAuthRecordEntity } from '../src/models/member-oauth-record.entity';
import { MemberPasswordHistoryEntity } from '../src/models/member-password-history.entity';
import { MemberSessionEntity } from '../src/models/member-session.entity';
import { MemberBaseService } from '../src/services/member-base.service';
import type { MemberBaseModuleOptionsDTO } from '../src/typings/member-base-module-options.dto';

const PASSWORD = 'Passw0rd-one';
const HOURS_12 = 12 * 60 * 60;
const DAYS_30 = 30 * 24 * 60 * 60;

// The package's entities declare Postgres types; give sqlite ones it accepts.
const SQLITE_TYPES: Record<string, string> = { timestamptz: 'datetime', cidr: 'varchar', int2: 'smallint' };

for (const column of getMetadataArgsStorage().columns) {
  if (typeof column.options.type === 'string' && column.options.type in SQLITE_TYPES) {
    column.options.type = SQLITE_TYPES[column.options.type] as typeof column.options.type;
  }
}

interface Claims {
  readonly sid: string;
  readonly exp: number;
  readonly iat: number;
}

describe('MemberBaseModule', () => {
  let moduleRef: TestingModule;
  let service: MemberBaseService;
  let dataSource: DataSource;

  const boot = async (options: MemberBaseModuleOptionsDTO = {}): Promise<void> => {
    moduleRef = await Test.createTestingModule({
      imports: [
        TypeOrmModule.forRoot({
          type: 'better-sqlite3',
          database: ':memory:',
          entities: [
            BaseMemberEntity,
            MemberLoginLogEntity,
            MemberPasswordHistoryEntity,
            MemberOAuthRecordEntity,
            MemberSessionEntity,
          ],
          synchronize: true,
        }),
        MemberBaseModule.forRoot({
          accessTokenSecret: 'access-secret',
          refreshTokenSecret: 'refresh-secret',
          enableGlobalGuard: false,
          linkExistingAccount: false,
          ...options,
        }),
      ],
    }).compile();

    await moduleRef.init();

    service = moduleRef.get(MemberBaseService);
    dataSource = moduleRef.get(DataSource);
  };

  afterEach(async () => {
    await moduleRef.close();
  });

  describe('registration', () => {
    const register = {
      register: (account: string): Promise<unknown> => service.register(account, PASSWORD),
      registerWithoutPassword: (account: string): Promise<unknown> => service.registerWithoutPassword(account),
    };

    const counts = (): Promise<number[]> =>
      Promise.all(
        [BaseMemberEntity, MemberPasswordHistoryEntity].map(entity => dataSource.getRepository(entity).count()),
      );

    beforeEach(() => boot());

    describe.each(Object.entries(register))('%s', (_, run) => {
      it('should store the member and its first password', async () => {
        await run('alice');

        expect(await counts()).toEqual([1, 1]);
      });

      it('should report an account that is taken', async () => {
        await run('alice');

        await expect(run('alice')).rejects.toBeInstanceOf(MemberAlreadyExistedError);
        expect(await counts()).toEqual([1, 1]);
      });

      it('should report any other failure instead of returning a member that was never stored', async () => {
        await dataSource.query(
          "CREATE TRIGGER refuse BEFORE INSERT ON members BEGIN SELECT RAISE(ABORT, 'disk is full'); END",
        );

        await expect(run('alice')).rejects.toThrow('disk is full');
        expect(await counts()).toEqual([0, 0]);
      });

      it('should leave nothing behind when the password history cannot be written', async () => {
        await dataSource.query('DROP TABLE member_password_histories');

        await expect(run('alice')).rejects.toThrow('member_password_histories');
        expect(await dataSource.getRepository(BaseMemberEntity).count()).toBe(0);
      });
    });

    it('should return a member with its id, and a password that works', async () => {
      const [member, password] = await service.registerWithoutPassword('alice', { shouldUpdatePassword: false });

      expect(member).toMatchObject({ id: expect.any(String), account: 'alice' });
      await expect(service.login('alice', password)).resolves.toBeDefined();
    });
  });

  describe('domainTokenPolicies', () => {
    const claimsOf = (token: string): Claims => verifyJWT(token, 'refresh-secret') as unknown as Claims;
    const lifetimeOf = (token: string): number => claimsOf(token).exp - claimsOf(token).iat;

    const sessionOf = (token: string): Promise<MemberSessionEntity> =>
      dataSource.getRepository(MemberSessionEntity).findOneByOrFail({ id: claimsOf(token).sid });

    /** An hour later, by moving the login and its session an hour back. */
    const afterAnHour = async (token: string): Promise<void> => {
      const { id, expiresAt } = await sessionOf(token);

      await dataSource
        .getRepository(MemberSessionEntity)
        .update({ id }, { expiresAt: new Date(expiresAt.getTime() - 3_600_000) });
    };

    beforeEach(async () => {
      await boot({
        refreshTokenExpiration: HOURS_12,
        onlyResetRefreshTokenExpirationByPassword: true,
        domainTokenPolicies: {
          app: { refreshTokenExpiration: DAYS_30, onlyResetRefreshTokenExpirationByPassword: false },
        },
      });

      await service.register('alice', PASSWORD);
      jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'setTimeout', 'queueMicrotask'] });
    });

    afterEach(() => {
      jest.useRealTimers();
    });

    it('should end a login of an unlisted domain at a fixed time', async () => {
      const login = await service.login('alice', PASSWORD, { domain: 'staff' });

      jest.setSystemTime(Date.now() + 3_600_000);

      const refreshed = await service.refreshToken(login.refreshToken);

      expect(lifetimeOf(login.refreshToken)).toBe(HOURS_12);
      expect(claimsOf(refreshed.refreshToken).exp).toBe(claimsOf(login.refreshToken).exp);
      expect((await sessionOf(login.refreshToken)).expiresAt.getTime()).toBe(claimsOf(login.refreshToken).exp * 1000);
    });

    it('should extend a login of a domain set to slide, in the token and in the session', async () => {
      const login = await service.login('alice', PASSWORD, { domain: 'app' });
      const opened = await sessionOf(login.refreshToken);

      expect(lifetimeOf(login.refreshToken)).toBe(DAYS_30);
      expect(opened.expiresAt.getTime() - Date.now()).toBeGreaterThan((DAYS_30 - 60) * 1000);

      jest.setSystemTime(Date.now() + 3_600_000);

      const refreshed = await service.refreshToken(login.refreshToken);

      expect(lifetimeOf(refreshed.refreshToken)).toBe(DAYS_30);
      expect((await sessionOf(login.refreshToken)).expiresAt.getTime()).toBeGreaterThanOrEqual(
        opened.expiresAt.getTime() + 3_600_000,
      );
    });

    it.each([
      ['app', 'staff'],
      ['staff', 'app'],
    ])('should refuse to exchange a login of %s for one of %s, and keep it', async (own, other) => {
      const login = await service.login('alice', PASSWORD, { domain: own });
      const { id } = await dataSource.getRepository(BaseMemberEntity).findOneByOrFail({ account: 'alice' });

      await expect(service.refreshToken(login.refreshToken, { domain: other })).rejects.toBeInstanceOf(InvalidToken);
      await expect(
        service.reissueSessionTokens(id, claimsOf(login.refreshToken).sid, { domain: other }),
      ).rejects.toBeInstanceOf(InvalidToken);

      await expect(service.refreshToken(login.refreshToken)).resolves.toBeDefined();
    });

    it('should still let a login move between domains that last equally long', async () => {
      const login = await service.login('alice', PASSWORD, { domain: 'staff' });
      const moved = await service.refreshToken(login.refreshToken, { domain: 'support' });

      expect(claimsOf(moved.refreshToken).exp).toBe(claimsOf(login.refreshToken).exp);
    });

    it('should hold a step-up to the rules of its session', async () => {
      const { id: memberId } = await dataSource.getRepository(BaseMemberEntity).findOneByOrFail({ account: 'alice' });
      const staff = await service.login('alice', PASSWORD, { domain: 'staff' });
      const app = await service.login('alice', PASSWORD, { domain: 'app' });

      await afterAnHour(staff.refreshToken);
      await afterAnHour(app.refreshToken);

      const [reissuedStaff, reissuedApp] = [
        await service.reissueSessionTokens(memberId, claimsOf(staff.refreshToken).sid),
        await service.reissueSessionTokens(memberId, claimsOf(app.refreshToken).sid),
      ];

      expect(lifetimeOf(reissuedStaff.refreshToken)).toBeLessThanOrEqual(HOURS_12 - 3600);
      expect(lifetimeOf(reissuedApp.refreshToken)).toBe(DAYS_30);
    });

    it('should tell the application what applies', () => {
      expect(service.tokenPolicyOf('app').refreshTokenExpiration).toBe(DAYS_30);
      expect(service.tokenPolicyOf('staff').refreshTokenExpiration).toBe(HOURS_12);
      expect(service.tokenPolicyOf().onlyResetRefreshTokenExpirationByPassword).toBe(true);
    });
  });
});
