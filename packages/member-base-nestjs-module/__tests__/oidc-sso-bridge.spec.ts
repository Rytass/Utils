import { sign } from 'jsonwebtoken';
import { OidcSsoBridge } from '../src/oidc/sso-bridge.service';
import { MemberBaseService } from '../src/services/member-base.service';
import { MultiFactorSessionRejectedError } from '../src/constants/errors/base.error';
import { BaseMemberEntity } from '../src/models/base-member.entity';
import type { MemberBaseOidcProviderOptions } from '../src/oidc/oidc-provider.options';
import type { CookieOptionsConfig } from '../src/utils/resolve-cookie-options';

const ACCESS_TOKEN_SECRET = 'access-secret';
const MEMBER = { id: 'member-1', account: 'alice' } as BaseMemberEntity;

const now = (): number => Math.floor(Date.now() / 1000);
const SESSION_ID = '0b7e3a52-2c35-4f5e-9d61-8c3f5a1e9a10';

interface Harness {
  readonly bridge: OidcSsoBridge;
  readonly res: {
    cookie: jest.Mock;
    clearCookie: jest.Mock;
    req?: { headers?: Record<string, string>; ip?: string; cookies?: Record<string, string> };
  };
  readonly issueTokenPairDetached: jest.Mock;
  readonly revokeSessionByRefreshToken: jest.Mock;
  readonly isSessionActive: jest.Mock;
}

const buildBridge = (options?: {
  ssoBridge?: MemberBaseOidcProviderOptions['ssoBridge'];
  cookieMode?: boolean;
  issuer?: string;
  members?: BaseMemberEntity[];
  cookieNames?: { access: string; refresh: string };
  cookieOptions?: CookieOptionsConfig;
  activeSessions?: string[];
  loginGate?: object;
}): Harness => {
  const members = options?.members ?? [MEMBER];

  const issueTokenPairDetached = jest.fn(() => ({ accessToken: 'signed-access', refreshToken: 'signed-refresh' }));
  const revokeSessionByRefreshToken = jest.fn(async () => true);
  const activeSessions = options?.activeSessions ?? [SESSION_ID];
  const isSessionActive = jest.fn(async (_memberId: string, sessionId: string) => activeSessions.includes(sessionId));

  const memberBaseService = {
    findById: jest.fn(async (id: string) => members.find(member => member.id === id) ?? null),
    issueTokenPairDetached,
    revokeSessionByRefreshToken,
    isSessionActive,
    loginGate: options?.loginGate ?? null,
    findByIdOnPrimary: jest.fn(async (id: string) => members.find(member => member.id === id) ?? null),
  } as unknown as MemberBaseService;

  const bridge = new OidcSsoBridge(
    {
      issuer: options?.issuer ?? 'https://idp.example.com/oidc',
      ssoBridge: options?.ssoBridge,
    } as MemberBaseOidcProviderOptions,
    memberBaseService,
    options?.cookieMode ?? true,
    ACCESS_TOKEN_SECRET,
    900,
    7776000,
    options?.cookieNames?.access ?? 'access_token',
    options?.cookieNames?.refresh ?? 'refresh_token',
    options?.cookieOptions ?? { path: '/', sameSite: 'lax' },
  );

  return {
    bridge,
    res: { cookie: jest.fn(), clearCookie: jest.fn() },
    issueTokenPairDetached,
    revokeSessionByRefreshToken,
    isSessionActive,
  };
};

// Every access token this package issues names its session; the default here
// is an open one. Pass `sid: undefined` to model a token from before sessions.
const requestWithToken = (claims: Record<string, unknown>): { cookies: Record<string, string> } => ({
  cookies: { access_token: sign({ sid: SESSION_ID, ...claims }, ACCESS_TOKEN_SECRET, { expiresIn: 900 }) },
});

describe('OidcSsoBridge session issuance', () => {
  it('should set both cookies after an interactive login', async () => {
    const { bridge, res, issueTokenPairDetached } = buildBridge();

    await bridge.issueSession(res, MEMBER);

    // Both cookies come from one pair, so they name the same session.
    expect(issueTokenPairDetached).toHaveBeenCalledTimes(1);
    expect(issueTokenPairDetached).toHaveBeenCalledWith(MEMBER, { ip: undefined });

    expect(res.cookie).toHaveBeenCalledWith(
      'access_token',
      'signed-access',
      expect.objectContaining({ httpOnly: true }),
    );

    expect(res.cookie).toHaveBeenCalledWith('refresh_token', 'signed-refresh', expect.objectContaining({ path: '/' }));
  });

  it('should open the session with the client ip and user agent of the request', async () => {
    const { bridge, res, issueTokenPairDetached } = buildBridge();

    res.req = { ip: '203.0.113.9', headers: { 'user-agent': 'jest-agent' } };

    await bridge.issueSession(res, MEMBER);

    expect(issueTokenPairDetached).toHaveBeenCalledWith(MEMBER, { ip: '203.0.113.9', userAgent: 'jest-agent' });
  });

  it('should carry how the member authenticated into the session', () => {
    const { bridge, res, issueTokenPairDetached } = buildBridge();

    bridge.issueSession(res, MEMBER, { amr: ['pwd', 'otp', 'mfa'] });

    expect(issueTokenPairDetached).toHaveBeenCalledWith(MEMBER, { ip: undefined, amr: ['pwd', 'otp', 'mfa'] });
  });

  it('should mark cookies secure only for an https issuer', async () => {
    const { bridge, res } = buildBridge({ issuer: 'http://localhost:3000/oidc' });

    await bridge.issueSession(res, MEMBER);

    expect(res.cookie).toHaveBeenCalledWith(
      'access_token',
      'signed-access',
      expect.objectContaining({ secure: false }),
    );
  });

  it('should issue nothing when cookie mode is off', async () => {
    // A redirect-based login cannot hand a header-bearer token to a browser.
    const { bridge, res, issueTokenPairDetached } = buildBridge({ cookieMode: false });

    await bridge.issueSession(res, MEMBER);

    expect(res.cookie).not.toHaveBeenCalled();
    // No cookie to carry it, so no session is opened either.
    expect(issueTokenPairDetached).not.toHaveBeenCalled();
  });

  it('should issue nothing when the bridge is disabled', async () => {
    const { bridge, res, issueTokenPairDetached } = buildBridge({ ssoBridge: { enabled: false } });

    await bridge.issueSession(res, MEMBER);

    expect(res.cookie).not.toHaveBeenCalled();
    expect(issueTokenPairDetached).not.toHaveBeenCalled();
  });

  it('should clear both cookies on unified logout', async () => {
    const { bridge, res, revokeSessionByRefreshToken } = buildBridge();

    await bridge.clearSession(res);

    expect(res.clearCookie).toHaveBeenCalledWith('access_token', { path: '/' });
    expect(res.clearCookie).toHaveBeenCalledWith('refresh_token', { path: '/' });
    // Nothing was sent to read a refresh token from, so there is nothing to revoke.
    expect(revokeSessionByRefreshToken).not.toHaveBeenCalled();
  });

  it('should revoke the session of the refresh cookie before clearing it on unified logout', async () => {
    const { bridge, res, revokeSessionByRefreshToken } = buildBridge({
      cookieNames: { access: 'sid', refresh: 'sid_r' },
    });

    res.req = { cookies: { sid_r: 'presented-refresh', refresh_token: 'not-ours' } };

    await bridge.clearSession(res);

    expect(revokeSessionByRefreshToken).toHaveBeenCalledTimes(1);
    expect(revokeSessionByRefreshToken).toHaveBeenCalledWith('presented-refresh', 'logout');
    expect(res.clearCookie).toHaveBeenCalledWith('sid', { path: '/' });
    expect(res.clearCookie).toHaveBeenCalledWith('sid_r', { path: '/' });

    expect(revokeSessionByRefreshToken.mock.invocationCallOrder[0]).toBeLessThan(
      res.clearCookie.mock.invocationCallOrder[0],
    );
  });

  it('should keep cookies when unified logout is disabled', async () => {
    const { bridge, res, revokeSessionByRefreshToken } = buildBridge({ ssoBridge: { unifiedLogout: false } });

    res.req = { cookies: { refresh_token: 'presented-refresh' } };

    await bridge.clearSession(res);

    expect(res.clearCookie).not.toHaveBeenCalled();
    expect(revokeSessionByRefreshToken).not.toHaveBeenCalled();
  });
});

describe('OidcSsoBridge cookie configuration', () => {
  it('should write the configured names', async () => {
    const { bridge, res } = buildBridge({
      cookieNames: { access: 'sid', refresh: 'sid_r' },
    });

    await bridge.issueSession(res, MEMBER);

    expect(res.cookie).toHaveBeenCalledWith('sid', 'signed-access', expect.anything());
    expect(res.cookie).toHaveBeenCalledWith('sid_r', 'signed-refresh', expect.anything());
  });

  it('should apply the configured attributes', async () => {
    const { bridge, res } = buildBridge({
      cookieOptions: { path: '/app', sameSite: 'strict', domain: '.example.com' },
    });

    await bridge.issueSession(res, MEMBER);

    expect(res.cookie).toHaveBeenCalledWith(
      'access_token',
      'signed-access',
      expect.objectContaining({ path: '/app', sameSite: 'strict', domain: '.example.com', httpOnly: true }),
    );
  });

  // A browser only removes a cookie when the path and domain match the ones it
  // was stored under; anything else just writes a second, different cookie.
  it('should clear with exactly the path and domain it set', async () => {
    const cookieOptions = { path: '/app', sameSite: 'lax' as const, domain: '.example.com' };
    const { bridge, res } = buildBridge({ cookieOptions });

    await bridge.issueSession(res, MEMBER);
    await bridge.clearSession(res);

    const [, , setOptions] = res.cookie.mock.calls[0] as [string, string, Record<string, unknown>];
    const [, clearOptions] = res.clearCookie.mock.calls[0] as [string, Record<string, unknown>];

    expect(clearOptions).toEqual({ path: setOptions.path, domain: setOptions.domain });
  });

  it('should clear without a domain when none was set', async () => {
    const { bridge, res } = buildBridge();

    await bridge.clearSession(res);

    expect(res.clearCookie).toHaveBeenCalledWith('access_token', { path: '/' });
  });

  it('should take secure from the issuer', async () => {
    const secure = buildBridge({ issuer: 'https://idp.example.com/oidc' });

    await secure.bridge.issueSession(secure.res, MEMBER);

    expect(secure.res.cookie).toHaveBeenCalledWith(
      'access_token',
      'signed-access',
      expect.objectContaining({ secure: true }),
    );

    const insecure = buildBridge({ issuer: 'http://localhost:3000/oidc' });

    await insecure.bridge.issueSession(insecure.res, MEMBER);

    expect(insecure.res.cookie).toHaveBeenCalledWith(
      'access_token',
      'signed-access',
      expect.objectContaining({ secure: false }),
    );
  });

  // nginx sends `Host: localhost` upstream whenever `proxy_set_header Host` is
  // omitted, which is its default. Deriving the flag from that would drop
  // Secure from the session cookie of an https deployment, with nothing to
  // indicate it had happened.
  it('should keep secure from the issuer even when a proxy rewrites the host to localhost', async () => {
    const { bridge, res } = buildBridge({ issuer: 'https://idp.example.com/oidc' });

    res.req = { headers: { host: 'localhost:4123' } };

    await bridge.issueSession(res, MEMBER);

    expect(res.cookie).toHaveBeenCalledWith('access_token', 'signed-access', expect.objectContaining({ secure: true }));
  });

  it('should let an explicit cookieSecure override the issuer', async () => {
    const { bridge, res } = buildBridge({
      issuer: 'http://idp.internal:3000/oidc',
      cookieOptions: { path: '/', sameSite: 'lax', secure: true },
    });

    await bridge.issueSession(res, MEMBER);

    expect(res.cookie).toHaveBeenCalledWith('access_token', 'signed-access', expect.objectContaining({ secure: true }));
  });
});

describe('OidcSsoBridge local session acceptance', () => {
  it('should accept a valid local session and skip the login page', async () => {
    const { bridge } = buildBridge();

    const result = await bridge.resolveSkippableLogin(requestWithToken({ id: 'member-1', authTime: now() }), {});

    expect(result?.member.id).toBe('member-1');
  });

  it("should report the session's amr, but only where multi-factor authentication vouches for it", async () => {
    const request = requestWithToken({ id: 'member-1', authTime: now(), amr: ['pwd', 'mfa'] });

    const loginGate = { authorizeRefresh: async (): Promise<void> => undefined };

    await expect(buildBridge({ loginGate }).bridge.resolveSkippableLogin(request, {})).resolves.toMatchObject({
      amr: ['pwd', 'mfa'],
    });

    await expect(buildBridge().bridge.resolveSkippableLogin(request, {})).resolves.not.toHaveProperty('amr');
  });

  it('should not accept a session the multi-factor policy would no longer refresh', async () => {
    const authorizeRefresh = jest.fn(async () => {
      throw new MultiFactorSessionRejectedError();
    });

    const { bridge } = buildBridge({ loginGate: { authorizeRefresh } });

    await expect(
      bridge.resolveSkippableLogin(requestWithToken({ id: 'member-1', authTime: now(), amr: ['pwd'] }), {}),
    ).resolves.toBeNull();

    expect(authorizeRefresh).toHaveBeenCalledWith(MEMBER, { amr: ['pwd'] });
  });

  it('should read a bearer token as well as a cookie', async () => {
    const { bridge } = buildBridge();
    const token = sign({ id: 'member-1', authTime: now(), sid: SESSION_ID }, ACCESS_TOKEN_SECRET, { expiresIn: 900 });

    const result = await bridge.resolveSkippableLogin({ headers: { authorization: `Bearer ${token}` } }, {});

    expect(result?.member.id).toBe('member-1');
  });

  it('should ignore a token signed with the wrong secret', async () => {
    const { bridge } = buildBridge();
    const forged = sign({ id: 'member-1' }, 'wrong-secret', { expiresIn: 900 });

    await expect(bridge.resolveSkippableLogin({ cookies: { access_token: forged } }, {})).resolves.toBeNull();
  });

  it('should return null when there is no local session at all', async () => {
    const { bridge } = buildBridge();

    await expect(bridge.resolveSkippableLogin({ cookies: {} }, {})).resolves.toBeNull();
  });

  it('should return null when the member no longer exists', async () => {
    const { bridge } = buildBridge({ members: [] });

    await expect(bridge.resolveSkippableLogin(requestWithToken({ id: 'member-1' }), {})).resolves.toBeNull();
  });

  it('should return null when acceptance is disabled', async () => {
    const { bridge } = buildBridge({ ssoBridge: { acceptLocalSession: false } });

    await expect(bridge.resolveSkippableLogin(requestWithToken({ id: 'member-1' }), {})).resolves.toBeNull();
  });
});

// These two parameters are how a relying party demands a fresh authentication.
// Honouring them is not optional: silently reusing an old session would void
// the client's own security decision.
describe('OidcSsoBridge specification constraints', () => {
  it('should never skip the login page when prompt=login is requested', async () => {
    const { bridge } = buildBridge();

    await expect(
      bridge.resolveSkippableLogin(requestWithToken({ id: 'member-1', authTime: now() }), { prompt: 'login' }),
    ).resolves.toBeNull();
  });

  it('should honour prompt=login among several prompt values', async () => {
    const { bridge } = buildBridge();

    await expect(
      bridge.resolveSkippableLogin(requestWithToken({ id: 'member-1', authTime: now() }), {
        prompt: 'consent login',
      }),
    ).resolves.toBeNull();
  });

  it('should still skip for an unrelated prompt value', async () => {
    const { bridge } = buildBridge();

    const result = await bridge.resolveSkippableLogin(requestWithToken({ id: 'member-1', authTime: now() }), {
      prompt: 'consent',
    });

    expect(result?.member.id).toBe('member-1');
  });

  it('should accept a session younger than max_age', async () => {
    const { bridge } = buildBridge();

    const result = await bridge.resolveSkippableLogin(requestWithToken({ id: 'member-1', authTime: now() - 30 }), {
      max_age: '300',
    });

    expect(result?.member.id).toBe('member-1');
  });

  it('should reject a session older than max_age', async () => {
    const { bridge } = buildBridge();

    await expect(
      bridge.resolveSkippableLogin(requestWithToken({ id: 'member-1', authTime: now() - 3600 }), { max_age: '300' }),
    ).resolves.toBeNull();
  });

  it('should reject a token with no authTime whenever max_age is requested', async () => {
    // Tokens predating the claim cannot prove when authentication happened, so
    // they must fail closed rather than be assumed fresh.
    const { bridge } = buildBridge();

    await expect(
      bridge.resolveSkippableLogin(requestWithToken({ id: 'member-1' }), { max_age: '300' }),
    ).resolves.toBeNull();
  });

  it('should treat max_age=0 as demanding re-authentication', async () => {
    const { bridge } = buildBridge();

    await expect(
      bridge.resolveSkippableLogin(requestWithToken({ id: 'member-1', authTime: now() - 1 }), { max_age: '0' }),
    ).resolves.toBeNull();
  });

  it('should treat an unparseable max_age as demanding re-authentication', async () => {
    const { bridge } = buildBridge();

    await expect(
      bridge.resolveSkippableLogin(requestWithToken({ id: 'member-1', authTime: now() }), { max_age: 'soon' }),
    ).resolves.toBeNull();
  });

  it('requires a known authentication time even without max_age', async () => {
    const { bridge } = buildBridge();

    const result = await bridge.resolveSkippableLogin(requestWithToken({ id: 'member-1' }), { max_age: '' });

    expect(result).toBeNull();
  });

  describe('OidcSsoBridge refuses an ended session', () => {
    it('should not let an access token stand in for a login once its session has been ended', async () => {
      const { bridge, isSessionActive } = buildBridge({ activeSessions: [] });

      await expect(
        bridge.resolveSkippableLogin(requestWithToken({ id: 'member-1', authTime: now() }), {}),
      ).resolves.toBeNull();

      expect(isSessionActive).toHaveBeenCalledWith('member-1', SESSION_ID);
    });

    it('should not let an access token without a session stand in for a login', async () => {
      const { bridge, isSessionActive } = buildBridge();

      await expect(
        bridge.resolveSkippableLogin(requestWithToken({ id: 'member-1', authTime: now(), sid: undefined }), {}),
      ).resolves.toBeNull();

      expect(isSessionActive).not.toHaveBeenCalled();
    });

    it('should still read the claims without the session check through readLocalSession', () => {
      const { bridge } = buildBridge({ activeSessions: [] });

      expect(bridge.readLocalSession(requestWithToken({ id: 'member-1' }))).toEqual({
        id: 'member-1',
        authTime: undefined,
        sid: SESSION_ID,
      });
    });

    it('should revoke every refresh cookie of that name, not only the first', () => {
      const { bridge, res, revokeSessionByRefreshToken } = buildBridge();

      res.req = { headers: { cookie: 'refresh_token=planted; theme=dark; refresh_token="own"' } };

      bridge.clearSession(res);

      expect(revokeSessionByRefreshToken.mock.calls).toEqual([
        ['planted', 'logout'],
        ['own', 'logout'],
      ]);
    });
  });
});
