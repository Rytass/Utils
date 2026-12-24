// OpenID Connect provider endpoint.
//
// Isolated behind its own entry point so `oidc-provider` and the two tables it
// needs only exist for applications that actually issue identities. Importing
// the package root never reaches this module.
export { MemberBaseOidcProviderModule } from './oidc/oidc-provider.module';
export { mountMemberBaseOidcProvider } from './oidc/mount-oidc-provider';
export { buildOidcConfiguration } from './oidc/oidc.factory';

export { OidcSsoBridge, type LocalSessionClaims } from './oidc/sso-bridge.service';
export { OidcMaintenanceService } from './oidc/oidc-maintenance.service';
export {
  OidcInteractionsController,
  type OidcInteractionDetailsView,
  type OidcConsentBody,
  type OidcAbortBody,
  type OidcMultiFactorBody,
} from './oidc/interactions.controller';
export {
  OidcClientNotFoundError,
  OidcClientAlreadyExistsError,
  OidcClientIdRetiredError,
  PublicOidcClientNotAllowedError,
  InvalidOidcRedirectUriError,
  InconsistentOidcClientGrantsError,
} from './constants/errors/base.error';
export {
  OidcClientService,
  type OidcClientView,
  type CreateOidcClientInput,
  type UpdateOidcClientInput,
  type PatchOidcClientInput,
  type UpdateOidcClientOptions,
  type CreatedOidcClient,
  type RotatedOidcClientSecret,
} from './oidc/oidc-client.service';

export { OidcPayloadEntity, OidcPayloadRepo } from './oidc/models/oidc-payload.entity';
export { OidcClientEntity, OidcClientRepo } from './oidc/models/oidc-client.entity';
export { MemberBaseOidcModelsModule } from './oidc/models/oidc-models.module';

export {
  createOidcAdapterFactory,
  DEFAULT_CLIENT_GRANT_TYPES,
  DEFAULT_CLIENT_RESPONSE_TYPES,
  purgeExpiredOidcPayloads,
  countNonExpiringOidcPayloads,
  type OidcAdapter,
  type OidcAdapterConstructor,
  type AdapterPayload,
} from './oidc/oidc-adapter';

export { renderDefaultLoginPage } from './oidc/default-login-page';
export { renderDefaultConsentPage } from './oidc/default-consent-page';
export { renderDefaultMultiFactorPage } from './oidc/default-multi-factor-page';
export { escapeHtml } from './oidc/escape-html';

export { MEMBER_BASE_OIDC_OPTIONS, OIDC_PROVIDER_INSTANCE, OIDC_ROUTE_PREFIX } from './oidc/oidc.tokens';

export type {
  MemberBaseOidcProviderOptions,
  MemberBaseOidcProviderAsyncOptions,
  MemberBaseOidcProviderOptionsFactory,
  OidcInteractionOptions,
  OidcInteractionPageParams,
  OidcInteractionPageUrl,
  OidcLoginRenderParams,
  OidcConsentRenderParams,
  OidcMultiFactorRenderParams,
  OidcClaimsOptions,
  OidcSsoBridgeOptions,
  OidcClientsOptions,
  OidcFeatureToggles,
  OidcClientValidationContext,
  OidcSecretCipher,
} from './oidc/oidc-provider.options';

export type {
  OidcProviderLike,
  OidcInteractionDetails,
  OidcInteractionResultOptions,
  OidcPromptDetails,
  OidcAccount,
  OidcGrant,
  OidcGrantConstructor,
  FindAccountFn,
} from './oidc/oidc.factory';
