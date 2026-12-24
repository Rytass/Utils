# Change Log

All notable changes to this project will be documented in this file.
See [Conventional Commits](https://conventionalcommits.org) for commit guidelines.

# [0.2.0](https://github.com/Rytass/Utils/compare/%40rytass%2Finvoice-adapter-turnkey%400.1.3...%40rytass%2Finvoice-adapter-turnkey%400.2.0) (2026-12-24)

- chore!: require Node.js 22.15 or later ([44f5da2](https://github.com/Rytass/Utils/commit/44f5da2445be28f1e7f41c2929c11946b3592b5d))

### BREAKING CHANGES

- Node.js 20 is no longer supported.

## [0.1.3](https://github.com/Rytass/Utils/compare/%40rytass%2Finvoice-adapter-turnkey%400.1.2...%40rytass%2Finvoice-adapter-turnkey%400.1.3) (2026-12-24)

### Bug Fixes

- **invoice-adapter-turnkey:** send a new void after the previous one was rejected ([fcf6ec0](https://github.com/Rytass/Utils/commit/fcf6ec0d2b63587784a914495f14173ad56391d3))

## [0.1.2](https://github.com/Rytass/Utils/compare/@rytass/invoice-adapter-turnkey@0.1.1...@rytass/invoice-adapter-turnkey@0.1.2) (2026-10-23)

**Note:** Version bump only for package @rytass/invoice-adapter-turnkey

## 0.1.1 (2026-10-21)

### Bug Fixes

- **invoice-adapter-turnkey:** throw TurnkeyInvoiceError for failed allowances and keep server dates ([5f5c38c](https://github.com/Rytass/Utils/commit/5f5c38c4a93deb8e0332eb2f3c643d148392a3e4))
- **invoice-adapter-turnkey:** trim base url slashes without regex ([5bb4171](https://github.com/Rytass/Utils/commit/5bb41716319cd0ebc348f678dfc2a53dce8a7d20))

### Features

- **invoice-adapter-turnkey:** add invoice gateway backed by turnkey REST module ([122062d](https://github.com/Rytass/Utils/commit/122062d4b63654ee5585b54e55c88e844f1d43f7))
- **invoice-adapter-turnkey:** retry rejected or failed submissions ([d9c3221](https://github.com/Rytass/Utils/commit/d9c322166e2c8404529c6d69b1a5df2b40da6bc7))
