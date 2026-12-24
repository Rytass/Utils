# Change Log

All notable changes to this project will be documented in this file.
See [Conventional Commits](https://conventionalcommits.org) for commit guidelines.

# [0.4.0](https://github.com/Rytass/Utils/compare/%40rytass%2Finvoice-adapter-bank-pro%400.3.1...%40rytass%2Finvoice-adapter-bank-pro%400.4.0) (2026-12-24)

- fix(invoice-adapter-bank-pro)!: use Asia/Taipei for every provider date ([73c33ba](https://github.com/Rytass/Utils/commit/73c33ba5514850660ef137f92895c3900ff6315a))
- chore!: require Node.js 22.15 or later ([44f5da2](https://github.com/Rytass/Utils/commit/44f5da2445be28f1e7f41c2929c11946b3592b5d))

### BREAKING CHANGES

- dates are read and written as Asia/Taipei on every host. Hosts already in Taipei
  see no change. On other hosts, stored dates from earlier versions are off by the host offset.
  Correct stored issuedOn values before voiding or allowing those invoices.
- Node.js 20 is no longer supported.

## [0.3.1](https://github.com/Rytass/Utils/compare/%40rytass%2Finvoice-adapter-bank-pro%400.3.0...%40rytass%2Finvoice-adapter-bank-pro%400.3.1) (2026-12-24)

### Bug Fixes

- **invoice-adapter-bank-pro:** report nillified invoices as void and implement allowance invalid ([196111d](https://github.com/Rytass/Utils/commit/196111d86d6d1914703f6b113bbffe3c604245a5))

# [0.3.0](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-bank-pro@0.2.19...@rytass/invoice-adapter-bank-pro@0.3.0) (2026-08-02)

### Bug Fixes

- **invoice:** give the validator deep import its extension ([a632bd5](https://github.com/Rytass/Utils/commit/a632bd57ab7076b8028f6c5374869c554ff152bb))
- widen internal [@rytass](https://github.com/rytass) dependency ranges to survive minor bumps ([fe1dd64](https://github.com/Rytass/Utils/commit/fe1dd6425f69a5098903f51bd62eefb29f2f5bd1))

## [0.2.19](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-bank-pro@0.2.18...@rytass/invoice-adapter-bank-pro@0.2.19) (2026-07-13)

### Bug Fixes

- **invoice-adapter-bank-pro:** use memberId for member ID field ([2d1e84f](https://github.com/Rytass/Utils/commit/2d1e84fc3ddd07af3357a10253b72c7c7d11d87b))

### Features

- **invoice-adapter-bank-pro:** add PaymentType field ([144ff20](https://github.com/Rytass/Utils/commit/144ff20ba5cafdbf06fcd67994d5088f7cec1804))

## [0.2.18](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-bank-pro@0.2.17...@rytass/invoice-adapter-bank-pro@0.2.18) (2026-06-09)

### Bug Fixes

- **invoice-adapter-bank-pro:** skip ER016 error on invoice issue ([64c0009](https://github.com/Rytass/Utils/commit/64c000903b992894772e7fa7e5c1c9b426a61bdd))

## [0.2.17](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-bank-pro@0.2.16...@rytass/invoice-adapter-bank-pro@0.2.17) (2026-05-18)

**Note:** Version bump only for package @rytass/invoice-adapter-bank-pro

## [0.2.16](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-bank-pro@0.2.15...@rytass/invoice-adapter-bank-pro@0.2.16) (2026-02-24)

### Bug Fixes

- upgrade axios to ^1.13.5 and lodash to ^4.17.23 for security patches ([55793c3](https://github.com/Rytass/Utils/commit/55793c3be6da21bae8221316b0e4bfbd79463293))

## [0.2.15](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-bank-pro@0.2.14...@rytass/invoice-adapter-bank-pro@0.2.15) (2026-01-14)

**Note:** Version bump only for package @rytass/invoice-adapter-bank-pro

## [0.2.14](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-bank-pro@0.2.13...@rytass/invoice-adapter-bank-pro@0.2.14) (2025-12-05)

### Features

- **invoice-adapter-bank-pro:** add invoice options ([83f836c](https://github.com/Rytass/Utils/commit/83f836c69dbe35d72a30b59a5ed3278aea739543))

## [0.2.13](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-bank-pro@0.2.12...@rytass/invoice-adapter-bank-pro@0.2.13) (2025-12-05)

**Note:** Version bump only for package @rytass/invoice-adapter-bank-pro

## [0.2.12](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-bank-pro@0.2.11...@rytass/invoice-adapter-bank-pro@0.2.12) (2025-12-04)

### Bug Fixes

- **invoice:** resolve security vulnerabilities in dependencies ([c6a725c](https://github.com/Rytass/Utils/commit/c6a725c2b43a94bd20aef6de74ef9fc3c7307265))

## [0.2.11](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-bank-pro@0.2.10...@rytass/invoice-adapter-bank-pro@0.2.11) (2025-11-26)

### Bug Fixes

- **bank-pro-invoice-gateway:** correct vat number check ([bc592d7](https://github.com/Rytass/Utils/commit/bc592d7ca53d1b84c2ccbb01f363aa95b59a587c))
- **invoice-adapter-bank-pro:** update vat validation call ([f11bdbb](https://github.com/Rytass/Utils/commit/f11bdbbcf5fded79274a5bb74e6ee3b1f91c29a3))
- **invoice:** correct vat number validation implementation ([b193cdb](https://github.com/Rytass/Utils/commit/b193cdbdf2cbc61d3f1bbf6d959116352f77f6c8))

## [0.2.10](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-bank-pro@0.2.9...@rytass/invoice-adapter-bank-pro@0.2.10) (2025-11-25)

### Features

- **invoice-adapter-bank-pro:** validate buyer email when provided ([a06c329](https://github.com/Rytass/Utils/commit/a06c3298592b52020d58fa02de08ac4d868cdd56))

## [0.2.9](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-bank-pro@0.2.8...@rytass/invoice-adapter-bank-pro@0.2.9) (2025-10-17)

**Note:** Version bump only for package @rytass/invoice-adapter-bank-pro

## [0.2.8](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-bank-pro@0.2.7...@rytass/invoice-adapter-bank-pro@0.2.8) (2025-09-23)

**Note:** Version bump only for package @rytass/invoice-adapter-bank-pro

## [0.2.7](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-bank-pro@0.2.6...@rytass/invoice-adapter-bank-pro@0.2.7) (2025-09-22)

**Note:** Version bump only for package @rytass/invoice-adapter-bank-pro

## [0.2.6](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-bank-pro@0.2.5...@rytass/invoice-adapter-bank-pro@0.2.6) (2025-09-11)

### Bug Fixes

- **invoice-adapter-bank-pro:** correct issued on truncated to start of day ([977d4e0](https://github.com/Rytass/Utils/commit/977d4e06775bc02b37f5115a4369da140899bff1))

### Features

- migrate to Nx project-based configuration ([c2d9ca4](https://github.com/Rytass/Utils/commit/c2d9ca46c00ace42bcbf69300dcc43a7346cb9aa))

### Tests

- migrate to standardized test structure ([b7dc99e](https://github.com/Rytass/Utils/commit/b7dc99ef85f5951480dfdae6198cefa252c15423))

### BREAKING CHANGES

- Test directory structure changed from **test** to **tests**

🤖 Generated with [Claude Code](https://claude.ai/code)

Co-Authored-By: Claude <noreply@anthropic.com>

## [0.2.5](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-bank-pro@0.2.4...@rytass/invoice-adapter-bank-pro@0.2.5) (2025-09-09)

### Bug Fixes

- **invoice-adapter-amego:** love code issue ([e4be5e3](https://github.com/Rytass/Utils/commit/e4be5e33facd00062f7956a4e82854dc9411fc7e))
- **invoice-adapter-bank-pro:** correct allowance items ([63a6525](https://github.com/Rytass/Utils/commit/63a6525ebabbab82eeca3ac75ee832fd601d3b82))
- **invoice-adapter-bank-pro:** correct issued on truncated to start of day ([7db3303](https://github.com/Rytass/Utils/commit/7db3303e06c2feae39acdf9e2c0d5a9890d6e074))

### Features

- add test:coverage script to all packages ([f73bce5](https://github.com/Rytass/Utils/commit/f73bce52024d453755824fa6af784f13da50061f))
- upgrade file-type from v16.5.4 to v21.0.0 ([eb8217b](https://github.com/Rytass/Utils/commit/eb8217b76c4a0d74061f782c082fd4183961bb12))

### BREAKING CHANGES

- file-type v21 is ESM-only, requires Node.js 18+

🤖 Generated with [Claude Code](https://claude.ai/code)

Co-Authored-By: Claude <noreply@anthropic.com>

## [0.2.4](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-bank-pro@0.2.3...@rytass/invoice-adapter-bank-pro@0.2.4) (2025-08-19)

**Note:** Version bump only for package @rytass/invoice-adapter-bank-pro

## [0.2.3](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-bank-pro@0.2.2...@rytass/invoice-adapter-bank-pro@0.2.3) (2025-08-18)

### Features

- **invoice-adapter-bank-pro:** revise base URLs ([334a2cf](https://github.com/Rytass/Utils/commit/334a2cfc16632aedcc3a5a9a8c64df548d210372))

## [0.2.2](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-bank-pro@0.2.1...@rytass/invoice-adapter-bank-pro@0.2.2) (2025-07-30)

**Note:** Version bump only for package @rytass/invoice-adapter-bank-pro

## [0.2.1](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-bank-pro@0.2.0...@rytass/invoice-adapter-bank-pro@0.2.1) (2025-07-28)

**Note:** Version bump only for package @rytass/invoice-adapter-bank-pro

# [0.2.0](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-bank-pro@0.1.11...@rytass/invoice-adapter-bank-pro@0.2.0) (2025-07-28)

**Note:** Version bump only for package @rytass/invoice-adapter-bank-pro

## [0.1.11](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-bank-pro@0.1.10...@rytass/invoice-adapter-bank-pro@0.1.11) (2025-06-28)

**Note:** Version bump only for package @rytass/invoice-adapter-bank-pro

## [0.1.10](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-bank-pro@0.1.9...@rytass/invoice-adapter-bank-pro@0.1.10) (2025-06-25)

**Note:** Version bump only for package @rytass/invoice-adapter-bank-pro

## [0.1.9](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-bank-pro@0.1.8...@rytass/invoice-adapter-bank-pro@0.1.9) (2025-06-10)

### Features

- **invoice-adapter-bank-pro:** validate VAT numbers using isValidVATNumber utility ([f3ac53f](https://github.com/Rytass/Utils/commit/f3ac53f4f582fb7139c9539b704f5490a2e4ee97))

## [0.1.8](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-bank-pro@0.1.7...@rytass/invoice-adapter-bank-pro@0.1.8) (2025-06-09)

**Note:** Version bump only for package @rytass/invoice-adapter-bank-pro

## [0.1.7](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-bank-pro@0.1.6...@rytass/invoice-adapter-bank-pro@0.1.7) (2025-02-13)

### Bug Fixes

- **bank-pro-invoice-gateway:** remove redundant buyerAddress validation ([6000b6e](https://github.com/Rytass/Utils/commit/6000b6eceb91eca23a5de0b4f6165a1bf8b82404))

## [0.1.6](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-bank-pro@0.1.5...@rytass/invoice-adapter-bank-pro@0.1.6) (2024-11-29)

**Note:** Version bump only for package @rytass/invoice-adapter-bank-pro

## [0.1.5](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-bank-pro@0.1.4...@rytass/invoice-adapter-bank-pro@0.1.5) (2024-11-18)

### Features

- **invoice-adapter-bank-pro:** add invoice qurey ([79e3da3](https://github.com/Rytass/Utils/commit/79e3da3577adf2c30782096126d60788b27558af))
- **invoice-adapter-bank-pro:** allowance and invalid allowance ([da1b215](https://github.com/Rytass/Utils/commit/da1b215a1e15053bdabe8ac026ea8d20cb9012c9))

## [0.1.4](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-bank-pro@0.1.3...@rytass/invoice-adapter-bank-pro@0.1.4) (2024-11-09)

**Note:** Version bump only for package @rytass/invoice-adapter-bank-pro

## [0.1.3](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-bank-pro@0.1.2...@rytass/invoice-adapter-bank-pro@0.1.3) (2024-11-05)

### Bug Fixes

- **invoice-adapter-bank-pro:** improve validation and date formatting in invoice processing ([8b6d18e](https://github.com/Rytass/Utils/commit/8b6d18e878d08c5b12e4f1194231344bebe09a9e))

## [0.1.2](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-bank-pro@0.1.1...@rytass/invoice-adapter-bank-pro@0.1.2) (2024-10-09)

### Bug Fixes

- **invoice-adapter-bank-pro:** api document issue correctly ([2bf23f4](https://github.com/Rytass/Utils/commit/2bf23f4a0f320eef4fa705fe44a5bc036e0077db))

## [0.1.1](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-bank-pro@0.1.0...@rytass/invoice-adapter-bank-pro@0.1.1) (2024-10-07)

**Note:** Version bump only for package @rytass/invoice-adapter-bank-pro

# 0.1.0 (2024-10-07)

### Features

- **invoice-adapter-bank-pro:** new adapter: bank pro ([def2815](https://github.com/Rytass/Utils/commit/def281507eaa30fef550467b3fad6632e152ce17))

# Change Log
