# Change Log

All notable changes to this project will be documented in this file.
See [Conventional Commits](https://conventionalcommits.org) for commit guidelines.

## [0.4.1](https://github.com/Rytass/Utils/compare/%40rytass%2Fpayments-adapter-newebpay%400.4.0...%40rytass%2Fpayments-adapter-newebpay%400.4.1) (2026-12-24)

### Bug Fixes

- declare the runtime dependencies of the every8d, hwanan and newebpay adapters ([1a4a0a9](https://github.com/Rytass/Utils/commit/1a4a0a9dba94402803701ecee777693460643a5b))

# [0.4.0](https://github.com/Rytass/Utils/compare/%40rytass%2Fpayments-adapter-newebpay%400.3.1...%40rytass%2Fpayments-adapter-newebpay%400.4.0) (2026-12-24)

- fix(payments-adapter-newebpay)!: use Asia/Taipei for every provider date ([e958737](https://github.com/Rytass/Utils/commit/e958737428b079c7dc9a617e6f7bbfbd74564a07))
- chore!: require Node.js 22.15 or later ([44f5da2](https://github.com/Rytass/Utils/commit/44f5da2445be28f1e7f41c2929c11946b3592b5d))

### BREAKING CHANGES

- dates are read and written as Asia/Taipei on every host. Hosts already in Taipei
  see no change. On other hosts, stored dates from earlier versions are off by the host offset.
- Node.js 20 is no longer supported.

## [0.3.1](https://github.com/Rytass/Utils/compare/%40rytass%2Fpayments-adapter-newebpay%400.3.0...%40rytass%2Fpayments-adapter-newebpay%400.3.1) (2026-12-24)

### Bug Fixes

- **payments-adapter-newebpay:** guard order state and concurrent refunds ([8a44680](https://github.com/Rytass/Utils/commit/8a44680386fd22802096f8a7ac5434130d25048e))
- **payments-adapter-newebpay:** harden the callback server and hash checks ([845e180](https://github.com/Rytass/Utils/commit/845e180da0d9007aa0d68ebf91b3a992423ea738))

# [0.3.0](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-newebpay@0.2.18...@rytass/payments-adapter-newebpay@0.3.0) (2026-08-02)

### Bug Fixes

- mark @ngrok/ngrok as an optional peer dependency in payment adapters ([36b8246](https://github.com/Rytass/Utils/commit/36b824653860081ecf152e760062f4cc1daf4c54))

## [0.2.18](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-newebpay@0.2.17...@rytass/payments-adapter-newebpay@0.2.18) (2026-06-07)

### Bug Fixes

- **payments-adapter-newebpay:** set explicit User-Agent on NewebPay API posts ([f3b301f](https://github.com/Rytass/Utils/commit/f3b301f5170695a356960b959980da251e827df7))

## [0.2.17](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-newebpay@0.2.16...@rytass/payments-adapter-newebpay@0.2.17) (2026-05-22)

### Bug Fixes

- **payments-adapter-newebpay:** guard bound() against double-emit on retry ([2b2ec44](https://github.com/Rytass/Utils/commit/2b2ec44e26bc0edd5898e1660cb1d7038440cfc3))
- **payments-adapter-newebpay:** include NotifyURL in prepareBindCard payload ([2b389d0](https://github.com/Rytass/Utils/commit/2b389d0f896c6505b6150816d1cbe77aaf2b45f5))

## [0.2.16](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-newebpay@0.2.15...@rytass/payments-adapter-newebpay@0.2.16) (2026-05-18)

**Note:** Version bump only for package @rytass/payments-adapter-newebpay

## [0.2.15](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-newebpay@0.2.14...@rytass/payments-adapter-newebpay@0.2.15) (2026-05-01)

### Bug Fixes

- **payments-adapter-newebpay:** address PR [#178](https://github.com/Rytass/Utils/issues/178) review + guard restricted sub-channels ([3b1e221](https://github.com/Rytass/Utils/commit/3b1e2215c988767bd4dd69fa19541e5124f8239b))
- **payments-adapter-newebpay:** allow re-refund when BackBalance > 0 ([aa2fa42](https://github.com/Rytass/Utils/commit/aa2fa424ac758aea00a0bfa429d6fcc12d2b2528))
- **payments-adapter-newebpay:** cap cancel refund by pending amount ([45798d2](https://github.com/Rytass/Utils/commit/45798d20850ce6142feae58a9c6c221552e92430))
- **payments-adapter-newebpay:** preserve bonus refund guard after query ([330a3d0](https://github.com/Rytass/Utils/commit/330a3d0f5cb819f81ae5f0859abaa3728b6aa03f))
- **payments-adapter-newebpay:** preserve pending refund after partial cancel ([b0bb437](https://github.com/Rytass/Utils/commit/b0bb4377720634a26125952fa5bd441a16e5f96a))
- **payments-adapter-newebpay:** tighten cancelRefund + close partial-refund gaps ([32ccee6](https://github.com/Rytass/Utils/commit/32ccee675e5f96daed2ef4c80f0dd4dba94549e8))
- **payments-adapter-newebpay:** track pending refund cancellation amount ([fdbd74e](https://github.com/Rytass/Utils/commit/fdbd74ef2b49fb73f37567348a0a49fc7382d953))

### Features

- **payments-adapter-newebpay:** support partial refund amount ([bdf76a4](https://github.com/Rytass/Utils/commit/bdf76a41edd0e1f4a672451fc475917f626b8144))

## [0.2.14](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-newebpay@0.2.13...@rytass/payments-adapter-newebpay@0.2.14) (2026-02-24)

### Bug Fixes

- upgrade axios to ^1.13.5 and lodash to ^4.17.23 for security patches ([55793c3](https://github.com/Rytass/Utils/commit/55793c3be6da21bae8221316b0e4bfbd79463293))

## [0.2.13](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-newebpay@0.2.12...@rytass/payments-adapter-newebpay@0.2.13) (2025-12-05)

**Note:** Version bump only for package @rytass/payments-adapter-newebpay

## [0.2.12](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-newebpay@0.2.11...@rytass/payments-adapter-newebpay@0.2.12) (2025-12-04)

**Note:** Version bump only for package @rytass/payments-adapter-newebpay

## [0.2.11](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-newebpay@0.2.10...@rytass/payments-adapter-newebpay@0.2.11) (2025-10-17)

**Note:** Version bump only for package @rytass/payments-adapter-newebpay

## [0.2.10](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-newebpay@0.2.9...@rytass/payments-adapter-newebpay@0.2.10) (2025-09-22)

**Note:** Version bump only for package @rytass/payments-adapter-newebpay

## [0.2.9](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-newebpay@0.2.8...@rytass/payments-adapter-newebpay@0.2.9) (2025-09-15)

### Bug Fixes

- resolve all security vulnerabilities detected by GitHub audit ([0fcdf72](https://github.com/Rytass/Utils/commit/0fcdf72a8a4b1708c09ab0124dfc44e0ea781f2f))

## [0.2.8](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-newebpay@0.2.7...@rytass/payments-adapter-newebpay@0.2.8) (2025-09-11)

### Features

- migrate to Nx project-based configuration ([c2d9ca4](https://github.com/Rytass/Utils/commit/c2d9ca46c00ace42bcbf69300dcc43a7346cb9aa))

### Tests

- migrate to standardized test structure ([b7dc99e](https://github.com/Rytass/Utils/commit/b7dc99ef85f5951480dfdae6198cefa252c15423))

### BREAKING CHANGES

- Test directory structure changed from **test** to **tests**

🤖 Generated with [Claude Code](https://claude.ai/code)

Co-Authored-By: Claude <noreply@anthropic.com>

## [0.2.7](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-newebpay@0.2.6...@rytass/payments-adapter-newebpay@0.2.7) (2025-09-09)

### Features

- add test:coverage script to all packages ([f73bce5](https://github.com/Rytass/Utils/commit/f73bce52024d453755824fa6af784f13da50061f))
- upgrade file-type from v16.5.4 to v21.0.0 ([eb8217b](https://github.com/Rytass/Utils/commit/eb8217b76c4a0d74061f782c082fd4183961bb12))

### BREAKING CHANGES

- file-type v21 is ESM-only, requires Node.js 18+

🤖 Generated with [Claude Code](https://claude.ai/code)

Co-Authored-By: Claude <noreply@anthropic.com>

## [0.2.6](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-newebpay@0.2.5...@rytass/payments-adapter-newebpay@0.2.6) (2025-08-19)

**Note:** Version bump only for package @rytass/payments-adapter-newebpay

## [0.2.5](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-newebpay@0.2.4...@rytass/payments-adapter-newebpay@0.2.5) (2025-08-13)

### Bug Fixes

- **payments-adapter-newebpay:** implement finishRedirectURL support ([e05bfe6](https://github.com/Rytass/Utils/commit/e05bfe61a924cc14d0019dc154abb5e76d41d076))

## [0.2.4](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-newebpay@0.2.3...@rytass/payments-adapter-newebpay@0.2.4) (2025-08-13)

### Bug Fixes

- **payments-adapter-newebpay:** card bound event type ([c9ec070](https://github.com/Rytass/Utils/commit/c9ec0702dd4ec0e00dc142c9dda61b15ef3c296c))

## [0.2.3](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-newebpay@0.2.2...@rytass/payments-adapter-newebpay@0.2.3) (2025-07-30)

**Note:** Version bump only for package @rytass/payments-adapter-newebpay

## [0.2.2](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-newebpay@0.2.1...@rytass/payments-adapter-newebpay@0.2.2) (2025-07-29)

### Features

- **payments-adapter-newebpay:** add bind card request prepare ([330ce8c](https://github.com/Rytass/Utils/commit/330ce8cd270e8c335ec6c721b49929e579f0c04a))
- **payments-adapter-newebpay:** checkout with token ([c826f64](https://github.com/Rytass/Utils/commit/c826f64b259a193b9468089747db6b4e6742e250))

## [0.2.1](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-newebpay@0.2.0...@rytass/payments-adapter-newebpay@0.2.1) (2025-07-28)

**Note:** Version bump only for package @rytass/payments-adapter-newebpay

# [0.2.0](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-newebpay@0.1.10...@rytass/payments-adapter-newebpay@0.2.0) (2025-07-28)

### Features

- **payments-adapter-newebpay:** update ngrok version ([9d05168](https://github.com/Rytass/Utils/commit/9d05168f831b7e9d1bc01d35ca1beebd6ff1a99c))

## [0.1.10](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-newebpay@0.1.9...@rytass/payments-adapter-newebpay@0.1.10) (2025-06-28)

**Note:** Version bump only for package @rytass/payments-adapter-newebpay

## [0.1.9](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-newebpay@0.1.8...@rytass/payments-adapter-newebpay@0.1.9) (2025-06-25)

**Note:** Version bump only for package @rytass/payments-adapter-newebpay

## [0.1.8](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-newebpay@0.1.7...@rytass/payments-adapter-newebpay@0.1.8) (2025-05-10)

**Note:** Version bump only for package @rytass/payments-adapter-newebpay

## [0.1.7](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-newebpay@0.1.6...@rytass/payments-adapter-newebpay@0.1.7) (2024-11-29)

**Note:** Version bump only for package @rytass/payments-adapter-newebpay

## [0.1.6](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-newebpay@0.1.5...@rytass/payments-adapter-newebpay@0.1.6) (2024-11-09)

**Note:** Version bump only for package @rytass/payments-adapter-newebpay

## [0.1.5](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-newebpay@0.1.4...@rytass/payments-adapter-newebpay@0.1.5) (2024-10-07)

**Note:** Version bump only for package @rytass/payments-adapter-newebpay

## [0.1.4](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-newebpay@0.1.3...@rytass/payments-adapter-newebpay@0.1.4) (2024-07-24)

**Note:** Version bump only for package @rytass/payments-adapter-newebpay

## [0.1.3](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-newebpay@0.1.2...@rytass/payments-adapter-newebpay@0.1.3) (2024-07-23)

**Note:** Version bump only for package @rytass/payments-adapter-newebpay

## [0.1.2](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-newebpay@0.1.1...@rytass/payments-adapter-newebpay@0.1.2) (2023-11-25)

### Features

- **payments-adapter-ecpay:** add bind card api ([1d94305](https://github.com/Rytass/Utils/commit/1d943059ea5a92167b0c46a91a871506749d5404))

## [0.1.1](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-newebpay@0.1.0...@rytass/payments-adapter-newebpay@0.1.1) (2023-10-12)

**Note:** Version bump only for package @rytass/payments-adapter-newebpay

# [0.1.0](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-newebpay@0.0.6...@rytass/payments-adapter-newebpay@0.1.0) (2023-08-12)

### Features

- **payments:** add Promise<Value> support in OrdersCache ([2bb44a3](https://github.com/Rytass/Utils/commit/2bb44a383bbada1c7cb4b2bb9441f1a16035110f))
- **payments:** change order cache mode to async, thus prepare method be Promise ([da86d7c](https://github.com/Rytass/Utils/commit/da86d7cf414e11945144c9f104ad59660840c3f5))

## [0.0.6](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-newebpay@0.0.5...@rytass/payments-adapter-newebpay@0.0.6) (2023-08-09)

### Features

- **payments:** payment orders cache configurable ([b0621ed](https://github.com/Rytass/Utils/commit/b0621ed4c98ea1f54360c9b51b5599381a100e33))

## [0.0.5](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-newebpay@0.0.4...@rytass/payments-adapter-newebpay@0.0.5) (2023-06-05)

**Note:** Version bump only for package @rytass/payments-adapter-newebpay

## [0.0.4](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-newebpay@0.0.3...@rytass/payments-adapter-newebpay@0.0.4) (2023-03-21)

### Features

- **payments-adapter-hwanan:** add basic payment gateway without implements ([439a77a](https://github.com/Rytass/Utils/commit/439a77a2c639ff31f71918b59c3a1f05c8f4e058))
- **payments-adapter-hwanan:** add Hwa Nan Bank payment adapter ([c3736b1](https://github.com/Rytass/Utils/commit/c3736b12655854f3313833f0b6e7a66c6f588ab2))

## [0.0.3](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-newebpay@0.0.2...@rytass/payments-adapter-newebpay@0.0.3) (2023-02-16)

### Bug Fixes

- **payments-adapter-newebpay:** checkcode on cancel order ([af0e429](https://github.com/Rytass/Utils/commit/af0e4292a42045c709882692c156f57f096c87aa))
- **payments:** test cases on server listen close issue ([4454f88](https://github.com/Rytass/Utils/commit/4454f882244d078b91d207b0a2aa73bd5d61730b))

### Features

- **invoice:** add query invoice method ([9934006](https://github.com/Rytass/Utils/commit/9934006c0e8b5c35b216f652e990e3a79b1ef118))

## 0.0.2 (2023-02-02)

### Bug Fixes

- **payments-adapter-newebpay:** update virtual account format ([fc4ed41](https://github.com/Rytass/Utils/commit/fc4ed411d96d46315a1d34681e17fd65420ae696))

### Features

- **payments-adapter-newebpay:** add newebpay adapter for CREDIT/VACC/WEBATM ([b6cf908](https://github.com/Rytass/Utils/commit/b6cf9086990b662253907fcb93601c3c7116a077))
- **payments-adapter-newebpay:** query order in CREDIT ([655aaac](https://github.com/Rytass/Utils/commit/655aaac8d52beb8ec3edd79c576f3b9a75017172))
- **payments-adapter-newebpay:** refund api ([e002212](https://github.com/Rytass/Utils/commit/e00221268a36a0de1eb33386397fcb6239638c7e))
