# Change Log

All notable changes to this project will be documented in this file.
See [Conventional Commits](https://conventionalcommits.org) for commit guidelines.

# [0.4.0](https://github.com/Rytass/Utils/compare/%40rytass%2Fpayments-adapter-happy-card%400.3.1...%40rytass%2Fpayments-adapter-happy-card%400.4.0) (2026-12-24)

- fix(payments-adapter-happy-card)!: use Asia/Taipei for every provider date ([dc82c57](https://github.com/Rytass/Utils/commit/dc82c57b6ed0a325cf4ae5d29f2619d122dc16d4))
- chore!: require Node.js 22.15 or later ([44f5da2](https://github.com/Rytass/Utils/commit/44f5da2445be28f1e7f41c2929c11946b3592b5d))

### BREAKING CHANGES

- dates are read and written as Asia/Taipei on every host. Hosts already in Taipei
  see no change. On other hosts, stored dates from earlier versions are off by the host offset.
- Node.js 20 is no longer supported.

## [0.3.1](https://github.com/Rytass/Utils/compare/%40rytass%2Fpayments-adapter-happy-card%400.3.0...%40rytass%2Fpayments-adapter-happy-card%400.3.1) (2026-12-24)

### Bug Fixes

- **payments-adapter-happy-card:** block overlapping requests and stale error codes ([c4c11a6](https://github.com/Rytass/Utils/commit/c4c11a6d1e948f14811c85be7ea7e4298dd24e5f))

# [0.3.0](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-happy-card@0.2.11...@rytass/payments-adapter-happy-card@0.3.0) (2026-08-02)

### Bug Fixes

- widen internal [@rytass](https://github.com/rytass) dependency ranges to survive minor bumps ([fe1dd64](https://github.com/Rytass/Utils/commit/fe1dd6425f69a5098903f51bd62eefb29f2f5bd1))

## [0.2.11](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-happy-card@0.2.10...@rytass/payments-adapter-happy-card@0.2.11) (2026-05-18)

**Note:** Version bump only for package @rytass/payments-adapter-happy-card

## [0.2.10](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-happy-card@0.2.9...@rytass/payments-adapter-happy-card@0.2.10) (2026-02-24)

### Bug Fixes

- upgrade axios to ^1.13.5 and lodash to ^4.17.23 for security patches ([55793c3](https://github.com/Rytass/Utils/commit/55793c3be6da21bae8221316b0e4bfbd79463293))

## [0.2.9](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-happy-card@0.2.8...@rytass/payments-adapter-happy-card@0.2.9) (2025-12-05)

**Note:** Version bump only for package @rytass/payments-adapter-happy-card

## [0.2.8](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-happy-card@0.2.7...@rytass/payments-adapter-happy-card@0.2.8) (2025-12-04)

**Note:** Version bump only for package @rytass/payments-adapter-happy-card

## [0.2.7](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-happy-card@0.2.6...@rytass/payments-adapter-happy-card@0.2.7) (2025-10-17)

**Note:** Version bump only for package @rytass/payments-adapter-happy-card

## [0.2.6](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-happy-card@0.2.5...@rytass/payments-adapter-happy-card@0.2.6) (2025-09-22)

**Note:** Version bump only for package @rytass/payments-adapter-happy-card

## [0.2.5](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-happy-card@0.2.4...@rytass/payments-adapter-happy-card@0.2.5) (2025-09-11)

### Features

- migrate to Nx project-based configuration ([c2d9ca4](https://github.com/Rytass/Utils/commit/c2d9ca46c00ace42bcbf69300dcc43a7346cb9aa))

### Tests

- migrate to standardized test structure ([b7dc99e](https://github.com/Rytass/Utils/commit/b7dc99ef85f5951480dfdae6198cefa252c15423))

### BREAKING CHANGES

- Test directory structure changed from **test** to **tests**

🤖 Generated with [Claude Code](https://claude.ai/code)

Co-Authored-By: Claude <noreply@anthropic.com>

## [0.2.4](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-happy-card@0.2.3...@rytass/payments-adapter-happy-card@0.2.4) (2025-09-09)

### Bug Fixes

- **wms-map-react-components:** resolve TypeScript compilation errors ([5d7ba43](https://github.com/Rytass/Utils/commit/5d7ba43e430a507ed2b443287c97fb886cf83bd3))

### Features

- add test:coverage script to all packages ([f73bce5](https://github.com/Rytass/Utils/commit/f73bce52024d453755824fa6af784f13da50061f))
- upgrade file-type from v16.5.4 to v21.0.0 ([eb8217b](https://github.com/Rytass/Utils/commit/eb8217b76c4a0d74061f782c082fd4183961bb12))

### BREAKING CHANGES

- file-type v21 is ESM-only, requires Node.js 18+

🤖 Generated with [Claude Code](https://claude.ai/code)

Co-Authored-By: Claude <noreply@anthropic.com>

## [0.2.3](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-happy-card@0.2.2...@rytass/payments-adapter-happy-card@0.2.3) (2025-08-19)

### Features

- **payments-adapter-happy-card:** update valid product types ([2168b9a](https://github.com/Rytass/Utils/commit/2168b9af8ee527e1fb2ee812869aac88832c7de9))

## [0.2.2](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-happy-card@0.2.1...@rytass/payments-adapter-happy-card@0.2.2) (2025-07-30)

**Note:** Version bump only for package @rytass/payments-adapter-happy-card

## [0.2.1](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-happy-card@0.2.0...@rytass/payments-adapter-happy-card@0.2.1) (2025-07-28)

**Note:** Version bump only for package @rytass/payments-adapter-happy-card

# [0.2.0](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-happy-card@0.1.2...@rytass/payments-adapter-happy-card@0.2.0) (2025-07-28)

**Note:** Version bump only for package @rytass/payments-adapter-happy-card

## [0.1.2](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-happy-card@0.1.1...@rytass/payments-adapter-happy-card@0.1.2) (2025-06-28)

**Note:** Version bump only for package @rytass/payments-adapter-happy-card

## [0.1.1](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-happy-card@0.1.0...@rytass/payments-adapter-happy-card@0.1.1) (2025-06-25)

**Note:** Version bump only for package @rytass/payments-adapter-happy-card

# [0.1.0](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-happy-card@0.0.10...@rytass/payments-adapter-happy-card@0.1.0) (2025-06-09)

### Features

- support productType in getCardBalance ([d6191cf](https://github.com/Rytass/Utils/commit/d6191cf127075874eb94e5d0bec38f84fcd2a523))

## [0.0.10](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-happy-card@0.0.9...@rytass/payments-adapter-happy-card@0.0.10) (2025-06-09)

### Bug Fixes

- **payments-adapter-happy-card:** undocumented time offset in check method ([ffb2a52](https://github.com/Rytass/Utils/commit/ffb2a52cdc1e6940fad520a6280637dfd67c1d01))

## [0.0.9](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-happy-card@0.0.8...@rytass/payments-adapter-happy-card@0.0.9) (2024-11-29)

**Note:** Version bump only for package @rytass/payments-adapter-happy-card

## [0.0.8](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-happy-card@0.0.7...@rytass/payments-adapter-happy-card@0.0.8) (2024-11-18)

### Features

- **payments-adapter-happy-card:** allow partial deduct ([b684da6](https://github.com/Rytass/Utils/commit/b684da62dcffb607147ad9ad392d9f76142441fd))

## [0.0.7](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-happy-card@0.0.6...@rytass/payments-adapter-happy-card@0.0.7) (2024-11-13)

### Features

- **payments-adapter-happy-card:** optimize arguments ([6891abe](https://github.com/Rytass/Utils/commit/6891abe1e974a7c8d0c0cd120ad20b1f832e4572))

## [0.0.6](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-happy-card@0.0.5...@rytass/payments-adapter-happy-card@0.0.6) (2024-11-09)

### Features

- **payments-adapter-happy-card:** move commit, refund from order level to gateway level ([21e3e88](https://github.com/Rytass/Utils/commit/21e3e881ba3069fe80aed744b5bf1d4e6f7a8a04))

## [0.0.5](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-happy-card@0.0.4...@rytass/payments-adapter-happy-card@0.0.5) (2024-11-09)

### Bug Fixes

- **payments-adapter-happy-card:** area type ([6d252f9](https://github.com/Rytass/Utils/commit/6d252f94d400189bc9946518d3c86aef187bee55))

## [0.0.4](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-happy-card@0.0.3...@rytass/payments-adapter-happy-card@0.0.4) (2024-11-09)

### Features

- **payments-adapter-happy-card:** refund method, pre-commit ([a7abb4b](https://github.com/Rytass/Utils/commit/a7abb4b91a72bf385f2a76168603c20ed9e25b5e))
- **payments-adapter-happy-card:** refund method, pre-commit ([f63151b](https://github.com/Rytass/Utils/commit/f63151b2c92d5d4973cbae2669d09080c53aa8fb))

## [0.0.3](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-happy-card@0.0.2...@rytass/payments-adapter-happy-card@0.0.3) (2024-11-07)

### Bug Fixes

- **payments-adapter-happy-card:** missing export ([77f64e0](https://github.com/Rytass/Utils/commit/77f64e0f2e548ff9e94412639b9fa5818942a00d))

## 0.0.2 (2024-10-07)

### Features

- **payments-adapter-happy-card:** new payment adapter happy card ([db76873](https://github.com/Rytass/Utils/commit/db76873e47a9ad44dbea02d19a0d1126fb2570c5))
