import {
  ArticleBaseService,
  DEFAULT_LANGUAGE,
  MULTIPLE_LANGUAGE_MODE,
  SIGNATURE_LEVELS,
} from '@rytass/cms-base-nestjs-module';
import { Args, ID, Int, Mutation, Resolver } from '@nestjs/graphql';
import { BackstageArticleDto } from '../dto/backstage-article.dto';
import { CreateArticleArgs } from '../dto/create-article.args';
import { AllowActions, ENABLE_GLOBAL_GUARD, HasPermission, MemberId } from '@rytass/member-base-nestjs-module';
import { UpdateArticleArgs } from '../dto/update-article.args';
import { ForbiddenException, Inject } from '@nestjs/common';
import { BaseAction } from '../constants/enum/base-action.enum';
import { BaseResource } from '../constants/enum/base-resource.enum';
import { MAP_ARTICLE_CUSTOM_FIELDS_TO_ENTITY_COLUMNS } from '../typings/cms-graphql-base-providers';
import { CustomFieldInput } from '../dto/custom-field.input';
import { ResolvedCreateArticleArgsDto } from '../typings/dto/resolved-create-article-args.dto';

@Resolver()
export class ArticleMutations {
  constructor(
    @Inject(MULTIPLE_LANGUAGE_MODE)
    private readonly multiLanguage: boolean,
    @Inject(MAP_ARTICLE_CUSTOM_FIELDS_TO_ENTITY_COLUMNS)
    private readonly mapArticleCustomFieldsToEntityColumns: (
      customFields: CustomFieldInput[],
    ) => Promise<Record<string, string>>,
    private readonly articleService: ArticleBaseService,
    @Inject(ENABLE_GLOBAL_GUARD)
    private readonly enableGlobalGuard: boolean,
    @Inject(SIGNATURE_LEVELS)
    private readonly signatureLevels: readonly unknown[],
  ) {}

  // `submitted` sends the version to review, `releasedAt` publishes (and signs as
  // approved) and `signatureLevel` signs, so CREATE / UPDATE alone must not carry them. Checked on the resolved payload
  // because custom field mapping can set the same keys. Without the global guard
  // this module enforces no permission at all, so none is enforced here either.
  private async assertPublishingAllowed(
    payload: ResolvedCreateArticleArgsDto,
    canSubmit: boolean | Promise<boolean>,
    canRelease: boolean | Promise<boolean>,
    canApprove: boolean | Promise<boolean>,
  ): Promise<void> {
    if (!this.enableGlobalGuard) return;

    if (payload.submitted && !(await canSubmit)) {
      throw new ForbiddenException('Submitting an article requires the article submit permission');
    }

    if (payload.releasedAt && !(await canRelease)) {
      throw new ForbiddenException('Setting releasedAt requires the article release permission');
    }

    const signs = payload.signatureLevel || (payload.releasedAt && this.signatureLevels.length);

    if (signs && !(await canApprove)) {
      throw new ForbiddenException('Signing an article version requires the article approve permission');
    }
  }

  private async resolveCreateArticleArgs(args: CreateArticleArgs): Promise<ResolvedCreateArticleArgsDto> {
    const extraArgsInput: Record<string, string | object> = {};

    if (args.customFields?.length) {
      Object.assign(extraArgsInput, await this.mapArticleCustomFieldsToEntityColumns(args.customFields));
    }

    const basePayload = {
      categoryIds: args.categoryIds,
      tags: args.tags,
      submitted: args.submitted ?? undefined,
      signatureLevel: args.signatureLevel ?? null,
      releasedAt: args.releasedAt ?? null,
      ...extraArgsInput,
    };

    if (!this.multiLanguage) {
      const [content] = args.multiLanguageContents;

      return {
        ...basePayload,
        title: content.title,
        content: content.content,
        description: content.description ?? undefined,
      };
    }

    const multiLanguageContents = args.multiLanguageContents.reduce(
      (vars, content) => ({
        ...vars,
        [content.language ?? DEFAULT_LANGUAGE]: {
          title: content.title,
          description: content.description,
          content: content.content,
        },
      }),
      {},
    );

    return {
      ...basePayload,
      multiLanguageContents,
    };
  }

  @Mutation(() => BackstageArticleDto)
  @AllowActions([[BaseResource.ARTICLE, BaseAction.CREATE]])
  async createArticle(
    @MemberId() memberId: string,
    @Args() args: CreateArticleArgs,
    @HasPermission([BaseResource.ARTICLE, BaseAction.SUBMIT]) canSubmit: boolean | Promise<boolean>,
    @HasPermission([BaseResource.ARTICLE, BaseAction.RELEASE]) canRelease: boolean | Promise<boolean>,
    @HasPermission([BaseResource.ARTICLE, BaseAction.APPROVE]) canApprove: boolean | Promise<boolean>,
  ): Promise<BackstageArticleDto> {
    const payload = await this.resolveCreateArticleArgs(args);

    await this.assertPublishingAllowed(payload, canSubmit, canRelease, canApprove);

    return this.articleService.create({ ...payload, userId: memberId });
  }

  @Mutation(() => BackstageArticleDto)
  @AllowActions([[BaseResource.ARTICLE, BaseAction.UPDATE]])
  async updateArticle(
    @MemberId() memberId: string,
    @Args() args: UpdateArticleArgs,
    @HasPermission([BaseResource.ARTICLE, BaseAction.SUBMIT]) canSubmit: boolean | Promise<boolean>,
    @HasPermission([BaseResource.ARTICLE, BaseAction.RELEASE]) canRelease: boolean | Promise<boolean>,
    @HasPermission([BaseResource.ARTICLE, BaseAction.APPROVE]) canApprove: boolean | Promise<boolean>,
  ): Promise<BackstageArticleDto> {
    const payload = await this.resolveCreateArticleArgs(args);

    await this.assertPublishingAllowed(payload, canSubmit, canRelease, canApprove);

    return this.articleService.addVersion(args.id, { ...payload, userId: memberId });
  }

  @Mutation(() => Boolean)
  @AllowActions([[BaseResource.ARTICLE, BaseAction.DELETE]])
  async deleteArticle(@Args('id', { type: () => ID }) id: string): Promise<boolean> {
    await this.articleService.archive(id);

    return true;
  }

  @Mutation(() => Boolean)
  @AllowActions([[BaseResource.ARTICLE, BaseAction.DELETE_VERSION]])
  async deleteArticleVersion(
    @Args('id', { type: () => ID }) id: string,
    @Args('version', { type: () => Int }) version: number,
  ): Promise<boolean> {
    await this.articleService.deleteVersion(id, version);

    return true;
  }

  @Mutation(() => BackstageArticleDto)
  @AllowActions([[BaseResource.ARTICLE, BaseAction.SUBMIT]])
  async submitArticle(
    @MemberId() memberId: string,
    @Args('id', { type: () => ID }) id: string,
  ): Promise<BackstageArticleDto> {
    return this.articleService.submit(id, {
      userId: memberId,
    });
  }

  @Mutation(() => BackstageArticleDto)
  @AllowActions([[BaseResource.ARTICLE, BaseAction.PUT_BACK]])
  async putBackArticle(
    @MemberId() _memberId: string,
    @Args('id', { type: () => ID }) id: string,
  ): Promise<BackstageArticleDto> {
    return this.articleService.putBack(id);
  }

  @Mutation(() => BackstageArticleDto)
  @AllowActions([[BaseResource.ARTICLE, BaseAction.APPROVE]])
  async approveArticle(
    @MemberId() memberId: string,
    @Args('id', { type: () => ID }) id: string,
    @Args('version', { type: () => Int, nullable: true })
    version?: number | null,
  ): Promise<BackstageArticleDto> {
    const article = await this.articleService.findById(id);

    return this.articleService.approveVersion(
      {
        id,
        version: version ?? article.version,
      },
      { signerId: memberId },
    );
  }

  @Mutation(() => BackstageArticleDto)
  @AllowActions([[BaseResource.ARTICLE, BaseAction.REJECT]])
  async rejectArticle(
    @MemberId() memberId: string,
    @Args('id', { type: () => ID }) id: string,
    @Args('reason', { type: () => String, nullable: true })
    reason?: string | null,
  ): Promise<BackstageArticleDto> {
    return this.articleService.rejectVersion({ id }, { reason, signerId: memberId });
  }

  @Mutation(() => BackstageArticleDto)
  @AllowActions([[BaseResource.ARTICLE, BaseAction.RELEASE]])
  releaseArticle(
    @MemberId() userId: string,
    @Args('id', { type: () => ID }) id: string,
    @Args('releasedAt', { type: () => Date }) releasedAt: Date,
    @Args('version', { type: () => Int, nullable: true })
    version?: number | null,
  ): Promise<BackstageArticleDto> {
    return this.articleService.release(id, {
      releasedAt,
      userId,
      version: version ?? undefined,
    });
  }

  @Mutation(() => BackstageArticleDto)
  @AllowActions([[BaseResource.ARTICLE, BaseAction.WITHDRAW]])
  withdrawArticle(
    @Args('id', { type: () => ID }) id: string,
    @Args('version', { type: () => Int }) version: number,
  ): Promise<BackstageArticleDto> {
    return this.articleService.withdraw(id, version);
  }
}
