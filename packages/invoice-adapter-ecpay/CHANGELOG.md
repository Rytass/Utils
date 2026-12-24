# Change Log

All notable changes to this project will be documented in this file.
See [Conventional Commits](https://conventionalcommits.org) for commit guidelines.

# [0.7.0](https://github.com/Rytass/Utils/compare/%40rytass%2Finvoice-adapter-ecpay%400.6.1...%40rytass%2Finvoice-adapter-ecpay%400.7.0) (2026-12-24)

- fix(invoice-adapter-ecpay)!: use Asia/Taipei for every provider date ([e778fb7](https://github.com/Rytass/Utils/commit/e778fb7395ca97a6618ddc48776ba2d4a7377f93))
- chore!: require Node.js 22.15 or later ([44f5da2](https://github.com/Rytass/Utils/commit/44f5da2445be28f1e7f41c2929c11946b3592b5d))

### BREAKING CHANGES

- dates are read and written as Asia/Taipei on every host. Hosts already in Taipei
  see no change. On other hosts, stored dates from earlier versions are off by the host offset.
  Correct stored issuedOn values before voiding or allowing those invoices.
- Node.js 20 is no longer supported.

## [0.6.1](https://github.com/Rytass/Utils/compare/%40rytass%2Finvoice-adapter-ecpay%400.6.0...%40rytass%2Finvoice-adapter-ecpay%400.6.1) (2026-12-24)

### Bug Fixes

- **invoice-adapter-ecpay:** decrypt invoice list data when it arrives encrypted ([d093581](https://github.com/Rytass/Utils/commit/d093581fdc87d57993a3e9951dc21e46580a4240))

# [0.6.0](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-ecpay@0.5.13...@rytass/invoice-adapter-ecpay@0.6.0) (2026-08-02)

### Bug Fixes

- **invoice:** give the validator deep import its extension ([a632bd5](https://github.com/Rytass/Utils/commit/a632bd57ab7076b8028f6c5374869c554ff152bb))
- widen internal [@rytass](https://github.com/rytass) dependency ranges to survive minor bumps ([fe1dd64](https://github.com/Rytass/Utils/commit/fe1dd6425f69a5098903f51bd62eefb29f2f5bd1))

## [0.5.13](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-ecpay@0.5.12...@rytass/invoice-adapter-ecpay@0.5.13) (2026-05-18)

**Note:** Version bump only for package @rytass/invoice-adapter-ecpay

## [0.5.12](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-ecpay@0.5.11...@rytass/invoice-adapter-ecpay@0.5.12) (2026-02-24)

### Bug Fixes

- upgrade axios to ^1.13.5 and lodash to ^4.17.23 for security patches ([55793c3](https://github.com/Rytass/Utils/commit/55793c3be6da21bae8221316b0e4bfbd79463293))

## [0.5.11](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-ecpay@0.5.10...@rytass/invoice-adapter-ecpay@0.5.11) (2025-12-05)

**Note:** Version bump only for package @rytass/invoice-adapter-ecpay

## [0.5.10](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-ecpay@0.5.9...@rytass/invoice-adapter-ecpay@0.5.10) (2025-12-04)

### Bug Fixes

- **invoice:** resolve security vulnerabilities in dependencies ([c6a725c](https://github.com/Rytass/Utils/commit/c6a725c2b43a94bd20aef6de74ef9fc3c7307265))

## [0.5.9](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-ecpay@0.5.8...@rytass/invoice-adapter-ecpay@0.5.9) (2025-11-26)

### Bug Fixes

- **invoice:** correct vat number validation implementation ([b193cdb](https://github.com/Rytass/Utils/commit/b193cdbdf2cbc61d3f1bbf6d959116352f77f6c8))

## [0.5.8](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-ecpay@0.5.7...@rytass/invoice-adapter-ecpay@0.5.8) (2025-10-17)

**Note:** Version bump only for package @rytass/invoice-adapter-ecpay

## [0.5.7](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-ecpay@0.5.6...@rytass/invoice-adapter-ecpay@0.5.7) (2025-09-23)

**Note:** Version bump only for package @rytass/invoice-adapter-ecpay

## [0.5.6](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-ecpay@0.5.5...@rytass/invoice-adapter-ecpay@0.5.6) (2025-09-22)

**Note:** Version bump only for package @rytass/invoice-adapter-ecpay

## [0.5.5](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-ecpay@0.5.4...@rytass/invoice-adapter-ecpay@0.5.5) (2025-09-11)

### Features

- migrate to Nx project-based configuration ([c2d9ca4](https://github.com/Rytass/Utils/commit/c2d9ca46c00ace42bcbf69300dcc43a7346cb9aa))

### Tests

- migrate to standardized test structure ([b7dc99e](https://github.com/Rytass/Utils/commit/b7dc99ef85f5951480dfdae6198cefa252c15423))

### BREAKING CHANGES

- Test directory structure changed from **test** to **tests**

🤖 Generated with [Claude Code](https://claude.ai/code)

Co-Authored-By: Claude <noreply@anthropic.com>

## [0.5.4](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-ecpay@0.5.3...@rytass/invoice-adapter-ecpay@0.5.4) (2025-09-09)

### Bug Fixes

- **wms-map-react-components:** resolve TypeScript compilation errors ([5d7ba43](https://github.com/Rytass/Utils/commit/5d7ba43e430a507ed2b443287c97fb886cf83bd3))

### Features

- add test:coverage script to all packages ([f73bce5](https://github.com/Rytass/Utils/commit/f73bce52024d453755824fa6af784f13da50061f))
- upgrade file-type from v16.5.4 to v21.0.0 ([eb8217b](https://github.com/Rytass/Utils/commit/eb8217b76c4a0d74061f782c082fd4183961bb12))

### BREAKING CHANGES

- file-type v21 is ESM-only, requires Node.js 18+

🤖 Generated with [Claude Code](https://claude.ai/code)

Co-Authored-By: Claude <noreply@anthropic.com>

## [0.5.3](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-ecpay@0.5.2...@rytass/invoice-adapter-ecpay@0.5.3) (2025-08-19)

**Note:** Version bump only for package @rytass/invoice-adapter-ecpay

## [0.5.2](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-ecpay@0.5.1...@rytass/invoice-adapter-ecpay@0.5.2) (2025-07-30)

**Note:** Version bump only for package @rytass/invoice-adapter-ecpay

## [0.5.1](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-ecpay@0.5.0...@rytass/invoice-adapter-ecpay@0.5.1) (2025-07-28)

**Note:** Version bump only for package @rytass/invoice-adapter-ecpay

# [0.5.0](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-ecpay@0.4.11...@rytass/invoice-adapter-ecpay@0.5.0) (2025-07-28)

**Note:** Version bump only for package @rytass/invoice-adapter-ecpay

## [0.4.11](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-ecpay@0.4.10...@rytass/invoice-adapter-ecpay@0.4.11) (2025-06-28)

**Note:** Version bump only for package @rytass/invoice-adapter-ecpay

## [0.4.10](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-ecpay@0.4.9...@rytass/invoice-adapter-ecpay@0.4.10) (2025-06-25)

**Note:** Version bump only for package @rytass/invoice-adapter-ecpay

## [0.4.9](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-ecpay@0.4.8...@rytass/invoice-adapter-ecpay@0.4.9) (2025-06-10)

### Features

- **invoice-adapter-ecpay:** validate VAT numbers using isValidVATNumber utility ([3fef35c](https://github.com/Rytass/Utils/commit/3fef35cb9fc98429633d1a0eab362f7f8f46e67f))

## [0.4.8](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-ecpay@0.4.7...@rytass/invoice-adapter-ecpay@0.4.8) (2025-06-09)

**Note:** Version bump only for package @rytass/invoice-adapter-ecpay

## [0.4.7](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-ecpay@0.4.6...@rytass/invoice-adapter-ecpay@0.4.7) (2025-05-16)

### Bug Fixes

- **invoice-adapter-ecpay:** query quantity api key ([ec44ede](https://github.com/Rytass/Utils/commit/ec44edea0b895a30fef61bb6ff26bd24ea502b83))

## [0.4.6](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-ecpay@0.4.5...@rytass/invoice-adapter-ecpay@0.4.6) (2024-12-20)

### Features

- **invoice-adapter-ecpay:** allow option to skip love code and mobile barcode check ([4350a74](https://github.com/Rytass/Utils/commit/4350a745dffbe013abbede25d2fce3c6583a4cfe))

## [0.4.5](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-ecpay@0.4.4...@rytass/invoice-adapter-ecpay@0.4.5) (2024-11-29)

**Note:** Version bump only for package @rytass/invoice-adapter-ecpay

## [0.4.4](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-ecpay@0.4.3...@rytass/invoice-adapter-ecpay@0.4.4) (2024-11-28)

### Bug Fixes

- **invoice-adapter-ecpay:** add mobile barcode format check ([14faedc](https://github.com/Rytass/Utils/commit/14faedc1ea0cdad630e19073a913917adf2638aa))
- **invoice-adapter-ecpay:** correct gui validator ([ae2fdb0](https://github.com/Rytass/Utils/commit/ae2fdb08264ab2904f24fee65f6073468f771b95))

## [0.4.3](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-ecpay@0.4.2...@rytass/invoice-adapter-ecpay@0.4.3) (2024-11-20)

### Features

- **invoice-adapter-ecpay:** add gui validator ([77ac9f7](https://github.com/Rytass/Utils/commit/77ac9f7a0fcde5af3dc45f4d5b64cb71a1c46642))

## [0.4.2](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-ecpay@0.4.1...@rytass/invoice-adapter-ecpay@0.4.2) (2024-11-09)

**Note:** Version bump only for package @rytass/invoice-adapter-ecpay

## [0.4.1](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-ecpay@0.4.0...@rytass/invoice-adapter-ecpay@0.4.1) (2024-10-07)

**Note:** Version bump only for package @rytass/invoice-adapter-ecpay

# [0.4.0](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-ecpay@0.3.3...@rytass/invoice-adapter-ecpay@0.4.0) (2024-10-07)

### Features

- **invoice-adapter-bank-pro:** new adapter: bank pro ([def2815](https://github.com/Rytass/Utils/commit/def281507eaa30fef550467b3fad6632e152ce17))

## [0.3.3](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-ecpay@0.3.2...@rytass/invoice-adapter-ecpay@0.3.3) (2024-07-23)

**Note:** Version bump only for package @rytass/invoice-adapter-ecpay

## [0.3.2](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-ecpay@0.3.1...@rytass/invoice-adapter-ecpay@0.3.2) (2023-11-25)

**Note:** Version bump only for package @rytass/invoice-adapter-ecpay

## [0.3.1](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-ecpay@0.3.0...@rytass/invoice-adapter-ecpay@0.3.1) (2023-10-12)

**Note:** Version bump only for package @rytass/invoice-adapter-ecpay

# [0.3.0](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-ecpay@0.2.1...@rytass/invoice-adapter-ecpay@0.3.0) (2023-08-12)

**Note:** Version bump only for package @rytass/invoice-adapter-ecpay

## [0.2.1](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-ecpay@0.2.0...@rytass/invoice-adapter-ecpay@0.2.1) (2023-06-05)

**Note:** Version bump only for package @rytass/invoice-adapter-ecpay

# [0.2.0](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-ecpay@0.1.20...@rytass/invoice-adapter-ecpay@0.2.0) (2023-05-20)

### Features

- **secret-adapter-vault-nestjs:** add env fallback feature, upgrade axios ([2b75b59](https://github.com/Rytass/Utils/commit/2b75b59926ad024a8c549bfdecaf49835df5a6f5))

## [0.1.20](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-ecpay@0.1.19...@rytass/invoice-adapter-ecpay@0.1.20) (2023-05-18)

### Features

- **invoice-adapter-ecpay:** add list method ([a252fbd](https://github.com/Rytass/Utils/commit/a252fbdc120443cee730c06e22c29023bb1d3a0e))

## [0.1.19](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-ecpay@0.1.18...@rytass/invoice-adapter-ecpay@0.1.19) (2023-03-21)

**Note:** Version bump only for package @rytass/invoice-adapter-ecpay

## [0.1.18](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-ecpay@0.1.16...@rytass/invoice-adapter-ecpay@0.1.18) (2023-02-16)

### Features

- **invoice:** add query invoice method ([9934006](https://github.com/Rytass/Utils/commit/9934006c0e8b5c35b216f652e990e3a79b1ef118))
- **payments:** add query readme ([c00498c](https://github.com/Rytass/Utils/commit/c00498c62baa8a7190391bdd4ba2bb8a6a8228ba))

## [0.1.17](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-ecpay@0.1.16...@rytass/invoice-adapter-ecpay@0.1.17) (2023-02-03)

### Features

- **invoice:** add query invoice method ([9934006](https://github.com/Rytass/Utils/commit/9934006c0e8b5c35b216f652e990e3a79b1ef118))

## [0.1.16](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-ecpay@0.1.15...@rytass/invoice-adapter-ecpay@0.1.16) (2023-02-02)

**Note:** Version bump only for package @rytass/invoice-adapter-ecpay

## [0.1.15](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-ecpay@0.1.14...@rytass/invoice-adapter-ecpay@0.1.15) (2023-01-27)

**Note:** Version bump only for package @rytass/invoice-adapter-ecpay

## [0.1.14](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-ecpay@0.1.13...@rytass/invoice-adapter-ecpay@0.1.14) (2023-01-03)

**Note:** Version bump only for package @rytass/invoice-adapter-ecpay

## [0.1.13](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-ecpay@0.1.12...@rytass/invoice-adapter-ecpay@0.1.13) (2023-01-02)

### Bug Fixes

- **invoice-adapter-ecpay:** add missing taxType for new interface of invoice ([98fb11b](https://github.com/Rytass/Utils/commit/98fb11b2be1a835e5536b86e659b7f480c59d6b4))

### Features

- **invoice-adapter-ecpay:** add allowance and invalidAllowance methods ([148b362](https://github.com/Rytass/Utils/commit/148b36207d068544cfc0a81b73cd9287b032b09b))
- **invoice-adapter-ezpay:** add allowance and invalidAllowance methods ([7a3a21d](https://github.com/Rytass/Utils/commit/7a3a21d66423a26fa5a2940cc7228c33010a4de0))
- **invoice:** add void method ([33aed19](https://github.com/Rytass/Utils/commit/33aed195eedb5bb96f60b1da197abe43991e0e97))

## [0.1.12](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-ecpay@0.1.11...@rytass/invoice-adapter-ecpay@0.1.12) (2022-09-15)

### Features

- **invoice:** export mobile barcode and love code validator method from private ([ea6d6a7](https://github.com/Rytass/Utils/commit/ea6d6a761d30305efb3390099df78f5870988aa2))

## [0.1.11](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-ecpay@0.1.10...@rytass/invoice-adapter-ecpay@0.1.11) (2022-08-01)

### Bug Fixes

- **packages:** prevent circular dependencies ([8a231bb](https://github.com/Rytass/Utils/commit/8a231bbca6460f6a39b2d02dac043448db4fbde4))

## [0.1.10](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-ecpay@0.1.9...@rytass/invoice-adapter-ecpay@0.1.10) (2022-07-04)

### Bug Fixes

- **invoice-adapter-ecpay:** correct error message on customer.address field missing ([b25021f](https://github.com/Rytass/Utils/commit/b25021f3ab8d61ee2985d4450995c826179ae621))

## [0.1.9](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-ecpay@0.1.8...@rytass/invoice-adapter-ecpay@0.1.9) (2022-07-04)

### Bug Fixes

- **invoice-adapter-ecpay:** issuedOn format from ECPay, resolve [#13](https://github.com/Rytass/Utils/issues/13) ([9d0e88a](https://github.com/Rytass/Utils/commit/9d0e88a476d636a7035125923c8b035ccbccde30)), closes [#12](https://github.com/Rytass/Utils/issues/12)

## [0.1.8](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-ecpay@0.1.7...@rytass/invoice-adapter-ecpay@0.1.8) (2022-07-04)

**Note:** Version bump only for package @rytass/invoice-adapter-ecpay

## [0.1.7](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-ecpay@0.1.6...@rytass/invoice-adapter-ecpay@0.1.7) (2022-07-04)

**Note:** Version bump only for package @rytass/invoice-adapter-ecpay

## [0.1.4](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-ecpay@0.1.3...@rytass/invoice-adapter-ecpay@0.1.4) (2022-07-01)

**Note:** Version bump only for package @rytass/invoice-adapter-ecpay

## [0.1.3](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-ecpay@0.1.2...@rytass/invoice-adapter-ecpay@0.1.3) (2022-06-30)

**Note:** Version bump only for package @rytass/invoice-adapter-ecpay

## 0.1.2 (2022-06-29)

### Features

- **invoice-adapter-ecpay:** add invoice module for ecpay ([b01846e](https://github.com/Rytass/Utils/commit/b01846e8ced4fbd95fc14163b1f817b5f183a3e8))

## 0.1.1 (2022-06-29)

### Features

- **invoice-adapter-ecpay:** add invoice module for ecpay ([b01846e](https://github.com/Rytass/Utils/commit/b01846e8ced4fbd95fc14163b1f817b5f183a3e8))
