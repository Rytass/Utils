# Change Log

All notable changes to this project will be documented in this file.
See [Conventional Commits](https://conventionalcommits.org) for commit guidelines.

# [0.3.0](https://github.com/Rytass/Utils/compare/%40rytass%2Fpayments-adapter-icash-pay%400.2.1...%40rytass%2Fpayments-adapter-icash-pay%400.3.0) (2026-12-24)

- fix(payments-adapter-icash-pay)!: use Asia/Taipei for every provider date ([11ff582](https://github.com/Rytass/Utils/commit/11ff582441ddb2175bf21003e1c27fd00020881e))
- chore!: require Node.js 22.15 or later ([44f5da2](https://github.com/Rytass/Utils/commit/44f5da2445be28f1e7f41c2929c11946b3592b5d))

### BREAKING CHANGES

- dates are read and written as Asia/Taipei on every host. Hosts already in Taipei
  see no change. On other hosts, stored dates from earlier versions are off by the host offset.
- Node.js 20 is no longer supported.

## [0.2.1](https://github.com/Rytass/Utils/compare/%40rytass%2Fpayments-adapter-icash-pay%400.2.0...%40rytass%2Fpayments-adapter-icash-pay%400.2.1) (2026-12-24)

### Bug Fixes

- **payments-adapter-icash-pay:** block overlapping commits and stale error codes ([fc04875](https://github.com/Rytass/Utils/commit/fc048756a7130080ffcc1f739ae48e664e759b6e))
- **payments-adapter-icash-pay:** preserve the debug namespaces of the host application ([5fcc9c2](https://github.com/Rytass/Utils/commit/5fcc9c2cfbffbcabdde8969038743107e13b27eb))

# [0.2.0](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-icash-pay@0.1.11...@rytass/payments-adapter-icash-pay@0.2.0) (2026-08-02)

### Bug Fixes

- widen internal [@rytass](https://github.com/rytass) dependency ranges to survive minor bumps ([fe1dd64](https://github.com/Rytass/Utils/commit/fe1dd6425f69a5098903f51bd62eefb29f2f5bd1))

## [0.1.11](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-icash-pay@0.1.10...@rytass/payments-adapter-icash-pay@0.1.11) (2026-05-18)

**Note:** Version bump only for package @rytass/payments-adapter-icash-pay

## [0.1.10](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-icash-pay@0.1.9...@rytass/payments-adapter-icash-pay@0.1.10) (2026-02-24)

### Bug Fixes

- upgrade axios to ^1.13.5 and lodash to ^4.17.23 for security patches ([55793c3](https://github.com/Rytass/Utils/commit/55793c3be6da21bae8221316b0e4bfbd79463293))

## [0.1.9](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-icash-pay@0.1.8...@rytass/payments-adapter-icash-pay@0.1.9) (2025-12-05)

**Note:** Version bump only for package @rytass/payments-adapter-icash-pay

## [0.1.8](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-icash-pay@0.1.7...@rytass/payments-adapter-icash-pay@0.1.8) (2025-12-04)

**Note:** Version bump only for package @rytass/payments-adapter-icash-pay

## [0.1.7](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-icash-pay@0.1.6...@rytass/payments-adapter-icash-pay@0.1.7) (2025-10-17)

**Note:** Version bump only for package @rytass/payments-adapter-icash-pay

## [0.1.6](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-icash-pay@0.1.5...@rytass/payments-adapter-icash-pay@0.1.6) (2025-09-22)

**Note:** Version bump only for package @rytass/payments-adapter-icash-pay

## [0.1.5](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-icash-pay@0.1.4...@rytass/payments-adapter-icash-pay@0.1.5) (2025-09-11)

### Features

- migrate to Nx project-based configuration ([c2d9ca4](https://github.com/Rytass/Utils/commit/c2d9ca46c00ace42bcbf69300dcc43a7346cb9aa))

### Tests

- migrate to standardized test structure ([b7dc99e](https://github.com/Rytass/Utils/commit/b7dc99ef85f5951480dfdae6198cefa252c15423))

### BREAKING CHANGES

- Test directory structure changed from **test** to **tests**

🤖 Generated with [Claude Code](https://claude.ai/code)

Co-Authored-By: Claude <noreply@anthropic.com>

## [0.1.4](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-icash-pay@0.1.3...@rytass/payments-adapter-icash-pay@0.1.4) (2025-09-09)

### Features

- add test:coverage script to all packages ([f73bce5](https://github.com/Rytass/Utils/commit/f73bce52024d453755824fa6af784f13da50061f))
- upgrade file-type from v16.5.4 to v21.0.0 ([eb8217b](https://github.com/Rytass/Utils/commit/eb8217b76c4a0d74061f782c082fd4183961bb12))

### BREAKING CHANGES

- file-type v21 is ESM-only, requires Node.js 18+

🤖 Generated with [Claude Code](https://claude.ai/code)

Co-Authored-By: Claude <noreply@anthropic.com>

## [0.1.3](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-icash-pay@0.1.2...@rytass/payments-adapter-icash-pay@0.1.3) (2025-08-19)

**Note:** Version bump only for package @rytass/payments-adapter-icash-pay

## [0.1.2](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-icash-pay@0.1.1...@rytass/payments-adapter-icash-pay@0.1.2) (2025-07-30)

**Note:** Version bump only for package @rytass/payments-adapter-icash-pay

## [0.1.1](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-icash-pay@0.1.0...@rytass/payments-adapter-icash-pay@0.1.1) (2025-07-28)

**Note:** Version bump only for package @rytass/payments-adapter-icash-pay

# [0.1.0](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-icash-pay@0.0.10...@rytass/payments-adapter-icash-pay@0.1.0) (2025-07-28)

**Note:** Version bump only for package @rytass/payments-adapter-icash-pay

## [0.0.10](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-icash-pay@0.0.9...@rytass/payments-adapter-icash-pay@0.0.10) (2025-06-28)

**Note:** Version bump only for package @rytass/payments-adapter-icash-pay

## [0.0.9](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-icash-pay@0.0.8...@rytass/payments-adapter-icash-pay@0.0.9) (2025-06-25)

**Note:** Version bump only for package @rytass/payments-adapter-icash-pay

## [0.0.8](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-icash-pay@0.0.7...@rytass/payments-adapter-icash-pay@0.0.8) (2024-11-29)

### Features

- **payments-adapter-icash-pay:** add paidAmount and bounsAmount field on icp order ([22d9497](https://github.com/Rytass/Utils/commit/22d9497dbb01d61dc4bf51f1cfe2bfa640dd43f9))

## [0.0.7](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-icash-pay@0.0.6...@rytass/payments-adapter-icash-pay@0.0.7) (2024-11-12)

### Features

- **payments-adapter-icash-pay:** add logLevel support ([0ea8439](https://github.com/Rytass/Utils/commit/0ea84399d891dc69b90e46eeacc1c51349f69f5d))

## [0.0.6](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-icash-pay@0.0.5...@rytass/payments-adapter-icash-pay@0.0.6) (2024-11-12)

### Bug Fixes

- **payments-adapter-icash-pay:** query with platform id ([9a80379](https://github.com/Rytass/Utils/commit/9a803792ca555d4e5e74f5d3eeca2ebde465696d))

## [0.0.5](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-icash-pay@0.0.4...@rytass/payments-adapter-icash-pay@0.0.5) (2024-11-12)

### Bug Fixes

- **payments-adapter-icash-pay:** always provide PlatformID for hidden rules from document ([41c3d51](https://github.com/Rytass/Utils/commit/41c3d515ec07fe378c5bd3e4a0860c14f1e1ce74))

## [0.0.4](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-icash-pay@0.0.3...@rytass/payments-adapter-icash-pay@0.0.4) (2024-11-10)

### Bug Fixes

- **payments-adapter-icash-pay:** add PlatformID as MerchantID always on refund transaction ([015eadc](https://github.com/Rytass/Utils/commit/015eadcae124b932a9af049b6b4674f0175f7fe2))
- **payments-adapter-icash-pay:** committed state on query order ([baf8445](https://github.com/Rytass/Utils/commit/baf8445629cff1427d23dc0796d6d898048a3fae))

## [0.0.3](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-icash-pay@0.0.2...@rytass/payments-adapter-icash-pay@0.0.3) (2024-11-09)

### Features

- **payments-adapter-icash-pay:** split commit phase ([d50460a](https://github.com/Rytass/Utils/commit/d50460a9d8fc5072ff643b24c832f9c1efa0562f))

## 0.0.2 (2024-11-09)

### Features

- **payments-adapter-icash-pay:** add prepare, query, refund method ([1b2d634](https://github.com/Rytass/Utils/commit/1b2d6341c31e81fa57aae4c7beb5159e7522bdfd))
