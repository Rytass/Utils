import 'reflect-metadata';
import { Injectable, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { AbstractGraphQLDriver, GraphQLModule, GraphQLSchemaHost, Query, Resolver } from '@nestjs/graphql';
import { graphql } from 'graphql';
import { newEnforcer, newModelFromString } from 'casbin';
import jwt from 'jsonwebtoken';
import { ArticleBaseService, MULTIPLE_LANGUAGE_MODE, SIGNATURE_LEVELS } from '@rytass/cms-base-nestjs-module';
import {
  ACCESS_TOKEN_SECRET,
  AllowActions,
  CasbinGuard,
  CASBIN_ENFORCER,
  ENABLE_GLOBAL_GUARD,
  IsPublic,
} from '@rytass/member-base-nestjs-module';
import { createDefaultPermissionChecker } from '../../member-base-nestjs-module/src/constants/default-permission-checker';
import { CASBIN_MODEL } from '../../member-base-nestjs-module/src/constants/casbin-models/rbac-with-domains';
import {
  ACCESS_TOKEN_COOKIE_NAME,
  CASBIN_PERMISSION_CHECKER,
  CASBIN_PERMISSION_DECORATOR,
  COOKIE_MODE,
} from '../../member-base-nestjs-module/src/typings/member-base.tokens';
import { ArticleMutations } from '../src/mutations/article.mutations';
import { MAP_ARTICLE_CUSTOM_FIELDS_TO_ENTITY_COLUMNS } from '../src/typings/cms-graphql-base-providers';

jest.mock('@node-rs/jieba', () => ({ __esModule: true, default: {} }));

@Injectable()
class SchemaOnlyDriver extends AbstractGraphQLDriver {
  async start(): Promise<void> {}

  async stop(): Promise<void> {}
}

@Resolver()
class PingResolver {
  @Query(() => Boolean)
  @IsPublic()
  ping(): boolean {
    return true;
  }
}

const SECRET = 'publishing-spec-secret';
const MEMBER_ID = 'member-1';

interface HarnessOptions {
  actions?: string[];
  signatureLevels?: string[];
  enableGlobalGuard?: boolean;
}

interface Outcome {
  errors: string[];
  written: number;
}

const attempt = async (
  operation: 'createArticle' | 'updateArticle',
  extra: string,
  { actions = [], signatureLevels = [], enableGlobalGuard = true }: HarnessOptions = {},
): Promise<Outcome> => {
  const enforcer = await newEnforcer(newModelFromString(CASBIN_MODEL));

  await Promise.all(
    ['CREATE', 'UPDATE', ...actions].map(action => enforcer.addPolicy(MEMBER_ID, '::DEFAULT::', 'ARTICLE', action)),
  );

  const write = jest.fn().mockResolvedValue({ id: 'article-1' });

  @Module({
    imports: [GraphQLModule.forRoot({ driver: SchemaOnlyDriver, autoSchemaFile: true })],
    providers: [
      PingResolver,
      ArticleMutations,
      { provide: ArticleBaseService, useValue: { create: write, addVersion: write } },
      { provide: MULTIPLE_LANGUAGE_MODE, useValue: false },
      { provide: MAP_ARTICLE_CUSTOM_FIELDS_TO_ENTITY_COLUMNS, useValue: async (): Promise<object> => ({}) },
      { provide: SIGNATURE_LEVELS, useValue: signatureLevels },
      { provide: ENABLE_GLOBAL_GUARD, useValue: enableGlobalGuard },
      { provide: CASBIN_ENFORCER, useValue: enforcer },
      { provide: CASBIN_PERMISSION_CHECKER, useValue: createDefaultPermissionChecker() },
      { provide: CASBIN_PERMISSION_DECORATOR, useValue: AllowActions },
      { provide: ACCESS_TOKEN_SECRET, useValue: SECRET },
      { provide: COOKIE_MODE, useValue: false },
      { provide: ACCESS_TOKEN_COOKIE_NAME, useValue: 'access_token' },
      { provide: APP_GUARD, useClass: CasbinGuard },
    ],
  })
  class HarnessModule {}

  const moduleRef = await Test.createTestingModule({ imports: [HarnessModule] }).compile();
  const app = moduleRef.createNestApplication();

  await app.init();

  const id = operation === 'updateArticle' ? 'id: "article-1", ' : '';
  const result = await graphql({
    schema: app.get(GraphQLSchemaHost).schema,
    source: `mutation { ${operation}(${id}categoryIds: [], tags: [], multiLanguageContents: [{ title: "t", content: "[]" }]${extra}) { __typename } }`,
    contextValue: { req: { headers: { authorization: `Bearer ${jwt.sign({ id: MEMBER_ID }, SECRET)}` } } },
  });

  await app.close();

  return { errors: (result.errors ?? []).map(error => error.message), written: write.mock.calls.length };
};

const RELEASED_AT = ', releasedAt: "2030-01-01T00:00:00.000Z"';
const SUBMITTED = ', submitted: true';
const LEVEL = ', signatureLevel: "final"';

describe.each(['createArticle', 'updateArticle'] as const)('%s publishing fields', operation => {
  it.each([
    ['submitted without SUBMIT', SUBMITTED, { actions: ['RELEASE', 'APPROVE'] }],
    ['releasedAt without RELEASE', RELEASED_AT, {}],
    ['signatureLevel without APPROVE', LEVEL, { actions: ['RELEASE'] }],
    ['releasedAt that would sign, without APPROVE', RELEASED_AT, { actions: ['RELEASE'], signatureLevels: ['final'] }],
  ])('should refuse %s', async (_name, extra, options) => {
    const outcome = await attempt(operation, extra, options);

    expect(outcome.errors).toEqual([expect.stringContaining('requires the article')]);
    expect(outcome.written).toBe(0);
  });

  it.each([
    ['neither field', '', {}],
    ['submitted: false', ', submitted: false', {}],
    ['submitted with SUBMIT', SUBMITTED, { actions: ['SUBMIT'] }],
    ['submitted with the global guard off', SUBMITTED, { enableGlobalGuard: false }],
    ['releasedAt with RELEASE', RELEASED_AT, { actions: ['RELEASE'] }],
    ['signatureLevel with APPROVE', LEVEL, { actions: ['APPROVE'] }],
    ['releasedAt with both', RELEASED_AT, { actions: ['RELEASE', 'APPROVE'], signatureLevels: ['final'] }],
    ['releasedAt with the global guard off', RELEASED_AT, { enableGlobalGuard: false }],
  ])('should accept %s', async (_name, extra, options) => {
    await expect(attempt(operation, extra, options)).resolves.toEqual({ errors: [], written: 1 });
  });
});
