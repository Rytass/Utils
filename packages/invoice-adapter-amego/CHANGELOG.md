# Change Log

All notable changes to this project will be documented in this file.
See [Conventional Commits](https://conventionalcommits.org) for commit guidelines.

## [0.5.1](https://github.com/Rytass/Utils/compare/%40rytass%2Finvoice-adapter-amego%400.5.0...%40rytass%2Finvoice-adapter-amego%400.5.1) (2026-12-30)

### Bug Fixes

- **invoice-adapter-amego:** keep consecutive allowances within the invoice amount ([49bc2a8](https://github.com/Rytass/Utils/commit/49bc2a8966478d856e5e564a3069f5b06f65f117))

# [0.5.0](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-amego@0.4.0...@rytass/invoice-adapter-amego@0.5.0) (2026-12-28)

### Bug Fixes

- **invoice-adapter-amego:** correct tax, rounding and allowance amounts ([d8abd43](https://github.com/Rytass/Utils/commit/d8abd437d6955e3cd416509099e3a18da3211079))
- **invoice-adapter-amego:** keep allowance tax equal to the invoice tax ([b177f77](https://github.com/Rytass/Utils/commit/b177f776333f815bfb63ed809ea5f84ff2dba12d))
- **invoice-adapter-amego:** keep the tax of consecutive allowances equal to the invoice tax ([c377d8f](https://github.com/Rytass/Utils/commit/c377d8fe9a3acad0f014cd621ec69e279167df0f))

### BREAKING CHANGES

- appKey and vatNumber are required, the public test
  credentials are no longer the default. isMobileBarcodeValid() throws on
  API errors instead of returning false.

# [0.4.0](https://github.com/Rytass/Utils/compare/%40rytass%2Finvoice-adapter-amego%400.3.1...%40rytass%2Finvoice-adapter-amego%400.4.0) (2026-12-24)

- fix(invoice-adapter-amego)!: use Asia/Taipei for every provider date ([2ecce55](https://github.com/Rytass/Utils/commit/2ecce550e91f114d9a9d6fefa3b665ab0258a911))
- chore!: require Node.js 22.15 or later ([44f5da2](https://github.com/Rytass/Utils/commit/44f5da2445be28f1e7f41c2929c11946b3592b5d))

### BREAKING CHANGES

- dates are read and written as Asia/Taipei on every host. Hosts already in Taipei
  see no change. On other hosts, stored dates from earlier versions are off by the host offset.
  Correct stored issuedOn values before voiding or allowing those invoices.
- Node.js 20 is no longer supported.

## [0.3.1](https://github.com/Rytass/Utils/compare/%40rytass%2Finvoice-adapter-amego%400.3.0...%40rytass%2Finvoice-adapter-amego%400.3.1) (2026-12-24)

### Bug Fixes

- **invoice-adapter-amego:** keep nowAmount consistent across allowances ([6b90f27](https://github.com/Rytass/Utils/commit/6b90f27efed6826c5d2737f214c0dc43c2aa84db))

# [0.3.0](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-amego@0.2.16...@rytass/invoice-adapter-amego@0.3.0) (2026-08-02)

### Bug Fixes

- widen internal [@rytass](https://github.com/rytass) dependency ranges to survive minor bumps ([fe1dd64](https://github.com/Rytass/Utils/commit/fe1dd6425f69a5098903f51bd62eefb29f2f5bd1))

## [0.2.16](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-amego@0.2.15...@rytass/invoice-adapter-amego@0.2.16) (2026-05-18)

**Note:** Version bump only for package @rytass/invoice-adapter-amego

## [0.2.15](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-amego@0.2.14...@rytass/invoice-adapter-amego@0.2.15) (2026-02-24)

### Bug Fixes

- upgrade axios to ^1.13.5 and lodash to ^4.17.23 for security patches ([55793c3](https://github.com/Rytass/Utils/commit/55793c3be6da21bae8221316b0e4bfbd79463293))

## [0.2.14](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-amego@0.2.13...@rytass/invoice-adapter-amego@0.2.14) (2025-12-04)

### Bug Fixes

- **invoice:** resolve security vulnerabilities in dependencies ([c6a725c](https://github.com/Rytass/Utils/commit/c6a725c2b43a94bd20aef6de74ef9fc3c7307265))

## [0.2.13](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-amego@0.2.12...@rytass/invoice-adapter-amego@0.2.13) (2025-11-26)

### Bug Fixes

- **invoice:** correct vat number validation implementation ([b193cdb](https://github.com/Rytass/Utils/commit/b193cdbdf2cbc61d3f1bbf6d959116352f77f6c8))

## [0.2.12](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-amego@0.2.11...@rytass/invoice-adapter-amego@0.2.12) (2025-10-17)

**Note:** Version bump only for package @rytass/invoice-adapter-amego

## [0.2.11](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-amego@0.2.10...@rytass/invoice-adapter-amego@0.2.11) (2025-09-23)

**Note:** Version bump only for package @rytass/invoice-adapter-amego

## [0.2.10](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-amego@0.2.9...@rytass/invoice-adapter-amego@0.2.10) (2025-09-22)

### Bug Fixes

- **invoice-adapter-amego:** fix AmegoInvoice no buyerInfo ([a81c32b](https://github.com/Rytass/Utils/commit/a81c32bfc39d004ab1c07215ce3d6cb8b8fad600))

## [0.2.9](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-amego@0.2.8...@rytass/invoice-adapter-amego@0.2.9) (2025-09-15)

### Features

- **invoice-adapter-amego:** add buyerInfo when query ([9108529](https://github.com/Rytass/Utils/commit/9108529a59d871cb81e7c857b098598ccc182f70))

## [0.2.8](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-amego@0.2.7...@rytass/invoice-adapter-amego@0.2.8) (2025-09-11)

### Features

- migrate to Nx project-based configuration ([c2d9ca4](https://github.com/Rytass/Utils/commit/c2d9ca46c00ace42bcbf69300dcc43a7346cb9aa))

### Tests

- migrate to standardized test structure ([b7dc99e](https://github.com/Rytass/Utils/commit/b7dc99ef85f5951480dfdae6198cefa252c15423))

### BREAKING CHANGES

- Test directory structure changed from **test** to **tests**

🤖 Generated with [Claude Code](https://claude.ai/code)

Co-Authored-By: Claude <noreply@anthropic.com>

## [0.2.7](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-amego@0.2.6...@rytass/invoice-adapter-amego@0.2.7) (2025-09-09)

### Bug Fixes

- **invoice-adapter-amego:** love code issue ([e4be5e3](https://github.com/Rytass/Utils/commit/e4be5e33facd00062f7956a4e82854dc9411fc7e))
- **invoice-adapter-amego:** resolve ESLint rule violations ([1228c9c](https://github.com/Rytass/Utils/commit/1228c9ccac87ca1a2d8d6b6e7ab9a3deef579764))
- **invoice:** resolve @typescript-eslint/no-explicit-any errors in invoice adapters ([70afc66](https://github.com/Rytass/Utils/commit/70afc66a799a10108aae6f86a9350f5e3427d4d0))

### Features

- add test:coverage script to all packages ([f73bce5](https://github.com/Rytass/Utils/commit/f73bce52024d453755824fa6af784f13da50061f))
- **invoice-adapter-amego:** add reponse of carrier in query and issue function ([5c26c4c](https://github.com/Rytass/Utils/commit/5c26c4cd591d5976a1b2ae61787659da01ccc00f))
- upgrade file-type from v16.5.4 to v21.0.0 ([eb8217b](https://github.com/Rytass/Utils/commit/eb8217b76c4a0d74061f782c082fd4183961bb12))

### BREAKING CHANGES

- file-type v21 is ESM-only, requires Node.js 18+

🤖 Generated with [Claude Code](https://claude.ai/code)

Co-Authored-By: Claude <noreply@anthropic.com>

## [0.2.6](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-amego@0.2.5...@rytass/invoice-adapter-amego@0.2.6) (2025-08-19)

**Note:** Version bump only for package @rytass/invoice-adapter-amego

## [0.2.5](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-amego@0.2.4...@rytass/invoice-adapter-amego@0.2.5) (2025-08-08)

### Bug Fixes

- **invoice-adapter-amego:** fix invoice nowAmount calculation ([f207049](https://github.com/Rytass/Utils/commit/f207049ac84812a9613ee14095504a1c23592320))
- **invoice-adapter-amego:** fix invoice nowAmount calculation after pr reviewed ([508c725](https://github.com/Rytass/Utils/commit/508c7252f9cdebc398aeb5045eda3eb083e3bd44))

## [0.2.4](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-amego@0.2.3...@rytass/invoice-adapter-amego@0.2.4) (2025-08-08)

### Features

- **invoice-adapter-amego:** return invoice type by different code ([4ba2ad2](https://github.com/Rytass/Utils/commit/4ba2ad2e6eb06b5a2c7f35fc2bf615541ea89016))

## [0.2.3](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-amego@0.2.2...@rytass/invoice-adapter-amego@0.2.3) (2025-08-04)

### Features

- **invoice-adapter-amego:** amego invoice lib support invoice buyerName and invoiceType: LoveCode, PLATFORM ([a4105f2](https://github.com/Rytass/Utils/commit/a4105f2536ae4533b4aa642831768ec87651b4a5))
- **invoice-adapter-amego:** fix after pr reviewed ([e735d67](https://github.com/Rytass/Utils/commit/e735d67dcd993305cb121d542be752abe7f65af1))
- **invoice-adapter-amego:** refactor all test cases ([029b3c2](https://github.com/Rytass/Utils/commit/029b3c2a8794069499e93a566af21894232688f0))

## [0.2.2](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-amego@0.2.1...@rytass/invoice-adapter-amego@0.2.2) (2025-07-30)

**Note:** Version bump only for package @rytass/invoice-adapter-amego

## [0.2.1](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-amego@0.2.0...@rytass/invoice-adapter-amego@0.2.1) (2025-07-28)

**Note:** Version bump only for package @rytass/invoice-adapter-amego

# [0.2.0](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-amego@0.1.10...@rytass/invoice-adapter-amego@0.2.0) (2025-07-28)

### Bug Fixes

- add sqlite3 for unit test, remove console.log ([8e9a857](https://github.com/Rytass/Utils/commit/8e9a8574e8d6ed37b5806ccbf0239488c1875373))

## [0.1.10](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-amego@0.1.9...@rytass/invoice-adapter-amego@0.1.10) (2025-06-28)

**Note:** Version bump only for package @rytass/invoice-adapter-amego

## [0.1.9](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-amego@0.1.8...@rytass/invoice-adapter-amego@0.1.9) (2025-06-25)

**Note:** Version bump only for package @rytass/invoice-adapter-amego

## 0.1.8 (2025-06-25)

### Features

- **invoice-adapter-amego:** finish implementations ([8396770](https://github.com/Rytass/Utils/commit/83967709a30f6bcfaad5a03247549862c0d82f1f))
- **invoice-adapter-amego:** fix pr review by codepilot ([c3233c1](https://github.com/Rytass/Utils/commit/c3233c138ab8f7be697f269fd5b183ad8f812f25))
- **invoice-adapter-amego:** implementation of invalidAllowance ([8f34e00](https://github.com/Rytass/Utils/commit/8f34e004ef657a35f0e0702315c77a3d62fc3a95))
- **invoice-adapter-amego:** refactor testing code to using mock data ([b6febfa](https://github.com/Rytass/Utils/commit/b6febfa60e0aa17cf008a5de2b55706d66bf63d2))
- **invoice-adapter-amego:** update invoice package version ([4f86340](https://github.com/Rytass/Utils/commit/4f86340f19cb13b76a65353ecb63fb70958eaaab))
- **invoice-adapter-amego:** use isValidVATNumber function to check vatNumber ([074fa47](https://github.com/Rytass/Utils/commit/074fa47af73a16cde6f205b23a3898e5acb16539))
- **invoice:** implementation of invoice provider amego, isMobileBarcodeValid ([5509876](https://github.com/Rytass/Utils/commit/550987604eb3e477eba3ac74cb95b0b534b6321b))
- **invoice:** implementation of invoice provider amego, issue, void ([3601090](https://github.com/Rytass/Utils/commit/3601090b1ed0fae170f3e8598e972619577c7819))
