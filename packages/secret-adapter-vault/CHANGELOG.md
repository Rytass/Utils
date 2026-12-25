# Change Log

All notable changes to this project will be documented in this file.
See [Conventional Commits](https://conventionalcommits.org) for commit guidelines.

# [0.6.0](https://github.com/Rytass/Utils/compare/%40rytass%2Fsecret-adapter-vault%400.5.1...%40rytass%2Fsecret-adapter-vault%400.6.0) (2026-12-24)

- chore!: require Node.js 22.15 or later ([44f5da2](https://github.com/Rytass/Utils/commit/44f5da2445be28f1e7f41c2929c11946b3592b5d))

### BREAKING CHANGES

- Node.js 20 is no longer supported.

## [0.5.1](https://github.com/Rytass/Utils/compare/%40rytass%2Fsecret-adapter-vault%400.5.0...%40rytass%2Fsecret-adapter-vault%400.5.1) (2026-12-24)

### Bug Fixes

- **secret-adapter-vault:** recover expired sessions and keep credentials out of errors ([89a4190](https://github.com/Rytass/Utils/commit/89a4190aa6081a0b6723c9b5892fe6337a9c735b))

# [0.5.0](https://github.com/Rytass/Utils/compare/@rytass/secret-adapter-vault@0.4.6...@rytass/secret-adapter-vault@0.5.0) (2026-08-02)

### Bug Fixes

- widen internal [@rytass](https://github.com/rytass) dependency ranges to survive minor bumps ([fe1dd64](https://github.com/Rytass/Utils/commit/fe1dd6425f69a5098903f51bd62eefb29f2f5bd1))

## [0.4.6](https://github.com/Rytass/Utils/compare/@rytass/secret-adapter-vault@0.4.5...@rytass/secret-adapter-vault@0.4.6) (2026-05-18)

**Note:** Version bump only for package @rytass/secret-adapter-vault

## [0.4.5](https://github.com/Rytass/Utils/compare/@rytass/secret-adapter-vault@0.4.4...@rytass/secret-adapter-vault@0.4.5) (2026-02-24)

### Bug Fixes

- upgrade axios to ^1.13.5 and lodash to ^4.17.23 for security patches ([55793c3](https://github.com/Rytass/Utils/commit/55793c3be6da21bae8221316b0e4bfbd79463293))

## [0.4.4](https://github.com/Rytass/Utils/compare/@rytass/secret-adapter-vault@0.4.3...@rytass/secret-adapter-vault@0.4.4) (2025-12-05)

**Note:** Version bump only for package @rytass/secret-adapter-vault

## [0.4.3](https://github.com/Rytass/Utils/compare/@rytass/secret-adapter-vault@0.4.2...@rytass/secret-adapter-vault@0.4.3) (2025-09-11)

### Features

- migrate to Nx project-based configuration ([c2d9ca4](https://github.com/Rytass/Utils/commit/c2d9ca46c00ace42bcbf69300dcc43a7346cb9aa))

### Tests

- migrate to standardized test structure ([b7dc99e](https://github.com/Rytass/Utils/commit/b7dc99ef85f5951480dfdae6198cefa252c15423))

### BREAKING CHANGES

- Test directory structure changed from **test** to **tests**

🤖 Generated with [Claude Code](https://claude.ai/code)

Co-Authored-By: Claude <noreply@anthropic.com>

## [0.4.2](https://github.com/Rytass/Utils/compare/@rytass/secret-adapter-vault@0.4.1...@rytass/secret-adapter-vault@0.4.2) (2025-09-09)

### Bug Fixes

- resolve workspace-level yarn test/build errors ([5977670](https://github.com/Rytass/Utils/commit/597767019b79691cb373d34df089369b585e64fb))
- **secret-adapter-vault, invoice-adapter-ezpay:** resolve ReferenceError in Jest mocks ([c9f221c](https://github.com/Rytass/Utils/commit/c9f221c6b3d774b9ad9172c818fe3a29c34883b6))
- **secret-vault:** resolve ESLint no-explicit-any violations ([96f432e](https://github.com/Rytass/Utils/commit/96f432e287213992efe138d9dadcf473889d3fd6))
- **wms-map-react-components:** resolve TypeScript compilation errors ([5d7ba43](https://github.com/Rytass/Utils/commit/5d7ba43e430a507ed2b443287c97fb886cf83bd3))

### Features

- add test:coverage script to all packages ([f73bce5](https://github.com/Rytass/Utils/commit/f73bce52024d453755824fa6af784f13da50061f))
- upgrade file-type from v16.5.4 to v21.0.0 ([eb8217b](https://github.com/Rytass/Utils/commit/eb8217b76c4a0d74061f782c082fd4183961bb12))

### BREAKING CHANGES

- file-type v21 is ESM-only, requires Node.js 18+

🤖 Generated with [Claude Code](https://claude.ai/code)

Co-Authored-By: Claude <noreply@anthropic.com>

## [0.4.1](https://github.com/Rytass/Utils/compare/@rytass/secret-adapter-vault@0.4.0...@rytass/secret-adapter-vault@0.4.1) (2025-08-19)

**Note:** Version bump only for package @rytass/secret-adapter-vault

# [0.4.0](https://github.com/Rytass/Utils/compare/@rytass/secret-adapter-vault@0.3.2...@rytass/secret-adapter-vault@0.4.0) (2025-07-28)

**Note:** Version bump only for package @rytass/secret-adapter-vault

## [0.3.2](https://github.com/Rytass/Utils/compare/@rytass/secret-adapter-vault@0.3.1...@rytass/secret-adapter-vault@0.3.2) (2025-07-16)

### Features

- **secret-adapter-vault:** add sync to online option on set and delete methods ([1d5abab](https://github.com/Rytass/Utils/commit/1d5abab41f2b9c2226912288081db6a14121bade))

## [0.3.1](https://github.com/Rytass/Utils/compare/@rytass/secret-adapter-vault@0.3.0...@rytass/secret-adapter-vault@0.3.1) (2024-11-29)

**Note:** Version bump only for package @rytass/secret-adapter-vault

# [0.3.0](https://github.com/Rytass/Utils/compare/@rytass/secret-adapter-vault@0.2.2...@rytass/secret-adapter-vault@0.3.0) (2024-10-07)

### Features

- **invoice-adapter-bank-pro:** new adapter: bank pro ([def2815](https://github.com/Rytass/Utils/commit/def281507eaa30fef550467b3fad6632e152ce17))

## [0.2.2](https://github.com/Rytass/Utils/compare/@rytass/secret-adapter-vault@0.2.1...@rytass/secret-adapter-vault@0.2.2) (2024-07-23)

### Bug Fixes

- **secret-adapter-vault:** typo ([ccefede](https://github.com/Rytass/Utils/commit/ccefede43d65b2253d9fbf4555b5d9802e5bc699))

## [0.2.1](https://github.com/Rytass/Utils/compare/@rytass/secret-adapter-vault@0.2.0...@rytass/secret-adapter-vault@0.2.1) (2023-10-12)

**Note:** Version bump only for package @rytass/secret-adapter-vault

# [0.2.0](https://github.com/Rytass/Utils/compare/@rytass/secret-adapter-vault@0.1.2...@rytass/secret-adapter-vault@0.2.0) (2023-05-20)

### Features

- **secret-adapter-vault-nestjs:** add env fallback feature, upgrade axios ([2b75b59](https://github.com/Rytass/Utils/commit/2b75b59926ad024a8c549bfdecaf49835df5a6f5))

## [0.1.2](https://github.com/Rytass/Utils/compare/@rytass/secret-adapter-vault@0.1.1...@rytass/secret-adapter-vault@0.1.2) (2022-07-11)

### Bug Fixes

- **secret-adapter-vault:** offline mode cache getter ([8043f98](https://github.com/Rytass/Utils/commit/8043f988ed928c1e0098b5bffaa1d05b9467ff83))

## [0.1.1](https://github.com/Rytass/Utils/compare/@rytass/secret-adapter-vault@0.1.0...@rytass/secret-adapter-vault@0.1.1) (2022-07-04)

**Note:** Version bump only for package @rytass/secret-adapter-vault

# 0.1.0 (2022-07-04)

### Features

- **payments-adapter-ecpay:** add virtual account bank limit feature ([28e74e9](https://github.com/Rytass/Utils/commit/28e74e918c77691cfc9398cf59f0be7874c40cd0))

## 0.0.9 (2022-06-07)

## 0.0.8 (2022-05-22)

## 0.0.7 (2022-05-02)

### Features

- **secret:** add vault secret adapter ([a6165f9](https://github.com/Rytass/Utils/commit/a6165f9bbbb23d55f23ec073c8d7e9fdcb15f556))

## [0.0.9](https://github.com/Rytass/Utils/compare/v0.0.8...v0.0.9) (2022-06-07)

**Note:** Version bump only for package @rytass/secret-adapter-vault

## [0.0.8](https://github.com/Rytass/Utils/compare/v0.0.7...v0.0.8) (2022-05-22)

**Note:** Version bump only for package @rytass/secret-adapter-vault

## [0.0.7](https://github.com/Rytass/Utils/compare/v0.0.6...v0.0.7) (2022-05-02)

### Features

- **secret:** add vault secret adapter ([a6165f9](https://github.com/Rytass/Utils/commit/a6165f9bbbb23d55f23ec073c8d7e9fdcb15f556))
