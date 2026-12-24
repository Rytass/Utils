import { OAuthCallbacksController } from '../src/controllers/oauth-callbacks.controller';

describe('OAuthCallbacksController query delivery', () => {
  it('should not let state add parameters to the destination', async () => {
    const nonce = 'n'.repeat(43);
    const res = {
      req: { headers: { cookie: `member_oauth_state=${nonce}` } },
      clearCookie: jest.fn(),
      redirect: jest.fn(),
    };

    const controller = new OAuthCallbacksController(
      [{ channel: 'google' } as never],
      '/login',
      false,
      'access_token',
      'refresh_token',
      {} as never,
      900,
      3600,
      {
        loginWithGoogleOAuth2Code: async (_code: string, state: string) => ({
          accessToken: 'at',
          refreshToken: 'rt',
          state,
        }),
      } as never,
    );

    await controller.callback('code', `x&accessToken=planted.${nonce}`, 'google', res as never);

    expect(res.redirect).toHaveBeenCalledWith('/login?accessToken=at&refreshToken=rt&state=x%26accessToken%3Dplanted');
  });
});
