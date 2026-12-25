# Change Log

All notable changes to this project will be documented in this file.
See [Conventional Commits](https://conventionalcommits.org) for commit guidelines.

# [0.6.0](https://github.com/Rytass/Utils/compare/%40rytass%2Finvoice-adapter-ezpay%400.5.1...%40rytass%2Finvoice-adapter-ezpay%400.6.0) (2026-12-24)

- fix(invoice-adapter-ezpay)!: use Asia/Taipei for every provider date ([106d24a](https://github.com/Rytass/Utils/commit/106d24a15d346d36fda309b19cdc4294b353655f))
- chore!: require Node.js 22.15 or later ([44f5da2](https://github.com/Rytass/Utils/commit/44f5da2445be28f1e7f41c2929c11946b3592b5d))

### BREAKING CHANGES

- dates are read and written as Asia/Taipei on every host. Hosts already in Taipei
  see no change. On other hosts, stored dates from earlier versions are off by the host offset.
  Correct stored issuedOn values before voiding or allowing those invoices.
- Node.js 20 is no longer supported.

## [0.5.1](https://github.com/Rytass/Utils/compare/%40rytass%2Finvoice-adapter-ezpay%400.5.0...%40rytass%2Finvoice-adapter-ezpay%400.5.1) (2026-12-24)

### Bug Fixes

- **invoice-adapter-ezpay:** strip the full padding from validation results ([1273ade](https://github.com/Rytass/Utils/commit/1273adeee09e4c4dbb2806e94005c6a94f582ac6))

# [0.5.0](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-ezpay@0.4.13...@rytass/invoice-adapter-ezpay@0.5.0) (2026-08-02)

### Bug Fixes

- **invoice:** give the validator deep import its extension ([a632bd5](https://github.com/Rytass/Utils/commit/a632bd57ab7076b8028f6c5374869c554ff152bb))
- widen internal [@rytass](https://github.com/rytass) dependency ranges to survive minor bumps ([fe1dd64](https://github.com/Rytass/Utils/commit/fe1dd6425f69a5098903f51bd62eefb29f2f5bd1))

## [0.4.13](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-ezpay@0.4.12...@rytass/invoice-adapter-ezpay@0.4.13) (2026-05-18)

**Note:** Version bump only for package @rytass/invoice-adapter-ezpay

## [0.4.12](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-ezpay@0.4.11...@rytass/invoice-adapter-ezpay@0.4.12) (2026-02-24)

### Bug Fixes

- upgrade axios to ^1.13.5 and lodash to ^4.17.23 for security patches ([55793c3](https://github.com/Rytass/Utils/commit/55793c3be6da21bae8221316b0e4bfbd79463293))

## [0.4.11](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-ezpay@0.4.10...@rytass/invoice-adapter-ezpay@0.4.11) (2025-12-05)

**Note:** Version bump only for package @rytass/invoice-adapter-ezpay

## [0.4.10](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-ezpay@0.4.9...@rytass/invoice-adapter-ezpay@0.4.10) (2025-12-04)

### Bug Fixes

- **invoice:** resolve security vulnerabilities in dependencies ([c6a725c](https://github.com/Rytass/Utils/commit/c6a725c2b43a94bd20aef6de74ef9fc3c7307265))

## [0.4.9](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-ezpay@0.4.8...@rytass/invoice-adapter-ezpay@0.4.9) (2025-11-26)

### Bug Fixes

- **invoice:** correct vat number validation implementation ([b193cdb](https://github.com/Rytass/Utils/commit/b193cdbdf2cbc61d3f1bbf6d959116352f77f6c8))

## [0.4.8](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-ezpay@0.4.7...@rytass/invoice-adapter-ezpay@0.4.8) (2025-10-17)

**Note:** Version bump only for package @rytass/invoice-adapter-ezpay

## [0.4.7](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-ezpay@0.4.6...@rytass/invoice-adapter-ezpay@0.4.7) (2025-09-23)

**Note:** Version bump only for package @rytass/invoice-adapter-ezpay

## [0.4.6](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-ezpay@0.4.5...@rytass/invoice-adapter-ezpay@0.4.6) (2025-09-22)

**Note:** Version bump only for package @rytass/invoice-adapter-ezpay

## [0.4.5](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-ezpay@0.4.4...@rytass/invoice-adapter-ezpay@0.4.5) (2025-09-11)

### Features

- migrate to Nx project-based configuration ([c2d9ca4](https://github.com/Rytass/Utils/commit/c2d9ca46c00ace42bcbf69300dcc43a7346cb9aa))

### Tests

- migrate to standardized test structure ([b7dc99e](https://github.com/Rytass/Utils/commit/b7dc99ef85f5951480dfdae6198cefa252c15423))

### BREAKING CHANGES

- Test directory structure changed from **test** to **tests**

🤖 Generated with [Claude Code](https://claude.ai/code)

Co-Authored-By: Claude <noreply@anthropic.com>

## [0.4.4](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-ezpay@0.4.3...@rytass/invoice-adapter-ezpay@0.4.4) (2025-09-09)

### Bug Fixes

- **invoice:** resolve @typescript-eslint/no-explicit-any errors in invoice adapters ([70afc66](https://github.com/Rytass/Utils/commit/70afc66a799a10108aae6f86a9350f5e3427d4d0))
- **secret-adapter-vault, invoice-adapter-ezpay:** resolve ReferenceError in Jest mocks ([c9f221c](https://github.com/Rytass/Utils/commit/c9f221c6b3d774b9ad9172c818fe3a29c34883b6))
- **wms-map-react-components:** resolve TypeScript compilation errors ([5d7ba43](https://github.com/Rytass/Utils/commit/5d7ba43e430a507ed2b443287c97fb886cf83bd3))

### Features

- add test:coverage script to all packages ([f73bce5](https://github.com/Rytass/Utils/commit/f73bce52024d453755824fa6af784f13da50061f))
- upgrade file-type from v16.5.4 to v21.0.0 ([eb8217b](https://github.com/Rytass/Utils/commit/eb8217b76c4a0d74061f782c082fd4183961bb12))

### BREAKING CHANGES

- file-type v21 is ESM-only, requires Node.js 18+

🤖 Generated with [Claude Code](https://claude.ai/code)

Co-Authored-By: Claude <noreply@anthropic.com>

## [0.4.3](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-ezpay@0.4.2...@rytass/invoice-adapter-ezpay@0.4.3) (2025-08-19)

**Note:** Version bump only for package @rytass/invoice-adapter-ezpay

## [0.4.2](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-ezpay@0.4.1...@rytass/invoice-adapter-ezpay@0.4.2) (2025-07-30)

**Note:** Version bump only for package @rytass/invoice-adapter-ezpay

## [0.4.1](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-ezpay@0.4.0...@rytass/invoice-adapter-ezpay@0.4.1) (2025-07-28)

**Note:** Version bump only for package @rytass/invoice-adapter-ezpay

# [0.4.0](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-ezpay@0.3.7...@rytass/invoice-adapter-ezpay@0.4.0) (2025-07-28)

**Note:** Version bump only for package @rytass/invoice-adapter-ezpay

## [0.3.7](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-ezpay@0.3.6...@rytass/invoice-adapter-ezpay@0.3.7) (2025-06-28)

**Note:** Version bump only for package @rytass/invoice-adapter-ezpay

## [0.3.6](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-ezpay@0.3.5...@rytass/invoice-adapter-ezpay@0.3.6) (2025-06-25)

**Note:** Version bump only for package @rytass/invoice-adapter-ezpay

## [0.3.5](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-ezpay@0.3.4...@rytass/invoice-adapter-ezpay@0.3.5) (2025-06-10)

### Features

- **invoice-adapter-ezpay:** validate VAT numbers using isValidVATNumber utility ([b9ed9b4](https://github.com/Rytass/Utils/commit/b9ed9b4f7245e413aa648b463956301a4365a46a))

## [0.3.4](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-ezpay@0.3.3...@rytass/invoice-adapter-ezpay@0.3.4) (2025-06-09)

**Note:** Version bump only for package @rytass/invoice-adapter-ezpay

## [0.3.3](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-ezpay@0.3.2...@rytass/invoice-adapter-ezpay@0.3.3) (2024-11-29)

**Note:** Version bump only for package @rytass/invoice-adapter-ezpay

## [0.3.2](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-ezpay@0.3.1...@rytass/invoice-adapter-ezpay@0.3.2) (2024-11-09)

**Note:** Version bump only for package @rytass/invoice-adapter-ezpay

## [0.3.1](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-ezpay@0.3.0...@rytass/invoice-adapter-ezpay@0.3.1) (2024-10-07)

**Note:** Version bump only for package @rytass/invoice-adapter-ezpay

# [0.3.0](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-ezpay@0.2.5...@rytass/invoice-adapter-ezpay@0.3.0) (2024-10-07)

### Features

- **invoice-adapter-bank-pro:** new adapter: bank pro ([def2815](https://github.com/Rytass/Utils/commit/def281507eaa30fef550467b3fad6632e152ce17))

## [0.2.5](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-ezpay@0.2.4...@rytass/invoice-adapter-ezpay@0.2.5) (2024-07-24)

**Note:** Version bump only for package @rytass/invoice-adapter-ezpay

## [0.2.4](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-ezpay@0.2.3...@rytass/invoice-adapter-ezpay@0.2.4) (2024-07-23)

**Note:** Version bump only for package @rytass/invoice-adapter-ezpay

## [0.2.3](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-ezpay@0.2.2...@rytass/invoice-adapter-ezpay@0.2.3) (2023-11-25)

**Note:** Version bump only for package @rytass/invoice-adapter-ezpay

## [0.2.2](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-ezpay@0.2.1...@rytass/invoice-adapter-ezpay@0.2.2) (2023-10-12)

**Note:** Version bump only for package @rytass/invoice-adapter-ezpay

## [0.2.1](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-ezpay@0.2.0...@rytass/invoice-adapter-ezpay@0.2.1) (2023-08-23)

### Bug Fixes

- **invoice-adapter-ezpay:** fixing meaningless \b in IsExist value by substituting with empty string ([2eccc83](https://github.com/Rytass/Utils/commit/2eccc83c828691795325837986e84904e4c756f9))

# [0.2.0](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-ezpay@0.1.14...@rytass/invoice-adapter-ezpay@0.2.0) (2023-08-12)

**Note:** Version bump only for package @rytass/invoice-adapter-ezpay

## [0.1.14](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-ezpay@0.1.13...@rytass/invoice-adapter-ezpay@0.1.14) (2023-06-05)

**Note:** Version bump only for package @rytass/invoice-adapter-ezpay

## [0.1.13](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-ezpay@0.1.12...@rytass/invoice-adapter-ezpay@0.1.13) (2023-05-18)

**Note:** Version bump only for package @rytass/invoice-adapter-ezpay

## [0.1.12](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-ezpay@0.1.11...@rytass/invoice-adapter-ezpay@0.1.12) (2023-03-21)

**Note:** Version bump only for package @rytass/invoice-adapter-ezpay

## [0.1.11](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-ezpay@0.1.10...@rytass/invoice-adapter-ezpay@0.1.11) (2023-02-17)

### Bug Fixes

- **invoice-adapter-ezpay:** voided invoice query status ([67370d9](https://github.com/Rytass/Utils/commit/67370d9ddba5a24f647ccbd6e6f4cdbac0f9c2a1))

## [0.1.10](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-ezpay@0.1.9...@rytass/invoice-adapter-ezpay@0.1.10) (2023-02-17)

### Bug Fixes

- **invoice-adapter-ezpay:** invoice query number field ([23585d3](https://github.com/Rytass/Utils/commit/23585d369e634cf5c04b95d80ac086fae1311d14))

## [0.1.9](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-ezpay@0.1.7...@rytass/invoice-adapter-ezpay@0.1.9) (2023-02-16)

### Features

- **invoice:** add query invoice method ([9934006](https://github.com/Rytass/Utils/commit/9934006c0e8b5c35b216f652e990e3a79b1ef118))
- **payments:** add query readme ([c00498c](https://github.com/Rytass/Utils/commit/c00498c62baa8a7190391bdd4ba2bb8a6a8228ba))

## [0.1.8](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-ezpay@0.1.7...@rytass/invoice-adapter-ezpay@0.1.8) (2023-02-03)

### Features

- **invoice:** add query invoice method ([9934006](https://github.com/Rytass/Utils/commit/9934006c0e8b5c35b216f652e990e3a79b1ef118))

## [0.1.7](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-ezpay@0.1.6...@rytass/invoice-adapter-ezpay@0.1.7) (2023-02-02)

**Note:** Version bump only for package @rytass/invoice-adapter-ezpay

## [0.1.6](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-ezpay@0.1.5...@rytass/invoice-adapter-ezpay@0.1.6) (2023-01-27)

**Note:** Version bump only for package @rytass/invoice-adapter-ezpay

## [0.1.5](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-ezpay@0.1.4...@rytass/invoice-adapter-ezpay@0.1.5) (2023-01-02)

### Features

- **invoice-adapter-ecpay:** add allowance and invalidAllowance methods ([148b362](https://github.com/Rytass/Utils/commit/148b36207d068544cfc0a81b73cd9287b032b09b))
- **invoice-adapter-ezpay:** add allowance and invalidAllowance methods ([7a3a21d](https://github.com/Rytass/Utils/commit/7a3a21d66423a26fa5a2940cc7228c33010a4de0))
- **invoice:** add void method ([33aed19](https://github.com/Rytass/Utils/commit/33aed195eedb5bb96f60b1da197abe43991e0e97))

## [0.1.4](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-ezpay@0.1.2...@rytass/invoice-adapter-ezpay@0.1.4) (2022-12-21)

### Bug Fixes

- **invoice-adapter-ezpay:** B2B itemAmt calculator ([15b952a](https://github.com/Rytass/Utils/commit/15b952a23f0313fc04dceb7040ff630a76843077))

## [0.1.3](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-ezpay@0.1.2...@rytass/invoice-adapter-ezpay@0.1.3) (2022-12-21)

### Bug Fixes

- **invoice-adapter-ezpay:** B2B itemAmt calculator ([15b952a](https://github.com/Rytass/Utils/commit/15b952a23f0313fc04dceb7040ff630a76843077))

## [0.1.2](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-ezpay@0.1.1...@rytass/invoice-adapter-ezpay@0.1.2) (2022-10-05)

**Note:** Version bump only for package @rytass/invoice-adapter-ezpay

## 0.1.1 (2022-10-05)

### Features

- **invoice-adapter-ezpay:** add ezpay adapter ([7fbd621](https://github.com/Rytass/Utils/commit/7fbd621bce4c92a618da0b78774b925ac90bd3cf))
