import { BadRequestException } from '@nestjs/common';
import { OAuthCallbacksController } from '../src/controllers/oauth-callbacks.controller';
import {
  MultiFactorRequiredError,
  RedirectAuthDeniedError,
  RedirectAuthTransactionError,
} from '../src/constants/errors/base.error';

interface Response {
  req: { hostname: string; headers: Record<string, string> };
  cookie: jest.Mock;
  clearCookie: jest.Mock;
  redirect: jest.Mock;
}

const response = (cookie = ''): Response => ({
  req: { hostname: 'app.example.com', headers: { cookie } },
  cookie: jest.fn(),
  clearCookie: jest.fn(),
  redirect: jest.fn(),
});

const login = jest.fn(async (_channel: string, _code: string, state?: string) => ({
  accessToken: 'at',
  refreshToken: 'rt',
  state,
}));

const createController = (appState?: string, cookieMode = true): OAuthCallbacksController =>
  new OAuthCallbacksController(
    [{ channel: 'custom' } as never, { channel: 'other' } as never],
    '/done',
    cookieMode,
    'access_token',
    'refresh_token',
    { path: '/app', sameSite: 'strict' },
    900,
    3600,
    {
      getCustomOAuthLoginUrl: async () =>
        `https://idp.example.com/auth?client_id=c${appState ? `&state=${encodeURIComponent(appState)}` : ''}`,
      loginWithCustomOAuth2Code: login,
    } as never,
  );

const start = async (controller: OAuthCallbacksController): Promise<{ state: string; cookie: string }> => {
  const res = response();

  await controller.redirectURL('custom', res as never);

  const [name, value] = res.cookie.mock.calls[0];

  return {
    state: new URL(res.redirect.mock.calls[0][0]).searchParams.get('state') as string,
    cookie: `${name}=${value}`,
  };
};

describe('OAuth2 callback state', () => {
  beforeEach(() => login.mockClear());

  it('should bind the flow to the browser with a short lived lax cookie', async () => {
    const res = response();

    await createController().redirectURL('custom', res as never);

    expect(res.cookie).toHaveBeenCalledWith('member_oauth_state', expect.stringMatching(/^[\w-]{43}\.custom$/), {
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 600000,
    });
  });

  it.each([undefined, 'return.to=/a'])('should complete and hand back the application state %s', async appState => {
    const controller = createController(appState);
    const { state, cookie } = await start(controller);
    const res = response(cookie);

    await controller.callback('code', state, 'custom', res as never);

    expect(login).toHaveBeenCalledWith('custom', 'code', appState);
    expect(res.redirect).toHaveBeenCalledWith('/done');
    expect(res.cookie).toHaveBeenCalledWith('refresh_token', 'rt', expect.objectContaining({ httpOnly: true }));
    expect(res.clearCookie).toHaveBeenCalledWith('member_oauth_state', expect.objectContaining({ path: '/' }));
  });

  it('should refuse a callback from a browser that did not start the flow', async () => {
    const controller = createController('constant');
    const attacker = await start(controller);
    const victim = await start(controller);

    await Promise.all(
      [
        [attacker.state, ''],
        [attacker.state, victim.cookie],
        ['constant', victim.cookie],
        [victim.state.replace('.', '-'), victim.cookie],
        [undefined, victim.cookie],
      ].map(([state, cookie]) =>
        expect(
          controller.callback('code', state as string, 'custom', response(cookie) as never),
        ).rejects.toBeInstanceOf(RedirectAuthTransactionError),
      ),
    );

    expect(login).not.toHaveBeenCalled();
  });

  it('should refuse to complete a flow started for another channel', async () => {
    const controller = createController();
    const { state, cookie } = await start(controller);

    await expect(controller.callback('code', state, 'other', response(cookie) as never)).rejects.toBeInstanceOf(
      RedirectAuthTransactionError,
    );

    expect(login).not.toHaveBeenCalled();
  });

  it.each([
    ['a refusal by the provider', undefined, 'access_denied', RedirectAuthDeniedError],
    ['a missing code', undefined, undefined, RedirectAuthTransactionError],
  ])('should not exchange anything after %s', async (_name, code, error, expected) => {
    const controller = createController();
    const { state, cookie } = await start(controller);

    await expect(
      controller.callback(code as never, state, 'custom', response(cookie) as never, error),
    ).rejects.toBeInstanceOf(expected);

    expect(login).not.toHaveBeenCalled();
  });

  it('should refuse both routes without cookieMode instead of putting tokens in the url', async () => {
    const { state, cookie } = await start(createController());
    const controller = createController(undefined, false);
    const res = response(cookie);

    await expect(controller.redirectURL('custom', res as never)).rejects.toBeInstanceOf(BadRequestException);
    await expect(controller.callback('code', state, 'custom', res as never)).rejects.toThrow('cookieMode');

    expect(res.redirect).not.toHaveBeenCalled();
    expect(login).not.toHaveBeenCalled();
  });

  it('should give the multi factor destination the application state only', async () => {
    const controller = createController('mine');
    const { state, cookie } = await start(controller);
    const res = response(cookie);

    login.mockRejectedValueOnce(
      new MultiFactorRequiredError({ mfaToken: 't', expiresIn: 60, methods: [], enroll: false } as never),
    );

    await controller.callback('code', state, 'custom', res as never);

    expect(res.redirect.mock.calls[0][0]).toMatch(/[#&]state=mine(&|$)/);
  });
});
