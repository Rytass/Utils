# Member Base System for NestJS Projects

## Upgrading to 0.19

This update changes authentication defaults. Review the following before upgrading:

- `linkExistingAccount` now defaults to `false` for the authentication gateway and the legacy OAuth service. Pre-link existing accounts through an authenticated account-management flow. If automatic email linking is required, explicitly select `'verified-only'` and trust only configured issuers. Legacy Google supplies a verified email; legacy Facebook and custom OAuth adapters do not supply verification evidence and therefore cannot use this mode to link an existing account. Explicit `true` remains an unsafe opt-in. A first external login whose identifier equals an existing account name fails with `ExternalIdentityNotLinkedError` (400, code 112) instead of linking.
- Browser OAuth redirects require `cookieMode: true`. Query-string access/refresh tokens have been removed. Header-mode applications must exchange credentials through their own backend API; native apps may continue using an explicitly allowlisted `delivery: 'fragment'` destination with `redirectAuth`. A browser destination in header mode fails before code exchange. Keep web cookies HttpOnly and add CSRF protection appropriate to the host application.
- The callback at `/auth/callbacks/:channel` also refuses a flow started for another channel. Direct `OAuthService` consumers still own their browser transaction validation; prefer `redirectAuth` with an OIDC provider for PKCE/nonce support.
- `onlyResetRefreshTokenExpirationByPassword: true` now preserves the incoming refresh token's absolute expiry in both the next JWT and session rotation; it no longer silently slides on refresh. A step-up stays within the same window. A fresh credential-based login opens a new session, and a password change that keeps the session starts a new window. Already extended credentials are not retroactively shortened.
- Custom password format expressions now also enforce `passwordHistoryLimit`. Existing passwords are checked when they are next changed, not silently replaced.
- With `fetchUserinfo: true`, a UserInfo response must carry the same `sub` as the verified ID token; one without a `sub` is refused. An issuer that publishes no UserInfo endpoint still signs in on the ID token alone.
- OIDC session bridging preserves the original authentication time. Sessions predating `authTime` must authenticate again before creating an issuer session.

Members, passwords, tokens and Casbin authorization for NestJS — plus a pluggable authentication gateway and an optional OpenID Connect provider endpoint.

## What you can build with it

| Capability                                    | Entry point      | Status              |
| --------------------------------------------- | ---------------- | ------------------- |
| Members, password policy, JWT session, Casbin | package root     | always on           |
| Account/password login                        | package root     | always on           |
| Google / Facebook / custom OAuth2 login       | package root     | configure to enable |
| Login against any OIDC issuer (relying party) | package root     | configure to enable |
| Login against an LDAP / Active Directory      | `/ldap`          | opt-in subpath      |
| **Be** an OIDC provider for other services    | `/oidc-provider` | opt-in subpath      |
| GraphQL DTOs                                  | `/graphql`       | opt-in subpath      |

Authentication sources and the issuer endpoint are independent: any source can back the issuer. Jump to [Deployment Topologies](#deployment-topologies) for complete, copy-pasteable setups of each combination.

```
        authentication sources                    this application
  ┌─────────────────────────────┐           ┌──────────────────────────┐
  │ account + password (built-in)│──┐        │  AuthenticationGateway   │
  │ Google / Facebook / OAuth2   │──┤        │           │              │
  │ any OIDC issuer              │──┼───────▶│    member + Casbin       │
  │ LDAP / Active Directory      │──┤        │           │              │
  │ your own provider            │──┘        │  ┌────────┴───────────┐  │
  └─────────────────────────────┘           │  │ own API (guarded)  │  │
                                             │  │ OIDC endpoint      │──┼──▶ other services
                                             │  └────────────────────┘  │
                                             └──────────────────────────┘
```

### How this document is arranged

It is long because the package covers a lot; you are not meant to read it start to finish.

| If you want to                | Read                                                                                                                                                            |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Get something running         | [Installation](#installation), [Defining Your Member Entity](#defining-your-member-entity), then the topology that matches you                                  |
| Understand permissions        | [RBAC with Domains](#rbac-with-domains-configuration) and [Request-Aware Authorization](#request-aware-authorization-casbindomainresolver-and-decision-tracing) |
| Tell 401 from 403             | [How the Guard Reports a Denial](#how-the-guard-reports-a-denial)                                                                                               |
| Seed the first administrator  | [Default Admin Bootstrap](#default-admin-bootstrap)                                                                                                             |
| Serve GraphQL                 | [GraphQL Support](#graphql-support)                                                                                                                             |
| Put the session in a cookie   | [Sessions and Cookies](#sessions-and-cookies)                                                                                                                   |
| Make logout end the session   | [Login Sessions and Refresh Token Rotation](#login-sessions-and-refresh-token-rotation)                                                                         |
| Look up an option             | [Configuration Reference](#configuration-reference)                                                                                                             |
| Add a login source            | [Authentication Gateway](#authentication-gateway), [LDAP](#authenticating-against-an-ldap-directory), [OIDC issuer](#authenticating-against-an-oidc-issuer)     |
| Sign in with Microsoft Entra  | [Microsoft Entra ID](#authenticating-against-microsoft-entra-id)                                                                                                |
| Stop writing callback routes  | [Mounted Login Routes](#mounted-login-routes-for-redirect-providers)                                                                                            |
| Log in from a native app      | [Native apps: why a cookie cannot reach them](#native-apps-why-a-cookie-cannot-reach-them)                                                                      |
| Reconcile against a directory | [Reading a directory through the gateway](#reading-a-directory-through-the-gateway)                                                                             |
| Become an issuer yourself     | [Acting as an OpenID Connect Provider](#acting-as-an-openid-connect-provider)                                                                                   |
| Upgrade an existing install   | [CHANGELOG.md](./CHANGELOG.md) — each release carries its own migration notes; see also [from 0.19](#upgrading-from-019), [from 0.14](#upgrading-from-014)      |
| Find what something is called | [Type Aliases and Injection Tokens](#type-aliases-and-injection-tokens)                                                                                         |

## Installation

```bash
npm install @rytass/member-base-nestjs-module
```

Required peer dependencies:

```bash
npm install @nestjs/common @nestjs/core @nestjs/typeorm typeorm argon2 jsonwebtoken
```

Optional peer dependencies — install only the ones you use:

| Package                      | Needed when                                                        |
| ---------------------------- | ------------------------------------------------------------------ |
| `typeorm-adapter`            | You set `casbinAdapterOptions` (database-backed Casbin policy)     |
| `@nestjs/graphql`, `graphql` | You import from `@rytass/member-base-nestjs-module/graphql`        |
| `ldapts`                     | You import from `@rytass/member-base-nestjs-module/ldap`           |
| `oidc-provider`              | You import from `@rytass/member-base-nestjs-module/oidc-provider`  |
| `@simplewebauthn/server`     | You configure `passkey` in `@rytass/member-base-nestjs-module/mfa` |

Nothing is pulled in by importing the package root: an entry point you never import is never resolved, so its dependency is never required and its tables are never created. See [Subpath isolation](#subpath-isolation).

### `typeorm-adapter` is an optional peer dependency

Install it yourself when you set `casbinAdapterOptions`, and not otherwise:

```bash
npm install typeorm-adapter
```

It is not bundled because `typeorm-adapter` declares `typeorm` as its own `dependency`
(`^0.3.17`) rather than a peer dependency. Bundled, any consumer whose `typeorm` version
fell outside that range got a **second copy of TypeORM** under
`node_modules/typeorm-adapter/node_modules/`. `getMetadataArgsStorage()` is a
module-level singleton, so the two copies split the entity metadata registry and produced
errors such as `Entity metadata for X was not found`, with nothing pointing back to this
package. The same nesting pulled in `reflect-metadata@^0.1.13` alongside the `^0.2.x` that
NestJS 11 and TypeORM require, splitting the `Reflect` polyfill too. Keeping it optional
means your `typeorm` version is the only one installed.

Setting `casbinAdapterOptions` without installing it throws at startup with an explicit
message rather than booting into a broken authorization state.

### Upgrading from 0.19

This applies to every version up to 0.19. These columns changed from `timestamp` (without time zone) to `timestamptz` on PostgreSQL. Every other date column of the package already was `timestamptz`.

| Table                                                                 | Columns                               | Created by                      |
| --------------------------------------------------------------------- | ------------------------------------- | ------------------------------- |
| `members`                                                             | `createdAt`, `updatedAt`, `deletedAt` | package root, always            |
| `member_login_logs`, `member_password_histories`, `member_sessions`   | `createdAt`                           | package root, always            |
| `member_totp_credentials`, `member_passkeys`, `member_recovery_codes` | `createdAt`                           | importing `/mfa` only           |
| `oidc_clients`                                                        | `createdAt`, `updatedAt`, `deletedAt` | importing `/oidc-provider` only |

The old columns stored wall-clock time in whatever time zone the writing session used, and the driver read it back in the time zone of the Node.js process. Where the two differ, the dates came back shifted by the difference, and so did `loginFailedAutoUnlockSeconds`, which counts from `member_login_logs.createdAt`.

TypeORM applies a column type change as `DROP COLUMN` followed by `ADD COLUMN`. With `synchronize: true` (or a migration produced by `migration:generate`) every existing `createdAt` and `updatedAt` would become the time of the upgrade, and every `deletedAt` would become `NULL`: **archived members could sign in again, and retired OIDC clients would work again.** Dropping `members.deletedAt` also drops the unique index on `account`, which depends on it. Convert the columns yourself first:

1. Turn `synchronize` off for the deployment that runs the upgrade.
2. Run, with your schema and the time zone your sessions used when they wrote the existing rows, the statements for the tables you have. A table of your own set through `sessionEntity` needs the `member_sessions` statement too.

   ```sql
   BEGIN;

   ALTER TABLE <schema>.members
     ALTER COLUMN "createdAt" TYPE timestamptz USING "createdAt" AT TIME ZONE '<session time zone of past writes>',
     ALTER COLUMN "updatedAt" TYPE timestamptz USING "updatedAt" AT TIME ZONE '<session time zone of past writes>',
     ALTER COLUMN "deletedAt" TYPE timestamptz USING "deletedAt" AT TIME ZONE '<session time zone of past writes>';

   ALTER TABLE <schema>.member_login_logs
     ALTER COLUMN "createdAt" TYPE timestamptz USING "createdAt" AT TIME ZONE '<session time zone of past writes>';

   ALTER TABLE <schema>.member_password_histories
     ALTER COLUMN "createdAt" TYPE timestamptz USING "createdAt" AT TIME ZONE '<session time zone of past writes>';

   ALTER TABLE <schema>.member_sessions
     ALTER COLUMN "createdAt" TYPE timestamptz USING "createdAt" AT TIME ZONE '<session time zone of past writes>';

   -- Only with /mfa:
   ALTER TABLE <schema>.member_totp_credentials
     ALTER COLUMN "createdAt" TYPE timestamptz USING "createdAt" AT TIME ZONE '<session time zone of past writes>';

   ALTER TABLE <schema>.member_passkeys
     ALTER COLUMN "createdAt" TYPE timestamptz USING "createdAt" AT TIME ZONE '<session time zone of past writes>';

   ALTER TABLE <schema>.member_recovery_codes
     ALTER COLUMN "createdAt" TYPE timestamptz USING "createdAt" AT TIME ZONE '<session time zone of past writes>';

   -- Only with /oidc-provider:
   ALTER TABLE <schema>.oidc_clients
     ALTER COLUMN "createdAt" TYPE timestamptz USING "createdAt" AT TIME ZONE '<session time zone of past writes>',
     ALTER COLUMN "updatedAt" TYPE timestamptz USING "updatedAt" AT TIME ZONE '<session time zone of past writes>',
     ALTER COLUMN "deletedAt" TYPE timestamptz USING "deletedAt" AT TIME ZONE '<session time zone of past writes>';

   COMMIT;
   ```

   There is no universal value for the time zone: it is whatever `TimeZone` your application's connections had (for example `Asia/Taipei`, or `UTC` if the server default was never changed). Rows written from sessions in different zones cannot be told apart. If your own code set one of these columns from a JavaScript `Date`, that value was stored in the time zone of the Node.js process instead.

   Run it once: on a column that is already `timestamptz`, `AT TIME ZONE` converts the other way and can shift the values. Each statement locks its table and rewrites it; `member_login_logs` is usually the largest.

   In the same migration, `passwordChangedAt` needs its default repaired. Up to 0.19 it was the moment the table was created, the same for every row inserted without a value. Values already stored are not changed; rows your own SQL inserted without one carry that moment and count their password age from it.

   ```sql
   ALTER TABLE <schema>.members ALTER COLUMN "passwordChangedAt" SET DEFAULT now();
   ```

3. Deploy the new version. TypeORM now sees no difference for these columns, so you can turn `synchronize` back on if you use it.

These changed as well:

- `register()` and `registerWithoutPassword()` throw when the member could not be stored. They used to return an object without an `id` for anything but a taken account.
- Refusing an account that does not exist, or is locked, now takes as long as checking a password. See **Telling accounts apart by time** under [Hashing, Casbin naming and the login log](#hashing-casbin-naming-and-the-login-log).
- casbin 5.27 is the oldest supported version. It was any 5.x.
- `MultiFactorService` no longer takes the two expirations in its constructor, for whoever builds one by hand.

## Defining Your Member Entity

```typescript
// app.module.ts
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MemberBaseModule } from '@rytass/member-base-nestjs-module';
import { MemberEntity } from './models/member.entity.ts';

@Module({
  imports: [
    TypeOrmModule.forRoot({
      // ... typeorm configuration
    }),
    MemberBaseModule.forRoot({
      memberEntity: MemberEntity, // register custom child entity
    }),
  ],
})
export class AppModule {}

// models/member.entity.ts
import { BaseMemberEntity } from '@rytass/member-base-nestjs-module';
import { ChildEntity, Column, OneToMany, Relation } from 'typeorm';
import { MemberOrderEntity } from './member-order.entity.ts';

@ChildEntity()
export class MemberEntity extends BaseMemberEntity {
  @Column({ type: 'boolean', default: 0 })
  isVerified: boolean;

  @OneToMany(() => MemberOrderEntity, order => order.member)
  orders: Relation<MemberOrderEntity[]>;
}

// models/member-order.entity.ts
import { Entity, PrimaryGeneratedColumn, Column, ManyToOne, Relation, JoinColumn } from 'typeorm';
import { MemberEntity } from './member.entity.ts';

@Entity('member_orders')
export class MemberOrderEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  memberId: string;

  @ManyToOne(() => MemberEntity, member => member.orders)
  @JoinColumn({ name: 'memberId', referencedColumnName: 'id' })
  member: Relation<MemberEntity>;
}

// services/member.service.ts
import { DataSource, Repository } from 'typeorm';
import { Injectable, BadRequestException, Inject } from '@nestjs/common';
import { MemberLoginLogRepo, MemberLoginLogEntity } from '@rytass/member-base-nestjs-module';
import { MemberEntity } from '../models/member.entity.ts';

@Injectable()
export class MemberService {
  constructor(
    private readonly dataSource: DataSource,
    @Inject(MemberLoginLogRepo)
    private readonly memberLoginLogRepo: Repository<MemberLoginLogEntity>,
  ) {}

  async getMemberAuditLogs(id: string): Promise<MemberLoginLogEntity[]> {
    const qb = this.memberLoginLogRepo.createQueryBuilder('logs');

    qb.andWhere('logs.memberId = :id', { id });

    const logs = await qb.getMany();

    return logs;
  }

  async getMemberWithOrders(id: string): Promise<MemberEntity> {
    const qb = this.dataSource.getRepository(MemberEntity).createQueryBuilder('members');

    qb.leftJoinAndSelect('members.orders', 'orders');
    qb.andWhere('members.id = :id', { id });

    const member = await qb.getOne();

    if (!member) {
      throw new BadRequestException('Member not found');
    }

    return member;
  }
}
```

## RBAC with Domains Configuration

```typescript
// app.module.ts
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MemberBaseModule } from '@rytass/member-base-nestjs-module';

@Module({
  imports: [
    TypeOrmModule.forRoot({
      // ... typeorm configuration
    }),
    MemberBaseModule.forRoot({
      casbinAdapterOptions: {
        type: 'postgres',
        host: 'localhost',
        username: 'rytass',
        password: 'rytass',
        database: 'rytass',
        schema: 'members',
      },
    }),
  ],
})
export class AppModule {}

// controllers/article.controller.ts
import { Controller, Get, Post } from '@nestjs/common';
import { IsPublic, AllowActions } from '@rytass/member-base-nestjs-module';

@Controller('/articles')
export class ArticleController {
  @Get('/')
  @IsPublic()
  list() {
    // allow everyone
  }

  @Post('/')
  @AllowActions([
    ['article', 'create'], // [Subject, Action] — the domain is not declared here
  ])
  create() {
    // Only allowed members
  }
}

// services/member.service.ts
import { Injectable } from '@nestjs/common';
import { MemberBaseService, CASBIN_ENFORCER } from '@rytass/member-base-nestjs-module';
import type { Enforcer } from 'casbin';

@Injectable()
export class MemberService {
  constructor(
    private readonly memberBaseService: MemberBaseService,
    @Inject(CASBIN_ENFORCER)
    private readonly enforcer: Enforcer,
  ) {}

  // Create member and assign permissions
  async onApplicationBootstrap() {
    // Set role domain actions
    await this.enforcer.addPolicy('article-admin', 'articles', 'article', 'create');
    await this.enforcer.addPolicy('article-admin', 'articles', 'article', 'update');
    await this.enforcer.addPolicy('article-admin', 'articles', 'article', 'list');
    await this.enforcer.addPolicy('article-admin', 'articles', 'article', 'delete');

    const member = await this.memberBaseService.register('creator', 'complex-password');

    await this.enforcer.addGroupingPolicy(member.id, 'article-admin', 'articles');
  }
}
```

You can use MemberBaseService.login to get accessToken and put it in header (Authorization) with Bearer prefix to authorize the request.

### How a declared action becomes an enforcement

The model is `r = sub, dom, obj, act`, and the guard calls `enforcer.enforce(memberId, domain, subject, action)`. Only `subject` and `action` come from the decorator; **`domain` is never declared on the route**:

| Part  | Where it comes from                                                      |
| ----- | ------------------------------------------------------------------------ |
| `sub` | The member id in the access token                                        |
| `dom` | `payload.domain` from the token, falling back to `DEFAULT_CASBIN_DOMAIN` |
| `obj` | The first element of each `AllowActions` pair                            |
| `act` | The second element                                                       |

So the policy `addPolicy('article-admin', 'articles', 'article', 'create')` above is matched by `@AllowActions([['article', 'create']])` when the caller's token carries `domain: 'articles'` — which `login(account, password, { domain: 'articles' })` puts there.

Listing several pairs is an **OR**: the call is allowed if any one of them passes. To decide the domain per request instead of taking it from the token — when the target depends on GraphQL arguments, say — supply a [`casbinDomainResolver`](#request-aware-authorization-casbindomainresolver-and-decision-tracing). To use your own decorator in place of `AllowActions`, set `casbinPermissionDecorator`.

With `enableGlobalGuard` on (the default) and no `casbinAdapterOptions`, there is no enforcer at all: `CASBIN_ENFORCER` resolves to `null`, and the guard then **denies** every route carrying `@AllowActions()` with a `CasbinEnforcerUnavailableError` (403). A route marked only `@Authenticated()` still passes on a valid token, and `@IsPublic()` still bypasses the guard entirely. That is the failure direction you want, but it does mean a policy-guarded route is unreachable until the adapter is configured.

Turning `enableGlobalGuard` off inverts this: the guard returns before any of those checks, so `@AllowActions()` routes are all **allowed** rather than all denied. Decorate deliberately if you take that route.

### Keeping two applications' policies apart (casbinRuleEntity)

Policies live in one table, `casbin_rule`. Two applications pointed at the same database therefore share it — and since the usual startup routine is "load the authoritative rules, clear the table, write them back", each one's boot briefly empties the table the other is enforcing against. Convergence at the end is not the same as isolation during.

`casbinRuleEntity` gives each application its own table. Subclass typeorm-adapter's `CasbinRule` and name the table:

```typescript
// casbin-rule.entity.ts
import { Entity } from 'typeorm';
import { CasbinRule } from 'typeorm-adapter';

@Entity('backend_casbin_rule')
export class BackendCasbinRule extends CasbinRule {}

// app.module.ts
MemberBaseModule.forRoot({
  casbinAdapterOptions: { type: 'postgres' /* ... */ },
  casbinRuleEntity: BackendCasbinRule,
});
```

Left unset, the adapter is constructed exactly as before and keeps using `casbin_rule`, so this changes nothing for an existing deployment. Setting it on an application that already has policies starts that application from an empty table — it does not migrate the rows.

Three caveats worth stating plainly.

**Splitting the table separates the _cache_, not the permissions.** If both applications rebuild their policies from the same upstream tables, both still end up with identical contents, and a permission missing from those upstream tables stays missing in both.

**The entity is more than a table name.** typeorm-adapter constructs every policy row from it, resolves the repository through it, and — on the branch where it opens the connection itself, where `synchronize` defaults to on — creates the table from it. So it has to keep the `ptype` and `v0`–`v5` columns the adapter reads and writes, which is exactly what subclassing `CasbinRule` guarantees. Columns of your own on top are supported; `@CreateDateColumn()` and `@UpdateDateColumn()` are the usual pair.

**An existing connection needs the entity registered on it.** `casbinAdapterOptions` also accepts `{ connection: dataSource }`, and typeorm-adapter assembles an `entities` list only on the other branch, the one where it opens the connection itself. Handed a `DataSource` it takes that one's entity list as it finds it, while still resolving the repository through your class — so declare the entity on that `DataSource` yourself, and let its `synchronize` or a migration create the table. Miss it and boot fails inside `loadPolicy()` with TypeORM's `EntityMetadataNotFoundError`, which names the entity but not the option that introduced it.

### Running more than one process

Rules are read into memory at startup. A change made through this process's enforcer applies here at once, but another process keeps the rules it has: a role taken away stays in force there until it reloads. With more than one replica, or a worker next to the API, turn one of these on:

| Option                      | Type      | Default | What it does                                                                                         |
| --------------------------- | --------- | ------- | ---------------------------------------------------------------------------------------------------- |
| `casbinPolicyReloadSeconds` | `number`  | —       | Reload every so many seconds. Nothing else to run; a change takes up to that long to arrive          |
| `casbinWatcher`             | `Watcher` | —       | Any casbin watcher (Redis, PostgreSQL `LISTEN`/`NOTIFY`...). Reload when another process reports one |

Messages can be lost while a watcher reconnects, so with one keep a slow interval too. The application connects the watcher and closes it. Do not also call `enforcer.setWatcher()`: the last one set wins.

To reload at a moment of your own, call `enforcer.loadPolicy()` on the injected `CASBIN_ENFORCER`. Checks made meanwhile are answered from the rules in force, and if the read fails those stay. That holds for casbin's own role manager; one you set through `setRoleManager()` is emptied and rebuilt in place, so checks that depend on a role can be denied for that moment.

Rules loaded with `loadFilteredPolicy()` are not reloaded automatically, as that would load all of them; a `loadPolicy()` of your own ends that. With `enableAutoBuildRoleLinks(false)` a reload brings in the rules but not the role links: a granted or revoked role takes effect once you call `buildRoleLinks()`. Avoid `enforcer.savePolicy()` while other processes reload: typeorm-adapter empties the table before it writes it back, and a reload in between finds no rules.

## Request-Aware Authorization (casbinDomainResolver and Decision Tracing)

By default, the built-in permission checker enforces against `payload.domain ?? DEFAULT_CASBIN_DOMAIN`. For per-resource multi-domain models (e.g. the target domain depends on GraphQL arguments), provide a `casbinDomainResolver`. The resolver receives the original Nest `ExecutionContext` (and the underlying request), returns one or more candidate domains, and the default checker allows the call if ANY returned domain passes ANY declared action (the same OR semantics as `AllowActions`). Returning an empty array denies immediately.

The checker result is normalized into a `CasbinAuthorizationDecision` and attached to `request.casbinDecision`, so downstream interceptors / services can audit which domain actually granted access.

```typescript
// app.module.ts
import { Module } from '@nestjs/common';
import { GqlExecutionContext } from '@nestjs/graphql';
import { MemberBaseModule } from '@rytass/member-base-nestjs-module';
import type { CasbinDomainResolverParams } from '@rytass/member-base-nestjs-module';

@Module({
  imports: [
    MemberBaseModule.forRoot({
      casbinAdapterOptions: {/* ... */},
      // Resolve target domains from the request instead of the token payload.
      casbinDomainResolver: ({ context, payload }: CasbinDomainResolverParams): string[] => {
        if (!context) return [];

        // GraphQL: read resource ids from resolver args, e.g. query documents(projectId: ID!)
        const args = GqlExecutionContext.create(context).getArgs<{ projectId?: string; organizationId?: string }>();

        // Multi-layer domain fallback: project first, then its organization, then the tenant.
        return [
          ...(args.projectId ? [`project:${args.projectId}`] : []),
          ...(args.organizationId ? [`organization:${args.organizationId}`] : []),
          ...(typeof payload.tenantId === 'string' ? [`tenant:${payload.tenantId}`] : []),
        ];
      },
    }),
  ],
})
export class AppModule {}
```

Reading the decision for auditing (e.g. logging when access was granted through organization inheritance):

```typescript
// interceptors/authorization-audit.interceptor.ts
import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { GqlExecutionContext } from '@nestjs/graphql';
import type { CasbinAuthorizationDecision } from '@rytass/member-base-nestjs-module';
import { Observable } from 'rxjs';

@Injectable()
export class AuthorizationAuditInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = GqlExecutionContext.create(context).getContext<{
      req: { casbinDecision?: CasbinAuthorizationDecision };
    }>().req;

    const decision = request.casbinDecision;

    if (decision?.allowed && decision.matchedDomain?.startsWith('organization:')) {
      // Access was granted via an inherited organization-level policy; keep an audit trail.
      console.log('organization inheritance access', decision.matchedDomain, decision.matchedAction);
    }

    return next.handle();
  }
}
```

Notes:

- `casbinDomainResolver` only affects the DEFAULT checker. When a custom `casbinPermissionChecker` is provided, the resolver is ignored — the custom checker receives `context` / `request` in its params (`CasbinPermissionCheckerParams`) and decides on its own.
- Custom checkers may keep returning `Promise<boolean>` (legacy signature, fully backward compatible) or return a rich `CasbinAuthorizationDecision` (`{ allowed, matchedDomain?, matchedAction?, meta? }`) for tracing.
- Without `casbinDomainResolver`, the default checker behavior is unchanged (`payload.domain ?? DEFAULT_CASBIN_DOMAIN`).

## How the Guard Reports a Denial

`CasbinGuard` can refuse a call for five unrelated reasons, and it throws a different exception for each. Every class is exported from the package root, so an application distinguishes them with `instanceof` rather than by reading a message:

| Cause                                                        | Exception                             | Status | Message                              | `code` |
| ------------------------------------------------------------ | ------------------------------------- | ------ | ------------------------------------ | ------ |
| No token presented                                           | `MissingAccessTokenError`             | 401    | `Access token is missing`            | 120    |
| Token did not verify (bad signature, expired, malformed)     | `InvalidAccessTokenError`             | 401    | `Access token is invalid or expired` | 121    |
| Authenticated, policy said no                                | `PermissionDeniedError`               | 403    | `Permission denied`                  | 122    |
| Handler carries no permission decorator                      | `RouteMissingPermissionMetadataError` | 403    | `Route has no permission metadata`   | 123    |
| `@AllowActions()` route with `CASBIN_ENFORCER` set to `null` | `CasbinEnforcerUnavailableError`      | 403    | `Casbin enforcer is not configured`  | 124    |

The two 401s are the only denials that mean the session is unusable. Everything else means the session is fine and this particular call is not allowed — a distinction worth honouring, because treating a 403 as an expired session logs out a user who was merely reading a page containing one field they lack permission for.

The last two rows are configuration mistakes rather than runtime denials. They stay 403 so the deny direction is unchanged and a route nobody declared does not page whoever watches the 5xx rate, but they are separate classes because they are fixed by editing code, not by granting a policy. The undecorated-handler case is additionally logged once per handler, naming it:

```
WARN [CasbinGuard] Route ArticleController.archive carries none of @AllowActions(), @Authenticated() or @IsPublic(), so it is denied to everyone including a super admin. Decorate it or remove it.
```

A checker returning a `CasbinAuthorizationDecision` may set `reason`, which becomes the message of the 403 — so keep it fit for the caller to read, and put anything internal in `meta`. The whole decision is attached to the thrown `PermissionDeniedError` as `.decision` and to the request as `request.casbinDecision`, neither of which is serialized into the response:

```typescript
// filters/authorization.filter.ts
import { ArgumentsHost, Catch, ExceptionFilter } from '@nestjs/common';
import { PermissionDeniedError } from '@rytass/member-base-nestjs-module';

@Catch(PermissionDeniedError)
export class AuthorizationFilter implements ExceptionFilter {
  catch(exception: PermissionDeniedError, host: ArgumentsHost): void {
    // exception.decision?.matchedDomain / .matchedAction / .meta
    console.warn('denied', exception.decision);

    // ... respond as usual
  }
}
```

### Over GraphQL

This package cannot set a GraphQL error code itself — that would make `graphql` a hard dependency rather than an optional peer. What it can do is give Apollo an exception carrying a status, which arrives as `extensions.originalError.statusCode`. Map it once in `formatError` and every resolver gets the right code:

```typescript
// app.module.ts
GraphQLModule.forRoot<ApolloDriverConfig>({
  driver: ApolloDriver,
  formatError: (error: GraphQLFormattedError): GraphQLFormattedError => {
    const status = (error.extensions?.originalError as { statusCode?: number } | undefined)?.statusCode;

    if (status === 401) return { ...error, extensions: { ...error.extensions, code: 'UNAUTHENTICATED' } };
    if (status === 403) return { ...error, extensions: { ...error.extensions, code: 'FORBIDDEN' } };

    return error;
  },
});
```

A GraphQL response then carries `FORBIDDEN` on the one field the caller lacks permission for while the rest returns data, which is what lets a page degrade gracefully instead of the client concluding the session ended:

```json
{
  "data": { "auditTrail": "...", "memberOptions": null },
  "errors": [{ "path": ["memberOptions"], "extensions": { "code": "FORBIDDEN" } }]
}
```

That the denied field be **nullable** is the condition for it, and it is your schema's decision, not this package's: a denial on a non-null field null-propagates to the root, so `data` comes back `null` and there is nothing left to degrade to.

## Default Admin Bootstrap

Instead of hand-writing the seeding code above, you can declare a default administrator directly in the module options. On application startup the module will create the account and grant it **super-admin (allow-all) permissions**.

```typescript
MemberBaseModule.forRoot({
  memberEntity: MyMemberEntity,
  casbinAdapterOptions: { type: 'postgres' /* ... */ }, // required to grant permissions
  defaultAdminAccount: 'root',
  defaultAdminPassword: process.env.DEFAULT_ADMIN_PASSWORD, // required to create the account
});
```

Behavior:

- **On first startup**, the `defaultAdminAccount` is created and bound to the well-known `SUPER_ADMIN_ROLE` grouping (in `DEFAULT_CASBIN_DOMAIN`). The built-in permission checker treats any member holding this role as allow-all — it passes every guarded action regardless of domain, without enumerating policies.
- **Idempotent**: if the account already exists at startup, the module does nothing (safe across restarts).
- **Password**: `defaultAdminPassword` is required to create the account. Without it nothing is created and an error is logged (the application still starts); set it and restart. No password is ever generated or logged. A password that fails the policy aborts startup with `PasswordDoesNotMeetPolicyError`. An existing account needs no password.
- **No Casbin configured**: if `casbinAdapterOptions` is not set (the enforcer is unavailable), the account is still created but the super-admin grant is skipped with a warning.
- **Custom checker caveat**: the allow-all short-circuit lives in the module's default permission checker. If you provide your own `casbinPermissionChecker`, honor `SUPER_ADMIN_ROLE` yourself if you want the same behavior.

`SUPER_ADMIN_ROLE` is exported, so you can grant super-admin to other members too:

```typescript
import { SUPER_ADMIN_ROLE, DEFAULT_CASBIN_DOMAIN, CASBIN_ENFORCER } from '@rytass/member-base-nestjs-module';

await enforcer.addGroupingPolicy(member.id, SUPER_ADMIN_ROLE, DEFAULT_CASBIN_DOMAIN);
```

## GraphQL Support

Guards work over GraphQL exactly as they do over HTTP — `@AllowActions()`, `@Authenticated()` and `@IsPublic()` all behave the same, and `CasbinGuard` reads the underlying request itself. The one thing to remember is `fieldResolverEnhancers`, without which field resolvers run unguarded:

```typescript
// app.module.ts
import { Module } from '@nestjs/common';
import { ApolloDriver, ApolloDriverConfig } from '@nestjs/apollo';
import { GraphQLModule } from '@nestjs/graphql';
import { GraphQLContextTokenResolver } from '@rytass/member-base-nestjs-module';

@Module({
  imports: [
    GraphQLModule.forRoot<ApolloDriverConfig>({
      driver: ApolloDriver,
      fieldResolverEnhancers: ['guards'], // Important!! Field resolvers are unguarded without it.
      debug: true,
      playground: true,
      autoTransformHttpErrors: true,
      // Optional: publishes the caller's token as context.token for your own resolvers.
      context: GraphQLContextTokenResolver,
    }),
  ],
})
export class AppModule {}
```

`GraphQLContextTokenResolver` is a **convenience for your own resolvers**, not part of authorization: it puts the raw token on `context.token`, header first and cookie second. Authorization does not go through it, so omitting it changes nothing about who may call what.

The pre-built export assumes the defaults. Build your own whenever the module is configured differently, so that `context.token` agrees with what the guard actually accepted:

```typescript
import { createGraphQLContextTokenResolver } from '@rytass/member-base-nestjs-module';

context: createGraphQLContextTokenResolver({
  cookieName: 'sid', // match accessTokenCookieName
  cookieMode: true, // match cookieMode
});
```

Both mirror the module's own options. `cookieMode: false` matters in particular: the guard ignores cookies entirely in that mode, and a resolver that kept reading them would hand your resolvers a token the guard had refused — one left over from before the mode was turned off, for instance.

### Reusing checks within one operation

With `fieldResolverEnhancers: ['guards']` the guard runs once per guarded field, so a list of 50 rows with six decorated fields verifies the token and runs the Casbin checks about 300 times for what is, almost always, the same question. Two options let one HTTP request or GraphQL operation answer it once. Both are off by default, and only the value `'operation'` turns either on:

```typescript
MemberBaseModule.forRoot({
  // Verify the access token on the first field and reuse the payload for the rest of the operation.
  accessTokenVerificationCacheScope: 'operation',
  // Reuse the default checker's decision for the same member, resolved domains and actions.
  casbinPermissionCacheScope: 'operation',
});
```

What counts as "one operation":

- **HTTP**: the request.
- **GraphQL**: the operation's context value, not `context.req`. A batched HTTP request carries several operations on one `req`, and they are decided separately — provided your server hands each operation its own context value. Apollo Server 4 and later shallow-copies the context per operation (`internalExecuteOperation` in `@apollo/server`); check yours if you batch through another driver.
- **Subscriptions**: never reused. Their context lives as long as the connection, so a cached answer would outlast a revoked role or an expired token.
- **A context value reused across operations** — a graphql-ws `context` that returns the same object for every query on a connection, say — makes those operations one scope, so later queries on it reuse earlier answers. Return a fresh object per operation if that matters to you.
- **At most a minute**: whatever the scope, nothing is reused more than 60 seconds after it was decided, which bounds the case above.

What changes when they are on:

- `accessTokenVerificationCacheScope`: a token that expires partway through an operation no longer fails the remaining fields one by one, and `@MemberId()` / `request.payload` keep the payload the operation started with — for up to a minute after the first verification; an operation still running past that verifies again. That is deliberate and it has a consequence: within that operation the token is still accepted after its `exp`, for up to the minute above. `request.payload` itself lives on `req`, which the operations of a batched request share: a sibling operation verifying after `exp` still clears it for the others.
- `casbinPermissionCacheScope`: a policy changed partway through an operation — a mutation editing the caller's own role, say — is not seen by the rest of that operation. `casbinDomainResolver` is still called on every field for anyone but a super admin (who is allowed before it is consulted, as without the cache), and its result is part of the key, so rows that resolve to different domains are decided separately. What is saved is the super-admin lookup and the `enforce` calls; a resolver that queries the database still runs once per field, so cache inside it if that is your cost. `@HasPermission()` shares the same cache.
- `casbinPermissionCacheScope` applies only to the default checker. Combining it with a custom `casbinPermissionChecker` fails at boot: a custom checker may decide on anything reachable from the context, and only it knows what a safe key would be.

## Sessions and Cookies

By default a caller presents its token in the `Authorization` header and the module writes no cookies at all. `cookieMode: true` adds the cookie as a second source.

**Reading** then happens on every request, header first: `Authorization: Bearer` wins, and the cookie is consulted only if there is no header. Only the **access token** cookie is ever read to authenticate a request. The refresh token cookie is written so that a refresh route of your own can pick it up and hand the value to `memberBaseService.refreshToken(token)`; the one place the module reads it back is `OidcSsoBridge.clearSession`, to [end the session](#ending-a-session) it belongs to. There is no refresh endpoint in this package, and no route it provides will accept a refresh token as a session.

**Writing** is narrower than reading. The module sets cookies only where it completes a login itself, and both cookies are written together so the caller does not need an immediate refresh round trip:

| Where                                | When                                             | Writes           |
| ------------------------------------ | ------------------------------------------------ | ---------------- |
| `GET /auth/callbacks/:channel`       | An OAuth2 provider is configured                 | access + refresh |
| [`OidcSsoBridge`](#session-bridging) | `/oidc-provider` is mounted and the bridge is on | access + refresh |

A login you drive yourself — `memberBaseService.login(...)` — returns a token pair and writes nothing. Set it with the exported `resolveCookieOptions` to get the same attributes the module would have used.

Names and attributes come from the [cookie options](#cookie-options); each `Max-Age` follows its own token's lifetime.

All of it is configured through the [cookie options](#cookie-options). Nothing is required — each has a working default:

```ts
// app.module.ts
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MemberBaseModule } from '@rytass/member-base-nestjs-module';

@Module({
  imports: [
    TypeOrmModule.forRoot({/* ... */}),
    MemberBaseModule.forRoot({
      cookieMode: true,

      // All optional. Shown with the values they already default to, except
      // the names, which are changed here to avoid colliding with another
      // service on the same host.
      accessTokenCookieName: 'sid',
      refreshTokenCookieName: 'sid_r',
      cookiePath: '/',
      cookieSameSite: 'lax',
      // cookieSecure — omitted: https gets Secure, localhost does not
      // cookieDomain — omitted: host-only, so only this host can read it
    }),
  ],
})
export class AppModule {}
```

### OAuth2 `state` on the built-in routes

`GET /auth/login/:channel` sets a 10 minute `member_oauth_state` cookie (`HttpOnly`, `SameSite=Lax`, `Path=/`; `Secure` and `Domain` as for the token cookies) and appends its nonce to `state` (`<getState value>.<nonce>`, or the nonce alone). `GET /auth/callbacks/:channel` rejects a callback that does not match it with `RedirectAuthTransactionError` (400), and hands your application the original `getState` value.

- The flow must start at `/auth/login/:channel`, as a browser navigation. An authorization URL built by your own code (including `OAuthService.get*LoginUrl()`) cannot complete on the built-in callback.
- `redirectUri` must reach the same host as the login route, or both hosts must be covered by `cookieDomain`.
- Only the most recently started login in a browser can complete.

An OAuth callback on `https://app.example.com` then answers with:

```
Set-Cookie: sid=...;   Max-Age=900;     Path=/; Expires=<GMT date>; HttpOnly; Secure; SameSite=Lax
Set-Cookie: sid_r=...; Max-Age=7776000; Path=/; Expires=<GMT date>; HttpOnly; Secure; SameSite=Lax
```

Both cookies are written, each with its own token's lifetime as `Max-Age`. On `http://localhost:3000` they are identical but without `Secure`, so local development works without a separate configuration. (`Expires` is Express mirroring `Max-Age`; it is not separately configurable.)

### What each default adapts to

| Attribute  | Adapts how                                                                                                                                         |
| ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Secure`   | Set when the request is https, and for every host except `localhost`, `127.0.0.1` and `::1`, where a Secure cookie is never stored over plain http |
| `Domain`   | Not emitted, so the browser scopes the cookie to exactly the host that served the response                                                         |
| `Path`     | `/`, so one cookie serves every route                                                                                                              |
| `Max-Age`  | From `accessTokenExpiration` / `refreshTokenExpiration`                                                                                            |
| `HttpOnly` | Always on, not configurable                                                                                                                        |

Behind a reverse proxy, enable `app.set('trust proxy', 1)`. `X-Forwarded-Proto` then settles the `Secure` flag directly, which matters because a proxy that does not forward the original `Host` — nginx's default when `proxy_set_header Host` is omitted — otherwise makes an https deployment look like plain localhost. `cookieSecure: true` forces the flag if neither signal is available.

The OIDC provider module is not subject to any of this: `OidcSsoBridge` takes `Secure` from the `issuer` it was configured with, since that describes the public URL and no proxy can rewrite it. `cookieSecure` still overrides it.

### Sharing a session across subdomains

The default is host-only: a cookie set by `idp.example.com` is not sent to `app.example.com`. To share one session across siblings, name the parent explicitly:

```ts
MemberBaseModule.forRoot({ cookieMode: true, cookieDomain: '.example.com' });
```

This is opt-in on purpose. Every subdomain under that name can then read the session, including any hosted by someone else, so it should be a deliberate decision rather than a default.

### Do not override the DI tokens

Earlier versions of this document suggested overriding `ACCESS_TOKEN_COOKIE_NAME` / `REFRESH_TOKEN_COOKIE_NAME` from the application's `providers` array. **That does not work**, because Nest resolves providers per module:

- `CasbinGuard` and `OAuthCallbacksController` are declared by `MemberBaseModule` itself, so they resolve its own binding directly.
- `OidcSsoBridge` is declared in the OIDC provider module and reaches the same binding through `MemberBaseModule`'s `@Global()` export — falling back to the default names if it is absent, since it injects them `@Optional()`.

An application-level provider reaches only the application's own components. The module keeps writing the default names, with no error or warning to indicate it. Use the options above.

## Login Sessions and Refresh Token Rotation

Every login opens a row in `member_sessions`, and every refresh token is bound to one. That row is what a logout ends. Without it a logout can only make one browser forget its token: the token itself stays a validly signed JWT for the rest of its 90 days, a copy of it keeps refreshing, and a refresh response that arrives after the logout signs the user straight back in.

This is always on. There is no switch, and nothing to configure for it to work — the table has to exist, and that is all.

```ts
const { accessToken, refreshToken } = await memberBaseService.login(account, password, { ip, userAgent });

// Your refresh route
const pair = await memberBaseService.refreshToken(refreshTokenFromCookieOrBody);

// Your logout route — before you clear the cookies
await memberBaseService.revokeSessionByRefreshToken(refreshTokenFromCookieOrBody);
```

### What the tokens carry

| Claim | Access token | Refresh token | Meaning                                                             |
| ----- | ------------ | ------------- | ------------------------------------------------------------------- |
| `sid` | yes          | yes           | The session — `member_sessions.id`                                  |
| `jti` | no           | yes           | This token's place in the session's rotation — its `currentTokenId` |

The `sid` on the access token is there for the application: it is how a "change my password but keep me signed in here" request knows which session "here" is, and how a session list marks the current one. **The guard does not look it up.** An access token is verified by signature and expiry alone, exactly as before.

### Rotation, and what happens to a token used twice

A refresh token works once. `refreshToken()` hands back a pair whose refresh token has a new `jti`, and the one presented stops being the session's current token in the same statement.

Presenting a refresh token that has already been rotated away means one of two things — it was copied, or one client kept a stale one — and the server cannot tell which. So the session is revoked (`reuse_detected`) and both holders have to sign in again. That is the cost of noticing a stolen token at all.

One exception keeps this from firing on ordinary use. Two tabs, or two requests sent together, present the same refresh token a few milliseconds apart. For `rotationGraceSeconds` (default 10) after a rotation, the token just rotated away is still accepted: it does not rotate again, it is handed a pair for the token the first request already rotated to. "The same pair" here means the same `sid` and the same current `jti` — the two responses are not byte-identical, since each is signed at its own instant.

The rotation is one conditional `UPDATE … WHERE "currentTokenId" = <the token presented> AND "revokedAt" IS NULL`. Two concurrent refreshes both reach it; the database lets exactly one match. The other re-reads the row and is treated as what it has become, a request for the previous token inside the grace window. No row lock is held and no transaction is opened.

Every read of `member_sessions` goes to the primary, even when TypeORM is configured with read replicas (whose default for a `SELECT` is a replica). Each decision compares a read against a write made a moment ago, and a replica a second behind would turn an ordinary refresh into a detected reuse. If the loser of a race re-reads and still finds its own token current — the two answers disagree — nothing is decided: it fails with `SessionRotationConflictError` (below) and the client retries.

### Ending a session

| Method                                                              | Use                                                                                                                               |
| ------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `revokeSessionByRefreshToken(token, reason = 'logout')`             | Logout, from the refresh token the client sent. `false` when there was nothing to end                                             |
| `revokeMemberSession(memberId, sessionId, reason = 'logout')`       | "Sign out that device" for a signed-in member. `false` if the session is not theirs                                               |
| `revokeAllSessions(memberId, { reason, exceptSessionId? })`         | "Sign out everywhere", optionally sparing the current device                                                                      |
| `revokeSession(sessionId, reason)`                                  | End any session by id. **Administrative only** — it does not check whose session it is                                            |
| `getSessionFromRefreshToken(token)`                                 | The session row behind a refresh token, or `null`                                                                                 |
| `isSessionActive(memberId, sessionId)`                              | Whether a session is that member's, still open, and issued under the member's current password — for the `sid` of an access token |
| `reissueSessionTokens(memberId, sessionId, { domain?, authTime? })` | A fresh pair for a session that was kept through a password change (below)                                                        |
| `memberSessionService.purgeExpiredSessions({ before? })`            | Delete expired and revoked rows                                                                                                   |

All but the last are on `MemberBaseService`; `MemberSessionService` is exported for the rest.

Only the session named is ended. A member signed in on a phone and a laptop who logs out on the phone stays signed in on the laptop.

`getSessionFromRefreshToken` and `revokeSessionByRefreshToken` check the token's signature but not its expiry, so a browser that sat closed past the token's lifetime can still end its session. Do not read a non-null answer as "this token can still refresh". Neither throws for a token that is not ours, expired or names no session; both do throw if the database fails, because the session may then still be open.

Use `revokeMemberSession`, not `revokeSession`, for anything a member can trigger. A session id that arrives in a request body is just a value someone sent; `revokeMemberSession` only ends it if it belongs to the member your guard authenticated, so it cannot be used to sign someone else out.

Every id these methods take is checked to be a UUID before it reaches the database. Anything else is treated as a session that does not exist — `false`, `0`, `null` or `SessionNotFoundError` — rather than surfacing as a database type error.

`isSessionActive` also checks the session against the member's password. Each session records the `passwordChangedAt` its tokens were issued under — the value a refresh token embeds — and `isSessionActive` requires it to equal the member's current one, by equality rather than by comparing times, so no clock difference between the application and the database matters. A session from before a password change therefore counts as ended even if revoking it failed. The one exception is the session that change was told to keep: `changePassword(..., { keepSessionId })` marks it as belonging to the new password, so it stays active without a gap. `MemberSessionService.findOpenSession` is the lower-level read that checks the row alone; use `isSessionActive` for anything a token is trusted on.

A password change ends every session of the member:

| Call                                                | Sessions revoked        | `revokedReason`    |
| --------------------------------------------------- | ----------------------- | ------------------ |
| `changePassword(id, old, new)`                      | all                     | `password_changed` |
| `changePassword(id, old, new, { keepSessionId })`   | all but `keepSessionId` | `password_changed` |
| `changePasswordWithToken(resetToken, new)`          | all                     | `password_changed` |
| `memberBaseAdminService.resetMemberPassword(id, …)` | all                     | `admin`            |
| `memberBaseAdminService.archiveMember(id)`          | all                     | `admin`            |

If ending the sessions fails once the new password has been written, the change still succeeds and the failure is logged: reporting it as a failed change would have the member retry with a password that is no longer theirs. Nothing is left usable by it — every refresh token issued before the change embeds the old `passwordChangedAt` and is refused on that alone. `archiveMember` does it the other way round: it ends the sessions first, and if that fails the member is not archived. It ends them again once the member is archived, for a login that completed in between; a login that was still verifying the password at that moment can still finish afterwards. Nothing can be done with such a session while the member is archived — a refresh is refused because the member is not found, and `isSessionActive` is false — but restoring the member brings it back, so revoke the member's sessions when you restore one.

Keeping a session through a password change takes one more step. `keepSessionId` marks that session as belonging to the new password, but the refresh token the device holds still embeds the old `passwordChangedAt`, and `refreshToken()` refuses it with `PasswordChangedError`, as it always has. Give the device a pair that works, in the same request:

```ts
const sessionId = accessTokenPayload.sid; // from the request that is changing the password

await memberBaseService.changePassword(memberId, oldPassword, newPassword, { keepSessionId: sessionId });

const pair = await memberBaseService.reissueSessionTokens(memberId, sessionId, { authTime: confirmedAt });
// set the cookies / return the pair in this same response
```

`reissueSessionTokens` authenticates nobody, which is why it takes the member as well as the session and refuses (`SessionNotFoundError`) a session that is not that member's. Pass the member id your guard authenticated — never one read from the request body. For the same reason it does not stamp `authTime` as "now": the new pair carries no `authTime` unless you pass one, such as the moment the member confirmed the old password. Every later refresh carries that forward, so leaving it off lasts until the member signs in again: nothing that requires a known authentication time (`max_age`, a step-up check) will accept this device until then. If the same device happens to be refreshing in another tab at that instant, it fails with `SessionRotationConflictError` and can simply be retried.

Only a session that the password change kept can be reissued. One from before the change that was not named as `keepSessionId` is refused with `PasswordChangedError`, even if it is still open because revoking it failed — otherwise anything holding its access token could turn it into tokens under the new password. So call `reissueSessionTokens` right after `changePassword`, as above, rather than exposing it as a route of its own.

If marking the session as kept fails — the write is one more thing the database can refuse — the password change still succeeds, the session is no longer spared and goes with the others, and `reissueSessionTokens` then fails with a refusal (`PasswordChangedError`, or `SessionRevokedError`). Treat that as "the password was changed; sign in again on this device", not as a failed password change.

Keeping a session has one consequence to weigh. Its access token was issued before the change and is valid until it expires; because the session stays active, that token can still do everything an active session's token can for those minutes, including starting an OIDC login where this package is the issuer. The same holds for a refresh that this device already had in flight when the password changed: if it finished its checks just before the change, it still completes, and the access token it returns lives its full lifetime, while the refresh token it returns is refused afterwards. If a password change must cut off every existing token's reach, do not keep a session: change the password and have the member sign in again.

`OidcSsoBridge.clearSession(res)` — the unified logout of [session bridging](#session-bridging) — now also revokes the session behind the refresh cookie, with or without a cookie parser installed. If the browser sent more than one cookie of that name — a sibling subdomain can plant one — every one of them is revoked, not just the first. It is still synchronous: the cookies are cleared before it returns and the revocation is started without being waited for, a failure being logged. A logout route that must know the session is gone before it answers should await `revokeSessionByRefreshToken` itself.

Rows are never deleted by the module. A revoked row is what lets a later reuse be recognised as reuse rather than as an unknown session, so how long to keep them is yours to decide — schedule `purgeExpiredSessions()` if you want them gone, and pass `before` to keep ended sessions around for audit first.

### Telling a refusal from a failure

A client must not sign the user out because a refresh failed. It must sign the user out because the server _refused_.

| Error                            | Code | Status | Means                                                                                           |
| -------------------------------- | ---- | ------ | ----------------------------------------------------------------------------------------------- |
| `SessionRevokedError`            | 128  | 400    | Ended on purpose. `.reason` says how: `logout`, `password_changed`, `admin`, `reuse_detected`   |
| `SessionExpiredError`            | 129  | 400    | The session's lifetime ran out                                                                  |
| `RefreshTokenReuseDetectedError` | 130  | 400    | This request is the reuse. The session has just been revoked                                    |
| `SessionNotFoundError`           | 131  | 400    | The token names a session that is not there for it — purged, another member's, or never written |
| `PasswordChangedError`           | 106  | 400    | The password changed after this token was issued                                                |
| `MemberNotFoundError`            | 100  | 400    | The member is gone                                                                              |
| `InvalidToken`                   | 104  | 400    | Not a refresh token of ours, past its own expiry, or issued before sessions existed (no `sid`)  |
| `SessionRotationConflictError`   | 132  | 409    | **Not a refusal.** Two requests changed the session at once; retry. Not an `InvalidToken`       |

The four session errors share a base class, `SessionRejectedError`, which is itself an `InvalidToken` — status 400, `instanceof InvalidToken` true. That is deliberate: a refresh route written before sessions existed already handles a refused token as `InvalidToken`, and it keeps working untouched. The `code` is what tells them apart. Because they are all `InvalidToken`s, one check covers every refusal of the token itself; the other two rows that are decisions, a changed password and a member who is gone, are separate classes:

```ts
import { Errors } from '@rytass/member-base-nestjs-module';

const REFUSALS = [Errors.InvalidToken, Errors.PasswordChangedError, Errors.MemberNotFoundError];

try {
  return await memberBaseService.refreshToken(token);
} catch (error) {
  if (REFUSALS.some(refusal => error instanceof refusal)) {
    clearCookies(res); // refused for good: drop the credential
  }

  throw error;
}
```

`SessionRejectedError` is exported too, for code that wants only the four session refusals (128–131). Every row above except the last is a decision, and it will not change on a retry. **Anything else is not a decision**: `SessionRotationConflictError`, and whatever the infrastructure throws — a database that is down, a timeout, a dropped connection. `refreshToken()` lets those through as themselves, where earlier versions reported every non-400 failure as `InvalidToken`. A client that sees one keeps its credential and tries again.

Retry promptly, within `rotationGraceSeconds`. In almost every such failure the token was not consumed. The exception is a connection that drops after the rotation was written but before the response arrived: the token _was_ consumed, and the retry is now presenting the one just rotated away. Inside the grace window that is accepted and returns the current pair; after it, it is a reuse and the session is revoked. A client that backs off for longer than the window — common on mobile networks — should either keep its first retry inside it, or have `rotationGraceSeconds` raised to match.

### What a logout does not do

**An access token issued before the logout keeps working until it expires** — 15 minutes by default (`accessTokenExpiration`). The guard verifies access tokens without touching the database, and a logout does not change that. This is deliberate: checking the session on every request would put a query in front of every route.

Two consequences worth stating to whoever asks about your security posture:

- After logout, the access token that was already issued is good for up to `accessTokenExpiration` more. Shorten that option to shorten the window.
- A refresh that was already on its way when the user logged out can still land, and the pair it carries has a valid access token. It is a dead end: its refresh token belongs to the ended session and is refused. The same holds when the user logs out and signs in as someone else — the first account's late response cannot be extended, and the second account's session is untouched by it.

If a hard cut-off is required, check `isSessionActive(payload.id, payload.sid)` in a guard of your own on the routes that need it. The module does this itself in one place: an OIDC login started from a member-base session (see [Session bridging](#session-bridging)), because that would otherwise turn a 15-minute access token into a far longer-lived OIDC session.

### Options

```ts
MemberBaseModule.forRoot({
  sessionTracking: {
    rotationGraceSeconds: 10,
    recordUserAgent: false,
    recordIp: false,
    // sessionEntity: MySessionEntity,
  },
});
```

| Option                 | Type                            | Default               | Purpose                                                                                                        |
| ---------------------- | ------------------------------- | --------------------- | -------------------------------------------------------------------------------------------------------------- |
| `rotationGraceSeconds` | `number`                        | `10`                  | How long the token just rotated away is still accepted, 0–300. `0` makes the second concurrent refresh a reuse |
| `recordUserAgent`      | `boolean`                       | `false`               | Store the user agent the session was opened from                                                               |
| `recordIp`             | `boolean`                       | `false`               | Store the IP the session was opened from                                                                       |
| `sessionEntity`        | `new () => MemberSessionEntity` | `MemberSessionEntity` | A subclass to store sessions in, with `@Entity('another_table')` and any extra columns; see below              |

`rotationGraceSeconds` is refused at startup outside 0–300, or if it is not a finite number. A window much longer than a few seconds stops tolerating concurrent requests and starts accepting a stolen token without anyone noticing.

`sessionEntity` does not replace the base entity's registration. The module always registers `MemberSessionEntity` for `forFeature`, so with `autoLoadEntities` the `member_sessions` table is still created, alongside yours, and stays empty. To have only your table, list your entities on the DataSource yourself instead of using `autoLoadEntities`.

User agent and IP are off by default because they are personal data and nothing in the module reads them. Recording the address never fails a login: an IPv6 zone index (`fe80::1%en0`) is dropped, and anything that is not an address at all is stored as `null`. Turned on, they are recorded from whatever the login was given: `login(account, password, { ip, userAgent })`, `gateway.login(channel, credentials, { ip, userAgent })`, and the request itself on the mounted redirect routes and the OIDC interaction login. `OAuthCallbacksController` passes neither.

The session lives as long as its refresh token: `expiresAt` is set to now + `refreshTokenExpiration` when the session opens and again at every rotation.

### Different lifetimes for different domains

One application often serves logins that should not last equally long. `domainTokenPolicies` overrides the module-level settings for the logins made with a `domain`:

```ts
MemberBaseModule.forRoot({
  // Back office, and anything not listed: 12 hours from the login, however much it is used.
  refreshTokenExpiration: 12 * 60 * 60,
  onlyResetRefreshTokenExpirationByPassword: true,
  domainTokenPolicies: {
    // App: 30 days since it was last used.
    app: { refreshTokenExpiration: 30 * 24 * 60 * 60, onlyResetRefreshTokenExpirationByPassword: false },
  },
});

await memberBaseService.login(account, password, { domain: 'app' });
```

Each entry takes `accessTokenExpiration`, `refreshTokenExpiration` and `onlyResetRefreshTokenExpirationByPassword`; what it leaves out is the module-level value. A session keeps the rules of the domain it was opened with. `refreshToken(token, { domain })` and `reissueSessionTokens` still change the `domain` claim between domains with the same rules, but refuse one whose rules differ with `InvalidToken`: a 30-day login to the app would otherwise be a way around the 12 hours of the back office. If you open sessions yourself, pass `domain` in the session context too. `domain` decides nothing about who may log in where, so take it from the route, not from the request body.

`tokenPolicyOf(domain)` returns what applies. For cookies, `writeTokenCookies` uses the lifetime of the tokens themselves when `accessTokenExpiration` and `refreshTokenExpiration` are left out. The mounted OAuth, redirect and OIDC bridge routes log in without a domain, so the module-level settings apply to them.

Changing an entry applies to sessions already open from their next refresh. One that was refreshed for another domain is refused from then on if the two no longer have the same rules, and the member signs in again. A login of a domain that becomes fixed ends when the token it holds ends.

### The table

`MemberSessionEntity` is registered by the module alongside its other entities, so `autoLoadEntities` picks it up and `synchronize` creates it. With migrations, add it yourself:

| Column              | Type          | Null | Notes                                                                   |
| ------------------- | ------------- | ---- | ----------------------------------------------------------------------- |
| `id`                | `uuid`        | no   | Primary key. The `sid` claim                                            |
| `memberId`          | `uuid`        | no   | Indexed. No foreign key is declared by the entity                       |
| `createdAt`         | `timestamptz` | no   | When the login happened                                                 |
| `lastRefreshedAt`   | `timestamptz` | no   | Last rotation; equals the login time until the first one                |
| `expiresAt`         | `timestamptz` | no   | Indexed. Moves forward at every rotation                                |
| `currentTokenId`    | `uuid`        | no   | The only `jti` that rotates the session                                 |
| `previousTokenId`   | `uuid`        | yes  | The `jti` rotated away most recently                                    |
| `previousRotatedAt` | `timestamptz` | yes  | When; the grace window is measured from here                            |
| `revokedAt`         | `timestamptz` | yes  | Set once, never cleared                                                 |
| `revokedReason`     | `varchar`     | yes  | `logout`, `reuse_detected`, `password_changed`, `admin` or `expired`    |
| `passwordChangedAt` | `timestamptz` | yes  | The member's `passwordChangedAt` the session's tokens were issued under |
| `domain`            | `varchar`     | yes  | The Casbin domain the login was issued for, if any                      |
| `userAgent`         | `varchar`     | yes  | Only with `recordUserAgent`                                             |
| `ip`                | `cidr`        | yes  | Only with `recordIp`. `/32` for IPv4, `/128` for IPv6                   |

```sql
CREATE TABLE "member_sessions" (
  "id" uuid NOT NULL DEFAULT gen_random_uuid(),
  "memberId" uuid NOT NULL,
  "createdAt" timestamptz NOT NULL DEFAULT now(),
  "lastRefreshedAt" timestamptz NOT NULL,
  "expiresAt" timestamptz NOT NULL,
  "currentTokenId" uuid NOT NULL,
  "previousTokenId" uuid,
  "previousRotatedAt" timestamptz,
  "revokedAt" timestamptz,
  "revokedReason" character varying,
  "passwordChangedAt" timestamptz,
  "domain" character varying,
  "userAgent" character varying,
  "ip" cidr,
  CONSTRAINT "PK_member_sessions" PRIMARY KEY ("id")
);

CREATE INDEX "IDX_member_sessions_memberId" ON "member_sessions" ("memberId");
CREATE INDEX "IDX_member_sessions_expiresAt" ON "member_sessions" ("expiresAt");

-- Optional. The entity declares no relation, so this is yours to add:
-- ALTER TABLE "member_sessions"
--   ADD CONSTRAINT "FK_member_sessions_memberId"
--   FOREIGN KEY ("memberId") REFERENCES "members" ("id") ON DELETE CASCADE;
```

The module always supplies `id` itself, so the column default is never used; it is there for rows written by hand. `gen_random_uuid()` is built into PostgreSQL 13 and later.

If your schema is managed by TypeORM migrations, generate this one with `migration:generate` rather than pasting the SQL above. TypeORM names primary keys and indexes with hashes of its own (`PK_…`, `IDX_…`) and defaults the id to `uuid_generate_v4()`; a table created by hand under the readable names above shows up as a difference in every later generated migration.

### Signing tokens yourself

Use `completeLogin` wherever a member signs in outside of `login()` — after a verification step of your own, for instance:

```ts
const { accessToken, refreshToken } = await memberBaseService.completeLogin(member, {
  channel: 'password',
  domain,
  ip,
  userAgent,
});
```

It asks for a [second factor](#multi-factor-authentication-and-passkeys) where one is due, and then calls `issueTokenPair`, which opens the session, waits for the row to be written, and puts the same `sid` on both tokens. Call `issueTokenPair` directly for tokens that are not a login.

`signRefreshToken(member)` and `signAccessToken(member)` still exist and still work, with two differences to know about:

- `signRefreshToken` opens a session for the token it signs, but it is synchronous, so it cannot wait for the insert. A refresh in the same process waits for it; a failed insert is logged and shows up only later, as `SessionNotFoundError` at the token's first refresh. **With more than one instance of the application**, a refresh that reaches another instance before the insert lands — a few milliseconds — also finds no session and is refused. `issueTokenPairDetached` and the OIDC bridge's `issueSession`, which uses it, share this. Where you can await, use `issueTokenPair`.
- `signAccessToken` called on its own carries no `sid`, because it has no session to name. Pass `{ session }` — the `SessionTokenBinding` — to both if you need them to match. Without a `sid`, an access token cannot stand in for an OIDC login through [session bridging](#session-bridging): if you sign your own tokens and use the bridge, switch to `issueTokenPair`.

`sid` and `jti` are reserved claim names, alongside `authTime`, `domain` and, on refresh tokens, `passwordChangedAt`. Do not return a claim of one of those names from `customizedJwtPayload`; a store or site id called `sid` is the usual collision. What happens to one depends on the token: on a refresh token the module's `sid` and `jti` always replace yours; on an access token `sid` is replaced whenever the token is issued for a session (every path in this package), your `jti` is left as it is, and an access token signed with `signAccessToken` alone keeps your `sid` — which is then read as a session id and, naming no session, simply fails every check that needs one.

### Upgrading from 0.14

**No call has to change.** Sessions are always on, and every existing call keeps its signature and its return shape: `login`, `refreshToken`, `gateway.login`, the OAuth and redirect routes, `signAccessToken`, `signRefreshToken`, `OidcSsoBridge.issueSession` and `clearSession`. A refused refresh is still an `InvalidToken` with status 400. A client that checks `instanceof InvalidToken` or the status handles every refusal unchanged. One that matches the `code` or the message (104, `Invalid token`) also handles the upgrade itself unchanged; the new refusals afterwards carry their own codes, 128–131, listed above.

Two things happen on their own that you should know about:

- **Everyone signs in again, once.** A refresh token issued by 0.14 or earlier carries no `sid`, so it is refused — with exactly what 0.14 answered any bad refresh token with: `InvalidToken`, code 104, message `Invalid token`, status 400. Whatever your client keys on, it signs the user out as it always did. Access tokens already issued keep working until they expire.
- **The `member_sessions` table has to exist**, like every other table of this package. `synchronize` creates it; with migrations, add one (the SQL above). Nothing checks for it at startup, as nothing checks for the package's other tables. Without it every login fails: `memberBaseService.login()` with `PasswordValidationError` (500), the real cause being logged; `gateway.login()`, the OAuth callback and the redirect routes with the database error itself. The two paths that do not wait for the session row — `signRefreshToken` and the OIDC bridge's `issueSession` — appear to succeed, log the failure, and hand out a refresh token that cannot refresh.

One behaviour to check in your client. `refreshToken()` has always returned a new refresh token alongside the access token; **a client now has to keep using the newest one.** A client that ignores it and goes on presenting the token it got at login is, from the server's side, replaying a rotated token: its second refresh revokes the session. If your refresh route sets both cookies, or your client stores both tokens from the response, there is nothing to do.

What is worth adding when you get to it — none of it is required for the upgrade:

- Call `revokeSessionByRefreshToken` in your logout route. Until you do, logout clears the browser and nothing else, exactly as before.
- Read the `code` of a refused refresh (128–131) if you want to tell the user why, and treat 132 as "retry".
- Use `revokeMemberSession` for any "sign out that device" feature, never `revokeSession` with an id from the request.
- Stop treating a 500 from your refresh route as a logout. `refreshToken()` no longer reports a database failure as `InvalidToken`.

If you use this package as an OIDC issuer: a member-base access token now stands in for an OIDC login only while its session is open, and an access token without a `sid` never does — one issued before the upgrade, or one your own code signs with `signAccessToken` alone. Members holding one see the issuer's login page once; code that signs its own tokens should move to `issueTokenPair`.

Two kinds of setup do need a change, and only these:

- **Without `autoLoadEntities`**, add `MemberSessionEntity` to your DataSource's `entities`, next to the package's other entities. Until you do, every login fails as above, except that the two non-waiting paths throw TypeORM's `EntityMetadataNotFoundError` outright instead of logging.
- **Code that constructs or subclasses** `MemberBaseService` or `MemberBaseAdminService` — a unit test calling `new`, or a subclass calling `super(...)` — has to pass a `MemberSessionService` as the new last constructor argument. Nest supplies it everywhere else.

## Deployment Topologies

Six combinations cover nearly every deployment. Each is complete — the module configuration plus whatever `main.ts` needs. A tenant on Microsoft Entra is topology D with a directory attached, and has [its own section](#authenticating-against-microsoft-entra-id).

### Choosing one

| Question                                                      | Topology                                                            |
| ------------------------------------------------------------- | ------------------------------------------------------------------- |
| Users have accounts here, nothing else involved               | [A. Standalone](#a-standalone)                                      |
| Users sign in with Google/Facebook too                        | [B. Social login](#b-standalone-with-social-login)                  |
| Corporate directory owns the passwords                        | [C. Directory-backed](#c-directory-backed-active-directory)         |
| Another system already owns identity, this app consumes it    | [D. Relying party](#d-relying-party-of-an-existing-issuer)          |
| Other services should authenticate against **this** app       | [E. Identity provider](#e-identity-provider)                        |
| Directory owns passwords **and** other services need identity | [F. Directory-backed issuer](#f-directory-backed-identity-provider) |
| Microsoft 365 / Entra owns identity                           | [Microsoft Entra ID](#authenticating-against-microsoft-entra-id)    |

### A. Standalone

The baseline: local accounts, local authorization, nothing external.

```ts
@Module({
  imports: [
    MemberBaseModule.forRoot({
      memberEntity: MemberEntity,
      accessTokenSecret: process.env.JWT_ACCESS_SECRET,
      refreshTokenSecret: process.env.JWT_REFRESH_SECRET,
      cookieMode: true,
      casbinAdapterOptions: { type: 'postgres' /* ... */ },
    }),
  ],
})
export class AppModule {}
```

```ts
const { accessToken, refreshToken } = await memberBaseService.login(account, password, { ip });
```

Nothing else to install. No subpath, no extra table.

### B. Standalone with social login

Adds Google/Facebook on top of A. The callback controller is registered automatically.

```ts
MemberBaseModule.forRoot({
  // ...everything from A
  oauth2Providers: [
    { channel: 'google', clientId, clientSecret, redirectUri: 'https://app.example.com/oauth2/google/callback' },
  ],
  oauth2ClientDestUrl: '/login',

  // Social identifiers are email addresses, so restrict account takeover to
  // providers that actually verified them.
  linkExistingAccount: 'verified-only',
});
```

> The bundled Facebook flow does not check an email verification flag. With an explicit `linkExistingAccount: true` that is an account takeover path — see [Provisioning and linking policy](#provisioning-and-linking-policy).

### C. Directory-backed (Active Directory)

The directory owns passwords; this application owns roles. No password is ever stored locally.

```bash
npm install ldapts
```

```ts
import { LdapAuthProvider } from '@rytass/member-base-nestjs-module/ldap';

MemberBaseModule.forRoot({
  // ...everything from A
  authProviders: [
    new LdapAuthProvider({
      url: 'ldaps://dc.corp.local',
      bindDN: 'CN=svc-account,OU=Service,DC=corp,DC=local',
      bindPassword: process.env.LDAP_BIND_PASSWORD,
      baseDN: 'DC=corp,DC=local',
    }),
  ],

  // Having a domain account does not imply being entitled to this system.
  // Returning null rejects the login; returning a member id accepts it.
  autoProvision: async identity => {
    const groups = (identity.attributes?.groups ?? []) as string[];

    if (!groups.includes('APP_USERS')) return null;

    const existing = await memberBaseService.findByAccount(identity.identifier);

    if (existing) return existing.id;

    const [member] = await memberBaseService.registerWithoutPassword(identity.identifier);

    return member.id;
  },
});
```

```ts
const { member } = await gateway.authenticate('ldap', { account, password }, { ip });
const tokenPair = await gateway.login('ldap', { account, password }, { ip });
```

Local accounts still work — the password provider is always registered, so an emergency admin account is unaffected by directory outages.

### D. Relying party of an existing issuer

Someone else runs the IdP; this application consumes it. Members are provisioned on first login and carry local roles.

```ts
import { OidcAuthProvider } from '@rytass/member-base-nestjs-module';

MemberBaseModule.forRoot({
  // ...everything from A
  authProviders: [
    new OidcAuthProvider({
      channel: 'corp-idp',
      issuer: 'https://idp.example.com/oidc',
      clientId,
      clientSecret,
      redirectUri: 'https://app.example.com/auth/callback',
    }),
  ],
});
```

The provider holds no per-attempt state, so the application decides where the PKCE verifier and nonce live:

```ts
@Controller('auth')
export class SsoController {
  constructor(
    private readonly gateway: AuthenticationGateway,
    private readonly memberBaseService: MemberBaseService,
  ) {}

  @IsPublic()
  @Get('login')
  async login(@Res() res: Response): Promise<void> {
    const request = await this.gateway.getProvider('corp-idp').createAuthorizationRequest!();

    res.cookie('oidc_tx', JSON.stringify(request), { httpOnly: true, sameSite: 'lax', maxAge: 600_000 });
    res.redirect(request.url);
  }

  @IsPublic()
  @Get('callback')
  async callback(
    @Req() req: Request,
    @Res() res: Response,
    @Query('code') code: string,
    @Query('state') state: string,
  ): Promise<void> {
    const tx = JSON.parse(req.cookies.oidc_tx ?? '{}');

    if (!tx.state || tx.state !== state) throw new BadRequestException('Invalid state');

    const { member, identity } = await this.gateway.handleCallback('corp-idp', {
      code,
      codeVerifier: tx.codeVerifier,
      nonce: tx.nonce,
    });

    const { accessToken, refreshToken } = await this.memberBaseService.completeLogin(member, {
      channel: 'corp-idp',
      identity,
      ip: req.ip,
    });

    res.clearCookie('oidc_tx');
    res.cookie('access_token', accessToken, { httpOnly: true });
    res.cookie('refresh_token', refreshToken, { httpOnly: true });
    res.redirect('/');
  }
}
```

State validation stays with the caller because the caller is what persisted it.

### E. Identity provider

Other services authenticate against this application. Members sign in with local passwords.

```bash
npm install oidc-provider
```

```ts
import { MemberBaseOidcProviderModule } from '@rytass/member-base-nestjs-module/oidc-provider';

@Module({
  imports: [
    MemberBaseModule.forRoot({
      // ...everything from A. cookieMode: true is required for session bridging.
    }),
    MemberBaseOidcProviderModule.forRoot({
      issuer: 'https://idp.example.com/oidc',
      jwks: JSON.parse(process.env.OIDC_JWKS),
      cookieKeys: [process.env.OIDC_COOKIE_KEY],
      // Your pages. The module redirects here and exposes an API they drive.
      interaction: {
        loginPageUrl: '/sign-in',
        consentPageUrl: '/authorize',
      },
    }),
  ],
})
export class AppModule {}
```

```ts
// main.ts — must run before listen()
import { mountMemberBaseOidcProvider } from '@rytass/member-base-nestjs-module/oidc-provider';

const app = await NestFactory.create(AppModule);

mountMemberBaseOidcProvider(app);

await app.listen(3000);
```

Register a service provider through `OidcClientService`. The module exposes no administration endpoint of its own — see [Administering service providers](#administering-service-providers):

```ts
const created = await this.oidcClientService.create({
  name: 'Reporting',
  redirectUris: ['https://reporting.example.com/auth/callback'],
  skipConsent: true,
});
// => { clientId: '...', clientSecret: '...', ... }  secret readable once
```

`skipConsent: true` suits a first-party client. Leave it false for anything third-party and the member is asked to authorize the release of claims — see [The interaction API](#the-interaction-api).

This application remains a normal resource server at the same time: its own guarded endpoints keep working, and a member who signs in at the interaction page is also signed in locally (see [Session bridging](#session-bridging)).

### F. Directory-backed identity provider

C and E combined, and the reason the two layers are separate. Active Directory owns the passwords; this application issues OIDC identities to every downstream service; roles stay with each service.

```bash
npm install ldapts oidc-provider
```

```ts
import { LdapAuthProvider } from '@rytass/member-base-nestjs-module/ldap';
import { MemberBaseOidcProviderModule } from '@rytass/member-base-nestjs-module/oidc-provider';

@Module({
  imports: [
    MemberBaseModule.forRoot({
      memberEntity: MemberEntity,
      accessTokenSecret: process.env.JWT_ACCESS_SECRET,
      refreshTokenSecret: process.env.JWT_REFRESH_SECRET,
      cookieMode: true,
      casbinAdapterOptions: { type: 'postgres' /* ... */ },

      authProviders: [
        new LdapAuthProvider({
          url: process.env.LDAP_URL,
          bindDN: process.env.LDAP_BIND_DN,
          bindPassword: process.env.LDAP_BIND_PASSWORD,
          baseDN: process.env.LDAP_BASE_DN,
        }),
      ],
    }),

    MemberBaseOidcProviderModule.forRoot({
      issuer: process.env.OIDC_ISSUER,
      jwks: JSON.parse(process.env.OIDC_JWKS),
      cookieKeys: [process.env.OIDC_COOKIE_KEY],

      interaction: {
        // Directory first; the local password provider stays available for
        // break-glass accounts when the directory is unreachable.
        allowedChannels: ['ldap', 'password'],

        loginPageUrl: '/sign-in',
        consentPageUrl: '/authorize',
      },

      claims: {
        // Identity attributes only. Roles are deliberately not published.
        extra: async member => ({ name: member.name, email: member.email }),
      },
    }),
  ],
})
export class AppModule {}
```

```ts
// main.ts
mountMemberBaseOidcProvider(app);

await app.listen(3000);
```

End to end:

```
 [User] --account/password--> [interaction page]
                                    |
                                    v
                          gateway.authenticate('ldap')
                                    |
                          bind against directory
                                    |
                          resolve or provision member
                                    |
                                    v
                       accountId = local member id
                                    |
                                    v
        [OIDC endpoint] --id_token--> [Service A] --> its own Casbin decides
                        --id_token--> [Service B] --> its own Casbin decides
```

The subject is the local member id rather than the directory's identifier, so renaming or re-creating a directory account does not break any downstream binding.

## Configuration Reference

### `MemberBaseModule` — authentication gateway options

| Option                | Type                                               | Default    | Purpose                                                                     |
| --------------------- | -------------------------------------------------- | ---------- | --------------------------------------------------------------------------- |
| `authProviders`       | `AuthenticationProvider[]`                         | `[]`       | Extra sources; password is always registered                                |
| `autoProvision`       | `boolean \| (identity) => Promise<string \| null>` | `true`     | What happens when an external identity has no member                        |
| `linkExistingAccount` | `boolean \| 'verified-only'`                       | `false`    | Whether an external identity may claim a matching local account             |
| `syncOnAuthenticate`  | `(params) => Promise<void>`                        | —          | Write directory attributes back after resolution; nothing runs by default   |
| `oauth2Providers`     | `OAuth2Provider[]`                                 | `[]`       | Google / Facebook / custom OAuth2                                           |
| `oauth2ClientDestUrl` | `string`                                           | `'/login'` | Where the OAuth2 callback redirects                                         |
| `redirectAuth`        | `RedirectAuthOptions`                              | —          | Mount login routes for redirect providers; nothing is registered by default |

`OAuth2Provider` is a union. Everything shared lives on `BaseOAuth2Provider` — `channel`, `clientId`, `clientSecret`, `redirectUri` and an optional `getState` — and each member adds only what it needs. Google and Facebook add an optional `scope`; anything else is a custom provider and has to say how to exchange a code and read an identifier back:

```ts
oauth2Providers: [
  { channel: 'google', clientId, clientSecret, redirectUri, scope: ['email', 'profile'] },
  {
    channel: 'line',
    clientId,
    clientSecret,
    redirectUri,
    scope: ['profile'],
    requestUrl: 'https://access.line.me/oauth2/v2.1/authorize',
    getAccessTokenFromCode: async code => '...',
    getAccountFromAccessToken: async accessToken => '...',
  },
];
```

### Cookie options

Mainly used when `cookieMode: true`. Left unset, each attribute has a working default that needs no configuration in either development or production — derived from the request, except that the OIDC session bridge takes `Secure` from its configured `issuer` instead (see [Sessions and Cookies](#sessions-and-cookies)).

`accessTokenCookieName`, `cookiePath` and `cookieDomain` are also used by the OIDC session bridge when reading a session and when clearing one at logout, neither of which is gated on `cookieMode`.

| Option                   | Type                          | Default                         | Purpose                                          |
| ------------------------ | ----------------------------- | ------------------------------- | ------------------------------------------------ |
| `accessTokenCookieName`  | `string`                      | `'access_token'`                | Name of the access token cookie                  |
| `refreshTokenCookieName` | `string`                      | `'refresh_token'`               | Name of the refresh token cookie                 |
| `cookiePath`             | `string`                      | `'/'`                           | Path attribute                                   |
| `cookieSameSite`         | `'lax' \| 'strict' \| 'none'` | `'lax'`                         | SameSite attribute                               |
| `cookieSecure`           | `boolean`                     | https, or any non-loopback host | Secure attribute                                 |
| `cookieDomain`           | `string`                      | absent (host-only)              | Domain attribute; set to share across subdomains |

`httpOnly` is not configurable and is always on: a session token readable from JavaScript is a session token one XSS away from being stolen.

Every pre-existing option (token secrets and lifetimes, password policy, Casbin, cookie mode, default admin) is unchanged and documented in its own section below.

### Hashing, Casbin naming and the login log

| Option                | Type                  | Default             | Purpose                                             |
| --------------------- | --------------------- | ------------------- | --------------------------------------------------- |
| `passwordHashOptions` | `PasswordHashOptions` | argon2's own        | argon2 cost parameters for every password hashed    |
| `superAdminRole`      | `string`              | `'::SUPER_ADMIN::'` | Role the default checker treats as allow-all        |
| `defaultCasbinDomain` | `string`              | `'::DEFAULT::'`     | Domain that grouping is keyed to                    |
| `loginLogEnabled`     | `boolean`             | `true`              | Write a row to `member_login_logs` on every attempt |
| `loginLogRecordIp`    | `boolean`             | `true`              | Store the caller's address with that row            |

**Hash cost.** The right cost is a property of the hardware, so the package does not pick one for you. Raising it does not invalidate existing hashes — argon2 reads each hash's parameters out of the hash itself, so old passwords keep verifying and are re-hashed at the new cost the next time they are changed.

```ts
passwordHashOptions: { memoryCost: 65536, timeCost: 3, parallelism: 4 },
```

**Casbin naming.** Change these only when an existing policy table already uses those strings for something else. Every grouping policy keeps the name it was written with, so renaming after members hold the grouping leaves them without it — grant the new name before switching.

**Telling accounts apart by time.** A login refused without looking at the password — no such account, locked, or held to an expired password — still does the work of checking one, so the answer takes about as long as "wrong password". What is left is the few milliseconds of database writes a counted attempt makes, and any member whose hash has a different cost from the current `passwordHashOptions`. The errors themselves still differ (`MemberNotFoundError`, `MemberBannedError`, `InvalidPasswordError`): answer them alike if accounts must not be discoverable. As every attempt now costs a hash, limit the rate of login requests per address.

**Password age.** `passwordAgeLimitInDays` reads `passwordChangedAt` whether it arrives as a `Date` or, with a pg type parser of your own, as a string. A member with no `passwordChangedAt`, or one set to `infinity`, is never expired, as before. A string that cannot be read as a timestamp counts as expired rather than as never expiring.

**Lockout.** Each login attempt is counted as failed before its password is checked, with one conditional `UPDATE … SET "loginFailedCounter" = "loginFailedCounter" + 1 WHERE "loginFailedCounter" < <threshold>`; the right password then clears the counter, and a must-change-password member gets the attempt back. Concurrent attempts are therefore counted one by one and no more of them are checked than `loginFailedBanThreshold` leaves room for — the rest are answered `MemberBannedError` without their password being tried, even the right one if a burst took the last attempt first. With `loginFailedAutoUnlockSeconds` set, the failure is written to the login log in the same transaction as that `UPDATE`, before the password is checked, and turned into a success if it was right — the window is judged by the last failure in the log, so an attempt still being checked has to count as one already. That makes a locked member's window good for one attempt, however the attempts arrive, and makes crossing the threshold lock at once; it also means that, with auto unlock on, a login fails rather than proceed when its failure cannot be logged. The last failure is read from the primary. Every write to a member — the counter, a password change, a reset — names only the columns it changes, so it never writes back a value another request changed in the meantime; being `update`s rather than `save`s, they do not run entity listeners (`@BeforeUpdate` and the like) or reach a subscriber's `beforeUpdate` / `afterUpdate` with the entity.

**Login log.** An address that is not one — whatever a proxy put in `req.ip` — is stored as `null`, an IPv6 zone index is dropped, and a failed write is logged rather than left to crash the process. `loginLogRecordIp: false` keeps recording attempts without retaining an address, which is usually what a retention policy actually asks for. Turning the log off entirely also disables `loginFailedAutoUnlockSeconds`, which reads the last failed attempt out of that table; the combination logs a warning on boot rather than leaving an account locked for reasons nobody can find.

The address is stored as a `cidr`, so it carries the prefix length for its family — `/32` for IPv4 and `/128` for IPv6. `toInetCidr(ip)` is exported if you write your own rows into that table and need the same format.

### `MemberBaseOidcProviderModule` options

| Option                        | Type                                      | Default                 | Purpose                                                              |
| ----------------------------- | ----------------------------------------- | ----------------------- | -------------------------------------------------------------------- |
| `issuer`                      | `string`                                  | required                | Issuer identifier; must match the public URL                         |
| `jwks`                        | `{ keys: [] }`                            | ephemeral + warn        | Signing keys; required outside development                           |
| `cookieKeys`                  | `string[]`                                | random                  | Keys protecting the provider's cookies                               |
| `routePrefix`                 | `string`                                  | `'oidc'`                | Path the endpoints are mounted on                                    |
| `interaction.loginPageUrl`    | `string \| (params) => string`            | built-in page           | Your own login page; the browser is redirected here                  |
| `interaction.consentPageUrl`  | `string \| (params) => string`            | built-in page           | Your own consent page                                                |
| `interaction.renderLogin`     | `(params) => string`                      | built-in page           | Render login HTML in-process; ignored when `loginPageUrl` is set     |
| `interaction.renderConsent`   | `(params) => string`                      | built-in page           | Render consent HTML in-process; ignored when `consentPageUrl` is set |
| `interaction.allowedChannels` | `string[]`                                | all credential channels | Which sources the login form may use                                 |
| `interaction.autoConsent`     | `boolean \| (clientId) => boolean`        | client's `skipConsent`  | Skip the consent step entirely                                       |
| `claims.extra`                | `(member) => object`                      | —                       | Additional identity claims                                           |
| `claims.additionalScopes`     | `string[]`                                | —                       | Extra accepted scopes                                                |
| `claims.scopeClaims`          | `Record<string, string[]>`                | —                       | Which claims each scope releases                                     |
| `ssoBridge.*`                 | see [Session bridging](#session-bridging) | all enabled             | Local/issuer session interop                                         |
| `clients.allowPublic`         | `boolean`                                 | `true`                  | Whether public (PKCE-only) clients may be registered                 |
| `clients.validate`            | `(input, context) => void \| Promise`     | —                       | Extra registration rules; throw to reject                            |
| `clients.secretCipher`        | `{ encrypt, decrypt }`                    | plaintext               | Encrypt `client_secret` at rest                                      |
| `features.rpInitiatedLogout`  | `boolean`                                 | `true`                  | `/session/end`                                                       |
| `features.revocation`         | `boolean`                                 | `true`                  | `/revocation`                                                        |
| `features.introspection`      | `boolean`                                 | `true`                  | `/introspection`                                                     |
| `features.userinfo`           | `boolean`                                 | `true`                  | `/me`                                                                |
| `requirePkce`                 | `boolean`                                 | `true`                  | Turn off only for a legacy client that cannot be changed             |
| `proxy`                       | `boolean`                                 | `true`                  | Trust `X-Forwarded-*` when deriving request URLs                     |
| `clientBasedCors`             | `boolean`                                 | `true`                  | Answer preflights from a client's registered origins                 |
| `ttl`                         | `Partial<Record<...>>`                    | 1h access, 14d refresh  | Token lifetimes                                                      |
| `purgeIntervalSeconds`        | `number`                                  | `3600`                  | Expired payload sweep; `0` disables                                  |
| `advanced`                    | `Record<string, unknown>`                 | —                       | Merged last into oidc-provider config                                |

`features` merges one key at a time, so turning a single endpoint off leaves the rest alone. `advanced.features` replaces the whole object instead — that is what the typed toggles exist to avoid, and `advanced` deliberately keeps the last word. `devInteractions` is not configurable: it would shadow this module's interaction routes.

`buildOidcConfiguration(params)` is exported for when you want to see what all of this resolves to. It returns the object handed to oidc-provider without loading the ESM-only dependency, so it can be asserted on from a test.

### Which tables exist

| Table                                         | Created by                      |
| --------------------------------------------- | ------------------------------- |
| `members` (+ your subclass)                   | package root, always            |
| `member_login_logs`                           | package root, always            |
| `member_password_histories`                   | package root, always            |
| `member_oauth_records`                        | package root, always            |
| `member_sessions` (and `sessionEntity`'s)     | package root, always            |
| `casbin_rule` (or `casbinRuleEntity`'s table) | `casbinAdapterOptions`          |
| `oidc_payloads`, `oidc_clients`               | importing `/oidc-provider` only |
| the five under [MFA tables](#tables)          | importing `/mfa` only           |

Column bounds follow one rule: **bounded when this package or a spec decides the value, unbounded when the application does.** So `oidc_clients.clientSecret`, `.name` and `.scope` are `text` — their length is the application's business, and with `secretCipher` the stored secret is whatever an external cipher produced. `clientId` stays `varchar(255)` because it is the primary key and a btree key cannot be unbounded, and `tokenEndpointAuthMethod` stays `varchar(64)` because the specs fix its values. Everything in `oidc_payloads` is generated by oidc-provider, so all of it is bounded.

## Authentication Gateway

Authentication sources are pluggable. The built-in account/password provider is always registered and is the only one registered by default, so an application that configures nothing behaves exactly as before.

```ts
import { AuthenticationGateway, PASSWORD_CHANNEL } from '@rytass/member-base-nestjs-module';

// Authenticate through any registered channel and get the local member back
const { member, identity } = await gateway.authenticate(PASSWORD_CHANNEL, { account, password }, { ip });

// Or authenticate and receive a member-base token pair in one call
const tokenPair = await gateway.login(PASSWORD_CHANNEL, { account, password }, { ip, domain });
```

### Registering another source

A provider answers "who is this subject"; the gateway maps that answer onto a local member.

```ts
import type { AuthenticationProvider, AuthenticatedIdentity } from '@rytass/member-base-nestjs-module';

class DirectoryAuthProvider implements AuthenticationProvider<{ account: string; password: string }> {
  readonly channel = 'ldap';
  readonly kind = 'credential' as const;

  async authenticate(credentials): Promise<AuthenticatedIdentity> {
    const entry = await bindAndSearch(credentials);

    return {
      channel: this.channel,
      identifier: entry.objectGUID, // immutable, unlike an account name
      identifierVerified: true,
      attributes: { name: entry.displayName, groups: entry.memberOf },
    };
  }
}

MemberBaseModule.forRoot({
  authProviders: [new DirectoryAuthProvider()],
});
```

Prefer an identifier the directory cannot change (an OIDC `sub`, an Active Directory `objectGUID`) over an account name or email — the local binding is keyed on it.

### Reading a directory through the gateway

Some providers are also a source of truth for _who exists_, not only for _who is signing in_. `DirectoryProvider` names that second capability, and `isDirectoryProvider()` is how a caller reaches it off `getProvider()`:

```ts
import { isDirectoryProvider } from '@rytass/member-base-nestjs-module';

const provider = gateway.getProvider(channel);

if (isDirectoryProvider(provider)) {
  const entries = await provider.findAllUsers();

  for (const entry of entries) {
    await gateway.resolve(provider.toIdentity(entry)); // same path a login takes
  }
}
```

`LdapAuthProvider` and `EntraDirectoryProvider` both implement it; `EntraAuthProvider` implements it only when a `directory` block was configured, and answers `false` here when it was not. It replaces the `as unknown as LdapAuthProvider` cast that used to be the only way to reach these methods — `getProvider()` returns an `AuthenticationProvider`, which does not declare them.

The interface is generic over its list options **and** its entry type, so each provider keeps its own dialect and its own entry shape: `LdapAuthProvider.findAllUsers({ baseDN, filter })` takes an RFC 4515 filter, `EntraDirectoryProvider.findAllUsers({ filter })` an OData one. `DirectoryListOptions` itself declares **no** shared `filter` field, deliberately: LDAP, Graph, SCIM and the Google Directory API each take a different, incompatible expression language, so one shared name over four of them would let a caller write a portable `findAllUsers({ filter })` that is wrong for most directories at runtime with nothing to catch it.

**`isDirectoryProvider()` narrows to the base type, so through it you can only call `findAllUsers()` with no options.** That is the whole portable surface, and it is deliberate — passing a dialect means you already know which directory answered, so hold that provider (see the LDAP and Entra examples).

That is enforced, not merely intended — the base type carries an unused `__dialect?: never` so it is not the empty `{}` that TypeScript exempts from excess-property checking. **After `isDirectoryProvider()` you hold the base type and can only call `findAllUsers()` with no options**, which is the one portable listing; passing a dialect requires the concrete provider, as in the LDAP example above.

Three more things the contract fixes rather than leaves to convention:

- **`channel` is declared on the interface**, because bindings are keyed on `(channel, identifier)`. A directory reporting a channel no registered `AuthenticationProvider` serves writes binding rows that no login can ever match.
- **`findChangedUsers?` is optional on the interface**, the same way `authenticate?` and `handleCallback?` are on `AuthenticationProvider`. Probe it to use incremental sync polymorphically; LDAP does not carry it, Entra does.
- **`DirectoryIdentityAttributes` names the attribute set** every implementor maps onto (`account`, `name`, `email`, `title`, `department`, `groups`, `disabled`), so a third directory has a target shape instead of a table in this README.

`findAllUsers` is fully materialised — the whole result set is in memory before the caller sees a row. That is fine for thousands and a poor fit for hundreds of thousands, where narrowing through `options` or reading incrementally is the intended answer.

**Nothing here is scheduled and nothing runs on its own.** Reconciliation cadence, upsert rules, what to do about a disabled account and whether a failure aborts the run are the application's decisions — the same line `syncOnAuthenticate` draws.

### Resolving an identity to a member

```
identity (channel, identifier, verified?)
        |
        +-- identity carries memberId ----------------> member (password provider)
        |
        v
  lookup binding (channel, identifier)
        |
        +-- found ------------------------------------> member
        |
        v
  lookup local member where account = identifier
        |
        +-- found and linking allowed ----------------> link + warn -> member
        +-- found and linking refused ----------------> reject
        |
        v
  autoProvision
        +-- true -------------------------------------> provision passwordless member
        +-- function ---------------------------------> member id, or null to reject
        +-- false ------------------------------------> reject
```

Bindings are stored in `member_oauth_records`, exported under the clearer aliases `MemberExternalIdentityEntity` / `MemberExternalIdentityRepo`.

### Provisioning and linking policy

| Option                | Default                                 | Effect                                                                                     |
| --------------------- | --------------------------------------- | ------------------------------------------------------------------------------------------ |
| `autoProvision`       | `true`                                  | Provision a passwordless member the first time an unknown external identity authenticates  |
| `autoProvision`       | `false`                                 | Reject identities that have no local member yet                                            |
| `autoProvision`       | `(identity) => Promise<string \| null>` | Decide per identity — a directory group check, an approval workflow                        |
| `linkExistingAccount` | `true`                                  | An unbound external identity claims a local member whose `account` equals the identifier   |
| `linkExistingAccount` | `'verified-only'`                       | Same, but only when the provider reported `identifierVerified: true`                       |
| `linkExistingAccount` | `false`                                 | Default. Never link; a taken account name is refused with `ExternalIdentityNotLinkedError` |

```ts
MemberBaseModule.forRoot({
  autoProvision: async identity => {
    const groups = (identity.attributes?.groups ?? []) as string[];

    return groups.includes('APP_USERS') ? (await findOrCreate(identity)).id : null;
  },
  linkExistingAccount: 'verified-only',
});
```

> **Account takeover warning.** With `linkExistingAccount: true` (an unsafe opt-in; the default is now `false`), any provider that does not verify its identifier lets a matching local account be claimed. The bundled Facebook flow, for instance, never checks an email verification flag. A warning is printed on boot while linking is enabled, and again on every actual takeover with the channel, identifier and member id. Set `'verified-only'` to require verification.

## Acting as an OpenID Connect Provider

The application becomes an issuer other services can authenticate against, on top of whatever authentication sources the gateway has registered. Shipped behind its own entry point: without importing it, neither the dependency nor the two tables exist.

```bash
npm install oidc-provider   # optional peer dependency
```

```ts
import { MemberBaseOidcProviderModule } from '@rytass/member-base-nestjs-module/oidc-provider';

@Module({
  imports: [
    MemberBaseModule.forRoot({/* ... */}),
    MemberBaseOidcProviderModule.forRoot({
      issuer: 'https://idp.example.com/oidc',
      jwks: JSON.parse(process.env.OIDC_JWKS),
      cookieKeys: [process.env.OIDC_COOKIE_KEY],

      // Your own pages. Omitting them serves a built-in development page and
      // logs a warning — see The interaction API below.
      interaction: {
        loginPageUrl: '/sign-in',
        consentPageUrl: '/authorize',
      },
    }),
  ],
})
export class AppModule {}
```

### Mounting the protocol endpoints

The protocol endpoints **cannot** be a Nest controller and must be mounted from `main.ts`:

```ts
import { mountMemberBaseOidcProvider } from '@rytass/member-base-nestjs-module/oidc-provider';

const app = await NestFactory.create(AppModule);

mountMemberBaseOidcProvider(app); // before listen()

await app.listen(3000);
```

`oidc-provider` is a Koa application that reads the raw request stream. Middleware registered through `configure(consumer)` runs _after_ Nest's body parser, which has already consumed that stream, so every form-encoded POST (`/token`, `/introspection`, `/revocation`) would break. Mounting before `listen()` puts the provider ahead of the body parser.

| Endpoint                                                                                    | Protection                  |
| ------------------------------------------------------------------------------------------- | --------------------------- |
| `/oidc/.well-known/openid-configuration`, `/auth`, `/token`, `/me`, `/jwks`, `/session/end` | Public (mounted middleware) |
| `/oidc/interaction/:uid` and everything under it                                            | `@IsPublic()`               |

Those are the only routes the module registers. Client administration is **not** among them: it ships as [`OidcClientService`](#administering-service-providers), so nothing is reachable until your application chooses to expose it.

The middleware is registered without a mount path. `app.use(path, handler)` would make Express strip the path for the handler and then put it back before the request reaches Nest's router, which registers the interaction routes without the prefix — every interaction would 404. Stripping it inside the middleware makes the rewrite outlive it, and Nest's global prefix (if any) is put back on the way through.

### The interaction API

This package is a backend module. The intended arrangement is that **your application owns the login and consent pages and their URLs**; the module redirects the browser to them and exposes the API that resolves the interaction.

```
SP ---> GET /oidc/auth ---> 303 /oidc/interaction/{uid}
                                      |  this module
                 +--------------------+--------------------+
                 |                    |                    |
           SSO bridge           auto consent        303 to your page
           resolves it          resolves it         /sign-in?uid=..&prompt=..
                                                             |
                              +------------------------------+ your page calls
                              |                              |
                  GET .../{uid}/details          POST .../{uid}/login
                  (what to render)               POST .../{uid}/consent
                                                 POST .../{uid}/session
                                                 POST .../{uid}/abort
                                                             |
                                                             v  200 { redirectTo }
                                                  location.assign(redirectTo)
```

All paths below are relative to `/<routePrefix>/interaction/:uid` (default prefix `oidc`).

| Method | Path               | Body                                    | Purpose                                         |
| ------ | ------------------ | --------------------------------------- | ----------------------------------------------- |
| `GET`  | _(the uid itself)_ | —                                       | Entry point; resolves or redirects to your page |
| `GET`  | `/details`         | —                                       | Everything the page needs to render             |
| `POST` | `/login`           | `{ account, password, channel? }`       | Verify credentials and resolve the prompt       |
| `POST` | `/session`         | —                                       | Resolve it from an existing member-base session |
| `POST` | `/consent`         | `{ scopes?, claims?, resourceScopes? }` | Record the grant                                |
| `POST` | `/abort`           | `{ errorDescription? }`                 | Refuse; the client is told `access_denied`      |

Every route lives under `interaction/:uid` because `oidc-provider` scopes the `_interaction` cookie to the path it redirected to, and **that cookie — not the uid in the path — is what identifies the interaction**. Two consequences worth knowing before you deploy:

- Your page must call these endpoints with credentials included (`fetch(url, { credentials: 'include' })`).
- The cookie is `SameSite=Lax`, so the page has to be on the same registrable domain as the issuer (`app.example.com` and `idp.example.com` are fine). For a genuinely different domain, set `advanced: { cookies: { keys: [...], short: { sameSite: 'none', secure: true } } }` and enable CORS with credentials. `advanced` is merged last, so repeat `keys` when you override `cookies`.
- A request without that cookie — a page opened directly, or an interaction that has expired (`ttl.Interaction`, one hour by default) — is rejected by `oidc-provider` before any handler here runs. Treat it as "start again from `/oidc/auth`" rather than as a recoverable error.

#### Response shape

The POST endpoints answer according to the request's `Accept` header, so one endpoint serves both a fetch-driven page and a plain HTML form:

| Caller                  | `Accept`                  | Response                |
| ----------------------- | ------------------------- | ----------------------- |
| `fetch` / `axios`       | `*/*`, `application/json` | `200 { redirectTo }`    |
| Browser form submission | `text/html,...`           | `303` to the same place |

`*/*` deliberately does not count as a request for HTML: an API client wants the location as data, since a redirect it cannot read is no use to it. The success status is explicitly `200` rather than Nest's default `201` for a POST, which would claim a resource was created at a `Location` the response does not carry.

Failures are reported as status codes, never as a redirect that would read as success:

| Status | Endpoint   | Meaning                                                                        |
| ------ | ---------- | ------------------------------------------------------------------------------ |
| `400`  | `/login`   | `channel` is not in `interaction.allowedChannels`                              |
| `401`  | `/login`   | `{ error: 'invalid_credentials', message: 'Invalid account or password' }`     |
| `400`  | `/consent` | The interaction awaits a different prompt, or carries no authenticated subject |
| `403`  | `/session` | `ssoBridge.acceptLocalSession` is off                                          |
| `400`  | `/session` | The interaction awaits consent, not login                                      |
| `401`  | `/session` | No member-base session, its member is gone, or `reauthentication_required`     |

The login failure is deliberately generic. Distinguishing "no such account" from "wrong password" would turn the endpoint into an account oracle, so the same 401 is returned for both. A browser form gets the page again with the message rendered instead.

#### What `/details` returns

```ts
{
  uid: string;
  prompt: { name: 'login' | 'consent'; reasons: string[] };
  client: { clientId: string; name: string } | null;
  params: {
    clientId: string;
    scope: string | null;
    redirectUri: string | null;
    responseType: string | null;
    state: string | null;
    prompt: string | null;      // what the client asked for, e.g. 'login'
    maxAge: number | null;
  };
  channels: string[];           // credential channels; empty unless a login is pending
  consent: {                    // null unless a consent is pending
    missingScopes: string[];
    missingClaims: string[];
    missingResourceScopes: Record<string, string[]>;
  } | null;
  session: { accountId: string; account: string | null } | null;
}
```

The client is reported by id and name only. The registration row carries a secret and this response is assembled field by field rather than spread, so the secret can never reach a page.

#### Where the browser is sent

`loginPageUrl` and `consentPageUrl` accept a string or a function.

A **string** keeps whatever query it already carries and gains the three values a page cannot work without — plus `error` when the browser is being sent back after a failed submission:

```ts
interaction: {
  loginPageUrl: '/sign-in?theme=dark';
}
// => 303 /sign-in?theme=dark&uid=<uid>&prompt=login&client_id=reporting
```

A relative URL stays relative and an absolute one stays absolute; `https://app.example.com/sign-in` is redirected to verbatim with the same parameters appended.

A **function** receives the whole interaction and decides for itself:

```ts
interaction: {
  loginPageUrl: ({ uid, promptName, promptReasons, clientId, params, error }) =>
    params.prompt === 'login' ? `/sign-in/step-up?uid=${uid}` : `/sign-in?uid=${uid}`,
}
```

| Field           | Type                      | Notes                                                        |
| --------------- | ------------------------- | ------------------------------------------------------------ |
| `uid`           | `string`                  | The interaction identifier                                   |
| `promptName`    | `string`                  | `'login'` or `'consent'`                                     |
| `promptReasons` | `readonly string[]`       | Why the prompt fired, from `oidc-provider`                   |
| `clientId`      | `string`                  | The requesting service provider                              |
| `params`        | `Record<string, unknown>` | The raw authorization request, including `prompt`, `max_age` |
| `error`         | `string \| undefined`     | Set only when returning after a failed login                 |

#### A page driving the flow

```tsx
// /sign-in?uid=...&prompt=login&client_id=...
const uid = searchParams.get('uid');
const base = `/oidc/interaction/${uid}`;

const details = await fetch(`${base}/details`, { credentials: 'include' }).then(r => r.json());
// => { prompt: { name: 'login' }, client: { name: 'Reporting' }, channels: ['password'], ... }

const res = await fetch(`${base}/login`, {
  method: 'POST',
  credentials: 'include',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ account, password }),
});

if (res.status === 401) return setError('Invalid account or password');

const { redirectTo } = await res.json();

location.assign(redirectTo);
```

The consent page is the same shape, reading `details.consent` and posting to `/consent` (or `/abort` on refusal):

```ts
// details.consent => { missingScopes, missingClaims, missingResourceScopes }
await fetch(`${base}/consent`, { method: 'POST', credentials: 'include', headers, body: JSON.stringify({}) });
```

An empty body grants everything the prompt lists. Naming `scopes` / `claims` / `resourceScopes` narrows the grant to the **intersection** of what was requested and what was chosen, so a page can never grant something the client did not ask for. Leaving out something the client requires means the prompt fires again on the retry, so only narrow deliberately.

#### When your login page runs its own flow

If the page authenticates by itself — a social sign-in, or your own GraphQL mutation — it does not need `/login`. Once it has established a member-base session, `POST .../session` closes the interaction:

```ts
await fetch(`${base}/session`, { method: 'POST', credentials: 'include' }).then(r => r.json());
```

A session whose `authTime` is later than the interaction's own issue time proves the member authenticated _during this flow_, which is exactly what `prompt=login` and `max_age` ask for. An older session falls back to the ordinary skip rules, so the relying party's demand for a fresh login is never silently voided. Without this endpoint the only route back is a full-page redirect to `/oidc/interaction/{uid}`, which loops forever under `prompt=login`.

#### Rendering HTML in-process instead

Serving the page from a URL is the intended arrangement, but `renderLogin` / `renderConsent` return HTML directly when that suits better. Each is used only when the matching `*PageUrl` is absent, so the resolution order is:

```
loginPageUrl    ->  renderLogin    ->  built-in login page    (+ warning)
consentPageUrl  ->  renderConsent  ->  built-in consent page  (+ warning)
```

Both receive the absolute path to post to, so the returned HTML never has to guess how a relative action resolves:

```ts
interaction: {
  renderLogin: ({ uid, channels, error, submitUrl }) => `
    <form method="post" action="${submitUrl}">
      ${error ? `<p>${error}</p>` : ''}
      <input name="account"><input name="password" type="password">
      <button>Sign in</button>
    </form>`,

  renderConsent: ({ uid, clientId, clientName, missingScopes, missingClaims, missingResourceScopes, submitUrl, abortUrl }) => `
    <h1>${clientName} wants access</h1>
    <ul>${missingScopes.map(s => `<li>${s}</li>`).join('')}</ul>
    <form method="post" action="${abortUrl}"><button>Deny</button></form>
    <form method="post" action="${submitUrl}"><button>Allow</button></form>`,
}
```

A form submitted this way arrives with `Accept: text/html` and therefore gets a `303`, so no JavaScript is required.

#### The built-in pages

When neither option is configured, a plain built-in page is served and a warning is logged the first time it is reached. They exist so the endpoint is usable the moment it is mounted, and are **not** intended for production — no branding, no translations. Consent falling back to a page is a change from earlier versions, which answered `400` and simply failed the authorization.

Both are exported if you want to start from them:

```ts
import {
  renderDefaultLoginPage,
  renderDefaultConsentPage,
  escapeHtml,
} from '@rytass/member-base-nestjs-module/oidc-provider';
```

#### Types

Everything the interaction layer exchanges is exported from the same entry point, so a page or a custom renderer can be typed against it rather than against `unknown`:

| Type                         | Describes                                                          |
| ---------------------------- | ------------------------------------------------------------------ |
| `OidcInteractionDetailsView` | The `GET /details` response                                        |
| `OidcConsentBody`            | The `POST /consent` body                                           |
| `OidcAbortBody`              | The `POST /abort` body                                             |
| `OidcInteractionPageUrl`     | `loginPageUrl` / `consentPageUrl` — a string or a function         |
| `OidcInteractionPageParams`  | What the function form of those options receives                   |
| `OidcLoginRenderParams`      | What `renderLogin` receives                                        |
| `OidcConsentRenderParams`    | What `renderConsent` receives                                      |
| `OidcPromptDetails`          | `missingOIDCScope` / `missingOIDCClaims` / `missingResourceScopes` |

```ts
import type {
  OidcInteractionDetailsView,
  OidcConsentBody,
  OidcConsentRenderParams,
} from '@rytass/member-base-nestjs-module/oidc-provider';

const details: OidcInteractionDetailsView = await fetch(`${base}/details`, {
  credentials: 'include',
}).then(r => r.json());
```

### Administering service providers

Registering a client is a management operation, so the module ships it as a **service and no endpoint**: `OidcClientService` is exported by `MemberBaseOidcProviderModule` and nothing is reachable until your application decides to expose it. That keeps the transport (REST, GraphQL, a CLI, a seeding script), the route, the payload shape and the permission name yours — a GraphQL-only application gains no REST surface it did not ask for.

| Method                             | Returns                      | Notes                                                                       |
| ---------------------------------- | ---------------------------- | --------------------------------------------------------------------------- |
| Method                             | Returns                      | Notes                                                                       |
| ---------------------------------- | ---------------------------- | --------------------------------------------------------------------------- |
| `list()`                           | `OidcClientView[]`           | Newest first, never includes the stored secret                              |
| `findOne(clientId)`                | `OidcClientView \| null`     | For nullable lookups                                                        |
| `get(clientId)`                    | `OidcClientView`             | Throws `OidcClientNotFoundError`                                            |
| `create(input)`                    | `CreatedOidcClient`          | The generated secret is readable **once**, here; `null` for a public client |
| `update(clientId, input, options)` | `OidcClientView`             | `mode: 'replace'` (default) or `'merge'`; never touches the secret          |
| `rotateSecret(clientId)`           | `{ clientId, clientSecret }` | Explicit, never a side effect of an edit                                    |
| `remove(clientId)`                 | `OidcClientView`             | Soft removes, and returns what was removed                                  |
| `restore(clientId)`                | `OidcClientView`             | Brings a removed client back, secret and all                                |

`OidcClientView` is the entity minus `clientSecret`, plus `hasSecret: boolean`. Pass `confidential: false` to `create` to register a public client that authenticates with PKCE alone.

#### Replace or merge

`update` defaults to replacing the record, which is right for a PUT and wrong for an edit form that forgot to submit a field — the field is cleared, and the symptom (`invalid_client`) looks nothing like the cause (a missing `grant_types`). Pass `mode: 'merge'` to leave omitted fields alone:

```ts
await this.oidcClientService.update(clientId, { name: 'Renamed' }, { mode: 'merge' });
```

Validation runs against the merged result either way, so a patch cannot produce a combination a full replace would have rejected.

#### What is rejected before it reaches the database

Three checks are built in, because without them the failure is either silent corruption or an `invalid_client` with nothing wrong visible in the table:

| Rejected                                                      | Raises                              | Why                                                            |
| ------------------------------------------------------------- | ----------------------------------- | -------------------------------------------------------------- |
| A comma in `redirectUris` / `postLogoutRedirectUris`          | `InvalidOidcRedirectUriError`       | The columns are `simple-array`; the uri would be stored as two |
| A fragment in `redirectUris`                                  | `InvalidOidcRedirectUriError`       | Forbidden by OIDC Core 3.1.2.1                                 |
| `responseTypes` with `code` but no `authorization_code` grant | `InconsistentOidcClientGrantsError` | Every request from that client answers `invalid_client`        |
| An id already held by a live client                           | `OidcClientAlreadyExistsError`      | `save` on an existing key overwrites it, secret and all        |
| An id held by a removed client                                | `OidcClientIdRetiredError`          | `clientId` is the primary key and removal is soft              |
| A public client while `allowPublic: false`                    | `PublicOidcClientNotAllowedError`   | The deployment registers confidential clients only             |

Use `restore(clientId)` rather than reusing a retired id. Every one of these extends `BadRequestException` and carries a `code`, so a resolver can map them to whatever its transport expects:

| Error                               | `code` |
| ----------------------------------- | ------ |
| `OidcClientNotFoundError`           | 114    |
| `OidcClientAlreadyExistsError`      | 115    |
| `OidcClientIdRetiredError`          | 116    |
| `PublicOidcClientNotAllowedError`   | 117    |
| `InvalidOidcRedirectUriError`       | 118    |
| `InconsistentOidcClientGrantsError` | 119    |

All six are exported from `@rytass/member-base-nestjs-module/oidc-provider`.

Anything beyond those three is your policy, not this module's, and goes in `clients.validate`:

```ts
MemberBaseOidcProviderModule.forRoot({
  issuer: 'https://idp.example.com/oidc',
  clients: {
    allowPublic: false, // a deployment-level "every client is confidential"
    validate: (input, { operation, clientId, existing }) => {
      if (input.redirectUris?.some(uri => !uri.startsWith('https://'))) {
        throw new BadRequestException('redirect uris must be https');
      }
    },
  },
});
```

The hook receives the complete state about to be written — on a merge that is the merged result — so it never has to reconstruct what the record will look like.

#### Encrypting `client_secret` at rest

The column cannot be hashed: `client_secret_basic` is compared against the plaintext by oidc-provider, and `client_secret_jwt` uses it as an HMAC key. Reversible encryption is the only option that keeps the protocol working, and `clients.secretCipher` keeps the key out of this package:

```ts
interface OidcSecretCipher {
  encrypt(plain: string): string | Promise<string>;
  decrypt(stored: string): string | Promise<string>;
}
```

Either may be async, so a Vault Transit or KMS call is as valid an implementation as local AES. It is called in exactly two places: `create` / `rotateSecret` before the value is stored, and the adapter before the metadata reaches oidc-provider. `list`, `get` and `findOne` never touch the column, so they never call it.

A local AES-256-GCM implementation, with a version prefix so a future key rotation can tell old ciphertext apart:

```ts
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

const key = Buffer.from(process.env.OIDC_CLIENT_SECRET_KEY, 'base64'); // 32 bytes

clients: {
  secretCipher: {
    encrypt: plain => {
      const iv = randomBytes(12);
      const cipher = createCipheriv('aes-256-gcm', key, iv);
      const body = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);

      return ['v1', iv, cipher.getAuthTag(), body].map(part => part.toString('base64url')).join('.');
    },
    decrypt: stored => {
      const [version, iv, tag, body] = stored.split('.');

      if (version !== 'v1') throw new Error(`Unknown client secret cipher version: ${version}`);

      const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64url'));

      decipher.setAuthTag(Buffer.from(tag, 'base64url'));

      return Buffer.concat([decipher.update(Buffer.from(body, 'base64url')), decipher.final()]).toString('utf8');
    },
  },
}
```

The column is `text`, so ciphertext length is not a consideration — local AES, Vault Transit's `vault:v1:…` and a KMS blob all fit.

One thing to know: **a secret that cannot be decrypted throws.** Returning nothing would answer `invalid_client` on every request with a perfectly normal-looking row, so the adapter raises instead, naming the client.

Turning it on does **not** migrate rows already stored in plaintext: their decrypt fails on the next token request. Rotate every existing client's secret when you enable it.

Expose the service under whichever guard your application already uses:

```ts
@Resolver()
export class OidcClientResolver {
  constructor(private readonly oidcClientService: OidcClientService) {}

  @AllowActions([['OidcClient', 'write']])
  @Mutation(() => OidcClientDto)
  async createOidcClient(@Args('input') input: CreateOidcClientArgs): Promise<OidcClientView> {
    return this.oidcClientService.create(input);
  }
}
```

### Authorization stays with each service provider

`findAccount` publishes identity claims only. **No roles are emitted.** This issuer answers _who a subject is_; what that subject may do is each service provider's decision, made against data it controls rather than a claim frozen into a token whose lifetime it cannot influence. Add identity attributes via `claims.extra`:

```ts
claims: {
  extra: async member => ({ name: member.name, email: member.email }),
}
```

### Session bridging

An application that is both an issuer and a resource server has two session concepts. The bridge is on by default and keeps them consistent:

| Direction                  | Behaviour                                                                                              |
| -------------------------- | ------------------------------------------------------------------------------------------------------ |
| Issuer to local            | A successful interaction login also sets the member-base cookies                                       |
| Local to issuer            | An existing member-base session satisfies the login prompt, if that session is still open              |
| Local to issuer, on demand | `POST /oidc/interaction/:uid/session` closes the prompt from a session your own login flow established |
| Logout                     | Clears both, and revokes the member-base session behind the refresh cookie                             |

"Still open" is checked against `member_sessions` through the access token's `sid`. An access token outlives a logout by up to its own lifetime, which is acceptable for ordinary requests but not here: an OIDC login started from it would yield an issuer session and relying-party tokens that live far longer, and that no member-base revocation can reach. A token without a `sid` — one issued before sessions existed — never stands in. `readLocalSession(req)` still returns the claims without this check; `readActiveLocalSession(req)` is the checked one.

Two request parameters are always honoured, because ignoring them would void the relying party's own security decision:

- `prompt=login` — always shows the login page, whatever local session exists
- `max_age` — a session older than the client accepts cannot stand in; a token predating the `authTime` claim can never satisfy it and fails closed. `max_age=0` is treated as `prompt=login`.

Requires `cookieMode: true`; a redirect-based login cannot hand a header-bearer token to a browser, and a warning is logged if the combination is misconfigured.

### Operational notes

- **JWKS**: omitting `jwks` generates an ephemeral key with a loud warning. Every restart invalidates issued tokens and multiple instances sign with different keys — development only.
- **Bundlers cannot see this dependency.** `oidc-provider` is ESM-only and is loaded through an opaque dynamic import, so it will not appear in a generated `package.json` (Nx `generatePackageJson`). List it in your application's own dependencies; a missing install fails at boot with an explicit message rather than mysteriously at runtime.
- **Payload sweep**: `oidc-provider` never deletes expired artefacts. A sweep runs hourly by default (`purgeIntervalSeconds`); set it to `0` and drive `OidcMaintenanceService.purgeExpired()` from your own scheduler.
- **Consent**: defaults to each client's own `skipConsent` column, so a third-party client never has consent granted on its behalf. Override with `interaction.autoConsent`. Anything not auto-consented goes to `interaction.consentPageUrl` — see [The interaction API](#the-interaction-api).
- **Grants answer the whole prompt.** Scopes, claims and resource scopes are all granted together, and an existing grant is extended rather than replaced. Granting only the scope would leave the claims outstanding, the prompt would fire again on the retry, and the flow would become a redirect loop rather than a clean failure.
- PKCE is required for every client.

## Authenticating Against an LDAP Directory

Shipped behind its own entry point so `ldapts` is only needed by applications that actually talk to a directory.

```bash
npm install ldapts   # optional peer dependency
```

```ts
import { LdapAuthProvider } from '@rytass/member-base-nestjs-module/ldap';

MemberBaseModule.forRoot({
  authProviders: [
    new LdapAuthProvider({
      url: 'ldaps://dc.corp.local',
      bindDN: 'CN=svc-account,OU=Service,DC=corp,DC=local',
      bindPassword,
      baseDN: 'DC=corp,DC=local',
      accountAttribute: 'sAMAccountName', // or userPrincipalName
    }),
  ],
});

const { member } = await gateway.authenticate('ldap', { account, password });
```

The password is never stored or hashed locally — the service account locates the user, then the user's own DN is bound with the supplied password.

Behaviour worth knowing:

- The local binding is keyed on `objectGUID`, not the account name, so renaming an account in the directory does not orphan its member.
- A typed `DOMAIN\account` has its NetBIOS prefix stripped; `sAMAccountName` cannot contain a backslash, so passing it through verbatim would fail a perfectly valid login. UPNs pass through untouched.
- Filter values are escaped (RFC 4515), so an account containing `*` or `(` is matched literally instead of altering the filter.
- An empty password is rejected before any bind is attempted — many directories treat a bind with no password as an anonymous bind and accept it.
- Accounts flagged disabled in `userAccountControl` are rejected before the password is verified (`rejectDisabledAccounts: false` to opt out).

### Reading the directory without a login

A directory is a source of truth for attributes, not only for passwords. These are plain queries — **nothing is scheduled and nothing runs unless you call it**:

```ts
import { isDirectoryProvider } from '@rytass/member-base-nestjs-module';
import { LdapAuthProvider } from '@rytass/member-base-nestjs-module/ldap';

const provider = gateway.getProvider('ldap');

// Portable: works against any directory source, so it takes no dialect.
if (isDirectoryProvider(provider)) {
  await provider.findUser('wangxx'); // by account attribute
  await provider.findAllUsers(); // everything the provider is configured to see

  // Map an entry onto the identity shape the gateway consumes, so a
  // reconciliation job and a login share one attribute mapping.
  const identity = provider.toIdentity(entry);
}

// LDAP-specific: a search base, an RFC 4515 filter and findByDn are this
// directory's dialect, not the shared contract's, so reaching them means
// holding the concrete provider. That is the point — passing an LDAP filter
// means you already know an LDAP directory is answering.
if (provider instanceof LdapAuthProvider) {
  await provider.findAllUsers({ baseDN: 'OU=Active,DC=corp,DC=local', filter: '(objectClass=user)' });
  await provider.findByDn('CN=Wang,OU=Users,DC=...');
}
```

`toIdentity` surfaces `attributes.disabled`, so a reconciliation job can act on accounts that were disabled in the directory out-of-band.

### Writing directory attributes back (opt-in)

By default a login **never** writes directory attributes to the member: that costs a write per authentication, and which fields a directory may overwrite is an application decision. Opt in with `syncOnAuthenticate`:

```ts
MemberBaseModule.forRoot({
  syncOnAuthenticate: async ({ identity, member, provisioned }) => {
    await memberRepo.update(member.id, {
      name: identity.attributes?.name as string,
      department: identity.attributes?.department as string,
    });
  },
});
```

The same hook runs when directory entries are fed through `gateway.resolve()`, so a scheduled reconciliation reuses the login path rather than duplicating it:

```ts
// Your application owns the schedule — interval, pacing and failure handling
// are its decisions, so no scheduler ships in this module.
@Cron(CronExpression.EVERY_HOUR)
async reconcile(): Promise<void> {
  const entries = await provider.findAllUsers();

  for (const entry of entries) {
    await gateway.resolve(provider.toIdentity(entry));
  }
}
```

`provisioned` tells the handler whether the member was just created or already existed.

### Subpath isolation

An application that never imports `@rytass/member-base-nestjs-module/ldap` never resolves that module, so `ldapts` is never required and its absence is not an error. This is a property of module resolution rather than bundler tree-shaking — backend builds externalize `node_modules` and do not tree-shake them at all — and is covered by a regression test.

## Authenticating Against an OIDC Issuer

`OidcAuthProvider` makes this module a relying party for any standards-compliant OIDC issuer. Unlike the bundled OAuth2 flows it performs discovery, uses PKCE, and verifies the id token signature, issuer, audience and nonce before trusting any claim.

```ts
import { OidcAuthProvider } from '@rytass/member-base-nestjs-module';

MemberBaseModule.forRoot({
  authProviders: [
    new OidcAuthProvider({
      channel: 'corp-idp',
      issuer: 'https://idp.example.com/oidc', // discovery target
      clientId,
      clientSecret,
      redirectUri: 'https://app.example.com/auth/callback',
      scope: ['openid', 'profile', 'email'],
    }),
  ],
});
```

The provider is stateless, so the application decides where the per-attempt secrets live:

```ts
// 1. Start the flow — persist the returned values (a signed cookie works well)
const request = await gateway.getProvider('corp-idp').createAuthorizationRequest();

res.cookie('oidc_tx', JSON.stringify(request), { httpOnly: true, maxAge: 600_000 });
res.redirect(request.url);

// 2. On the callback — validate state yourself, then hand the secrets back
const tx = JSON.parse(req.cookies.oidc_tx);

if (tx.state !== req.query.state) throw new BadRequestException('Invalid state');

const { member } = await gateway.handleCallback('corp-idp', {
  code: String(req.query.code),
  codeVerifier: tx.codeVerifier,
  nonce: tx.nonce,
});
```

### Certificate client authentication (`private_key_jwt`)

A client secret is a shared password: it travels on every token exchange, it is readable wherever it is stored, and it expires. A certificate replaces it with a signature — the private key never leaves the process, and the issuer verifies it against a public certificate you uploaded once.

```ts
import { readFileSync } from 'node:fs';
import { OidcAuthProvider } from '@rytass/member-base-nestjs-module';

new OidcAuthProvider({
  channel: 'corp-idp',
  issuer: 'https://idp.example.com/oidc',
  clientId,
  clientCertificate: {
    certificate: readFileSync(certPath, 'utf8'), // PEM of the registered public certificate
    privateKey: readFileSync(keyPath, 'utf8'), // PEM of the matching key
  },
  redirectUri: 'https://app.example.com/auth/corp-idp/callback',
});
```

`clientSecret` and `clientCertificate` are mutually exclusive, and supplying both throws at construction rather than picking one — which of the two is in use should not be a question you answer by reading this package's source.

Each token exchange signs a fresh assertion ([RFC 7523](https://datatracker.ietf.org/doc/html/rfc7523#section-3)): `iss` and `sub` are the client id, `jti` is new every time, and `exp` is two minutes out. Nothing is cached, so the provider stays as stateless as it is with a secret and an application can still run more than one instance.

One detail that matters when `internalBaseUrl` is set: **the assertion is addressed to the token endpoint the issuer publishes**, not to the internal address the request is actually sent to. The audience is what the issuer checks the assertion against, so a back-channel rewrite must not reach it.

#### On Microsoft Entra this is close to mandatory

Microsoft caps a client secret's lifetime: "[Client secret lifetime is limited to two years (24 months) or less. You can't specify a custom lifetime longer than 24 months](https://learn.microsoft.com/en-us/entra/identity-platform/how-to-add-credentials)" — there is no never-expiring option, and the same page says secrets "should **not be used** in production environments". Every secret-based Entra integration therefore has a scheduled outage built into it: on expiry day, logins simply stop.

`EntraAuthProvider` takes the certificate once, at the top level, and both halves inherit it:

```ts
import { EntraAuthProvider } from '@rytass/member-base-nestjs-module/entra';

new EntraAuthProvider({
  channel: 'entra',
  tenantId,
  // One registered certificate, both halves. Either may override it.
  clientCertificate: {
    certificate: readFileSync(certPath, 'utf8'),
    privateKey: readFileSync(keyPath, 'utf8'),
  },
  auth: { clientId, redirectUri: 'https://app.example.com/auth/entra/callback' },
  directory: { clientId },
});
```

The two halves talk to two different hosts with two sets of permissions, but nothing stops one certificate serving both — and writing the same PEM into two places is how they drift apart at the next rotation. A deployment that really does use two application registrations can still give either half its own `clientCertificate`, which wins over the inherited one.

Mixing is allowed too: a certificate on one half and a secret on the other is a valid, if temporary, state while you migrate.

#### When `invalid_client` is all you get back

Entra answers every failed certificate authentication with a bare `invalid_client` and no reason. There are two common causes and they look identical from the outside:

1. **The certificate was never uploaded to that application registration.** Nothing in this process can detect it.
2. **The certificate and the private key are not a pair.** Both files are valid PEM, the assertion signs perfectly well, and the issuer rejects it.

The second is knowable locally, so it is checked when the provider is constructed rather than on the first login — a deployment mistake should fail at deploy time, not at whatever hour someone first tries to sign in. If that check passes and you are still seeing `invalid_client`, the first cause is what remains, and the error message says so.

You never supply a thumbprint. The assertion needs the base64url SHA-256 of the certificate's DER encoding (`x5t#S256`), portals display thumbprints in more than one hash and encoding, and pasting the wrong one produces a correct-looking assertion and an `invalid_client` with nothing to debug. It is computed from the certificate you pass.

### Back-channel calls on an internal address

When this application runs next to the issuer — a sidecar container, a service on the same cluster — routing server-to-server calls through the public hostname leaves and re-enters the network for no reason, and often does not resolve at all.

```ts
new OidcAuthProvider({
  channel: 'corp-idp',
  issuer: 'https://idp.example.com/oidc', // public identity, appears in the id token
  internalBaseUrl: 'http://localhost:4530/oidc', // where back-channel calls actually go
  // ...
});
```

Discovery, token exchange, JWKS and userinfo are rewritten by replacing the issuer prefix. Two things deliberately do not change:

- **The authorization URL is never rewritten** — the browser has to reach the public address.
- **The issuer is still validated against its public identifier** — the discovery document must declare the public issuer even when served from the internal address, otherwise id token verification would break.

Endpoints the issuer publishes on a different origin are left untouched rather than blindly redirected.

Notes:

- `identifierClaim` defaults to `sub`, the only claim an issuer guarantees is stable. Pointing it at `email` makes the binding follow a mutable value and defers `identifierVerified` to the `email_verified` claim.
- Signature algorithms are pinned to the asymmetric families. An issuer cannot downgrade to HMAC and have its own public key accepted as a shared secret.
- Signing keys are cached and refetched on a `kid` miss, so key rotation needs no restart. A failed discovery is never cached.
- No extra dependency: id tokens are verified with Node's built-in JWK support.

## Authenticating Against Microsoft Entra ID

Entra is two systems wearing one name, and the split is the thing to understand before configuring anything:

| Concern      | Signing a user in                          | Reading the directory                              |
| ------------ | ------------------------------------------ | -------------------------------------------------- |
| Host         | `login.microsoftonline.com/{tenant}/v2.0`  | `graph.microsoft.com/v1.0`                         |
| Protocol     | OpenID Connect authorization code + PKCE   | OAuth2 client credentials                          |
| Credential   | client id + secret + a registered redirect | client id + secret + application permissions       |
| Prerequisite | the redirect uri is registered             | `User.Read.All` / `Group.Read.All` + admin consent |

An LDAP directory needs no such split — one bind answers both — so `EntraAuthProvider` puts them back together behind a single channel, and each half is also usable alone.

Everything runs on Node's built-in `fetch` and the `jsonwebtoken` peer this package already requires. **No `@azure/msal-node`, no `@microsoft/microsoft-graph-client`, nothing new to install.**

```ts
import { EntraAuthProvider } from '@rytass/member-base-nestjs-module/entra';

MemberBaseModule.forRoot({
  authProviders: [
    new EntraAuthProvider({
      channel: 'entra',
      tenantId: '11111111-2222-3333-4444-555555555555',
      auth: {
        clientId: process.env.ENTRA_CLIENT_ID!,
        clientSecret: process.env.ENTRA_CLIENT_SECRET!,
        redirectUri: 'https://app.example.com/auth/entra/callback',
      },
      // Omit this block to register Entra as a login source only.
      directory: {
        clientId: process.env.GRAPH_CLIENT_ID!,
        clientSecret: process.env.GRAPH_CLIENT_SECRET!,
      },
    }),
  ],
});
```

The two halves may share one app registration or use two. They are configured separately because the permissions are granted separately, and because a deployment that only reads the directory has no redirect uri to register.

### App registration prerequisites

In **Microsoft Entra admin center → App registrations**:

1. **For the login half** — under _Authentication_, add a **Web** platform and register the redirect uri exactly as configured (`https://app.example.com/auth/entra/callback`). Under _Certificates & secrets_, create a client secret.
2. **For the directory half** — under _API permissions_, add **Application permissions** (not delegated) for Microsoft Graph: `User.Read.All`, plus `Group.Read.All` if `includeGroups` stays on. Then press **Grant admin consent**; without it every Graph call answers `403` no matter how correct the credential is.
3. Note the **Directory (tenant) ID** and the **Application (client) ID** from _Overview_.

A certificate credential replaces the secret on the directory half:

```ts
directory: {
  clientId,
  clientCertificate: {
    certificate: readFileSync(certPath, 'utf8'), // PEM of the registered public certificate
    privateKey: readFileSync(keyPath, 'utf8'), // PEM of the matching key
  },
}
```

The **certificate** is supplied rather than a thumbprint. The assertion needs the base64url SHA-256 of the certificate's DER encoding ([`x5t#S256`, signed `PS256`](https://learn.microsoft.com/en-us/entra/identity-platform/certificate-credentials)), the portal displays thumbprints in more than one hash and encoding, and pasting the wrong one produces a correct-looking assertion and an `invalid_client` with nothing to debug. It is computed for you.

**`tenantId` must be the tenant GUID.** `common` and `organizations` are not supported: the id token's issuer differs per tenant, and this module pins issuer validation rather than trusting whatever the token declares. A verified domain name (`contoso.onmicrosoft.com`) also fails, because the discovery document declares the GUID form — pass `auth.issuer` explicitly if you need to override the derived value.

### Using one half on its own

The two halves are independent. Register only the composite's `auth` block and Entra is a login source with no Graph permissions at all; construct `EntraDirectoryProvider` directly and you get a reader for an application that signs users in some other way.

```ts
import { EntraDirectoryProvider } from '@rytass/member-base-nestjs-module/entra';

// Directory only. Not an AuthenticationProvider — it does not go in
// `authProviders`, and no password or token ever reaches it.
export const directory = new EntraDirectoryProvider({
  tenantId,
  clientId: process.env.GRAPH_CLIENT_ID!,
  clientSecret: process.env.GRAPH_CLIENT_SECRET!,
  channel: 'entra', // the channel its identities are bound under
});

const entries = await directory.findAllUsers({ filter: 'accountEnabled eq true' });
```

`channel` matters even here: `gateway.resolve()` keys the local binding on `(channel, identifier)`, so a directory reporting a channel no registered `AuthenticationProvider` serves writes rows no login will ever match. Give it the same channel the login half uses.

### Options reference

`EntraAuthProviderOptions` — the composite:

| Option             | Type                             | Default                             | Purpose                                        |
| ------------------ | -------------------------------- | ----------------------------------- | ---------------------------------------------- |
| `tenantId`         | `string`                         | —                                   | Directory (tenant) id. Must be the GUID        |
| `channel`          | `string`                         | `'entra'`                           | Channel both halves answer for                 |
| `auth`             | `EntraAuthOptions`               | —                                   | The OpenID Connect half                        |
| `directory`        | `EntraCompositeDirectoryOptions` | —                                   | The Graph half; omit for a login-only provider |
| `authorityBaseUrl` | `string`                         | `https://login.microsoftonline.com` | National clouds                                |
| `graphBaseUrl`     | `string`                         | `https://graph.microsoft.com`       | National clouds                                |

`auth` (`EntraAuthOptions`):

| Option                     | Type                     | Default                        | Purpose                                                            |
| -------------------------- | ------------------------ | ------------------------------ | ------------------------------------------------------------------ |
| `clientId`                 | `string`                 | —                              | Application (client) id                                            |
| `clientSecret`             | `string`                 | —                              | Omit for a public client using PKCE alone                          |
| `redirectUri`              | `string`                 | —                              | Must match the registered redirect uri exactly                     |
| `scope`                    | `string[]`               | `['openid','profile','email']` | Requested scopes                                                   |
| `identifierClaim`          | `string`                 | `'oid'`                        | Claim the local binding is keyed on — see below for why not `sub`  |
| `accountClaim`             | `string`                 | —                              | Claim carrying the account name, for a sAMAccountName-keyed tenant |
| `usePKCE`                  | `boolean`                | `true`                         | RFC 7636                                                           |
| `fetchUserinfo`            | `boolean`                | `false`                        | Merge userinfo claims into the identity                            |
| `extraAuthorizationParams` | `Record<string, string>` | —                              | `prompt`, `login_hint`, `domain_hint`, `acr_values`…               |
| `issuer`                   | `string`                 | derived from `tenantId`        | Override only when the derived issuer is wrong                     |
| `internalBaseUrl`          | `string`                 | —                              | Route back-channel calls through another origin                    |

`directory` (`EntraDirectoryOptions` minus what the composite supplies):

| Option              | Type                                                | Default               | Purpose                                                               |
| ------------------- | --------------------------------------------------- | --------------------- | --------------------------------------------------------------------- |
| `clientId`          | `string`                                            | —                     | May differ from the auth half's                                       |
| `clientSecret`      | `string`                                            | —                     | One of secret or certificate is required                              |
| `clientCertificate` | `{ certificate: string; privateKey: string }`       | —                     | Both PEM; see below                                                   |
| `accountAttribute`  | `'userPrincipalName' \| 'onPremisesSamAccountName'` | `'userPrincipalName'` | Which attribute `attributes.account` reports                          |
| `includeGroups`     | `boolean`                                           | `true`                | Costs one request per user; see the note under Reading the tenant     |
| `extraAttributes`   | `string[]`                                          | `[]`                  | Appended to the default `$select`, and passed through to `attributes` |
| `maxRetries`        | `number`                                            | `3`                   | Retries on `429` and `5xx`                                            |
| `maxRetryDelayMs`   | `number`                                            | `30000`               | Longest a request is held open waiting out a throttle                 |

### Why `identifierClaim` defaults to `oid`, not `sub`

`OidcAuthProvider` defaults to `sub`, the only claim a generic issuer guarantees is stable. Entra is not a generic issuer: **its `sub` is pairwise.** The same person receives a different `sub` in every application, by design.

That makes `sub` unusable as the key a local member is bound to. The binding still works — right up to the moment anything else has to recognise the same person:

- a Graph query returns `id`, which is not the `sub` any application saw;
- a second application in the same tenant binds the same person under a different value;
- an export, an audit, a support request that starts from "who is this account in Entra" has nothing to join on.

`oid` is the object id of the user **in this tenant**: immutable across renames, mailbox moves and UPN changes, identical in every application, and the exact value `EntraDirectoryProvider` binds on — so a login and a directory sync resolve to one member instead of two.

`identifierVerified` is `true` for an `oid`-based identity. The tenant asserts it; unlike an email address there is nothing for a user to claim.

### Reading the tenant

The directory half is a plain reader. **Nothing is scheduled**, nothing is written back, and no upsert or deactivation policy is implied — exactly as for LDAP.

```ts
import { isDirectoryProvider } from '@rytass/member-base-nestjs-module';
import { EntraDirectoryProvider } from '@rytass/member-base-nestjs-module/entra';

const provider = gateway.getProvider('entra');

// Portable: no dialect, so this works whichever directory answers.
if (isDirectoryProvider(provider)) {
  await provider.findUser('wang@corp.com'); // by userPrincipalName or object id
  await provider.findAllUsers(); // the whole tenant

  await gateway.resolve(provider.toIdentity(entry)); // same path a login takes
}

// Graph-specific: `$filter` is OData, which only this directory understands, so
// passing one means holding the provider that speaks it. `EntraAuthProvider`
// exposes its Graph half as `.directory`.
const directory = provider instanceof EntraDirectoryProvider ? provider : entraAuthProvider.directory;

await directory?.findAllUsers({ filter: 'accountEnabled eq true' });
await directory?.findChangedUsers(storedCursor);
```

Absorbed inside the provider, so a caller never writes them:

- **Access tokens** are acquired with client credentials, cached, and renewed a minute before expiry; a `401` drops the cached token and replays the request once.
- **Paging** follows `@odata.nextLink` to the end of the collection. A caller that stopped at the first page would reconcile against a truncated directory.
- **Throttling** honours `Retry-After` on a `429` and falls back to exponential backoff on a `5xx` that carries none. `maxRetries` (3) and `maxRetryDelayMs` (30 s) are configurable and deliberately conservative.
- **Groups** need a second trip — Graph's `/users` does not include `memberOf`, and `$expand` is not a shortcut: on a directory object it returns [at most 20 objects with no `@odata.nextLink`](https://learn.microsoft.com/en-us/graph/known-issues#some-limitations-apply-to-query-parameters), so a user in more groups comes back **silently truncated with no way to detect it**. Memberships are therefore resolved one request per user through the paged `/memberOf/microsoft.graph.group` cast — on every path, so the same person always yields the same groups. That is genuinely expensive over a whole tenant; `includeGroups: false` is the way out when the application does not need groups, and `findChangedUsers` is the way to avoid re-reading the whole directory.
- **Eventual consistency** — a listing with a `filter` sends `ConsistencyLevel: eventual` and `$count=true`, which several OData operators require and without which Graph answers `400`.

When a Graph call cannot be recovered, the provider raises `DirectoryRequestFailedError` (code `125`, a 500). It carries `upstreamStatus` — Graph's own status, not the one this exception answers with — and `detail` from Graph's error body, so a throttled tenant can be told from a missing admin consent without turning on request logging. A throttle asking for longer than `maxRetryDelayMs` also carries `retryAfterMs`, which is the signal to reschedule rather than retry:

```ts
import { DirectoryRequestFailedError } from '@rytass/member-base-nestjs-module';

try {
  await provider.findAllUsers();
} catch (error) {
  if (error instanceof DirectoryRequestFailedError && error.retryAfterMs) {
    return scheduleAgainIn(error.retryAfterMs); // your scheduler, not this module's
  }

  throw error;
}
```

Directory roles are dropped from `attributes.groups`, and the check **fails closed**: an entry counts as a group only when it says it is one, never merely because it does not say otherwise. They arrive through the same `memberOf` collection, and letting "Global Administrator" appear where a group membership check reads would be a quiet authorization bug.

### Attribute mapping

Aligned with `LdapAuthProvider.toIdentity` **by meaning, not by field name**, so one `syncOnAuthenticate` handler serves both directories.

| `AuthenticatedIdentity` | Graph source                  | LDAP counterpart                  |
| ----------------------- | ----------------------------- | --------------------------------- |
| `identifier`            | `id` (objectId / `oid`)       | `objectGUID`                      |
| `attributes.account`    | `userPrincipalName`           | `sAMAccountName`                  |
| `attributes.name`       | `displayName`                 | `displayName`                     |
| `attributes.email`      | `mail` ?? `userPrincipalName` | `mail`                            |
| `attributes.disabled`   | `accountEnabled === false`    | `userAccountControl` disabled bit |
| `attributes.title`      | `jobTitle`                    | `title`                           |
| `attributes.department` | `department`                  | `department`                      |
| `attributes.groups`     | `memberOf[].displayName`      | `memberOf` DN → CN                |

The login path fills in the same `account`, `name` and `email` from the id token's standard claims, alongside every raw claim. One exception: **the id token's `groups` claim is left exactly as Entra sent it** and is never mapped onto `attributes.groups`. When the optional claim is configured Entra emits group _object ids_ there, while the directory reports _display names_ — writing both under one key would make a group check silently depend on which path produced the identity.

### Attributes this module does not map

The table above is the whole of what gets a name of its own. Everything else a directory carries — an employee number, a cost centre, a site code, a contract end date — reaches the application **unmapped and uninterpreted**, because what any of those _mean_ is the application's business and not this module's. There is no option for an employee-number field here, and there will not be one.

Both paths deliver it, by different routes.

**On the login path, nothing is needed.** Every raw id token claim is already spread onto `attributes` under the name the issuer used:

```ts
syncOnAuthenticate: async (identity) => {
  // Whatever the tenant emits, exactly as it was emitted.
  const employeeNo = identity.attributes?.['employee_no'];
},
```

Getting a claim _emitted_ is a tenant-side change — an optional claim, or a claims-mapping policy on the app registration — and once it is emitted this module carries it without being told about it.

**On the directory path, name it in `extraAttributes`.** Each attribute listed there is added to what is requested from the directory _and_ placed on `attributes` under the directory's own name:

```ts
directory: {
  // ...clientId and the credential
  extraAttributes: ['employeeId', 'employeeOrgData'],
},
```

```ts
import { isDirectoryProvider } from '@rytass/member-base-nestjs-module';

const provider = gateway.getProvider('entra');

if (isDirectoryProvider(provider)) {
  const entry = await provider.findUser('wang@corp.com');
  const { attributes } = provider.toIdentity(entry!);

  attributes?.employeeId; // 'E-00427'    — Graph's name, Graph's value
  attributes?.employeeOrgData; // { division: 'Hardware', costCenter: '4711' }
}
```

The same option, with the same behaviour, exists on `LdapAuthProvider`.

Three rules govern the passthrough:

- **Values are never coerced.** A Graph object stays an object; a multi-valued LDAP attribute stays an array. Which of those a given field is belongs to the directory's schema, and collapsing it would be this module deciding what the application's own field means.
- **Absent is not empty.** An attribute the entry does not carry is omitted rather than set to `undefined`, so `'employeeId' in attributes` answers _was it reported_ — which is what a `/users/delta` consumer needs, since an incremental entry carries only what changed. An attribute the directory reports as `null` or `''` is kept, because cleared-upstream and never-asked-for are different facts.
- **An extra attribute can never shadow a mapped one.** `extraAttributes: ['groups']` does not change what `attributes.groups` reports. Widening what is requested must not be able to change what an authorization check reads.

### Hybrid tenants: `onPremisesSamAccountName`

A tenant synchronised from on-premises AD by Entra Connect keeps `onPremisesSamAccountName` populated. An existing system that already stores `sAMAccountName` as its account key needs that value, or every member has to be re-keyed just to adopt Entra:

```ts
directory: { clientId, clientSecret, accountAttribute: 'onPremisesSamAccountName' }
```

Three consequences worth knowing:

- `findUser` switches from addressing `/users/{key}` directly to an OData `$filter`, because `onPremisesSamAccountName` is not an addressable key. That query needs the advanced query capability, which the provider sends for you.
- A cloud-only account has no `onPremisesSamAccountName` at all, so `attributes.account` falls back to the UPN rather than being empty.
- **The login path needs telling too.** No standard id token claim carries sAMAccountName; Entra emits it only if the app registration is configured to, under a name that configuration chooses. Left alone, a login reports the UPN while a directory sync reports sAMAccountName, and a `syncOnAuthenticate` handler writing `attributes.account` back flips the field between the two. Configure the optional claim and name it:

  ```ts
  auth: { clientId, clientSecret, redirectUri, accountClaim: 'onprem_sam_account_name' },
  directory: { clientId, clientSecret, accountAttribute: 'onPremisesSamAccountName' },
  ```

  A warning is logged once per provider if the directory is keyed on sAMAccountName and no `accountClaim` is set.

The **binding is still keyed on the object id** either way. `accountAttribute` only decides what `attributes.account` reports.

### Incremental sync with `/users/delta`

LDAP has no incremental read, so the shared interface is a full listing. Entra does, and pulling an entire tenant to find the three accounts disabled overnight is mostly waste:

```ts
import { isDirectoryProvider } from '@rytass/member-base-nestjs-module';

const provider = gateway.getProvider('entra');

// Two probes, matching how the gateway itself checks `authenticate` and
// `handleCallback`: the first asks "is this a directory", the second asks
// "can it answer incrementally". LDAP passes the first and not the second.
if (isDirectoryProvider(provider) && provider.findChangedUsers) {
  // Your application owns the schedule, the pacing and the failure handling.
  const { entries, removed, cursor } = await provider.findChangedUsers(storedCursor);

  for (const entry of entries) {
    await gateway.resolve(provider.toIdentity(entry));
  }

  for (const { id, reason } of removed) {
    // 'changed' = soft-deleted into the recycle bin, still restorable
    // 'deleted' = permanently gone
    await yourOwnPolicy(id, reason);
  }

  await persist(cursor); // <- your storage, not the provider's
}
```

- **A delta entry is a partial record.** Graph returns the id plus _at least_ what changed, so most fields are simply absent — and `toIdentity` leaves them `undefined` rather than inventing a value. In particular `attributes.disabled` is `undefined`, not `false`, when the page did not report `accountEnabled`; a reconciliation that mirrored a `false` there would re-enable suspended members on every unrelated change. Treat absent as "unchanged", not as "cleared", and merge rather than overwrite when writing back.
- Pass `null` on the first run: that walks the whole directory once and returns the first cursor.
- **The cursor is returned, never stored here.** That is the same statelessness rule `OidcAuthProvider` follows with the PKCE verifier, and it is what lets the application run more than one instance — a cursor cached inside a provider would be a per-process fact about a tenant-wide position. It is called `cursor` rather than `deltaToken` because it is opaque to the caller and the shared interface has to name it for what it does, not for Graph's spelling of it.
- The two `@removed` reasons are surfaced separately rather than collapsed into a boolean, because suspending a member and erasing a binding are different decisions and only the application can make them.
- **The `$select` sent on the first request is encoded into every cursor derived from it.** Changing `extraAttributes` later has no effect until the stored cursor is discarded and a full sync is run again.

### A reconciliation job, end to end

Everything above is a query. This is the shape of the job that uses them — **yours, not this module's**: the interval, the pacing, what a disabled account means, and whether a failure aborts the run are all decisions only the application can make.

```ts
import { Injectable } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import {
  AuthenticationGateway,
  DirectoryRequestFailedError,
  type DirectoryIdentityAttributes,
} from '@rytass/member-base-nestjs-module';
import type { EntraAuthProvider } from '@rytass/member-base-nestjs-module/entra';

@Injectable()
export class EntraReconciliation {
  constructor(
    private readonly gateway: AuthenticationGateway,
    private readonly cursors: CursorStore, // your storage
    private readonly members: MemberRepository, // your repository
  ) {}

  @Cron(CronExpression.EVERY_HOUR)
  async run(): Promise<void> {
    const provider = this.gateway.getProvider('entra') as EntraAuthProvider;
    const directory = provider.directory;

    if (!directory) return;

    const stored = await this.cursors.get('entra');

    try {
      const { entries, removed, cursor } = await directory.findChangedUsers(stored);

      for (const entry of entries) {
        const identity = directory.toIdentity(entry);
        const attributes = (identity.attributes ?? {}) as DirectoryIdentityAttributes;
        const { member } = await this.gateway.resolve(identity);

        // Merge, never overwrite: a delta entry reports what changed, so an
        // absent field means "not mentioned", not "cleared".
        await this.members.update(member.id, {
          ...(attributes.name === undefined ? {} : { name: attributes.name }),
          ...(attributes.disabled === undefined ? {} : { active: !attributes.disabled }),
        });
      }

      for (const { id, reason } of removed) {
        // Two different facts, so two different decisions — yours to make.
        await (reason === 'deleted' ? this.members.unbind('entra', id) : this.members.suspend('entra', id));
      }

      // Only after the whole batch succeeded. Storing it earlier would skip
      // the changes this run failed to apply.
      await this.cursors.set('entra', cursor);
    } catch (error) {
      if (error instanceof DirectoryRequestFailedError && error.retryAfterMs) {
        return; // the next scheduled run is the retry
      }

      throw error;
    }
  }
}
```

Three things worth copying rather than reinventing:

- **Persist the cursor last.** It marks "everything up to here is applied". Writing it before the batch succeeds silently drops whatever the failed run was carrying.
- **Merge attribute writes.** `attributes.disabled` is `undefined` when the delta page did not report `accountEnabled`, and treating that as `false` re-enables suspended members on any unrelated change.
- **`gateway.resolve()` is the same path a login takes**, so `autoProvision`, `linkExistingAccount` and `syncOnAuthenticate` apply here exactly as they do to an interactive sign-in. A reconciliation does not need its own copy of that policy.

### The attribute shape both directories agree on

`AuthenticatedIdentity.attributes` is an untyped bag — a channel may carry anything — but every directory source in this package maps onto the same keys so that one handler serves all of them. `DirectoryIdentityAttributes` writes that agreement down:

```ts
import type { DirectoryIdentityAttributes } from '@rytass/member-base-nestjs-module';

MemberBaseModule.forRoot({
  syncOnAuthenticate: async ({ identity, member, provisioned }) => {
    const attributes = identity.attributes as DirectoryIdentityAttributes;

    // Works for LDAP and for Entra, on login and on reconciliation alike.
    await memberRepo.update(member.id, {
      name: attributes.name,
      department: attributes.department,
    });
  },
});
```

Every field is optional, and a third directory implementation should target this shape rather than invent its own key names.

### Migrating from a generic `OidcAuthProvider`

If you already reach Entra through `OidcAuthProvider`, the binding identifier changes. **Do not simply swap the provider.**

`OidcAuthProvider` defaults `identifierClaim` to `sub`, and Entra's `sub` is pairwise — so `member_oauth_records` holds values that only this one application ever sees. `EntraAuthProvider` binds on `oid`. Switching without migrating means every existing row stops matching, and each member is re-provisioned or re-linked on their next login.

Migrate while both values are still knowable:

1. Keep the existing provider running and add `oid` to the claims you record, or read each member's `oid` from Graph by their stored `userPrincipalName`.
2. Update `member_oauth_records.channelIdentifier` from the stored `sub` to the corresponding `oid`, for that channel only.
3. Then switch the provider.

There is no shortcut: after the switch the old `sub` values cannot be resolved back to a person, because nothing outside that one application ever knew them.

### Reusing the Graph client

`EntraGraphClient` is exported for the case the directory provider does not cover: an ad-hoc Graph call that should share the same token acquisition, caching, throttling and paging rather than open a second credential path.

```ts
import { EntraGraphClient } from '@rytass/member-base-nestjs-module/entra';

const client = new EntraGraphClient({ tenantId, clientId, clientSecret });

const groups = await client.collect<{ id: string; displayName: string }>(
  `${client.url('/v1.0/groups')}?$select=id,displayName`,
);
```

It is deliberately public, and that makes its shape API: `request`, `collect`, `collectDelta`, `url` and `invalidateToken` are what a later release has to keep. The token itself is never exposed — only requests made through the client carry it.

### National clouds

`graphBaseUrl` and `authorityBaseUrl` move both halves off the commercial cloud; the client-credentials scope follows the Graph host automatically.

```ts
new EntraAuthProvider({
  tenantId,
  graphBaseUrl: 'https://microsoftgraph.chinacloudapi.cn',
  authorityBaseUrl: 'https://login.partner.microsoftonline.cn',
  auth: { ... },
});
```

### What this deliberately does not do

- **No SCIM inbound provisioning.** Entra can push users into an application over SCIM, but that runs the other way round — the tenant calls you — and it needs Entra ID P1. This module reads; the application decides when. Adding a push endpoint would mean this package owning an inbound API surface, its authentication, and the upsert policy that comes with it, all of which belong to the host.
- **No Entra Domain Services support.** Those tenants expose a real LDAP endpoint, and `LdapAuthProvider` already speaks it.
- **No scheduling, no upsert rules, no deactivation policy.** Same line the LDAP provider draws: how to read a directory is the provider's business, what to do with what it read is the application's.

## Mounted Login Routes for Redirect Providers

`OidcAuthProvider` and `EntraAuthProvider` are stateless: they hand back a `state`, a PKCE verifier and a nonce and expect them returned on the callback. That is the right split — it is what lets an application run more than one instance — but it left every application writing the same cookie and the same callback route, and getting the same three things wrong.

`redirectAuth` mounts them:

```ts
MemberBaseModule.forRoot({
  cookieMode: true,
  authProviders: [new EntraAuthProvider({ ... })],
  redirectAuth: {
    routePrefix: 'auth', // GET /auth/:channel/start, GET /auth/:channel/callback
    txCookieName: 'oidc_tx',
    successRedirect: '/',
    allowedReturnTo: [
      'https://app.example.com', // browser: cookies
      { url: 'myapp://auth', delivery: 'fragment' }, // native app: tokens in the fragment
    ],
  },
});
```

**Nothing is registered unless `redirectAuth` is supplied** — supplying it, even as `{}`, is the entire opt-in. This is the same scope decision 0.8.0 made when `OidcAdminController` was withdrawn: whether an endpoint exists, where it is mounted and who may reach it belongs to the host application. `OAuthCallbacksController` is untouched and keeps serving the older `OAuth2Provider` channels at `/auth/login/:channel` and `/auth/callbacks/:channel`.

The two coexist with **one exception**. All four paths are three segments and the legacy controller is registered first, so under the default prefix a channel literally named `login` or `callbacks` is shadowed — `/auth/login/start` matches `/auth/login/:channel` first and reaches the OAuth2 handler with `channel = 'start'`, so the redirect provider is unreachable and fails confusingly rather than 404ing. A warning naming the channel is logged on bootstrap; moving `routePrefix` off `auth` avoids it entirely.

What the callback does, in order: match the stored `state` → `gateway.handleCallback(channel, { code, codeVerifier, nonce })` → resolve or provision the member → sign a token pair → write it → redirect.

Cookies follow the module's own `resolve-cookie-options` helper, so the names, `maxAge`, `sameSite`, `path` and `domain` are the same ones every other cookie this package writes uses. Each is overridable:

| Option                                             | Default                                                                                                                                                                                               |
| -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `routePrefix`                                      | `'auth'`                                                                                                                                                                                              |
| `txCookieName` / `txCookieMaxAge`                  | `'oidc_tx'` / `600` seconds                                                                                                                                                                           |
| `successRedirect`                                  | `'/'`                                                                                                                                                                                                 |
| `allowedReturnTo`                                  | `[]` (so `returnTo` is ignored) — a `string`, or `{ url, delivery }` to send that destination its tokens in the url fragment instead of a cookie ([why](#native-apps-why-a-cookie-cannot-reach-them)) |
| `accessTokenCookieName` / `refreshTokenCookieName` | the module-level names                                                                                                                                                                                |
| `cookieOptions`                                    | the module-level cookie options                                                                                                                                                                       |
| `accessTokenExpiration` / `refreshTokenExpiration` | the module-level expirations                                                                                                                                                                          |

Two things about `routePrefix` a consumer will meet:

`routePrefix` is refused if it is empty, whitespace, or only slashes — that would mount `GET /:channel/start` and `GET /:channel/callback` at the application root, where two greedy two-segment routes quietly swallow other paths. The module throws at definition time rather than silently relocating the routes to `auth`, which is the one prefix where the shadowing above applies. Surrounding slashes are trimmed, so `/sso/` and `sso` are the same thing.

`REDIRECT_AUTH_OPTIONS` reports where the routes actually are, which is not always what was configured: under `forRootAsync` the factory's `routePrefix` cannot take effect, and in an application that never enabled `redirectAuth` there is no mount at all. So `ResolvedRedirectAuthOptions.routePrefix` is `string | null` — null-check it rather than interpolate:

```ts
import { Inject, Injectable } from '@nestjs/common';
import { REDIRECT_AUTH_OPTIONS, type ResolvedRedirectAuthOptions } from '@rytass/member-base-nestjs-module';

@Injectable()
export class LoginLinkBuilder {
  constructor(@Inject(REDIRECT_AUTH_OPTIONS) private readonly options: ResolvedRedirectAuthOptions) {}

  start(channel: string): string | null {
    return this.options.routePrefix === null ? null : `/${this.options.routePrefix}/${channel}/start`;
  }
}
```

One attribute is not simply inherited: a `SameSite=Strict` transaction cookie is **not sent** on the navigation back from the issuer, so every login would fail with a missing transaction. Only that short-lived cookie is relaxed to `Lax` (logged once); the session cookies keep whatever was configured.

### `returnTo` and the allowlist

`returnTo` arrives from whoever built the link, so an unchecked value turns the login endpoint into an open redirect — a phishing page reachable from a url on your own domain. Every candidate is matched against `allowedReturnTo`, and anything unmatched **falls back to `successRedirect`** rather than failing the login: an unlisted destination is a configuration gap, not a reason to strand someone who just authenticated.

An entry matches by origin and path boundary:

```ts
allowedReturnTo: [
  'https://app.example.com', // any path on that host, exact scheme and port
  'https://admin.example.com/team', // /team and /team/* — but not /teams
  '/dashboard', // same-origin paths under /dashboard
  'myapp://auth', // native app custom scheme
];
```

An entry may also be an object, which additionally says **how tokens reach that destination**:

```ts
allowedReturnTo: [
  'https://app.example.com', // delivery: 'cookie' — the default, and what a bare string means
  { url: 'myapp://auth', delivery: 'fragment' }, // tokens after the '#', for a native app
];
```

A native app needs the second form: a bare `'myapp://auth'` is matched perfectly well, but its tokens are delivered as cookies the app can never read. [Native apps: why a cookie cannot reach them](#native-apps-why-a-cookie-cannot-reach-them) explains why, and why delivery is configured here rather than requested.

`//evil.example.com` and `/\evil.example.com` are rejected: both look relative and are read by browsers as absolute urls to another host. So is `https://app.example.com.evil.test`, which a naive prefix match would let through.

Two properties are worth knowing because they are what make the check sound rather than merely plausible:

- **Any C0 control character, space or DEL rejects the candidate outright.** `new URL()` strips tab, CR and LF _before_ parsing, so `/%09/evil.test/dashboard` looks like a path to a check on the raw string and parses as `//evil.test/dashboard`. A browser strips them too and navigates off-origin.
- **What is returned is the re-serialised url, never the string that arrived.** Emitting only what was actually parsed and inspected is what stops the _next_ parser divergence from being a bypass, rather than closing the one instance of it that control characters happened to expose. Credentials are dropped for the same reason: `matches` compares protocol, host and path, so a `user:pw@` prefix is never inspected and is not emitted.
- **A destination longer than 1024 characters falls back**, and so does one carrying any C0 control, space or DEL. The value is stored in the transaction cookie, and browsers silently drop a cookie over about 4 KB — so an allowlisted origin plus a few kilobytes of query string would otherwise be a one-link login denial of service ending in a puzzling 400.

The custom-scheme form is what a native app needs. It starts the flow in a system browser and finishes on `myapp://auth/done`, which no cookie can follow — see the note on `cookieMode` below.

### Native apps: why a cookie cannot reach them

A native app cannot run the login in its own HTTP client — the issuer needs a real browser for MFA, password managers and conditional access, so the app opens the system one (`ASWebAuthenticationSession` on iOS, Custom Tabs on Android) and gets control back through a custom-scheme deep link.

**That browser's cookie jar is a different sandbox from the app's.** On iOS the session shares Safari's storage; the app's own requests go through its `NSHTTPCookieStorage`. A cookie the callback sets lands in the browser and is invisible to the GraphQL or HTTP client that has to use it. Nothing is misconfigured — the two stores are separate by design, and no server-side setting bridges them.

Turning `cookieMode` off does not help: browser destinations are then refused, and it takes the cookie session away from the web clients of the same deployment. One backend serving both a website and an app is the normal case.

So delivery is a property of the **destination**:

```ts
redirectAuth: {
  allowedReturnTo: [
    'https://app.example.com', // browser: cookies, as before
    { url: 'myapp://auth', delivery: 'fragment' }, // native app: tokens in the fragment
  ],
}
```

The app then starts the flow at `/auth/entra/start?returnTo=myapp%3A%2F%2Fauth%2Fcb` and reads the pair off the deep link it receives:

```
myapp://auth/cb#accessToken=eyJhbGciOi...&refreshToken=eyJhbGciOi...
```

#### Why the fragment, and not the query string

A fragment is never sent to the server. It does not reach an access log, it is not in `Referer` on any subsequent request, and no reverse proxy in front of the app records it. The operating system still hands the whole url — fragment included — to the app that registered the scheme, so nothing is lost.

Query-string bearer delivery is disabled. Web destinations require `cookieMode: true`; native destinations may explicitly opt into `delivery: 'fragment'` in the allowlist.

#### Why delivery is configured, not requested

There is no `?delivery=fragment`. If there were, anyone could put a valid token pair on an ordinary web url — and a web url goes into browser history, into `Referer`, and into every proxy log on the way. Binding it to the allowlist makes it a statement about the deployment instead: _this_ destination is a native app, and its urls are not recorded anywhere.

Two consequences follow from the same reasoning:

- **The fallback is never fragment-delivered.** `successRedirect` is not an allowlist entry, so nothing has declared it a place tokens may be put — and it is reached exactly when the requested destination was refused.
- **First match wins.** If several entries would admit a destination, the earliest decides its delivery.

#### Failures come back the same way

A browser can be shown an error page. A native app cannot: it only sees the system browser stop somewhere, with no signal to end its wait on, and the user has to dismiss the window by hand.

So a `fragment` destination is redirected to on failure as well, carrying the OAuth 2 error parameters:

```
myapp://auth/cb#error=access_denied&error_description=the%20user%20declined%20consent
```

| Cause                                                     | `error`           |
| --------------------------------------------------------- | ----------------- |
| The issuer refused (declined consent, conditional access) | whatever it sent  |
| State mismatch, wrong channel, no code                    | `invalid_request` |
| The identity resolves to no local member                  | `access_denied`   |
| Anything else                                             | `server_error`    |

Only the issuer's own text is passed through, and only after being reduced to the characters [RFC 6749 §4.1.2.1](https://datatracker.ietf.org/doc/html/rfc6749#section-4.1.2.1) permits and capped in length — it arrives as a query parameter on a public endpoint, and a `Location` header is no better a place for unbounded attacker text than a response body is. Everything else reports a code with no description rather than putting an internal message on a url.

**Browser destinations are unaffected**: they still raise the status codes above, because a host application already handles them. A failure before the transaction cookie can be read is always a status code, whatever the destination — with no readable transaction there is no destination to redirect to.

### Content negotiation, and where the tokens go

Both routes negotiate the same way the OIDC interaction routes do. A browser (`Accept: text/html`) is redirected; anything else — including the `*/*` that `fetch` and axios send — gets `200 { redirectTo }`, because an API client driving the flow needs the location as data.

Where the tokens travel follows the module-wide `cookieMode` switch rather than inventing a third convention:

- **`cookieMode: true`** — the pair is written as cookies and the browser is sent to the destination.
- **`cookieMode: false`** — browser destinations are refused. Native apps must use an explicit allowlist entry with `delivery: 'fragment'`; bearer tokens never travel in the URL query.

### Mounting from `forRootAsync`

A controller's path is fixed when the class is decorated, which happens before any factory has run. So the **mounting decision** is passed alongside `useFactory`, while everything else still comes out of the factory:

```ts
MemberBaseModule.forRootAsync({
  imports: [ConfigModule],
  inject: [ConfigService],
  useFactory: (config: ConfigService) => ({
    cookieMode: true,
    redirectAuth: {
      successRedirect: config.get('APP_URL'),
      allowedReturnTo: [config.get('APP_URL')],
    },
  }),
  redirectAuth: { routePrefix: 'auth' }, // or simply `true`
});
```

Only `routePrefix` is read from the outer object; the factory's own `routePrefix` is ignored.

### Errors

| Situation                                                                 | Exception                        | Status | `code` |
| ------------------------------------------------------------------------- | -------------------------------- | ------ | ------ |
| No transaction cookie, unreadable cookie, `state` mismatch, wrong channel | `RedirectAuthTransactionError`   | 400    | 126    |
| The issuer answered `error=` on a callback whose `state` matched          | `RedirectAuthDeniedError`        | 400    | 127    |
| The channel is not a `kind: 'redirect'` provider                          | `AuthProviderMisconfiguredError` | 500    | 113    |

The `state` is checked **before** the issuer's `error` is read, which is what makes `oauthError` worth branching on: it can only ever hold a value from a callback that matched a state this application issued. RFC 6749 requires the issuer to echo `state` on an error response, so a real denial still arrives as 127; an issuer that omits it surfaces as 126 instead — a worse diagnostic, but only for an issuer already out of spec.

`RedirectAuthDeniedError` carries `oauthError` and `oauthErrorDescription` on the instance, so `access_denied` can be told from `login_required`. Neither reaches the response message: both are query parameters on a public unauthenticated endpoint, and reflecting attacker-controlled text into an API error message becomes XSS the moment a host renders it into a page. The transaction cookie is cleared before the cookie is even read, so a failed attempt never leaves a reusable state behind.

## Multi-Factor Authentication and Passkeys

Authenticator apps (TOTP), recovery codes and passkeys, behind their own entry point. A passkey works both ways: as the second factor after a password, and on its own in place of one. An application that does not import `/mfa` gets no new table, no new dependency and no change in behaviour.

```ts
import { MemberBaseMultiFactorModule } from '@rytass/member-base-nestjs-module/mfa';

@Module({
  imports: [
    MemberBaseModule.forRoot({
      // Refuse to boot if the import below ever goes missing.
      requireLoginGate: true,
    }),
    MemberBaseMultiFactorModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        // Any random string of 32 characters or more. Encrypts TOTP secrets.
        encryptionKey: config.getOrThrow('MFA_ENCRYPTION_KEY'),
        totp: { issuer: 'Acme' },
        passkey: {
          rpId: 'example.com',
          rpName: 'Acme',
          origins: ['https://app.example.com'],
        },
      }),
    }),
  ],
})
export class AppModule {}
```

Passkeys need `@simplewebauthn/server` 13 or 14 (`npm install @simplewebauthn/server`). TOTP and recovery codes need nothing. Leave out `totp` or `passkey` to turn that method off.

If passkeys register but every sign-in with one fails with an error about `@peculiar/asn1-schema`, the dependency tree holds two copies of it: run `npm dedupe`, or `yarn dedupe "@peculiar/*"`.

### Tables

With `autoLoadEntities` the entities register themselves; otherwise spread `MULTI_FACTOR_ENTITIES` into your DataSource's `entities`. Generate the migration with TypeORM.

| Table                                 | Holds                                                     |
| ------------------------------------- | --------------------------------------------------------- |
| `member_totp_credentials`             | Encrypted TOTP secrets, and the last time step used       |
| `member_passkeys`                     | Public keys and signature counters                        |
| `member_recovery_codes`               | Hashes of the recovery codes                              |
| `member_multi_factor_states`          | Wrong-code counter and lock, per member                   |
| `member_multi_factor_consumed_tokens` | Challenges already used; cleared by itself as they expire |

### Signing in

Every login path stops at the same place. Once the first factor is right and a second one is due, it throws `MultiFactorRequiredError` in place of returning tokens:

```json
{
  "statusCode": 400,
  "error": "multi_factor_required",
  "code": 133,
  "mfaToken": "eyJ...",
  "expiresIn": 300,
  "methods": ["totp", "passkey", "recovery_code"],
  "enrollmentRequired": false,
  "enrollableMethods": []
}
```

Over GraphQL the same object is at `errors[0].extensions.originalError`. Answer it with `completeMultiFactor`:

```ts
@Controller('auth')
export class AuthController {
  constructor(
    private readonly members: MemberBaseService,
    private readonly gateway: AuthenticationGateway,
    private readonly mfa: MultiFactorService,
  ) {}

  @IsPublic()
  @Post('login')
  login(@Body() body: LoginBody): Promise<TokenPairDto> {
    return this.members.login(body.account, body.password); // may throw 133
  }

  @IsPublic()
  @Post('mfa')
  complete(@Body() body: { mfaToken: string; proof: MultiFactorProof }): Promise<TokenPairDto> {
    return this.mfa.completeMultiFactor(body.mfaToken, body.proof);
  }

  // Passkey as the second factor: the server speaks first.
  @IsPublic()
  @Post('mfa/passkey/begin')
  beginSecondFactor(@Body() body: { mfaToken: string }): Promise<PasskeyAssertionChallenge> {
    return this.mfa.beginPasskeyAssertion(body.mfaToken);
  }

  // Passkey alone, in place of a password.
  @IsPublic()
  @Post('passkey/begin')
  beginPasskey(): Promise<PasskeyAssertionChallenge> {
    return this.mfa.beginPasskeyLogin();
  }

  @IsPublic()
  @Post('passkey')
  passkey(@Body() body: PasskeyCredentials): Promise<TokenPairDto> {
    return this.gateway.login('passkey', body);
  }
}
```

A proof is one of:

| `method`        | With                         |
| --------------- | ---------------------------- |
| `totp`          | `code`                       |
| `recovery_code` | `code`                       |
| `passkey`       | `challengeToken`, `response` |
| `enrollment`    | `proofToken`                 |

In the browser, `options` goes to `@simplewebauthn/browser` as is:

```ts
const { options, challengeToken } = await post('/auth/passkey/begin');
const response = await startAuthentication({ optionsJSON: options });

await post('/auth/passkey', { challengeToken, response });
```

With `cookieMode`, write the result with `mfa.writeTokenCookies(req, res, pair)`. It uses the names, lifetimes and cookie options `MemberBaseModule` was configured with.

### Enrolling and managing factors

`MultiFactorEnrollmentService` takes an _actor_: the payload of a signed-in member, or the `mfaToken` of a login that demands enrolment.

```ts
const actor = { payload: request.payload, password: body.password };

const { enrollmentToken, secret, otpauthUri } = await enrollment.beginTotpEnrollment(actor, { name: 'Phone' });
// Show otpauthUri as a QR code. Nothing is stored until the first code is right:
const { recoveryCodes } = await enrollment.confirmTotpEnrollment(enrollmentToken, code);

const begun = await enrollment.beginPasskeyEnrollment(actor, { name: 'Laptop' });
// browser: startRegistration({ optionsJSON: begun.options })
await enrollment.confirmPasskeyEnrollment(begun.enrollmentToken, response);

await enrollment.listFactors(memberId); // never includes a secret
await enrollment.renameFactor(memberId, { method: 'totp', id }, 'New phone');
await enrollment.removeFactor(actor, { method: 'totp', id });
await enrollment.regenerateRecoveryCodes(actor);

await enrollment.resetMember(memberId); // administrative: removes everything and ends every session
```

`recoveryCodes` is set with the first factor and is shown once; only hashes are kept.

Being signed in is not enough to add or remove a factor:

- **The first factor** needs the member's password again. A member without a usable one — signed in through an external issuer — needs a login within `management.maxAuthAge`.
- **Any change after that** needs a session that passed a second factor within `management.maxAuthAge` (10 minutes by default). Otherwise it throws `MultiFactorStepUpRequiredError` (403, code 137): step up, then try again.

Within that window the session is trusted as it is: whoever holds an access token that passed a second factor less than `maxAuthAge` ago can change factors with it. Lower it to narrow the window, and tell the member about changes through `onEvent`.

A change signs the member's other sessions out, unless `management.revokeOtherSessions` is false.

### Step-up for sensitive operations

```ts
@Authenticated()
@RequireMultiFactor({ maxAge: 300 })
@Post('payouts')
createPayout() {}
```

Anyone whose session did not pass a second factor, or did so longer ago than `maxAge` seconds, gets code 137. Raise the session in place:

```ts
const challenge = await mfa.beginStepUp(request.payload);
const pair = await mfa.completeStepUp(request.payload, challenge.mfaToken, proof);
```

The pair belongs to the same session (`sid`), with `amr` updated and `authTime` set to now.

### Who is asked for a second factor

| Option                    | Default                   |                                                                                                    |
| ------------------------- | ------------------------- | -------------------------------------------------------------------------------------------------- |
| `policy.channels`         | `{ password:'enrolled' }` | Per channel: `never`, `enrolled` (if the member has a factor) or `always` (enrol during the login) |
| `policy.otherChannels`    | `never`                   | Channels not named above: LDAP, Entra, OIDC, OAuth2                                                |
| `policy.resolve`          | —                         | Decides per login, by role, network or preference; `undefined` falls back to the two above         |
| `policy.existingSessions` | `allow`                   | `enforce` refuses to refresh a session that never passed a second factor the policy now wants      |

```ts
policy: {
  channels: { password: 'enrolled', ldap: 'enrolled' },
  resolve: ({ member }) => (admins.has(member.id) ? 'always' : undefined),
},
```

**External sources are not asked by default.** They are expected to apply their own second factor, so a member with TOTP who signs in through Entra is not asked for it here. Set `otherChannels: 'enrolled'` if yours do not.

**Automatic linking stops at members with a factor.** With `linkExistingAccount`, an external identity whose identifier equals an account name takes that account over. For a member with a second factor it is refused with `ExternalIdentityNotLinkedError`; link it explicitly with `gateway.linkIdentity(memberId, { channel, identifier })`.

A passkey login is multi-factor by itself and is never asked for more.

With `always`, a member without a factor gets `enrollmentRequired: true`. Enrol with `{ mfaToken }` as the actor, then finish with `{ method: 'enrollment', proofToken }` from the confirmation, so that no second code is asked for.

### Other options

| Option                           | Default         |                                                                          |
| -------------------------------- | --------------- | ------------------------------------------------------------------------ |
| `encryptionKey`                  | —               | Required with `totp`. An array rotates: new key first, old ones after it |
| `secretCipher`                   | —               | In place of `encryptionKey`, for KMS or Vault Transit                    |
| `challengeExpiration`            | `300`           | Seconds to answer a challenge                                            |
| `totp.window`                    | `1`             | 30-second steps accepted either side of now                              |
| `totp.maxCredentials`            | `1`             | Authenticator apps per member                                            |
| `totp.accountLabel`              | the account     | What the authenticator app shows                                         |
| `passkey.passwordless`           | `true`          | Accept a passkey on its own                                              |
| `passkey.secondFactor`           | `true`          | Accept a passkey as the second factor                                    |
| `passkey.userVerification`       | `'preferred'`   | As a second factor; a passwordless login always requires it              |
| `passkey.maxCredentials`         | `10`            | Passkeys per member                                                      |
| `recoveryCodes`                  | `{ count:10 }`  | `false` turns them off                                                   |
| `lockout.attempts`               | `5`             | Wrong codes before a lock                                                |
| `lockout.seconds` / `maxSeconds` | `900` / `86400` | First lock, doubled each time, up to the longest                         |
| `lockout.maxConsecutiveFailures` | `100`           | Then locked until a passkey, a recovery code or `resetMember`            |
| `management.maxAuthAge`          | `600`           | How recent a login must be to change factors                             |
| `management.revokeOtherSessions` | `true`          | Sign the other sessions out on a change                                  |
| `onEvent`                        | —               | `challenged`, `verified`, `failed`, `locked`, `enrolled`, `removed`, …   |

`encryptionKey` is never generated: without it, no stored TOTP secret can be read again.

Wrong codes are counted apart from wrong passwords and survive a new login. Passkeys and recovery codes cannot be guessed, are not counted, and keep working while codes are locked.

### Issuing tokens yourself

Once the module is imported, `issueTokenPair(member)` throws `MultiFactorNotConsideredError` unless it is told how the member authenticated. Code that verifies a first factor itself would otherwise skip the second one. Use `completeLogin`:

```ts
const member = await memberBaseService.verifyCredentials(account, password);
const pair = await memberBaseService.completeLogin(member, { channel: 'password' }); // may throw 133
```

For an external channel pass the `identity` that `gateway.authenticate` or `gateway.handleCallback` returned. Without it the login is held to the same policy as a password.

`completeLogin` is safe to use without `/mfa` too; it then simply issues the pair. For tokens that are not a login — a service account, an administrator impersonating a member — pass `{ multiFactor: 'bypass' }` to `issueTokenPair`. Such a token never satisfies `@RequireMultiFactor()`.

### Redirect logins

A [mounted redirect login](#mounted-login-routes-for-redirect-providers) that needs a second factor sends the browser to `redirectAuth.multiFactorRedirect`, or to its destination when that is not set. The legacy OAuth2 callbacks use `oauth2MultiFactorUrl`. The challenge is in the fragment as `mfaToken`, `mfaExpiresIn`, `mfaMethods` and, when the member must enrol, `mfaEnroll`. `completeMultiFactor` then returns the validated `returnTo` along with the tokens.

With `mfaEnroll`, the challenge is enough to sign in by enrolling a factor. In `cookieMode` it is therefore not sent to a destination on another origin: set `multiFactorRedirect` if a redirect channel can require enrolment, or that login fails with an error saying so.

### As an OpenID Connect provider

The interaction API asks for the second factor by itself, and ID tokens carry `amr`.

| Method | Path             | Body                                                            | Answers with                  |
| ------ | ---------------- | --------------------------------------------------------------- | ----------------------------- |
| `POST` | `/login`         | as before, or `{ channel:'passkey', challengeToken, response }` | `401` and the challenge       |
| `POST` | `/mfa`           | `{ mfaToken, method, code }`, or the fields of another proof    | `{ redirectTo }`              |
| `POST` | `/mfa/begin`     | `{ mfaToken }`                                                  | `{ options, challengeToken }` |
| `POST` | `/passkey/begin` | —                                                               | `{ options, challengeToken }` |

`/details` gains `passkey: boolean`. A login form that posts as a browser navigation goes to `interaction.multiFactorPageUrl`, to `interaction.renderMultiFactor`, or to a built-in page for authenticator and recovery codes.

- List `'passkey'` in `interaction.allowedChannels` if you set that option; otherwise passkeys are not offered.
- Changing factors does not end OIDC sessions by itself. Call `OidcMaintenanceService.revokeAccount(memberId)`, from `onEvent` for instance.

### Error codes

| Exception                            | Status | `code` | What the client should do                                                   |
| ------------------------------------ | ------ | ------ | --------------------------------------------------------------------------- |
| `MultiFactorRequiredError`           | 400    | 133    | Ask for the second factor                                                   |
| `MultiFactorFailedError`             | 400    | 134    | Ask again                                                                   |
| `MultiFactorLockedError`             | 400    | 135    | Wait until `retryAt`, or offer another method; `null` means it will not end |
| `MultiFactorTokenError`              | 400    | 136    | Start the login again                                                       |
| `MultiFactorStepUpRequiredError`     | 403    | 137    | Step up, then repeat the request                                            |
| `MultiFactorMethodUnavailableError`  | 400    | 138    | Offer another method                                                        |
| `MultiFactorCredentialLimitError`    | 400    | 139    | Remove one first                                                            |
| `MultiFactorCredentialNotFoundError` | 400    | 140    | Reload the list                                                             |
| `MultiFactorSessionRejectedError`    | 400    | 141    | Sign in again (a `SessionRejectedError`)                                    |
| `MultiFactorNotConsideredError`      | 500    | 142    | None: fix the application, see above                                        |

### Worth knowing

- The login log records a login as successful once the password is right, also when the second factor is never completed. Use `onEvent` for what happens after that.
- Sessions from before the module was added keep refreshing unless `existingSessions` is `'enforce'`. With `'enforce'`, the session a member enrolled their first factor from is signed out at its next refresh too; a step-up right after enrolling keeps it.
- Moving a channel other than `password` from `enrolled` to `always` does not reach sessions already open, even with `'enforce'`, until the member enrols. End them with `revokeAllSessions` when tightening a policy.
- A login that overlaps with a change to the member's factors is refused with code 136. Signing in again works.
- If a member's only methods are turned off in the configuration, their login fails with code 138 rather than falling back to the password alone.
- Tests that mock `issueTokenPair` alone need to mock `completeLogin` too: the package's own login paths end there now.

## Credential Verification Without Tokens

`login()` authenticates and immediately issues a member-base token pair. Flows that own their own session mechanics — an OIDC provider interaction, a custom SSO bridge — would throw those tokens away, so `verifyCredentials()` performs the identical checks and returns the member instead. To issue tokens afterwards, use [`completeLogin`](#issuing-tokens-yourself).

```ts
// Same checks as login(): ban threshold (with optional auto unlock), password
// expiry policy, argon2 verification. Same side effects: failure counter reset
// or increment, login log entry.
const member = await memberBaseService.verifyCredentials(account, password, { ip });
```

Two lookups are also available for flows that need to resolve a member outside a login:

```ts
const byId = await memberBaseService.findById(id); // MemberEntity | null
const byAccount = await memberBaseService.findByAccount(account); // MemberEntity | null
```

## The `authTime` Claim

Access and refresh tokens carry an `authTime` claim (epoch seconds) recording when the member actually proved its identity. `refreshToken()` forwards the original value rather than re-stamping it, so a long-lived session cannot masquerade as freshly authenticated — which is what any downstream `max_age` / `prompt=login` / step-up check depends on.

```ts
// Fresh login: authTime = now
const pair = await memberBaseService.login(account, password);

// Explicit control when signing directly
memberBaseService.signAccessToken(member, domain, { authTime: 1700000000 });

// Omit the claim entirely (authentication time unknown)
memberBaseService.signAccessToken(member, domain, { authTime: null });
```

A refresh token that carries no `authTime` leaves it absent on refresh rather than inventing a value, so a check that requires a known authentication time fails closed.

## Type Aliases and Injection Tokens

Every injection token has a single definition and is re-exported from the package root, so they are imported from `@rytass/member-base-nestjs-module` rather than from a deep path.

Several things carry two names. **Both are exported in every case** — the aliases were added without withdrawing anything, so no import needs changing.

The option types have shorter aliases, which are the ones to prefer in new code:

| Prefer                         | Also exported as                         |
| ------------------------------ | ---------------------------------------- |
| `MemberBaseModuleOptions`      | `MemberBaseModuleOptionsDTO`             |
| `MemberBaseModuleAsyncOptions` | `MemberBaseModuleAsyncOptionsDTO`        |
| `MemberBaseOptionsFactory`     | `MemberBaseModuleOptionFactoryInterface` |

The repository tokens have longer, more explicit aliases. Either name resolves to the same symbol, so pick whichever reads better:

| Token                  | Also exported as             |
| ---------------------- | ---------------------------- |
| `BaseMemberRepo`       | `BASE_MEMBER_REPOSITORY`     |
| `RESOLVED_MEMBER_REPO` | `RESOLVED_MEMBER_REPOSITORY` |

`AuthTokenPayloadBase` is the shared shape of a decoded token — `{ id; account?; domain? }` — and is what `casbinPermissionChecker` and `casbinDomainResolver` receive.
