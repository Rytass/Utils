import { ArticleVersionDataLoader } from '../src/data-loaders/article-version.dataloader';
import { CategoryDataLoader } from '../src/data-loaders/category.dataloader';
import { CircularCategoryNotAllowedError } from '../src/constants/errors/category.errors';
import { ArticleBaseService } from '../src/services/article-base.service';
import { CategoryBaseService } from '../src/services/category-base.service';
import { SignatureService } from '../src/services/signature.service';
import { ArticleSearchMode } from '../src/typings/article-search-mode.enum';

jest.mock('@node-rs/jieba', () => ({
  __esModule: true,
  default: {
    Jieba: class {
      cut(text: string): string[] {
        return text.split(/(\s|[&|!():<*'-])/).filter(Boolean);
      }
    },
  },
}));

type ServiceArgs = ConstructorParameters<typeof ArticleBaseService>;

const createArticleService = (overrides: Record<number, unknown>): ArticleBaseService => {
  const args: unknown[] = [{}, {}, {}, {}, false, true, true, [], {}, {}, false, {}, {}, {}];

  return new ArticleBaseService(
    ...(args.map((arg, index) => (index in overrides ? overrides[index] : arg)) as ServiceArgs),
  );
};

const chain = (result: Record<string, jest.Mock>): Record<string, jest.Mock> =>
  new Proxy(result, {
    get: (target, key: string): jest.Mock | undefined => {
      // A chain must not look like a thenable, or awaiting it never settles.
      if (key === 'then') return undefined;

      target[key] ??= jest.fn().mockReturnThis();

      return target[key];
    },
  });

describe('full text search term', () => {
  it('should drop whitespace and tsquery syntax tokens', async () => {
    const searchQb = chain({});
    const service = createArticleService({
      0: { createQueryBuilder: () => chain({}), metadata: { tableName: 'articles' } },
      2: { metadata: { tableName: 'contents', targetName: 'Content' } },
      11: { createQueryBuilder: () => searchQb },
    });

    await service['getFindAllQueryBuilder']({
      searchTerm: "hello world & (foo)! it's",
      searchMode: ArticleSearchMode.FULL_TEXT,
    });

    expect(searchQb.andWhere).toHaveBeenCalledWith("contents.searchTokens @@ to_tsquery('simple', :searchTerm)", {
      searchTerm: 'hello|world|foo|it|s',
    });
  });
});

describe('search indexing', () => {
  it('should index every pending language in the schema of the content table', async () => {
    const query = jest.fn().mockResolvedValue([]);
    const content = (language: string): object => ({
      articleId: 'a1',
      version: 0,
      language,
      title: language,
      content: [],
    });

    const qb = chain({
      getMany: jest.fn().mockResolvedValue([{ versions: [{ multiLanguageContents: [content('en'), content('zh')] }] }]),
    });

    const service = createArticleService({
      0: { createQueryBuilder: () => qb, metadata: { tableName: 'articles' } },
      2: { metadata: { tableName: 'contents', schema: 'cms' } },
      11: { query },
    });

    await service.onApplicationBootstrap();

    expect(query.mock.calls.map(call => call[1]?.[6]).slice(0, 2)).toEqual(['en', 'zh']);
    expect(query.mock.calls[0][0]).toContain('UPDATE "cms"."contents" SET');
    expect(query.mock.calls[2][0]).toContain('ON "cms"."contents" USING GIN');
  });
});

describe('circular category check', () => {
  const buildService = (loader: CategoryDataLoader): { check: (id: string, parentId: string) => Promise<void> } => {
    const service = new CategoryBaseService({} as never, {} as never, false, true, false, {} as never, loader);

    return {
      check: (id, parentId): Promise<void> =>
        service['checkCircularCategories']({ id } as never, [{ id: parentId } as never]),
    };
  };

  const buildLoader = (graph: Record<string, string[]>): CategoryDataLoader =>
    new CategoryDataLoader({
      createQueryBuilder: () =>
        chain({
          getMany: jest
            .fn()
            .mockImplementation(async () =>
              Object.entries(graph).map(([id, parents]) => ({ id, parents: parents.map(parent => ({ id: parent })) })),
            ),
        }),
    } as never);

  it('should not trust parents cached before the relation changed', async () => {
    const graph: Record<string, string[]> = { a: [], b: [] };
    const { check } = buildService(buildLoader(graph));

    await check('b', 'a');
    graph.a = ['b'];

    await expect(check('b', 'a')).rejects.toThrow(CircularCategoryNotAllowedError);
  });

  it('should terminate when the stored graph already has a cycle', async () => {
    const { check } = buildService(buildLoader({ a: ['b'], b: ['a'] }));

    await expect(check('c', 'a')).resolves.toBeUndefined();
  });
});

describe('ArticleVersionDataLoader timestamps', () => {
  const first = { version: 0, createdAt: new Date('2025-01-01'), createdBy: 'u0', signatures: [] };
  const second = { version: 1, createdAt: new Date('2025-02-01'), createdBy: 'u1', signatures: [] };

  const loaderFor = (): ArticleVersionDataLoader =>
    new ArticleVersionDataLoader(
      {
        createQueryBuilder: () =>
          chain({ getMany: jest.fn().mockResolvedValue([{ id: 'a1', versions: [first, second] }]) }),
      } as never,
      true,
      { finalSignatureLevel: null } as unknown as SignatureService,
    );

  it('should report each version with its own updatedAt and updatedBy', async () => {
    const versions = await loaderFor().versionsLoader.load('a1');

    expect(versions.map(version => [version.updatedAt, version.updatedBy])).toEqual([
      [first.createdAt, 'u0'],
      [second.createdAt, 'u1'],
    ]);
  });

  it('should do the same for stage versions', async () => {
    const stages = await loaderFor().stageVersionsLoader.load('a1');

    expect(stages.DRAFT?.updatedBy).toBe('u1');
    expect(stages.DRAFT?.updatedAt).toBe(second.createdAt);
  });
});

describe('article pagination bounds', () => {
  const setup = (): { service: ArticleBaseService; qb: Record<string, jest.Mock> } => {
    const qb = chain({
      getMany: jest.fn().mockResolvedValue([]),
      getManyAndCount: jest.fn().mockResolvedValue([[], 0]),
    });

    const service = createArticleService({});

    jest.spyOn(service as never, 'getFindAllQueryBuilder').mockResolvedValue(qb as never);

    return { service, qb };
  };

  it.each([0, -5])('should treat limit %i as the default and a negative offset as 0', async limit => {
    const { service, qb } = setup();

    await service.findAll({ limit, offset: -1 });

    expect(qb.skip).toHaveBeenCalledWith(0);
    expect(qb.take).toHaveBeenCalledWith(20);
    await expect(service.findCollection({ limit, offset: -1 })).resolves.toMatchObject({ offset: 0, limit: 20 });
    expect(qb.take).toHaveBeenLastCalledWith(20);
  });

  it('should keep valid values and cap the limit at 100', async () => {
    const { service, qb } = setup();

    await expect(service.findCollection({ limit: 500, offset: 40 })).resolves.toMatchObject({ offset: 40, limit: 100 });
    expect(qb.skip).toHaveBeenCalledWith(40);
    expect(qb.take).toHaveBeenCalledWith(100);
  });
});
