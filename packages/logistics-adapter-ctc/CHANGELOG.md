# Change Log

All notable changes to this project will be documented in this file.
See [Conventional Commits](https://conventionalcommits.org) for commit guidelines.

# [0.6.0](https://github.com/Rytass/Utils/compare/@rytass/logistics-adapter-ctc@0.5.0...@rytass/logistics-adapter-ctc@0.6.0) (2026-12-28)

### Bug Fixes

- **logistics-adapter-ctc:** stop hiding API errors as missing packages ([fbe9a65](https://github.com/Rytass/Utils/commit/fbe9a657c685447706f278c3709f3739046e48f9))

### BREAKING CHANGES

- trace() throws on authentication, server and network
  errors even with ignoreNotFound, and url is required.

# [0.5.0](https://github.com/Rytass/Utils/compare/%40rytass%2Flogistics-adapter-ctc%400.4.1...%40rytass%2Flogistics-adapter-ctc%400.5.0) (2026-12-24)

- fix(logistics-adapter-ctc)!: stop shipping an API token in the defaults ([e755f7a](https://github.com/Rytass/Utils/commit/e755f7a5d143eaacada7411486504e4590cb1291))
- chore!: require Node.js 22.15 or later ([44f5da2](https://github.com/Rytass/Utils/commit/44f5da2445be28f1e7f41c2929c11946b3592b5d))

### BREAKING CHANGES

- CtcLogistics no longer has an apiToken, and the
  constructor throws when none is given. Pass { ...CtcLogistics, apiToken }.
- Node.js 20 is no longer supported.

## [0.4.1](https://github.com/Rytass/Utils/compare/%40rytass%2Flogistics-adapter-ctc%400.4.0...%40rytass%2Flogistics-adapter-ctc%400.4.1) (2026-12-24)

### Bug Fixes

- **logistics-adapter-ctc:** keep tracking numbers inside their path segment ([6aa4a47](https://github.com/Rytass/Utils/commit/6aa4a479d8ba25347f854999ec35dd0da3d4172b))

# [0.4.0](https://github.com/Rytass/Utils/compare/@rytass/logistics-adapter-ctc@0.3.9...@rytass/logistics-adapter-ctc@0.4.0) (2026-08-02)

### Bug Fixes

- widen internal [@rytass](https://github.com/rytass) dependency ranges to survive minor bumps ([fe1dd64](https://github.com/Rytass/Utils/commit/fe1dd6425f69a5098903f51bd62eefb29f2f5bd1))

## [0.3.9](https://github.com/Rytass/Utils/compare/@rytass/logistics-adapter-ctc@0.3.8...@rytass/logistics-adapter-ctc@0.3.9) (2026-05-18)

**Note:** Version bump only for package @rytass/logistics-adapter-ctc

## [0.3.8](https://github.com/Rytass/Utils/compare/@rytass/logistics-adapter-ctc@0.3.7...@rytass/logistics-adapter-ctc@0.3.8) (2026-02-24)

### Bug Fixes

- upgrade axios to ^1.13.5 and lodash to ^4.17.23 for security patches ([55793c3](https://github.com/Rytass/Utils/commit/55793c3be6da21bae8221316b0e4bfbd79463293))

## [0.3.7](https://github.com/Rytass/Utils/compare/@rytass/logistics-adapter-ctc@0.3.6...@rytass/logistics-adapter-ctc@0.3.7) (2026-01-19)

### Bug Fixes

- **logistics-adapter-ctc:** rename payCode to paidCode in logistics options ([aa40e0a](https://github.com/Rytass/Utils/commit/aa40e0a3b41dc7909cef363644327c5b59c7d242))
- **logistics-adapter-ctc:** revert paidCode to payCode in changelog ([c90f887](https://github.com/Rytass/Utils/commit/c90f887d871b8aae2e45d907cb531e166759d4ad))

## [0.3.6](https://github.com/Rytass/Utils/compare/@rytass/logistics-adapter-ctc@0.3.5...@rytass/logistics-adapter-ctc@0.3.6) (2025-12-05)

**Note:** Version bump only for package @rytass/logistics-adapter-ctc

## [0.3.5](https://github.com/Rytass/Utils/compare/@rytass/logistics-adapter-ctc@0.3.4...@rytass/logistics-adapter-ctc@0.3.5) (2025-11-26)

### Features

- **api:** update logistics ctc lib error handling when create logistics ([0f4a01e](https://github.com/Rytass/Utils/commit/0f4a01e101434029426bdcebdd6c20c155560843))
- **logistics-adapter-ctc:** create ctc logistics with payCode ([8e8f3d9](https://github.com/Rytass/Utils/commit/8e8f3d93d30b4a2a2761dad123d93388d5a7aedb))

## [0.3.4](https://github.com/Rytass/Utils/compare/@rytass/logistics-adapter-ctc@0.3.3...@rytass/logistics-adapter-ctc@0.3.4) (2025-11-10)

### Bug Fixes

- **api:** fix logistic test file ([52f9ac5](https://github.com/Rytass/Utils/commit/52f9ac5f62d6f937922f8f275259346f89b20a5d))
- **api:** fix logistic throw correct error message when error occured ([5dae955](https://github.com/Rytass/Utils/commit/5dae9551ad67446dad144c190dff4d8228d805cb))

## [0.3.3](https://github.com/Rytass/Utils/compare/@rytass/logistics-adapter-ctc@0.3.2...@rytass/logistics-adapter-ctc@0.3.3) (2025-09-11)

### Features

- migrate to Nx project-based configuration ([c2d9ca4](https://github.com/Rytass/Utils/commit/c2d9ca46c00ace42bcbf69300dcc43a7346cb9aa))

### Tests

- migrate to standardized test structure ([b7dc99e](https://github.com/Rytass/Utils/commit/b7dc99ef85f5951480dfdae6198cefa252c15423))

### BREAKING CHANGES

- Test directory structure changed from **test** to **tests**

🤖 Generated with [Claude Code](https://claude.ai/code)

Co-Authored-By: Claude <noreply@anthropic.com>

## [0.3.2](https://github.com/Rytass/Utils/compare/@rytass/logistics-adapter-ctc@0.3.1...@rytass/logistics-adapter-ctc@0.3.2) (2025-09-09)

### Bug Fixes

- **logistics-ctc:** resolve ESLint no-explicit-any violations ([bb44fec](https://github.com/Rytass/Utils/commit/bb44fec53a95b15e561f0f66eb9a675743f8fedf))

### Features

- add test:coverage script to all packages ([f73bce5](https://github.com/Rytass/Utils/commit/f73bce52024d453755824fa6af784f13da50061f))
- upgrade file-type from v16.5.4 to v21.0.0 ([eb8217b](https://github.com/Rytass/Utils/commit/eb8217b76c4a0d74061f782c082fd4183961bb12))

### BREAKING CHANGES

- file-type v21 is ESM-only, requires Node.js 18+

🤖 Generated with [Claude Code](https://claude.ai/code)

Co-Authored-By: Claude <noreply@anthropic.com>

## [0.3.1](https://github.com/Rytass/Utils/compare/@rytass/logistics-adapter-ctc@0.3.0...@rytass/logistics-adapter-ctc@0.3.1) (2025-08-19)

**Note:** Version bump only for package @rytass/logistics-adapter-ctc

# [0.3.0](https://github.com/Rytass/Utils/compare/@rytass/logistics-adapter-ctc@0.2.3...@rytass/logistics-adapter-ctc@0.3.0) (2025-07-28)

### Bug Fixes

- add sqlite3 for unit test, remove console.log ([8e9a857](https://github.com/Rytass/Utils/commit/8e9a8574e8d6ed37b5806ccbf0239488c1875373))

## [0.2.3](https://github.com/Rytass/Utils/compare/@rytass/logistics-adapter-ctc@0.2.2...@rytass/logistics-adapter-ctc@0.2.3) (2025-07-17)

### Features

- **logistics-adapter-ctc:** update createOrUpdate input interface ([b7b96cb](https://github.com/Rytass/Utils/commit/b7b96cbca6459772c8a7c31aa2e8671147a4a3a0))

## 0.2.2 (2025-06-25)

### Features

- **logistics-adapter-ctc:** finish create and update functions ([3edb459](https://github.com/Rytass/Utils/commit/3edb45976e786939155e0ea5361ad06b58cba56a))
- **logistics-adapter-ctc:** finish trace logistics function ([2ea49bd](https://github.com/Rytass/Utils/commit/2ea49bd8fc3084d0520a6f68d92a400bef084723))

## [0.2.1](https://github.com/Rytass/Utils/compare/@rytass/logistics-adapter-tcat@0.2.0...@rytass/logistics-adapter-tcat@0.2.1) (2024-11-29)

**Note:** Version bump only for package @rytass/logistics-adapter-tcat

# [0.2.0](https://github.com/Rytass/Utils/compare/@rytass/logistics-adapter-tcat@0.1.4...@rytass/logistics-adapter-tcat@0.2.0) (2024-10-07)

### Features

- **invoice-adapter-bank-pro:** new adapter: bank pro ([def2815](https://github.com/Rytass/Utils/commit/def281507eaa30fef550467b3fad6632e152ce17))

## [0.1.4](https://github.com/Rytass/Utils/compare/@rytass/logistics-adapter-tcat@0.1.3...@rytass/logistics-adapter-tcat@0.1.4) (2024-07-24)

**Note:** Version bump only for package @rytass/logistics-adapter-tcat

## [0.1.3](https://github.com/Rytass/Utils/compare/@rytass/logistics-adapter-tcat@0.1.2...@rytass/logistics-adapter-tcat@0.1.3) (2024-07-23)

**Note:** Version bump only for package @rytass/logistics-adapter-tcat

## [0.1.2](https://github.com/Rytass/Utils/compare/@rytass/logistics-adapter-tcat@0.1.1...@rytass/logistics-adapter-tcat@0.1.2) (2023-10-12)

**Note:** Version bump only for package @rytass/logistics-adapter-tcat

## [0.1.1](https://github.com/Rytass/Utils/compare/@rytass/logistics-adapter-tcat@0.1.0...@rytass/logistics-adapter-tcat@0.1.1) (2023-06-05)

**Note:** Version bump only for package @rytass/logistics-adapter-tcat

# [0.1.0](https://github.com/Rytass/Utils/compare/@rytass/logistics-adapter-tcat@0.0.10...@rytass/logistics-adapter-tcat@0.1.0) (2023-05-20)

### Features

- **secret-adapter-vault-nestjs:** add env fallback feature, upgrade axios ([2b75b59](https://github.com/Rytass/Utils/commit/2b75b59926ad024a8c549bfdecaf49835df5a6f5))

## [0.0.10](https://github.com/Rytass/Utils/compare/@rytass/logistics-adapter-tcat@0.0.9...@rytass/logistics-adapter-tcat@0.0.10) (2022-12-01)

### Features

- **logistics:** update unit test config ([f3e2317](https://github.com/Rytass/Utils/commit/f3e23175c95a45ace1315e9918170c5674d12417))

## 0.0.9 (2022-08-01)

### Bug Fixes

- **logistics:** correct import source and add missing [@types](https://github.com/types) dependencies ([78228b9](https://github.com/Rytass/Utils/commit/78228b9abd7f153f67687f6de2f0612dcb45fa77))

### Features

- **logistics:** add error option to tcat configuration ([00e5562](https://github.com/Rytass/Utils/commit/00e5562a3ab260c0b5db199c1a94e06a09ea2c1e))
- **logistics:** add result validation to statusMap ([7443e7d](https://github.com/Rytass/Utils/commit/7443e7dc766c2f0503bbdeb23a2918d8810cd8a8))
- **logistics:** build TCat logistics service ([93b575d](https://github.com/Rytass/Utils/commit/93b575d20ce952d6c5bb0ac21372366646c77389))
- **logistics:** init unit test case ([75d2c94](https://github.com/Rytass/Utils/commit/75d2c941ad146665f4ee11eb9276f7977e93a7f6))
- **logistics:** initial commit with logistics and tcat adapter packages ([c0fcdd3](https://github.com/Rytass/Utils/commit/c0fcdd3dc559915ed78a657e88bfaf84555a3f55))
- **logistics:** logistics extends base status ([0111006](https://github.com/Rytass/Utils/commit/011100627f4a0b6fedee6af2de3e4f19113502e6))
- **logistics:** tcat statusMap implementation ([d8ef3f6](https://github.com/Rytass/Utils/commit/d8ef3f63597dbe3bf508ae31d2af83fcec7dfcb3))
- **logistics:** typings and file struct update, test cases added ([38b12b9](https://github.com/Rytass/Utils/commit/38b12b922ad06de96cf2a080cf02d8142aff41b3))
