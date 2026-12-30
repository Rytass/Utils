# Change Log

All notable changes to this project will be documented in this file.
See [Conventional Commits](https://conventionalcommits.org) for commit guidelines.

# [0.6.0](https://github.com/Rytass/Utils/compare/%40rytass%2Fstorages-adapter-gcs%400.5.0...%40rytass%2Fstorages-adapter-gcs%400.6.0) (2026-12-30)

### Features

- **storages-adapter-gcs:** accept expiresIn in url ([80d5384](https://github.com/Rytass/Utils/commit/80d53845a72857265e5e8732442550ec7291cde9))

# [0.5.0](https://github.com/Rytass/Utils/compare/%40rytass%2Fstorages-adapter-gcs%400.4.1...%40rytass%2Fstorages-adapter-gcs%400.5.0) (2026-12-24)

- build!: upgrade the dependencies that require Node.js 22 ([8a4f568](https://github.com/Rytass/Utils/commit/8a4f5684493c4f71933a7b60afc0ac1a5880f05e))
- chore!: require Node.js 22.15 or later ([44f5da2](https://github.com/Rytass/Utils/commit/44f5da2445be28f1e7f41c2929c11946b3592b5d))

### BREAKING CHANGES

- Google Cloud Storage errors are GaxiosError instead of
  ApiError, with the same code and message. More file formats are recognized,
  so the generated extension of iWork, iso, caf, dff and cpio files changes.
- Node.js 20 is no longer supported.

## [0.4.1](https://github.com/Rytass/Utils/compare/%40rytass%2Fstorages-adapter-gcs%400.4.0...%40rytass%2Fstorages-adapter-gcs%400.4.1) (2026-12-24)

**Note:** Version bump only for package @rytass/storages-adapter-gcs

# [0.4.0](https://github.com/Rytass/Utils/compare/@rytass/storages-adapter-gcs@0.3.0...@rytass/storages-adapter-gcs@0.4.0) (2026-10-19)

### Bug Fixes

- **storages-adapter-gcs:** reject stream writes on upload or source errors ([cf267b3](https://github.com/Rytass/Utils/commit/cf267b3c1bef1ba83a5d89ac8262bd4de225645f))

### Features

- **storages-adapter-gcs:** support download filename on signed urls ([a8fe84c](https://github.com/Rytass/Utils/commit/a8fe84cb99f75bbd87ce02eb07a603d92465779d))

# [0.3.0](https://github.com/Rytass/Utils/compare/@rytass/storages-adapter-gcs@0.2.12...@rytass/storages-adapter-gcs@0.3.0) (2026-08-02)

### Bug Fixes

- widen internal [@rytass](https://github.com/rytass) dependency ranges to survive minor bumps ([fe1dd64](https://github.com/Rytass/Utils/commit/fe1dd6425f69a5098903f51bd62eefb29f2f5bd1))

## [0.2.12](https://github.com/Rytass/Utils/compare/@rytass/storages-adapter-gcs@0.2.11...@rytass/storages-adapter-gcs@0.2.12) (2026-05-18)

**Note:** Version bump only for package @rytass/storages-adapter-gcs

## [0.2.11](https://github.com/Rytass/Utils/compare/@rytass/storages-adapter-gcs@0.2.10...@rytass/storages-adapter-gcs@0.2.11) (2026-02-24)

**Note:** Version bump only for package @rytass/storages-adapter-gcs

## [0.2.10](https://github.com/Rytass/Utils/compare/@rytass/storages-adapter-gcs@0.2.9...@rytass/storages-adapter-gcs@0.2.10) (2026-02-05)

### Features

- **storages-adapter-gcs:** make credentials optional for ADC support ([3b03589](https://github.com/Rytass/Utils/commit/3b035896a1eaf4f22b15734486ca8c78a80c4aec))

## [0.2.9](https://github.com/Rytass/Utils/compare/@rytass/storages-adapter-gcs@0.2.8...@rytass/storages-adapter-gcs@0.2.9) (2025-12-05)

**Note:** Version bump only for package @rytass/storages-adapter-gcs

## [0.2.8](https://github.com/Rytass/Utils/compare/@rytass/storages-adapter-gcs@0.2.7...@rytass/storages-adapter-gcs@0.2.8) (2025-12-04)

**Note:** Version bump only for package @rytass/storages-adapter-gcs

## [0.2.7](https://github.com/Rytass/Utils/compare/@rytass/storages-adapter-gcs@0.2.6...@rytass/storages-adapter-gcs@0.2.7) (2025-09-11)

### Features

- migrate to Nx project-based configuration ([c2d9ca4](https://github.com/Rytass/Utils/commit/c2d9ca46c00ace42bcbf69300dcc43a7346cb9aa))

### Tests

- migrate to standardized test structure ([b7dc99e](https://github.com/Rytass/Utils/commit/b7dc99ef85f5951480dfdae6198cefa252c15423))

### BREAKING CHANGES

- Test directory structure changed from **test** to **tests**

🤖 Generated with [Claude Code](https://claude.ai/code)

Co-Authored-By: Claude <noreply@anthropic.com>

## [0.2.6](https://github.com/Rytass/Utils/compare/@rytass/storages-adapter-gcs@0.2.5...@rytass/storages-adapter-gcs@0.2.6) (2025-09-09)

### Bug Fixes

- resolve workspace-level yarn test/build errors ([5977670](https://github.com/Rytass/Utils/commit/597767019b79691cb373d34df089369b585e64fb))

### Features

- add test:coverage script to all packages ([f73bce5](https://github.com/Rytass/Utils/commit/f73bce52024d453755824fa6af784f13da50061f))
- upgrade file-type from v16.5.4 to v21.0.0 ([eb8217b](https://github.com/Rytass/Utils/commit/eb8217b76c4a0d74061f782c082fd4183961bb12))

### BREAKING CHANGES

- file-type v21 is ESM-only, requires Node.js 18+

🤖 Generated with [Claude Code](https://claude.ai/code)

Co-Authored-By: Claude <noreply@anthropic.com>

## [0.2.5](https://github.com/Rytass/Utils/compare/@rytass/storages-adapter-gcs@0.2.4...@rytass/storages-adapter-gcs@0.2.5) (2025-08-19)

**Note:** Version bump only for package @rytass/storages-adapter-gcs

## [0.2.4](https://github.com/Rytass/Utils/compare/@rytass/storages-adapter-gcs@0.2.3...@rytass/storages-adapter-gcs@0.2.4) (2024-11-29)

**Note:** Version bump only for package @rytass/storages-adapter-gcs

## [0.2.3](https://github.com/Rytass/Utils/compare/@rytass/storages-adapter-gcs@0.2.2...@rytass/storages-adapter-gcs@0.2.3) (2024-07-23)

**Note:** Version bump only for package @rytass/storages-adapter-gcs

## [0.2.2](https://github.com/Rytass/Utils/compare/@rytass/storages-adapter-gcs@0.2.1...@rytass/storages-adapter-gcs@0.2.2) (2023-06-05)

**Note:** Version bump only for package @rytass/storages-adapter-gcs

## [0.2.1](https://github.com/Rytass/Utils/compare/@rytass/storages-adapter-gcs@0.2.0...@rytass/storages-adapter-gcs@0.2.1) (2023-05-10)

### Features

- **storages-adapter-azure-blob:** add azure blob storage blob ([2276246](https://github.com/Rytass/Utils/commit/227624624b530287e747b3fda244cf9e4bb714df))

# [0.2.0](https://github.com/Rytass/Utils/compare/@rytass/storages-adapter-gcs@0.1.4...@rytass/storages-adapter-gcs@0.2.0) (2023-02-27)

### Features

- **storages:** auto detect mime for content type ([4c8a951](https://github.com/Rytass/Utils/commit/4c8a9515a1852d8431a6e9e1345d79b3e652de0c))

## [0.1.4](https://github.com/Rytass/Utils/compare/@rytass/storages-adapter-gcs@0.1.3...@rytass/storages-adapter-gcs@0.1.4) (2023-02-26)

**Note:** Version bump only for package @rytass/storages-adapter-gcs

## [0.1.3](https://github.com/Rytass/Utils/compare/@rytass/storages-adapter-gcs@0.1.2...@rytass/storages-adapter-gcs@0.1.3) (2022-11-15)

### Bug Fixes

- **storages-adapter-gcs:** default signed url expires ([9e97296](https://github.com/Rytass/Utils/commit/9e97296397d0fb1ccbdfd78740364c4dc78a06b9))

## [0.1.2](https://github.com/Rytass/Utils/compare/@rytass/storages-adapter-gcs@0.1.1...@rytass/storages-adapter-gcs@0.1.2) (2022-10-19)

### Features

- **storages:** add isExists method for all adapters ([08bb05e](https://github.com/Rytass/Utils/commit/08bb05e669004dcc3a4f3e219a0c363ce9e9ef1a))

## 0.1.1 (2022-10-19)

### Features

- **storages-adapter-gcs:** add Google Cloud Storage adapter ([b71e47f](https://github.com/Rytass/Utils/commit/b71e47f267978905d639d2a0a41df812e7e77f74))
- **storages-adapter-s3:** add AWS S3 adapter ([2269089](https://github.com/Rytass/Utils/commit/2269089b63bc387662c558123525a91a26a36e17))
