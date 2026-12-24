import { DynamicModule, Global, Module, Provider } from '@nestjs/common';
import { QuadratsModuleAsyncOptions, QuadratsModuleOptions } from './typings';
import { API_HOST, QUADRATS_AUTH_CLIENT, QUADRATS_MODULE_OPTIONS } from './constants';
import { QuadratsArticleService } from './services/article.service';
import { QuadratsArticleCategoryService } from './services/category.service';
import { QuadratsArticleTagService } from './services/tag.service';
import { QuadratsArticleImageService } from './services/image.service';

@Global()
@Module({})
export class QuadratsModule {
  static readonly DEFAULT_HOST = 'https://api.quadrats.io';

  static forRoot(options: QuadratsModuleOptions): DynamicModule {
    return {
      module: QuadratsModule,
      global: true,
      providers: [
        {
          provide: API_HOST,
          useValue: options.host || QuadratsModule.DEFAULT_HOST,
        },
        {
          provide: QUADRATS_AUTH_CLIENT,
          useValue: {
            accessKey: options.accessKey,
            secret: options.secret,
          },
        },
        QuadratsArticleService,
        QuadratsArticleCategoryService,
        QuadratsArticleTagService,
        QuadratsArticleImageService,
      ],
      exports: [
        QuadratsArticleService,
        QuadratsArticleCategoryService,
        QuadratsArticleTagService,
        QuadratsArticleImageService,
      ],
    } as DynamicModule;
  }

  static forRootAsync(options: QuadratsModuleAsyncOptions): DynamicModule {
    return {
      module: QuadratsModule,
      global: true,
      imports: options.imports ?? [],
      providers: [
        ...this.createAsyncProviders(options),
        QuadratsArticleService,
        QuadratsArticleCategoryService,
        QuadratsArticleTagService,
        QuadratsArticleImageService,
      ],
      exports: [
        QuadratsArticleService,
        QuadratsArticleCategoryService,
        QuadratsArticleTagService,
        QuadratsArticleImageService,
      ],
    } as DynamicModule;
  }

  private static createAsyncProviders(options: QuadratsModuleAsyncOptions): Provider[] {
    return [
      this.createAsyncOptionsProvider(options),
      {
        provide: API_HOST,
        inject: [QUADRATS_MODULE_OPTIONS],
        useFactory: ({ host }: QuadratsModuleOptions): string => host || QuadratsModule.DEFAULT_HOST,
      },
      {
        // Sent verbatim as the GraphQL `AuthInput`, so it must carry nothing but the credentials.
        provide: QUADRATS_AUTH_CLIENT,
        inject: [QUADRATS_MODULE_OPTIONS],
        useFactory: ({
          accessKey,
          secret,
        }: QuadratsModuleOptions): Pick<QuadratsModuleOptions, 'accessKey' | 'secret'> => ({ accessKey, secret }),
      },
    ];
  }

  private static createAsyncOptionsProvider(options: QuadratsModuleAsyncOptions): Provider {
    return {
      inject: options.inject || [],
      provide: QUADRATS_MODULE_OPTIONS,
      useFactory: options.useFactory,
    };
  }
}
