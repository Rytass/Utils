import type { DomainTokenPolicy, TokenPolicy, TokenPolicyResolver } from '../typings/token-policy';

const DURATIONS = ['accessTokenExpiration', 'refreshTokenExpiration'] as const;

const assertDomainPolicy = (domain: string, policy: DomainTokenPolicy): void => {
  DURATIONS.forEach((name): void => {
    const seconds: unknown = policy[name];

    if (seconds === undefined) return;

    if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds <= 0) {
      throw new Error(
        `[MemberBase] domainTokenPolicies[${JSON.stringify(domain)}].${name} must be a positive number of seconds, ` +
          `but got: ${String(seconds)}`,
      );
    }
  });
};

export const createTokenPolicyResolver = (
  defaults: TokenPolicy,
  domainPolicies: Readonly<Record<string, DomainTokenPolicy>> = {},
): TokenPolicyResolver => {
  // A Map, so that a domain named `constructor` does not find Object.prototype's.
  const policies: ReadonlyMap<string, TokenPolicy> = new Map(
    Object.entries(domainPolicies).map(([domain, policy]): [string, TokenPolicy] => {
      assertDomainPolicy(domain, policy);

      return [
        domain,
        {
          accessTokenExpiration: policy.accessTokenExpiration ?? defaults.accessTokenExpiration,
          refreshTokenExpiration: policy.refreshTokenExpiration ?? defaults.refreshTokenExpiration,
          onlyResetRefreshTokenExpirationByPassword:
            policy.onlyResetRefreshTokenExpirationByPassword ?? defaults.onlyResetRefreshTokenExpirationByPassword,
        },
      ];
    }),
  );

  return (domain?: string | null): TokenPolicy =>
    (domain === null || domain === undefined ? undefined : policies.get(domain)) ?? defaults;
};
