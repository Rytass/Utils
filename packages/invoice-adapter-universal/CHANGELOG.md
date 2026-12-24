# Change Log

All notable changes to this project will be documented in this file.
See [Conventional Commits](https://conventionalcommits.org) for commit guidelines.

# [0.3.0](https://github.com/Rytass/Utils/compare/%40rytass%2Finvoice-adapter-universal%400.2.1...%40rytass%2Finvoice-adapter-universal%400.3.0) (2026-12-24)

- fix(invoice-adapter-universal)!: compute tax from the taxed total ([5d11c3b](https://github.com/Rytass/Utils/commit/5d11c3b0389e3362d537967d06b7cd4d9dce7181))
- chore!: require Node.js 22.15 or later ([44f5da2](https://github.com/Rytass/Utils/commit/44f5da2445be28f1e7f41c2929c11946b3592b5d))

### BREAKING CHANGES

- Node.js 20 is no longer supported.
- sales and tax amounts sent for multi-line invoices can differ by the former
  rounding error.

## [0.2.1](https://github.com/Rytass/Utils/compare/%40rytass%2Finvoice-adapter-universal%400.2.0...%40rytass%2Finvoice-adapter-universal%400.2.1) (2026-12-24)

**Note:** Version bump only for package @rytass/invoice-adapter-universal

# [0.2.0](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-universal@0.1.2...@rytass/invoice-adapter-universal@0.2.0) (2026-08-02)

### Bug Fixes

- **invoice:** give the validator deep import its extension ([a632bd5](https://github.com/Rytass/Utils/commit/a632bd57ab7076b8028f6c5374869c554ff152bb))
- widen internal [@rytass](https://github.com/rytass) dependency ranges to survive minor bumps ([fe1dd64](https://github.com/Rytass/Utils/commit/fe1dd6425f69a5098903f51bd62eefb29f2f5bd1))

## [0.1.2](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-universal@0.1.1...@rytass/invoice-adapter-universal@0.1.2) (2026-05-18)

**Note:** Version bump only for package @rytass/invoice-adapter-universal

## 0.1.1 (2026-04-30)

### Features

- **invoice-adapter-universal:** add Universal invoice adapter ([1de3b6a](https://github.com/Rytass/Utils/commit/1de3b6a98621956fa046b2879a353185d34aa624))

# Changelog

## 0.1.0

- Initial Universal electronic invoice adapter implementation.
