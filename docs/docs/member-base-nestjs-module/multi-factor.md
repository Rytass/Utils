---
sidebar_position: 4
---

# Multi-Factor Authentication and Passkeys

Authenticator apps (TOTP), recovery codes and passkeys. A passkey can be the second factor after a password, or replace the password altogether. All of it ships behind its own entry point: an application that does not import `/mfa` gets no new table, dependency or behaviour.

```typescript
import { MemberBaseModule } from '@rytass/member-base-nestjs-module';
import { MemberBaseMultiFactorModule } from '@rytass/member-base-nestjs-module/mfa';

@Module({
  imports: [
    MemberBaseModule.forRoot({ requireLoginGate: true }),
    MemberBaseMultiFactorModule.forRoot({
      encryptionKey: process.env.MFA_ENCRYPTION_KEY,
      totp: { issuer: 'Acme' },
      passkey: { rpId: 'example.com', rpName: 'Acme', origins: ['https://app.example.com'] },
    }),
  ],
})
export class AppModule {}
```

Passkeys need `@simplewebauthn/server` 13 or 14 (14 needs Node 22). Without `autoLoadEntities`, add `...MULTI_FACTOR_ENTITIES` to the DataSource's `entities`.

## Signing in

When a second factor is due, every login path throws `MultiFactorRequiredError` (code 133) in place of returning tokens. Its body carries `mfaToken` and the `methods` the member can use.

```typescript
// Authenticator or recovery code
await multiFactorService.completeMultiFactor(mfaToken, { method: 'totp', code });

// Passkey as the second factor
const { options, challengeToken } = await multiFactorService.beginPasskeyAssertion(mfaToken);
await multiFactorService.completeMultiFactor(mfaToken, { method: 'passkey', challengeToken, response });

// Passkey alone
const begun = await multiFactorService.beginPasskeyLogin();
await authenticationGateway.login('passkey', { challengeToken: begun.challengeToken, response });
```

## Enrolling

```typescript
const actor = { payload: request.payload, password };
const { enrollmentToken, otpauthUri } = await enrollmentService.beginTotpEnrollment(actor);
const { recoveryCodes } = await enrollmentService.confirmTotpEnrollment(enrollmentToken, code);
```

The first factor needs the member's password. Later changes need a second factor passed within `management.maxAuthAge`.

## Policy

| Option             | Default                    | Description                                                               |
| ------------------ | -------------------------- | ------------------------------------------------------------------------- |
| `channels`         | `{ password: 'enrolled' }` | Per channel: `never`, `enrolled` or `always`                              |
| `otherChannels`    | `never`                    | LDAP, Entra, OIDC, OAuth2 and anything else not named above               |
| `resolve`          | —                          | Decides per login; `undefined` falls back to the options above            |
| `existingSessions` | `allow`                    | `enforce` refuses to refresh sessions that never passed the second factor |

:::caution

External sources are not asked for a second factor by default, because they are expected to apply their own. Set `otherChannels: 'enrolled'` if yours do not.

:::

## Sensitive operations

`@RequireMultiFactor({ maxAge: 300 })` refuses a session without a recent second factor (403, code 137). Raise it with `beginStepUp(payload)` and `completeStepUp(payload, mfaToken, proof)`.

## Issuing tokens yourself

With `/mfa` in use, replace `issueTokenPair(member)` after your own verification with `completeLogin(member, { channel })`, adding the `identity` the gateway returned for an external channel. The former throws, because it would skip the second factor.

The package's README lists every option and error code.
