# Change Log

All notable changes to this project will be documented in this file.
See [Conventional Commits](https://conventionalcommits.org) for commit guidelines.

## [0.2.1](https://github.com/Rytass/Utils/compare/%40rytass%2Finvoice-turnkey-base-nestjs-graphql-module%400.2.0...%40rytass%2Finvoice-turnkey-base-nestjs-graphql-module%400.2.1) (2026-12-24)

### Bug Fixes

- correct the peer dependency ranges of the nestjs modules ([84e80e0](https://github.com/Rytass/Utils/commit/84e80e0d1fa288e7aabba7f865d7b57e32cc17f9))

# [0.2.0](https://github.com/Rytass/Utils/compare/%40rytass%2Finvoice-turnkey-base-nestjs-graphql-module%400.1.7...%40rytass%2Finvoice-turnkey-base-nestjs-graphql-module%400.2.0) (2026-12-24)

- chore!: require Node.js 22.15 or later ([44f5da2](https://github.com/Rytass/Utils/commit/44f5da2445be28f1e7f41c2929c11946b3592b5d))

### BREAKING CHANGES

- Node.js 20 is no longer supported.

## [0.1.7](https://github.com/Rytass/Utils/compare/%40rytass%2Finvoice-turnkey-base-nestjs-graphql-module%400.1.6...%40rytass%2Finvoice-turnkey-base-nestjs-graphql-module%400.1.7) (2026-12-24)

### Bug Fixes

- **invoice-turnkey-base-nestjs-graphql-module:** require a well-formed submission id ([68baca1](https://github.com/Rytass/Utils/commit/68baca18f5ec1b2997c08d9a6504dd6574ca42b6))

## [0.1.6](https://github.com/Rytass/Utils/compare/@rytass/invoice-turnkey-base-nestjs-graphql-module@0.1.5...@rytass/invoice-turnkey-base-nestjs-graphql-module@0.1.6) (2026-12-02)

### Features

- **invoice-turnkey-base-nestjs-graphql-module:** expose submission transport ([962ebff](https://github.com/Rytass/Utils/commit/962ebffdaf9702228f6bc2261925138bc55873b0))

## [0.1.5](https://github.com/Rytass/Utils/compare/@rytass/invoice-turnkey-base-nestjs-graphql-module@0.1.4...@rytass/invoice-turnkey-base-nestjs-graphql-module@0.1.5) (2026-11-09)

### Features

- **invoice-turnkey-base-nestjs-graphql-module:** expose invoice track source fields ([c819fe4](https://github.com/Rytass/Utils/commit/c819fe4593532a5a28bf4b175eade6dd8233599f))

## [0.1.4](https://github.com/Rytass/Utils/compare/@rytass/invoice-turnkey-base-nestjs-graphql-module@0.1.3...@rytass/invoice-turnkey-base-nestjs-graphql-module@0.1.4) (2026-10-23)

**Note:** Version bump only for package @rytass/invoice-turnkey-base-nestjs-graphql-module

## [0.1.3](https://github.com/Rytass/Utils/compare/@rytass/invoice-turnkey-base-nestjs-graphql-module@0.1.2...@rytass/invoice-turnkey-base-nestjs-graphql-module@0.1.3) (2026-10-22)

### Bug Fixes

- **invoice-turnkey-base-nestjs-graphql-module:** normalize collection ids and handle a missing company ([f032a9d](https://github.com/Rytass/Utils/commit/f032a9d91452ba0a973d6bc975957600ae3555dd))
- **invoice-turnkey-base-nestjs-module:** scope latest submissions by message type and index the lookup ([b8c3cc7](https://github.com/Rytass/Utils/commit/b8c3cc769784bfe3daa9f97a659092ffb50a8cf6))

### Features

- **invoice-turnkey-base-nestjs-graphql-module:** add turnkeyInvoices, turnkeyAllowances and turnkeyInvoiceTracks queries ([14c53a7](https://github.com/Rytass/Utils/commit/14c53a717cd2e5e161f0a2d5e979c5ca96b5e9c0))
- **invoice-turnkey-base-nestjs-graphql-module:** give every object type an id: ID! ([df0ae64](https://github.com/Rytass/Utils/commit/df0ae64e90f9f0c66b4aad0ec69224b894903157))

## [0.1.2](https://github.com/Rytass/Utils/compare/@rytass/invoice-turnkey-base-nestjs-graphql-module@0.1.1...@rytass/invoice-turnkey-base-nestjs-graphql-module@0.1.2) (2026-10-22)

**Note:** Version bump only for package @rytass/invoice-turnkey-base-nestjs-graphql-module

## 0.1.1 (2026-10-21)

### Bug Fixes

- **invoice-turnkey-base-nestjs-graphql-module:** require sellerTaxId on received document reply mutations ([0047b95](https://github.com/Rytass/Utils/commit/0047b95edbb4cf4d7c9d634dd7219d333dc7f589))

### Features

- **invoice-turnkey-base-nestjs-graphql-module:** add company management, manual resolve and document filter ([cbaf072](https://github.com/Rytass/Utils/commit/cbaf072be3814bf95e64c76a4f6342259ba5a55d))
- **invoice-turnkey-base-nestjs-graphql-module:** add GraphQL resolvers for turnkey core ([259eddd](https://github.com/Rytass/Utils/commit/259eddd69b632864e6d6a6a5d141407a23933f80))
