# Change Log

All notable changes to this project will be documented in this file.
See [Conventional Commits](https://conventionalcommits.org) for commit guidelines.

# [0.4.0](https://github.com/Rytass/Utils/compare/%40rytass%2Fstorages-adapter-azure-blob%400.3.0...%40rytass%2Fstorages-adapter-azure-blob%400.4.0) (2026-12-30)

### Features

- **storages-adapter-azure-blob:** accept expiresIn in url ([bf8a70b](https://github.com/Rytass/Utils/commit/bf8a70b0ac0a473d8f51720664255601e600473a))

# [0.3.0](https://github.com/Rytass/Utils/compare/%40rytass%2Fstorages-adapter-azure-blob%400.2.2...%40rytass%2Fstorages-adapter-azure-blob%400.3.0) (2026-12-24)

- build!: upgrade the dependencies that require Node.js 22 ([8a4f568](https://github.com/Rytass/Utils/commit/8a4f5684493c4f71933a7b60afc0ac1a5880f05e))
- chore!: require Node.js 22.15 or later ([44f5da2](https://github.com/Rytass/Utils/commit/44f5da2445be28f1e7f41c2929c11946b3592b5d))

### BREAKING CHANGES

- Google Cloud Storage errors are GaxiosError instead of
  ApiError, with the same code and message. More file formats are recognized,
  so the generated extension of iWork, iso, caf, dff and cpio files changes.
- Node.js 20 is no longer supported.

## [0.2.2](https://github.com/Rytass/Utils/compare/%40rytass%2Fstorages-adapter-azure-blob%400.2.1...%40rytass%2Fstorages-adapter-azure-blob%400.2.2) (2026-12-24)

### Bug Fixes

- **storages-adapter-azure-blob:** read buffers from the node response stream ([f3a1272](https://github.com/Rytass/Utils/commit/f3a1272d493975efe7c30ffbb8e24992a1083fa1))

## [0.2.1](https://github.com/Rytass/Utils/compare/@rytass/storages-adapter-azure-blob@0.2.0...@rytass/storages-adapter-azure-blob@0.2.1) (2026-10-19)

### Bug Fixes

- **storages-adapter-azure-blob:** settle temp uploads on errors and wait for copy completion ([f0cd56a](https://github.com/Rytass/Utils/commit/f0cd56ad03c411c25484691102fb6c6922251a9f))

# [0.2.0](https://github.com/Rytass/Utils/compare/@rytass/storages-adapter-azure-blob@0.1.10...@rytass/storages-adapter-azure-blob@0.2.0) (2026-08-02)

### Bug Fixes

- widen internal [@rytass](https://github.com/rytass) dependency ranges to survive minor bumps ([fe1dd64](https://github.com/Rytass/Utils/commit/fe1dd6425f69a5098903f51bd62eefb29f2f5bd1))

## [0.1.10](https://github.com/Rytass/Utils/compare/@rytass/storages-adapter-azure-blob@0.1.9...@rytass/storages-adapter-azure-blob@0.1.10) (2026-05-18)

**Note:** Version bump only for package @rytass/storages-adapter-azure-blob

## [0.1.9](https://github.com/Rytass/Utils/compare/@rytass/storages-adapter-azure-blob@0.1.8...@rytass/storages-adapter-azure-blob@0.1.9) (2026-02-24)

**Note:** Version bump only for package @rytass/storages-adapter-azure-blob

## [0.1.8](https://github.com/Rytass/Utils/compare/@rytass/storages-adapter-azure-blob@0.1.7...@rytass/storages-adapter-azure-blob@0.1.8) (2025-12-05)

**Note:** Version bump only for package @rytass/storages-adapter-azure-blob

## [0.1.7](https://github.com/Rytass/Utils/compare/@rytass/storages-adapter-azure-blob@0.1.6...@rytass/storages-adapter-azure-blob@0.1.7) (2025-12-04)

**Note:** Version bump only for package @rytass/storages-adapter-azure-blob

## [0.1.6](https://github.com/Rytass/Utils/compare/@rytass/storages-adapter-azure-blob@0.1.5...@rytass/storages-adapter-azure-blob@0.1.6) (2025-09-11)

### Features

- migrate to Nx project-based configuration ([c2d9ca4](https://github.com/Rytass/Utils/commit/c2d9ca46c00ace42bcbf69300dcc43a7346cb9aa))

### Tests

- migrate to standardized test structure ([b7dc99e](https://github.com/Rytass/Utils/commit/b7dc99ef85f5951480dfdae6198cefa252c15423))

### BREAKING CHANGES

- Test directory structure changed from **test** to **tests**

🤖 Generated with [Claude Code](https://claude.ai/code)

Co-Authored-By: Claude <noreply@anthropic.com>

## [0.1.5](https://github.com/Rytass/Utils/compare/@rytass/storages-adapter-azure-blob@0.1.4...@rytass/storages-adapter-azure-blob@0.1.5) (2025-09-09)

### Bug Fixes

- resolve workspace-level yarn test/build errors ([5977670](https://github.com/Rytass/Utils/commit/597767019b79691cb373d34df089369b585e64fb))

### Features

- add test:coverage script to all packages ([f73bce5](https://github.com/Rytass/Utils/commit/f73bce52024d453755824fa6af784f13da50061f))
- upgrade file-type from v16.5.4 to v21.0.0 ([eb8217b](https://github.com/Rytass/Utils/commit/eb8217b76c4a0d74061f782c082fd4183961bb12))

### BREAKING CHANGES

- file-type v21 is ESM-only, requires Node.js 18+

🤖 Generated with [Claude Code](https://claude.ai/code)

Co-Authored-By: Claude <noreply@anthropic.com>

## [0.1.4](https://github.com/Rytass/Utils/compare/@rytass/storages-adapter-azure-blob@0.1.3...@rytass/storages-adapter-azure-blob@0.1.4) (2025-08-19)

**Note:** Version bump only for package @rytass/storages-adapter-azure-blob

## [0.1.3](https://github.com/Rytass/Utils/compare/@rytass/storages-adapter-azure-blob@0.1.2...@rytass/storages-adapter-azure-blob@0.1.3) (2024-11-29)

**Note:** Version bump only for package @rytass/storages-adapter-azure-blob

## [0.1.2](https://github.com/Rytass/Utils/compare/@rytass/storages-adapter-azure-blob@0.1.1...@rytass/storages-adapter-azure-blob@0.1.2) (2024-07-23)

**Note:** Version bump only for package @rytass/storages-adapter-azure-blob

## 0.1.1 (2023-05-10)

### Features

- **storages-adapter-azure-blob:** add azure blob storage blob ([2276246](https://github.com/Rytass/Utils/commit/227624624b530287e747b3fda244cf9e4bb714df))
