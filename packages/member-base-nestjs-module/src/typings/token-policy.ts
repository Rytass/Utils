/** How long the tokens of a login last, and whether using it extends it. */
export interface TokenPolicy {
  /** Seconds. */
  readonly accessTokenExpiration: number;
  /** Seconds. Also how long the login session lasts. */
  readonly refreshTokenExpiration: number;
  /** true: the login ends at a fixed time, however often it is refreshed. */
  readonly onlyResetRefreshTokenExpirationByPassword: boolean;
}

/** The policy of one domain. Anything left out is the module-level setting. */
export type DomainTokenPolicy = Partial<TokenPolicy>;

/** The policy of a domain; without one, or for a domain not listed, the module-level settings. */
export type TokenPolicyResolver = (domain?: string | null) => TokenPolicy;
