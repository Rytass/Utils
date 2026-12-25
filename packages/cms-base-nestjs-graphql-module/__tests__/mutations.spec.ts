import { ArticleBaseService, CategoryBaseService } from '@rytass/cms-base-nestjs-module';
import { ArticleMutations } from '../src/mutations/article.mutations';
import { CategoryMutations } from '../src/mutations/category.mutations';

describe('article signature mutations', () => {
  const approveVersion = jest.fn();
  const rejectVersion = jest.fn();
  const mutations = new ArticleMutations(
    false,
    async () => ({}),
    {
      findById: jest.fn().mockResolvedValue({ version: 3 }),
      approveVersion,
      rejectVersion,
    } as unknown as ArticleBaseService,
    true,
    [],
  );

  it('should record the approver', async () => {
    await mutations.approveArticle('member-1', 'article-1');

    expect(approveVersion).toHaveBeenCalledWith({ id: 'article-1', version: 3 }, { signerId: 'member-1' });
  });

  it('should record the rejecter', async () => {
    await mutations.rejectArticle('member-1', 'article-1', 'typo');

    expect(rejectVersion).toHaveBeenCalledWith({ id: 'article-1' }, { reason: 'typo', signerId: 'member-1' });
  });
});

describe('category mutations', () => {
  it('should store a name without language under the default language', async () => {
    const create = jest.fn();
    const mutations = new CategoryMutations(true, async () => ({}), { create } as unknown as CategoryBaseService);

    await mutations.createCategory({ multiLanguageNames: [{ name: 'News' }, { language: 'en', name: 'News' }] });

    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({ multiLanguageNames: { DEFAULT: 'News', en: 'News' } }),
    );
  });
});
