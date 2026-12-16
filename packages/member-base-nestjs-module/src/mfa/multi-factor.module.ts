import { DynamicModule, Global, Module, Provider, Type } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MultiFactorFlowTokenService } from './flow-token.service';
import { MemberMultiFactorStateEntity } from './models/member-multi-factor-state.entity';
import { MemberPasskeyEntity } from './models/member-passkey.entity';
import { MemberRecoveryCodeEntity } from './models/member-recovery-code.entity';
import { MemberTotpCredentialEntity } from './models/member-totp-credential.entity';
import { MultiFactorConsumedTokenEntity } from './models/multi-factor-consumed-token.entity';
import { MultiFactorEnrollmentService } from './multi-factor-enrollment.service';
import { MultiFactorInventoryService } from './multi-factor-inventory.service';
import { MultiFactorStateService } from './multi-factor-state.service';
import {
  assertMultiFactorOptions,
  MEMBER_BASE_MULTI_FACTOR_OPTIONS,
  type MemberBaseMultiFactorAsyncOptions,
  type MemberBaseMultiFactorOptions,
  type MemberBaseMultiFactorOptionsFactory,
  type MultiFactorSecretCipher,
} from './multi-factor.options';
import { MultiFactorService } from './multi-factor.service';
import { PasskeyService } from './passkey.service';
import { createSecretCipher } from './secret-cipher';
import { MULTI_FACTOR_SECRET_CIPHER } from './tokens';

/** For a DataSource configured without `autoLoadEntities`. */
export const MULTI_FACTOR_ENTITIES = [
  MemberTotpCredentialEntity,
  MemberPasskeyEntity,
  MemberRecoveryCodeEntity,
  MemberMultiFactorStateEntity,
  MultiFactorConsumedTokenEntity,
];

const RAW_OPTIONS = Symbol('MEMBER_BASE_MULTI_FACTOR_RAW_OPTIONS');

const sharedProviders: Provider[] = [
  {
    provide: MEMBER_BASE_MULTI_FACTOR_OPTIONS,
    useFactory: (options: MemberBaseMultiFactorOptions): MemberBaseMultiFactorOptions => {
      assertMultiFactorOptions(options);

      return options;
    },
    inject: [RAW_OPTIONS],
  },
  {
    provide: MULTI_FACTOR_SECRET_CIPHER,
    useFactory: ({
      totp,
      secretCipher,
      encryptionKey,
    }: MemberBaseMultiFactorOptions): MultiFactorSecretCipher | null =>
      totp ? (secretCipher ?? createSecretCipher(encryptionKey ?? [])) : null,
    inject: [MEMBER_BASE_MULTI_FACTOR_OPTIONS],
  },
  MultiFactorFlowTokenService,
  MultiFactorStateService,
  MultiFactorInventoryService,
  PasskeyService,
  MultiFactorService,
  MultiFactorEnrollmentService,
];

const sharedExports = [MEMBER_BASE_MULTI_FACTOR_OPTIONS, MultiFactorService, MultiFactorEnrollmentService];

/**
 * TOTP, recovery codes and passkeys for `MemberBaseModule`.
 *
 * Importing it, once and next to `MemberBaseModule`, is the opt-in: every login
 * of the package is held to its policy from then on, and its five tables come
 * into existence. It mounts no routes — which endpoints exist, and behind which
 * permission, is the application's decision — so call the two services it
 * exports from your own resolvers or controllers.
 */
@Global()
@Module({})
export class MemberBaseMultiFactorModule {
  static forRoot(options: MemberBaseMultiFactorOptions): DynamicModule {
    return {
      module: MemberBaseMultiFactorModule,
      imports: [TypeOrmModule.forFeature(MULTI_FACTOR_ENTITIES)],
      providers: [{ provide: RAW_OPTIONS, useValue: options }, ...sharedProviders],
      exports: sharedExports,
    };
  }

  static forRootAsync(options: MemberBaseMultiFactorAsyncOptions): DynamicModule {
    return {
      module: MemberBaseMultiFactorModule,
      imports: [...(options.imports ?? []), TypeOrmModule.forFeature(MULTI_FACTOR_ENTITIES)],
      providers: [...this.createAsyncProviders(options), ...sharedProviders],
      exports: sharedExports,
    };
  }

  private static createAsyncProviders(options: MemberBaseMultiFactorAsyncOptions): Provider[] {
    if (options.useFactory) {
      return [{ provide: RAW_OPTIONS, useFactory: options.useFactory, inject: (options.inject ?? []) as never[] }];
    }

    const factoryType = (options.useExisting ?? options.useClass) as Type<MemberBaseMultiFactorOptionsFactory>;

    return [
      {
        provide: RAW_OPTIONS,
        useFactory: (factory: MemberBaseMultiFactorOptionsFactory) => factory.createMultiFactorOptions(),
        inject: [factoryType],
      },
      ...(options.useClass ? [{ provide: options.useClass, useClass: options.useClass }] : []),
    ];
  }
}
