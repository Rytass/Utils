# Change Log

All notable changes to this project will be documented in this file.
See [Conventional Commits](https://conventionalcommits.org) for commit guidelines.

## [0.5.1](https://github.com/Rytass/Utils/compare/%40rytass%2Fcms-base-nestjs-graphql-module%400.5.0...%40rytass%2Fcms-base-nestjs-graphql-module%400.5.1) (2026-12-24)

### Bug Fixes

- correct the peer dependency ranges of the nestjs modules ([84e80e0](https://github.com/Rytass/Utils/commit/84e80e0d1fa288e7aabba7f865d7b57e32cc17f9))

# [0.5.0](https://github.com/Rytass/Utils/compare/%40rytass%2Fcms-base-nestjs-graphql-module%400.4.0...%40rytass%2Fcms-base-nestjs-graphql-module%400.5.0) (2026-12-24)

- fix(cms-base-nestjs-graphql-module)!: require the submit permission for submitted articles ([f8f0844](https://github.com/Rytass/Utils/commit/f8f0844a207fab7c7555e332e83505731e9811b8))

### BREAKING CHANGES

- submitted: true on createArticle and updateArticle needs
  the article SUBMIT permission, and fails with a 403 without it. Grant it to
  the roles that submit this way. Not checked when enableGlobalGuard is false.

# [0.4.0](https://github.com/Rytass/Utils/compare/%40rytass%2Fcms-base-nestjs-graphql-module%400.3.1...%40rytass%2Fcms-base-nestjs-graphql-module%400.4.0) (2026-12-24)

- chore!: require Node.js 22.15 or later ([44f5da2](https://github.com/Rytass/Utils/commit/44f5da2445be28f1e7f41c2929c11946b3592b5d))
- fix(cms-base-nestjs-graphql-module)!: require publishing permissions for releasedAt ([31a5fd8](https://github.com/Rytass/Utils/commit/31a5fd8dc8c1743bbb27df144cddb0314cd3572c))

### BREAKING CHANGES

- Node.js 20 is no longer supported.
- releasedAt needs the article RELEASE permission and signatureLevel needs
  APPROVE. With signature levels configured, releasedAt needs both. Nothing is checked when
  enableGlobalGuard is false.

## [0.3.1](https://github.com/Rytass/Utils/compare/%40rytass%2Fcms-base-nestjs-graphql-module%400.3.0...%40rytass%2Fcms-base-nestjs-graphql-module%400.3.1) (2026-12-24)

### Bug Fixes

- **cms-base-nestjs-graphql-module:** record the signer and default the category name language ([8c92e94](https://github.com/Rytass/Utils/commit/8c92e94860df28c658d5319b9cab81367761e41e))

# [0.3.0](https://github.com/Rytass/Utils/compare/@rytass/cms-base-nestjs-graphql-module@0.2.0...@rytass/cms-base-nestjs-graphql-module@0.3.0) (2026-11-05)

- fix(cms-base-nestjs-graphql-module)!: stop exposing member account on public Article.releasedBy ([00befe1](https://github.com/Rytass/Utils/commit/00befe1ce1f08fe9cbd55a6663b9b89ee839b774))

### BREAKING CHANGES

- Article.releasedBy now returns PublicUser { id };
  queries selecting `account` on the public Article must drop it.

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_015baQopjTUKu1F8GsAmYEsc

# [0.2.0](https://github.com/Rytass/Utils/compare/@rytass/cms-base-nestjs-graphql-module@0.1.30...@rytass/cms-base-nestjs-graphql-module@0.2.0) (2026-08-02)

### Bug Fixes

- **cms-base-nestjs-graphql-module:** move sibling [@rytass](https://github.com/rytass) modules to peer dependencies ([3232cca](https://github.com/Rytass/Utils/commit/3232cca49849b11ec1f191f8df94ea721fc31169))

### BREAKING CHANGES

- **cms-base-nestjs-graphql-module:** consumers must declare @rytass/cms-base-nestjs-module and
  @rytass/member-base-nestjs-module in their own package.json.

Co-Authored-By: Claude Opus 5 (1M context) <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_012F8e8DwRa31CuqD5UdXsJ6

## [0.1.30](https://github.com/Rytass/Utils/compare/@rytass/cms-base-nestjs-graphql-module@0.1.29...@rytass/cms-base-nestjs-graphql-module@0.1.30) (2026-07-07)

**Note:** Version bump only for package @rytass/cms-base-nestjs-graphql-module

## [0.1.29](https://github.com/Rytass/Utils/compare/@rytass/cms-base-nestjs-graphql-module@0.1.28...@rytass/cms-base-nestjs-graphql-module@0.1.29) (2026-02-24)

**Note:** Version bump only for package @rytass/cms-base-nestjs-graphql-module

## [0.1.28](https://github.com/Rytass/Utils/compare/@rytass/cms-base-nestjs-graphql-module@0.1.27...@rytass/cms-base-nestjs-graphql-module@0.1.28) (2026-02-02)

**Note:** Version bump only for package @rytass/cms-base-nestjs-graphql-module

## [0.1.27](https://github.com/Rytass/Utils/compare/@rytass/cms-base-nestjs-graphql-module@0.1.26...@rytass/cms-base-nestjs-graphql-module@0.1.27) (2026-02-02)

**Note:** Version bump only for package @rytass/cms-base-nestjs-graphql-module

## [0.1.26](https://github.com/Rytass/Utils/compare/@rytass/cms-base-nestjs-graphql-module@0.1.25...@rytass/cms-base-nestjs-graphql-module@0.1.26) (2026-02-02)

**Note:** Version bump only for package @rytass/cms-base-nestjs-graphql-module

## [0.1.25](https://github.com/Rytass/Utils/compare/@rytass/cms-base-nestjs-graphql-module@0.1.24...@rytass/cms-base-nestjs-graphql-module@0.1.25) (2026-02-02)

**Note:** Version bump only for package @rytass/cms-base-nestjs-graphql-module

## [0.1.24](https://github.com/Rytass/Utils/compare/@rytass/cms-base-nestjs-graphql-module@0.1.23...@rytass/cms-base-nestjs-graphql-module@0.1.24) (2026-01-14)

**Note:** Version bump only for package @rytass/cms-base-nestjs-graphql-module

## [0.1.23](https://github.com/Rytass/Utils/compare/@rytass/cms-base-nestjs-graphql-module@0.1.22...@rytass/cms-base-nestjs-graphql-module@0.1.23) (2025-12-05)

### Bug Fixes

- **cms-base-nestjs-graphql-module:** add sorter to articles query for consistent ordering ([6400648](https://github.com/Rytass/Utils/commit/64006485edb04d5e70d6d02f984b1eb2894c5f04))
- **cms-base-nestjs-graphql-module:** use categoriesLoaderNoCache in BackstageArticleResolver for uncached category loading ([f57f5ab](https://github.com/Rytass/Utils/commit/f57f5ab77d94cbc1bb0cf3bb5b79e5194cda33c2))

## [0.1.22](https://github.com/Rytass/Utils/compare/@rytass/cms-base-nestjs-graphql-module@0.1.21...@rytass/cms-base-nestjs-graphql-module@0.1.22) (2025-12-05)

**Note:** Version bump only for package @rytass/cms-base-nestjs-graphql-module

## [0.1.21](https://github.com/Rytass/Utils/compare/@rytass/cms-base-nestjs-graphql-module@0.1.20...@rytass/cms-base-nestjs-graphql-module@0.1.21) (2025-12-04)

**Note:** Version bump only for package @rytass/cms-base-nestjs-graphql-module

## [0.1.20](https://github.com/Rytass/Utils/compare/@rytass/cms-base-nestjs-graphql-module@0.1.19...@rytass/cms-base-nestjs-graphql-module@0.1.20) (2025-11-10)

**Note:** Version bump only for package @rytass/cms-base-nestjs-graphql-module

## [0.1.19](https://github.com/Rytass/Utils/compare/@rytass/cms-base-nestjs-graphql-module@0.1.18...@rytass/cms-base-nestjs-graphql-module@0.1.19) (2025-10-20)

**Note:** Version bump only for package @rytass/cms-base-nestjs-graphql-module

## [0.1.18](https://github.com/Rytass/Utils/compare/@rytass/cms-base-nestjs-graphql-module@0.1.17...@rytass/cms-base-nestjs-graphql-module@0.1.18) (2025-09-22)

**Note:** Version bump only for package @rytass/cms-base-nestjs-graphql-module

## [0.1.17](https://github.com/Rytass/Utils/compare/@rytass/cms-base-nestjs-graphql-module@0.1.16...@rytass/cms-base-nestjs-graphql-module@0.1.17) (2025-09-16)

**Note:** Version bump only for package @rytass/cms-base-nestjs-graphql-module

## [0.1.16](https://github.com/Rytass/Utils/compare/@rytass/cms-base-nestjs-graphql-module@0.1.15...@rytass/cms-base-nestjs-graphql-module@0.1.16) (2025-09-16)

**Note:** Version bump only for package @rytass/cms-base-nestjs-graphql-module

## [0.1.15](https://github.com/Rytass/Utils/compare/@rytass/cms-base-nestjs-graphql-module@0.1.14...@rytass/cms-base-nestjs-graphql-module@0.1.15) (2025-09-16)

**Note:** Version bump only for package @rytass/cms-base-nestjs-graphql-module

## [0.1.14](https://github.com/Rytass/Utils/compare/@rytass/cms-base-nestjs-graphql-module@0.1.13...@rytass/cms-base-nestjs-graphql-module@0.1.14) (2025-09-15)

**Note:** Version bump only for package @rytass/cms-base-nestjs-graphql-module

## [0.1.13](https://github.com/Rytass/Utils/compare/@rytass/cms-base-nestjs-graphql-module@0.1.12...@rytass/cms-base-nestjs-graphql-module@0.1.13) (2025-09-11)

### Features

- migrate to Nx project-based configuration ([c2d9ca4](https://github.com/Rytass/Utils/commit/c2d9ca46c00ace42bcbf69300dcc43a7346cb9aa))

### Tests

- migrate to standardized test structure ([b7dc99e](https://github.com/Rytass/Utils/commit/b7dc99ef85f5951480dfdae6198cefa252c15423))

### BREAKING CHANGES

- Test directory structure changed from **test** to **tests**

🤖 Generated with [Claude Code](https://claude.ai/code)

Co-Authored-By: Claude <noreply@anthropic.com>

## [0.1.12](https://github.com/Rytass/Utils/compare/@rytass/cms-base-nestjs-graphql-module@0.1.11...@rytass/cms-base-nestjs-graphql-module@0.1.12) (2025-09-09)

### Bug Fixes

- **cms-base:** resolve @typescript-eslint/no-explicit-any errors across CMS modules ([3f64a47](https://github.com/Rytass/Utils/commit/3f64a470dff434558ba208709fd24de2d8d3ec6b))

### Features

- add test:coverage script to all packages ([f73bce5](https://github.com/Rytass/Utils/commit/f73bce52024d453755824fa6af784f13da50061f))
- upgrade file-type from v16.5.4 to v21.0.0 ([eb8217b](https://github.com/Rytass/Utils/commit/eb8217b76c4a0d74061f782c082fd4183961bb12))

### BREAKING CHANGES

- file-type v21 is ESM-only, requires Node.js 18+

🤖 Generated with [Claude Code](https://claude.ai/code)

Co-Authored-By: Claude <noreply@anthropic.com>

## [0.1.11](https://github.com/Rytass/Utils/compare/@rytass/cms-base-nestjs-graphql-module@0.1.10...@rytass/cms-base-nestjs-graphql-module@0.1.11) (2025-08-24)

**Note:** Version bump only for package @rytass/cms-base-nestjs-graphql-module

## [0.1.10](https://github.com/Rytass/Utils/compare/@rytass/cms-base-nestjs-graphql-module@0.1.9...@rytass/cms-base-nestjs-graphql-module@0.1.10) (2025-08-19)

**Note:** Version bump only for package @rytass/cms-base-nestjs-graphql-module

## [0.1.9](https://github.com/Rytass/Utils/compare/@rytass/cms-base-nestjs-graphql-module@0.1.8...@rytass/cms-base-nestjs-graphql-module@0.1.9) (2025-08-04)

**Note:** Version bump only for package @rytass/cms-base-nestjs-graphql-module

## [0.1.8](https://github.com/Rytass/Utils/compare/@rytass/cms-base-nestjs-graphql-module@0.1.7...@rytass/cms-base-nestjs-graphql-module@0.1.8) (2025-08-04)

**Note:** Version bump only for package @rytass/cms-base-nestjs-graphql-module

## [0.1.7](https://github.com/Rytass/Utils/compare/@rytass/cms-base-nestjs-graphql-module@0.1.6...@rytass/cms-base-nestjs-graphql-module@0.1.7) (2025-08-04)

**Note:** Version bump only for package @rytass/cms-base-nestjs-graphql-module

## [0.1.6](https://github.com/Rytass/Utils/compare/@rytass/cms-base-nestjs-graphql-module@0.1.5...@rytass/cms-base-nestjs-graphql-module@0.1.6) (2025-08-04)

**Note:** Version bump only for package @rytass/cms-base-nestjs-graphql-module

## [0.1.5](https://github.com/Rytass/Utils/compare/@rytass/cms-base-nestjs-graphql-module@0.1.4...@rytass/cms-base-nestjs-graphql-module@0.1.5) (2025-08-04)

**Note:** Version bump only for package @rytass/cms-base-nestjs-graphql-module

## [0.1.4](https://github.com/Rytass/Utils/compare/@rytass/cms-base-nestjs-graphql-module@0.1.3...@rytass/cms-base-nestjs-graphql-module@0.1.4) (2025-08-04)

**Note:** Version bump only for package @rytass/cms-base-nestjs-graphql-module

## [0.1.3](https://github.com/Rytass/Utils/compare/@rytass/cms-base-nestjs-graphql-module@0.1.2...@rytass/cms-base-nestjs-graphql-module@0.1.3) (2025-08-04)

**Note:** Version bump only for package @rytass/cms-base-nestjs-graphql-module

## [0.1.2](https://github.com/Rytass/Utils/compare/@rytass/cms-base-nestjs-graphql-module@0.1.1...@rytass/cms-base-nestjs-graphql-module@0.1.2) (2025-08-04)

**Note:** Version bump only for package @rytass/cms-base-nestjs-graphql-module

## [0.1.1](https://github.com/Rytass/Utils/compare/@rytass/cms-base-nestjs-graphql-module@0.1.0...@rytass/cms-base-nestjs-graphql-module@0.1.1) (2025-08-04)

**Note:** Version bump only for package @rytass/cms-base-nestjs-graphql-module

# [0.1.0](https://github.com/Rytass/Utils/compare/@rytass/cms-base-nestjs-graphql-module@0.0.27...@rytass/cms-base-nestjs-graphql-module@0.1.0) (2025-07-28)

**Note:** Version bump only for package @rytass/cms-base-nestjs-graphql-module

## [0.0.27](https://github.com/Rytass/Utils/compare/@rytass/cms-base-nestjs-graphql-module@0.0.26...@rytass/cms-base-nestjs-graphql-module@0.0.27) (2025-07-17)

### Bug Fixes

- **cms-base-nestjs-graphql-module:** update categoryIds, parentIds, and ids fields to use ID type ([0ab423c](https://github.com/Rytass/Utils/commit/0ab423cf63cc76437bb1700e82a0197b8fff4367))

## [0.0.26](https://github.com/Rytass/Utils/compare/@rytass/cms-base-nestjs-graphql-module@0.0.25...@rytass/cms-base-nestjs-graphql-module@0.0.26) (2025-07-15)

### Features

- **cms-base-nestjs-graphql-module:** add support for custom article fields and async options ([7d719fe](https://github.com/Rytass/Utils/commit/7d719feb7dad91fd1f046c53514ea6f89dfb0156))

## [0.0.25](https://github.com/Rytass/Utils/compare/@rytass/cms-base-nestjs-graphql-module@0.0.24...@rytass/cms-base-nestjs-graphql-module@0.0.25) (2025-07-14)

### Features

- **cms-base-nestjs-graphql-module:** add BackstageCategoryResolver and CategoryMultiLanguageNameDto for multi-language support ([3285ffc](https://github.com/Rytass/Utils/commit/3285ffcb0364271e4b037bf7857b083ed9390334))
- **cms-base-nestjs-graphql-module:** add sorter field to BackstageArticleArgs for article sorting ([14fa2fd](https://github.com/Rytass/Utils/commit/14fa2fda9cfefbebab9db0b55766f37092402fbb))
- **cms-base-nestjs-graphql-module:** add sorter field to CategoriesArgs for category sorting ([fa0d57e](https://github.com/Rytass/Utils/commit/fa0d57e83a14d510168ff99a1690d360ec3beb65))

## [0.0.24](https://github.com/Rytass/Utils/compare/@rytass/cms-base-nestjs-graphql-module@0.0.23...@rytass/cms-base-nestjs-graphql-module@0.0.24) (2025-07-08)

### Bug Fixes

- **cms-base-nestjs-graphql-module:** fix multiple language mode is not enabled ([74ee78f](https://github.com/Rytass/Utils/commit/74ee78fd36194e03d0bffced87675428bc07d92c))

### Features

- **cms-base-nestjs-graphql-module:** replace IsPublic with AllowActions for article and category mutations and queries; add BaseAction and BaseResource enums ([31f85f4](https://github.com/Rytass/Utils/commit/31f85f441f8d7919abd43f19d1f7da865a72b575))

## [0.0.23](https://github.com/Rytass/Utils/compare/@rytass/cms-base-nestjs-graphql-module@0.0.22...@rytass/cms-base-nestjs-graphql-module@0.0.23) (2025-06-30)

**Note:** Version bump only for package @rytass/cms-base-nestjs-graphql-module

## [0.0.22](https://github.com/Rytass/Utils/compare/@rytass/cms-base-nestjs-graphql-module@0.0.21...@rytass/cms-base-nestjs-graphql-module@0.0.22) (2025-06-29)

### Bug Fixes

- **cms-base-nestjs-graphql-module:** update withdrawArticle method to include version parameter ([b5a916b](https://github.com/Rytass/Utils/commit/b5a916ba5be5347d71331750c85c88d7b2f0286a))

## [0.0.21](https://github.com/Rytass/Utils/compare/@rytass/cms-base-nestjs-graphql-module@0.0.20...@rytass/cms-base-nestjs-graphql-module@0.0.21) (2025-06-26)

### Bug Fixes

- **cms-base-nestjs-graphql-module:** improve serialize method in QuadratsContentScalar to handle string values correctly ([d6f2e30](https://github.com/Rytass/Utils/commit/d6f2e30c52d052e1d4b944d67902f63d4e1bf2d4))
- **cms-base-nestjs-graphql-module:** remove unnecessary console log in createArticle method ([53a04c2](https://github.com/Rytass/Utils/commit/53a04c26468b593ea706b6e35320da02a6c0aed5))
- **cms-base-nestjs-graphql-module:** simplify rejectArticle method by removing version parameter ([9702179](https://github.com/Rytass/Utils/commit/9702179565f45d13b600aca81c19478275c46d36))

### Features

- **cms-base-nestjs-graphql-module:** add articleId field to ArticleResolver and BackstageArticleResolver ([a320973](https://github.com/Rytass/Utils/commit/a3209734592952472fa2b05ed0f98cbf5836c8e9))
- **cms-base-nestjs-graphql-module:** add deleteArticleVersion mutation and update version handling in approve, reject, and release mutations ([7aa031a](https://github.com/Rytass/Utils/commit/7aa031a88fe71417afbcf828b5cb13e34c0c5861))
- **cms-base-nestjs-graphql-module:** refactor article creation and update logic to use resolveCreateArticleArgs method for better multi-language support ([6db339d](https://github.com/Rytass/Utils/commit/6db339d68104be04e5d4c4280204329166f1dc19))
- **cms-base-nestjs-graphql-module:** update submitArticle and add putBackArticle methods for improved article management ([b68418e](https://github.com/Rytass/Utils/commit/b68418ec689593268c4076d4bd42a6b3ab0227e4))

## [0.0.20](https://github.com/Rytass/Utils/compare/@rytass/cms-base-nestjs-graphql-module@0.0.19...@rytass/cms-base-nestjs-graphql-module@0.0.20) (2025-06-23)

### Features

- **cms-base-nestjs-graphql-module:** resolve id with version ([7996927](https://github.com/Rytass/Utils/commit/799692753719e1da5005ee2afd48a37c6d1620e8))

## [0.0.19](https://github.com/Rytass/Utils/compare/@rytass/cms-base-nestjs-graphql-module@0.0.18...@rytass/cms-base-nestjs-graphql-module@0.0.19) (2025-06-23)

### Features

- **cms-base-nestjs-graphql-module:** add signatures resolver ([0f437c9](https://github.com/Rytass/Utils/commit/0f437c94bd478f44dcd39a00cda38c12c233e90c))

## [0.0.18](https://github.com/Rytass/Utils/compare/@rytass/cms-base-nestjs-graphql-module@0.0.17...@rytass/cms-base-nestjs-graphql-module@0.0.18) (2025-06-23)

### Features

- **cms-base-nestjs-graphql-module:** add stage version type support ([6bbe49e](https://github.com/Rytass/Utils/commit/6bbe49ee31c26398e4ae1b955d9c26bfb6d6a353))

## [0.0.17](https://github.com/Rytass/Utils/compare/@rytass/cms-base-nestjs-graphql-module@0.0.16...@rytass/cms-base-nestjs-graphql-module@0.0.17) (2025-06-23)

### Features

- **cms-base-nestjs-graphql-module:** add stage loader ([695760d](https://github.com/Rytass/Utils/commit/695760de302a08f9a1e40ad175a027f42112bbb5))

## [0.0.16](https://github.com/Rytass/Utils/compare/@rytass/cms-base-nestjs-graphql-module@0.0.15...@rytass/cms-base-nestjs-graphql-module@0.0.16) (2025-06-23)

### Features

- **cms-base-nestjs-graphql-module:** versions field ([8a16b54](https://github.com/Rytass/Utils/commit/8a16b54a9244c0d023f5915e6071bf8647a3e09a))

## [0.0.15](https://github.com/Rytass/Utils/compare/@rytass/cms-base-nestjs-graphql-module@0.0.14...@rytass/cms-base-nestjs-graphql-module@0.0.15) (2025-06-23)

### Features

- **cms-base-nestjs-graphql-module:** support multi language fields ([65bc55a](https://github.com/Rytass/Utils/commit/65bc55ab3739ee23a5858a185371e2d0df27ca0a))

## [0.0.14](https://github.com/Rytass/Utils/compare/@rytass/cms-base-nestjs-graphql-module@0.0.13...@rytass/cms-base-nestjs-graphql-module@0.0.14) (2025-06-23)

**Note:** Version bump only for package @rytass/cms-base-nestjs-graphql-module

## [0.0.13](https://github.com/Rytass/Utils/compare/@rytass/cms-base-nestjs-graphql-module@0.0.12...@rytass/cms-base-nestjs-graphql-module@0.0.13) (2025-06-23)

### Features

- **cms-base-nestjs-graphql-module:** add more resolver ([a706558](https://github.com/Rytass/Utils/commit/a7065582f0dd950d898ec061dcbe5a054c115d7c))

## [0.0.12](https://github.com/Rytass/Utils/compare/@rytass/cms-base-nestjs-graphql-module@0.0.11...@rytass/cms-base-nestjs-graphql-module@0.0.12) (2025-06-23)

### Bug Fixes

- **cms-base-nestjs-graphql-module:** support multi language option ([09bc2c2](https://github.com/Rytass/Utils/commit/09bc2c2a57cca2d9175ce39eb297e5bb1ee46c79))

## [0.0.11](https://github.com/Rytass/Utils/compare/@rytass/cms-base-nestjs-graphql-module@0.0.10...@rytass/cms-base-nestjs-graphql-module@0.0.11) (2025-06-23)

**Note:** Version bump only for package @rytass/cms-base-nestjs-graphql-module

## [0.0.10](https://github.com/Rytass/Utils/compare/@rytass/cms-base-nestjs-graphql-module@0.0.9...@rytass/cms-base-nestjs-graphql-module@0.0.10) (2025-06-23)

**Note:** Version bump only for package @rytass/cms-base-nestjs-graphql-module

## [0.0.9](https://github.com/Rytass/Utils/compare/@rytass/cms-base-nestjs-graphql-module@0.0.8...@rytass/cms-base-nestjs-graphql-module@0.0.9) (2025-06-23)

### Features

- **cms-base-nestjs-graphql-module:** add article resolver fields on categories and releaesdBy ([121ebd6](https://github.com/Rytass/Utils/commit/121ebd614ae7d84b495bc7f6a2ec8f7955ae3cec))

## [0.0.8](https://github.com/Rytass/Utils/compare/@rytass/cms-base-nestjs-graphql-module@0.0.7...@rytass/cms-base-nestjs-graphql-module@0.0.8) (2025-06-23)

### Features

- **cms-base-nestjs-graphql-module:** only return released article on public query ([e3ba06c](https://github.com/Rytass/Utils/commit/e3ba06cf6a62b4a206773d328163f55c47971550))

## [0.0.7](https://github.com/Rytass/Utils/compare/@rytass/cms-base-nestjs-graphql-module@0.0.6...@rytass/cms-base-nestjs-graphql-module@0.0.7) (2025-06-23)

### Bug Fixes

- **cms-base-nestjs-graphql-module:** support multi language mode detection ([24f599b](https://github.com/Rytass/Utils/commit/24f599ba607ddf37d3dc5f45d542a88214007624))

## [0.0.6](https://github.com/Rytass/Utils/compare/@rytass/cms-base-nestjs-graphql-module@0.0.5...@rytass/cms-base-nestjs-graphql-module@0.0.6) (2025-06-23)

**Note:** Version bump only for package @rytass/cms-base-nestjs-graphql-module

## [0.0.5](https://github.com/Rytass/Utils/compare/@rytass/cms-base-nestjs-graphql-module@0.0.4...@rytass/cms-base-nestjs-graphql-module@0.0.5) (2025-06-23)

### Bug Fixes

- **cms-base-nestjs-graphql-module:** missing object type decorator ([a633952](https://github.com/Rytass/Utils/commit/a633952c70c5972f13441efeb22393233fd09902))

## [0.0.4](https://github.com/Rytass/Utils/compare/@rytass/cms-base-nestjs-graphql-module@0.0.3...@rytass/cms-base-nestjs-graphql-module@0.0.4) (2025-06-23)

### Features

- **cms-base-nestjs-graphql-module:** remove interface type ([0807267](https://github.com/Rytass/Utils/commit/080726720133ef45c50b2661cafbff634d2ba98a))

## [0.0.3](https://github.com/Rytass/Utils/compare/@rytass/cms-base-nestjs-graphql-module@0.0.2...@rytass/cms-base-nestjs-graphql-module@0.0.3) (2025-06-23)

**Note:** Version bump only for package @rytass/cms-base-nestjs-graphql-module

## 0.0.2 (2025-06-23)

### Features

- **cms-base-nestjs-graphql-module:** add CmsBaseModule and CmsService with basic functionality ([0958153](https://github.com/Rytass/Utils/commit/09581532b636a888cf9765181ab39f8bdc2ced01))
- **cms-base-nestjs-graphql-module:** add DataLoaders (articles, categories, members), GraphQL DTOs, queries/mutations/resolvers, Language decorator, and custom scalar for QuadratsContent ([9763977](https://github.com/Rytass/Utils/commit/9763977fa2d66d7b4c9b927ba09018133cf01859))
- **cms-base-nestjs-graphql-module:** initialize GraphQL module with basic structure and configuration ([4316755](https://github.com/Rytass/Utils/commit/4316755531923aa606e7efaf03f1856d7345df7d))
- **cms-base-nestjs-module:** add userId option to release method and update releasedBy field ([1138ad6](https://github.com/Rytass/Utils/commit/1138ad6b33daa73e0ac2363b7fda9ad598762075))
