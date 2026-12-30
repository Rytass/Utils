import { sign } from 'jsonwebtoken';
import { createTokenPolicyResolver } from '../src/utils/create-token-policy-resolver';
import { isUniqueViolation } from '../src/utils/is-unique-violation';
import { writeTokenCookies } from '../src/utils/write-token-cookies';

const DEFAULTS = {
  accessTokenExpiration: 900,
  refreshTokenExpiration: 43_200,
  onlyResetRefreshTokenExpirationByPassword: true,
};

describe('createTokenPolicyResolver', () => {
  it('should fill what a domain leaves out from the module-level settings', () => {
    const policyOf = createTokenPolicyResolver(DEFAULTS, {
      app: { refreshTokenExpiration: 2_592_000, onlyResetRefreshTokenExpirationByPassword: false },
    });

    expect(policyOf('app')).toEqual({
      accessTokenExpiration: 900,
      refreshTokenExpiration: 2_592_000,
      onlyResetRefreshTokenExpirationByPassword: false,
    });
  });

  it.each([undefined, null, '', 'other', 'constructor', '__proto__'])('should use the defaults for %p', domain => {
    expect(createTokenPolicyResolver(DEFAULTS, { app: { refreshTokenExpiration: 1 } })(domain)).toEqual(DEFAULTS);
  });

  it.each([0, -1, 900.5, Number.NaN, Infinity, '30d'])('should refuse an expiration of %p at startup', value => {
    expect(() => createTokenPolicyResolver(DEFAULTS, { app: { refreshTokenExpiration: value as number } })).toThrow(
      'domainTokenPolicies["app"].refreshTokenExpiration',
    );
  });
});

describe('writeTokenCookies', () => {
  const write = (expirations: { accessTokenExpiration?: number; refreshTokenExpiration?: number }): unknown[] => {
    const cookie = jest.fn();

    writeTokenCookies(
      {},
      { cookie },
      {
        accessToken: sign({}, 'secret', { expiresIn: 60 }),
        refreshToken: sign({}, 'secret', { expiresIn: 3600 }),
      },
      {
        accessTokenCookieName: 'a',
        refreshTokenCookieName: 'r',
        cookieOptions: { path: '/', sameSite: 'lax' },
        ...expirations,
      },
    );

    return cookie.mock.calls.map(([, , options]: { maxAge?: number }[]) => options.maxAge);
  };

  it('should keep a cookie as long as its token when not told otherwise', () => {
    expect(write({})).toEqual([60_000, 3_600_000]);
  });

  it('should still take explicit expirations', () => {
    expect(write({ accessTokenExpiration: 1, refreshTokenExpiration: 2 })).toEqual([1000, 2000]);
  });
});

describe('isUniqueViolation', () => {
  it.each([
    ['PostgreSQL, in any language', { code: '23505', message: '重複鍵違反唯一約束' }],
    ['MySQL', { code: 'ER_DUP_ENTRY', message: "Duplicate entry 'a' for key 'x'" }],
    ['SQLite', { code: 'SQLITE_CONSTRAINT_UNIQUE', message: 'UNIQUE constraint failed: members.account' }],
    ['an error TypeORM wrapped', { message: 'x', driverError: { code: '23505' } }],
    ['a driver without a code', { message: 'duplicate key value violates unique constraint' }],
  ])('should recognise %s', (_, error) => {
    expect(isUniqueViolation(error)).toBe(true);
  });

  it.each([
    [{ code: '23502', message: 'null value in column "phone" violates not-null constraint' }],
    [{ message: 'x', driverError: { code: '23502', message: 'null value in column "uniqueCode"' } }],
    [{ code: '23502', message: 'null value in column "uniqueCode"' }],
    [new Error('Connection terminated')],
    [undefined],
    ['unique'],
  ])('should not take %p for one', error => {
    expect(isUniqueViolation(error)).toBe(false);
  });
});
