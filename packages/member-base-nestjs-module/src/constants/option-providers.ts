import { randomBytes } from 'node:crypto';
import {
  ACCESS_TOKEN_EXPIRATION,
  ACCESS_TOKEN_SECRET,
  CASBIN_ENFORCER,
  ENABLE_GLOBAL_GUARD,
  LOGIN_FAILED_BAN_THRESHOLD,
  MEMBER_BASE_MODULE_OPTIONS,
  PASSWORD_POLICY_REGEXP,
  PASSWORD_SHOULD_INCLUDE_DIGIT,
  PASSWORD_SHOULD_INCLUDE_LOWERCASE,
  PASSWORD_SHOULD_INCLUDE_SPECIAL_CHARACTER,
  PASSWORD_SHOULD_INCLUDE_UPPERCASE,
  PASSWORD_MIN_LENGTH,
  PROVIDE_MEMBER_ENTITY,
  REFRESH_TOKEN_EXPIRATION,
  REFRESH_TOKEN_SECRET,
  RESET_PASSWORD_TOKEN_EXPIRATION,
  RESET_PASSWORD_TOKEN_SECRET,
  PASSWORD_HISTORY_LIMIT,
  PASSWORD_AGE_LIMIT_IN_DAYS,
  ONLY_RESET_REFRESH_TOKEN_EXPIRATION_BY_PASSWORD,
  FORCE_REJECT_LOGIN_ON_PASSWORD_EXPIRED,
  CASBIN_PERMISSION_DECORATOR,
  CASBIN_PERMISSION_CHECKER,
  CUSTOMIZED_JWT_PAYLOAD,
  OAUTH2_PROVIDERS,
  OAUTH2_CLIENT_DEST_URL,
  OAUTH2_MULTI_FACTOR_URL,
  COOKIE_MODE,
  LOGIN_FAILED_AUTO_UNLOCK_SECONDS,
  ACCESS_TOKEN_COOKIE_NAME,
  ACCESS_TOKEN_VERIFICATION_CACHE_SCOPE,
  REFRESH_TOKEN_COOKIE_NAME,
  COOKIE_OPTIONS,
  DEFAULT_ADMIN_ACCOUNT,
  DEFAULT_ADMIN_PASSWORD,
  AUTH_PROVIDERS,
  AUTO_PROVISION,
  LINK_EXISTING_ACCOUNT,
  SYNC_ON_AUTHENTICATE,
  PASSWORD_HASH_OPTIONS,
  SUPER_ADMIN_ROLE_NAME,
  DEFAULT_CASBIN_DOMAIN_NAME,
  LOGIN_LOG_ENABLED,
  LOGIN_LOG_RECORD_IP,
  REDIRECT_AUTH_OPTIONS,
  REDIRECT_AUTH_MOUNTED_PREFIX,
  PROVIDE_MEMBER_SESSION_ENTITY,
  SESSION_ROTATION_GRACE_SECONDS,
  SESSION_RECORD_USER_AGENT,
  SESSION_RECORD_IP,
  TOKEN_POLICY_RESOLVER,
} from '../typings/member-base.tokens';
import type { MemberSessionEntity } from '../models/member-session.entity';
import { PasswordAuthProvider } from '../providers/password-auth.provider';
import type {
  AuthenticationProvider,
  AutoProvisionStrategy,
  IdentitySyncHandler,
  LinkExistingAccountStrategy,
} from '../typings/authentication-provider.interface';
import { type Enforcer, newModelFromString } from 'casbin';
import { ReloadableEnforcer } from '../utils/reloadable-enforcer';
import { createTokenPolicyResolver } from '../utils/create-token-policy-resolver';
import type { TokenPolicyResolver } from '../typings/token-policy';
import { MemberBaseModuleOptionsDTO } from '../typings/member-base-module-options.dto';
import type { CookieOptionsConfig } from '../utils/resolve-cookie-options';
import { resolveRedirectAuthOptions, type ResolvedRedirectAuthOptions } from '../typings/redirect-auth.options';
import { Provider } from '@nestjs/common';
import { Subject, Action } from '../decorators/action.decorator';
import { CASBIN_MODEL } from './casbin-models/rbac-with-domains';
import { AllowActions } from '../decorators/action.decorator';
import { BaseMemberEntity } from '../models/base-member.entity';
import { createDefaultPermissionChecker } from './default-permission-checker';
import { SUPER_ADMIN_ROLE } from './super-admin-role';
import { DEFAULT_CASBIN_DOMAIN } from './default-casbin-domain';
import type { PasswordHashOptions } from '../typings/password-hash-options';
import { getTypeORMAdapter } from './load-typeorm-adapter';
import { toTypeORMAdapterConfig } from './typeorm-adapter-config';
import type { ReflectableDecorator } from '@nestjs/core';
import type { OAuth2Provider } from '../typings/oauth2-provider.interface';
import type { AuthTokenPayloadBase } from '../typings/auth-token-payload';
import type { CasbinDomainResolver, CasbinPermissionChecker } from '../typings/casbin-permission';
import type { AuthCacheScope } from '../typings/auth-cache-scope';

/**
 * Upper bound for `sessionTracking.rotationGraceSeconds`. Concurrent refreshes
 * land within seconds of each other; a window longer than this stops being a
 * tolerance for them and starts being a period in which a stolen token is
 * accepted without anyone noticing.
 */
export const MAX_ROTATION_GRACE_SECONDS = 300;

export const OptionProviders = [
  {
    provide: LOGIN_FAILED_BAN_THRESHOLD,
    useFactory: (options?: MemberBaseModuleOptionsDTO): number => options?.loginFailedBanThreshold ?? 5,
    inject: [MEMBER_BASE_MODULE_OPTIONS],
  },
  {
    provide: RESET_PASSWORD_TOKEN_EXPIRATION,
    useFactory: (options?: MemberBaseModuleOptionsDTO): number => options?.resetPasswordTokenExpiration ?? 60 * 60 * 1,
    inject: [MEMBER_BASE_MODULE_OPTIONS],
  },
  {
    provide: RESET_PASSWORD_TOKEN_SECRET,
    useFactory: (options?: MemberBaseModuleOptionsDTO): string =>
      options?.resetPasswordTokenSecret ?? randomBytes(16).toString('hex'),
    inject: [MEMBER_BASE_MODULE_OPTIONS],
  },
  {
    provide: PROVIDE_MEMBER_ENTITY,
    useFactory: (options?: MemberBaseModuleOptionsDTO): (new () => BaseMemberEntity) | null =>
      options?.memberEntity ?? null,
    inject: [MEMBER_BASE_MODULE_OPTIONS],
  },
  {
    provide: ACCESS_TOKEN_SECRET,
    useFactory: (options?: MemberBaseModuleOptionsDTO): string =>
      options?.accessTokenSecret ?? randomBytes(16).toString('hex'),
    inject: [MEMBER_BASE_MODULE_OPTIONS],
  },
  {
    provide: ACCESS_TOKEN_EXPIRATION,
    useFactory: (options?: MemberBaseModuleOptionsDTO): number => options?.accessTokenExpiration ?? 60 * 15,
    inject: [MEMBER_BASE_MODULE_OPTIONS],
  },
  {
    provide: REFRESH_TOKEN_SECRET,
    useFactory: (options?: MemberBaseModuleOptionsDTO): string =>
      options?.refreshTokenSecret ?? randomBytes(16).toString('hex'),
    inject: [MEMBER_BASE_MODULE_OPTIONS],
  },
  {
    provide: REFRESH_TOKEN_EXPIRATION,
    useFactory: (options?: MemberBaseModuleOptionsDTO): number => options?.refreshTokenExpiration ?? 60 * 60 * 24 * 90,
    inject: [MEMBER_BASE_MODULE_OPTIONS],
  },
  {
    provide: ENABLE_GLOBAL_GUARD,
    useFactory: (options?: MemberBaseModuleOptionsDTO): boolean => options?.enableGlobalGuard ?? true,
    inject: [MEMBER_BASE_MODULE_OPTIONS],
  },
  {
    provide: CASBIN_ENFORCER,
    useFactory: async (options?: MemberBaseModuleOptionsDTO): Promise<Enforcer | null> => {
      if (!options?.casbinAdapterOptions) return null;

      const TypeORMAdapter = await getTypeORMAdapter();
      const adapter = await TypeORMAdapter.newAdapter(options.casbinAdapterOptions, toTypeORMAdapterConfig(options));

      const enforcer = new ReloadableEnforcer();

      const model = newModelFromString(options.casbinModelString || CASBIN_MODEL);

      // Loads the rules too.
      await enforcer.initWithModelAndAdapter(model, adapter);

      return enforcer;
    },
    inject: [MEMBER_BASE_MODULE_OPTIONS],
  },
  {
    provide: CASBIN_PERMISSION_DECORATOR,
    useFactory: async (options?: MemberBaseModuleOptionsDTO): Promise<ReflectableDecorator<[Subject, Action][]>> =>
      options?.casbinPermissionDecorator ?? AllowActions,
    inject: [MEMBER_BASE_MODULE_OPTIONS],
  },
  {
    provide: CASBIN_PERMISSION_CHECKER,
    useFactory: async (options?: MemberBaseModuleOptionsDTO): Promise<CasbinPermissionChecker> => {
      if (options?.casbinPermissionChecker) {
        // A custom checker may decide on anything reachable from the context —
        // the parent row, an ownership lookup — so there is no key this module
        // could build that would be safe to reuse its answers under.
        if (options.casbinPermissionCacheScope === 'operation') {
          throw new Error(
            '[MemberBase] casbinPermissionCacheScope only applies to the default permission checker. ' +
              'Remove it, or cache inside your own casbinPermissionChecker with a key that covers everything it reads.',
          );
        }

        return options.casbinPermissionChecker as CasbinPermissionChecker;
      }

      return createDefaultPermissionChecker(
        options?.casbinDomainResolver as CasbinDomainResolver | undefined,
        {
          superAdminRole: options?.superAdminRole,
          defaultDomain: options?.defaultCasbinDomain,
        },
        { cacheScope: options?.casbinPermissionCacheScope },
      );
    },
    inject: [MEMBER_BASE_MODULE_OPTIONS],
  },
  {
    provide: PASSWORD_SHOULD_INCLUDE_UPPERCASE,
    useFactory: (options?: MemberBaseModuleOptionsDTO): boolean => options?.passwordShouldIncludeUppercase ?? true,
    inject: [MEMBER_BASE_MODULE_OPTIONS],
  },
  {
    provide: PASSWORD_SHOULD_INCLUDE_LOWERCASE,
    useFactory: (options?: MemberBaseModuleOptionsDTO): boolean => options?.passwordShouldIncludeLowercase ?? true,
    inject: [MEMBER_BASE_MODULE_OPTIONS],
  },
  {
    provide: PASSWORD_SHOULD_INCLUDE_DIGIT,
    useFactory: (options?: MemberBaseModuleOptionsDTO): boolean => options?.passwordShouldIncludeDigit ?? true,
    inject: [MEMBER_BASE_MODULE_OPTIONS],
  },
  {
    provide: PASSWORD_SHOULD_INCLUDE_SPECIAL_CHARACTER,
    useFactory: (options?: MemberBaseModuleOptionsDTO): boolean =>
      options?.passwordShouldIncludeSpecialCharacters ?? false,
    inject: [MEMBER_BASE_MODULE_OPTIONS],
  },
  {
    provide: PASSWORD_MIN_LENGTH,
    useFactory: (options?: MemberBaseModuleOptionsDTO): number => options?.passwordMinLength ?? 8,
    inject: [MEMBER_BASE_MODULE_OPTIONS],
  },
  {
    provide: PASSWORD_POLICY_REGEXP,
    useFactory: (options?: MemberBaseModuleOptionsDTO): RegExp | undefined =>
      options?.passwordPolicyRegExp ?? undefined,
    inject: [MEMBER_BASE_MODULE_OPTIONS],
  },
  {
    provide: PASSWORD_HISTORY_LIMIT,
    useFactory: (options?: MemberBaseModuleOptionsDTO): number | undefined =>
      options?.passwordHistoryLimit ?? undefined,
    inject: [MEMBER_BASE_MODULE_OPTIONS],
  },
  {
    provide: PASSWORD_AGE_LIMIT_IN_DAYS,
    useFactory: (options?: MemberBaseModuleOptionsDTO): number | undefined =>
      options?.passwordAgeLimitInDays ?? undefined,
    inject: [MEMBER_BASE_MODULE_OPTIONS],
  },
  {
    provide: ONLY_RESET_REFRESH_TOKEN_EXPIRATION_BY_PASSWORD,
    useFactory: (options?: MemberBaseModuleOptionsDTO): boolean =>
      options?.onlyResetRefreshTokenExpirationByPassword ?? false,
    inject: [MEMBER_BASE_MODULE_OPTIONS],
  },
  {
    provide: TOKEN_POLICY_RESOLVER,
    useFactory: (
      accessTokenExpiration: number,
      refreshTokenExpiration: number,
      onlyResetRefreshTokenExpirationByPassword: boolean,
      options?: MemberBaseModuleOptionsDTO,
    ): TokenPolicyResolver =>
      createTokenPolicyResolver(
        { accessTokenExpiration, refreshTokenExpiration, onlyResetRefreshTokenExpirationByPassword },
        options?.domainTokenPolicies,
      ),
    inject: [
      ACCESS_TOKEN_EXPIRATION,
      REFRESH_TOKEN_EXPIRATION,
      ONLY_RESET_REFRESH_TOKEN_EXPIRATION_BY_PASSWORD,
      MEMBER_BASE_MODULE_OPTIONS,
    ],
  },
  {
    provide: FORCE_REJECT_LOGIN_ON_PASSWORD_EXPIRED,
    useFactory: (options?: MemberBaseModuleOptionsDTO): boolean => options?.forceRejectLoginOnPasswordExpired ?? false,
    inject: [MEMBER_BASE_MODULE_OPTIONS],
  },
  {
    provide: CUSTOMIZED_JWT_PAYLOAD,
    useFactory: (options?: MemberBaseModuleOptionsDTO): ((member: BaseMemberEntity) => AuthTokenPayloadBase) =>
      options?.customizedJwtPayload ??
      ((member: BaseMemberEntity): AuthTokenPayloadBase => ({ id: member.id, account: member.account })),
    inject: [MEMBER_BASE_MODULE_OPTIONS],
  },
  {
    provide: OAUTH2_PROVIDERS,
    useFactory: (options?: MemberBaseModuleOptionsDTO): OAuth2Provider[] => options?.oauth2Providers ?? [],
    inject: [MEMBER_BASE_MODULE_OPTIONS],
  },
  {
    provide: OAUTH2_CLIENT_DEST_URL,
    useFactory: (options?: MemberBaseModuleOptionsDTO): string => options?.oauth2ClientDestUrl ?? '/login',
    inject: [MEMBER_BASE_MODULE_OPTIONS],
  },
  {
    provide: OAUTH2_MULTI_FACTOR_URL,
    useFactory: (options?: MemberBaseModuleOptionsDTO): string | null => options?.oauth2MultiFactorUrl ?? null,
    inject: [MEMBER_BASE_MODULE_OPTIONS],
  },
  {
    provide: COOKIE_MODE,
    useFactory: (options?: MemberBaseModuleOptionsDTO): boolean => options?.cookieMode ?? false,
    inject: [MEMBER_BASE_MODULE_OPTIONS],
  },
  {
    provide: ACCESS_TOKEN_COOKIE_NAME,
    useFactory: (options?: MemberBaseModuleOptionsDTO): string => options?.accessTokenCookieName ?? 'access_token',
    inject: [MEMBER_BASE_MODULE_OPTIONS],
  },
  {
    provide: ACCESS_TOKEN_VERIFICATION_CACHE_SCOPE,
    useFactory: (options?: MemberBaseModuleOptionsDTO): AuthCacheScope =>
      options?.accessTokenVerificationCacheScope ?? 'none',
    inject: [MEMBER_BASE_MODULE_OPTIONS],
  },
  {
    provide: REFRESH_TOKEN_COOKIE_NAME,
    useFactory: (options?: MemberBaseModuleOptionsDTO): string => options?.refreshTokenCookieName ?? 'refresh_token',
    inject: [MEMBER_BASE_MODULE_OPTIONS],
  },
  {
    provide: COOKIE_OPTIONS,
    // secure and domain stay undefined when unset: they are resolved per
    // request, since a Secure flag and a Domain attribute both depend on the
    // host the response is actually being written for.
    useFactory: (options?: MemberBaseModuleOptionsDTO): CookieOptionsConfig => ({
      path: options?.cookiePath ?? '/',
      sameSite: options?.cookieSameSite ?? 'lax',
      secure: options?.cookieSecure,
      domain: options?.cookieDomain,
    }),
    inject: [MEMBER_BASE_MODULE_OPTIONS],
  },
  {
    // Always resolved, even when no route is registered: the defaults it
    // inherits are the module's own cookie and token settings, and reading them
    // through one provider is what keeps the redirect routes from drifting away
    // from the rest of the package.
    provide: REDIRECT_AUTH_OPTIONS,
    useFactory: (
      mountedPrefix: string | null,
      accessTokenCookieName: string,
      refreshTokenCookieName: string,
      cookieOptions: CookieOptionsConfig,
      accessTokenExpiration: number,
      refreshTokenExpiration: number,
      options?: MemberBaseModuleOptionsDTO,
    ): ResolvedRedirectAuthOptions => {
      if (options?.redirectAuth && mountedPrefix === null) {
        // forRootAsync only: route registration is decided before any factory
        // runs, so a redirectAuth block returned by the factory alone is inert.
        // Silence would leave the application configured, type-checked and
        // serving no routes at all.
        console.warn(
          '[MemberBase] redirectAuth was supplied by the options factory but the routes were not mounted. ' +
            'MemberBaseModule.forRootAsync decides route registration before the factory runs, so pass ' +
            "redirectAuth: true (or { routePrefix }) alongside useFactory as well. The block's other settings " +
            'are applied, but no route exists to use them.',
        );
      }

      return resolveRedirectAuthOptions(options?.redirectAuth, {
        mountedPrefix,
        accessTokenCookieName,
        refreshTokenCookieName,
        cookieOptions,
        accessTokenExpiration,
        refreshTokenExpiration,
      });
    },
    inject: [
      REDIRECT_AUTH_MOUNTED_PREFIX,
      ACCESS_TOKEN_COOKIE_NAME,
      REFRESH_TOKEN_COOKIE_NAME,
      COOKIE_OPTIONS,
      ACCESS_TOKEN_EXPIRATION,
      REFRESH_TOKEN_EXPIRATION,
      MEMBER_BASE_MODULE_OPTIONS,
    ],
  },
  {
    provide: LOGIN_FAILED_AUTO_UNLOCK_SECONDS,
    useFactory: (options?: MemberBaseModuleOptionsDTO): number | null => options?.loginFailedAutoUnlockSeconds ?? null,
    inject: [MEMBER_BASE_MODULE_OPTIONS],
  },
  {
    provide: DEFAULT_ADMIN_ACCOUNT,
    useFactory: (options?: MemberBaseModuleOptionsDTO): string | null => options?.defaultAdminAccount ?? null,
    inject: [MEMBER_BASE_MODULE_OPTIONS],
  },
  {
    provide: DEFAULT_ADMIN_PASSWORD,
    useFactory: (options?: MemberBaseModuleOptionsDTO): string | null => options?.defaultAdminPassword ?? null,
    inject: [MEMBER_BASE_MODULE_OPTIONS],
  },
  {
    // The built-in password provider always leads the list, so an application
    // that configures nothing keeps exactly the behaviour it had before the
    // gateway existed.
    provide: AUTH_PROVIDERS,
    useFactory: (
      passwordProvider: PasswordAuthProvider,
      options?: MemberBaseModuleOptionsDTO,
    ): AuthenticationProvider[] => [passwordProvider, ...(options?.authProviders ?? [])],
    inject: [PasswordAuthProvider, MEMBER_BASE_MODULE_OPTIONS],
  },
  {
    provide: AUTO_PROVISION,
    useFactory: (options?: MemberBaseModuleOptionsDTO): AutoProvisionStrategy => options?.autoProvision ?? true,
    inject: [MEMBER_BASE_MODULE_OPTIONS],
  },
  {
    provide: SYNC_ON_AUTHENTICATE,
    useFactory: (options?: MemberBaseModuleOptionsDTO): IdentitySyncHandler | null =>
      (options?.syncOnAuthenticate as IdentitySyncHandler | undefined) ?? null,
    inject: [MEMBER_BASE_MODULE_OPTIONS],
  },
  {
    provide: LINK_EXISTING_ACCOUNT,
    useFactory: (options?: MemberBaseModuleOptionsDTO): LinkExistingAccountStrategy =>
      options?.linkExistingAccount ?? false,
    inject: [MEMBER_BASE_MODULE_OPTIONS],
  },
  {
    provide: PASSWORD_HASH_OPTIONS,
    useFactory: (options?: MemberBaseModuleOptionsDTO): PasswordHashOptions => options?.passwordHashOptions ?? {},
    inject: [MEMBER_BASE_MODULE_OPTIONS],
  },
  {
    provide: SUPER_ADMIN_ROLE_NAME,
    useFactory: (options?: MemberBaseModuleOptionsDTO): string => options?.superAdminRole ?? SUPER_ADMIN_ROLE,
    inject: [MEMBER_BASE_MODULE_OPTIONS],
  },
  {
    provide: DEFAULT_CASBIN_DOMAIN_NAME,
    useFactory: (options?: MemberBaseModuleOptionsDTO): string => options?.defaultCasbinDomain ?? DEFAULT_CASBIN_DOMAIN,
    inject: [MEMBER_BASE_MODULE_OPTIONS],
  },
  {
    provide: LOGIN_LOG_ENABLED,
    useFactory: (options?: MemberBaseModuleOptionsDTO): boolean => options?.loginLogEnabled ?? true,
    inject: [MEMBER_BASE_MODULE_OPTIONS],
  },
  {
    provide: LOGIN_LOG_RECORD_IP,
    useFactory: (options?: MemberBaseModuleOptionsDTO): boolean => options?.loginLogRecordIp ?? true,
    inject: [MEMBER_BASE_MODULE_OPTIONS],
  },
  {
    provide: PROVIDE_MEMBER_SESSION_ENTITY,
    useFactory: (options?: MemberBaseModuleOptionsDTO): (new () => MemberSessionEntity) | null =>
      options?.sessionTracking?.sessionEntity ?? null,
    inject: [MEMBER_BASE_MODULE_OPTIONS],
  },
  {
    provide: SESSION_ROTATION_GRACE_SECONDS,
    useFactory: (options?: MemberBaseModuleOptionsDTO): number => {
      const configured = options?.sessionTracking?.rotationGraceSeconds ?? 10;

      // A negative or non-numeric window would silently behave like "off" and
      // turn every concurrent refresh into a revoked session. An unbounded one
      // would silently do the opposite: a rotated-away token would never count
      // as reuse, and the theft detection would be gone.
      if (
        typeof configured !== 'number' ||
        !Number.isFinite(configured) ||
        configured < 0 ||
        configured > MAX_ROTATION_GRACE_SECONDS
      ) {
        throw new Error(
          `[MemberBase] sessionTracking.rotationGraceSeconds must be a number of seconds from 0 to ` +
            `${MAX_ROTATION_GRACE_SECONDS}, but got: ${configured}`,
        );
      }

      return configured;
    },
    inject: [MEMBER_BASE_MODULE_OPTIONS],
  },
  {
    provide: SESSION_RECORD_USER_AGENT,
    useFactory: (options?: MemberBaseModuleOptionsDTO): boolean => options?.sessionTracking?.recordUserAgent ?? false,
    inject: [MEMBER_BASE_MODULE_OPTIONS],
  },
  {
    provide: SESSION_RECORD_IP,
    useFactory: (options?: MemberBaseModuleOptionsDTO): boolean => options?.sessionTracking?.recordIp ?? false,
    inject: [MEMBER_BASE_MODULE_OPTIONS],
  },
] as Provider[];
