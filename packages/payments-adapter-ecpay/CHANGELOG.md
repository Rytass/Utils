# Change Log

All notable changes to this project will be documented in this file.
See [Conventional Commits](https://conventionalcommits.org) for commit guidelines.

# [0.6.0](https://github.com/Rytass/Utils/compare/%40rytass%2Fpayments-adapter-ecpay%400.5.1...%40rytass%2Fpayments-adapter-ecpay%400.6.0) (2026-12-24)

- fix(payments-adapter-ecpay)!: ignore simulated payments and pin dates to Asia/Taipei ([359f698](https://github.com/Rytass/Utils/commit/359f69849017b8fd240b6053117f7152d53d7e48))
- fix(payments-adapter-ecpay)!: reject non-positive refund amounts ([042c94f](https://github.com/Rytass/Utils/commit/042c94f9061e7b4c2c2d2c1a35a977460a0c040d))
- chore!: require Node.js 22.15 or later ([44f5da2](https://github.com/Rytass/Utils/commit/44f5da2445be28f1e7f41c2929c11946b3592b5d))

### BREAKING CHANGES

- Node.js 20 is no longer supported.
- refund() throws for 0, negative and non-finite amounts. Only an omitted amount
  refunds in full.
- SimulatePaid=1 commits an order only on the ECPay stage endpoint. Also, dates
  are read and written as Asia/Taipei on every host. Hosts already in Taipei see no change. On
  other hosts, stored dates from earlier versions are off by the host offset.

## [0.5.1](https://github.com/Rytass/Utils/compare/%40rytass%2Fpayments-adapter-ecpay%400.5.0...%40rytass%2Fpayments-adapter-ecpay%400.5.1) (2026-12-24)

### Bug Fixes

- **payments-adapter-ecpay:** escape form values and guard order state and concurrent refunds ([b2945ff](https://github.com/Rytass/Utils/commit/b2945ff19885b7febcaeec32cbe2c57725e0dd3d))
- **payments-adapter-ecpay:** parse DoAction responses and harden the callback server ([2463b4f](https://github.com/Rytass/Utils/commit/2463b4fdf32489afdab49e83c08df2aa3a7ba325))
- **payments-adapter-ecpay:** settle pending issuance polls when the ticket gateway is destroyed ([cb814a9](https://github.com/Rytass/Utils/commit/cb814a93e01dacb0a94244c6c16d7338b304253d))

# [0.5.0](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-ecpay@0.4.16...@rytass/payments-adapter-ecpay@0.5.0) (2026-08-02)

### Bug Fixes

- mark @ngrok/ngrok as an optional peer dependency in payment adapters ([36b8246](https://github.com/Rytass/Utils/commit/36b824653860081ecf152e760062f4cc1daf4c54))

## [0.4.16](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-ecpay@0.4.15...@rytass/payments-adapter-ecpay@0.4.16) (2026-06-10)

### Bug Fixes

- **payments-adapter-ecpay:** use encodeURIComponent for ticket MAC ([5865f06](https://github.com/Rytass/Utils/commit/5865f06b53e6cbe437ac5c5c6d1cb87792c678ca))

## [0.4.15](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-ecpay@0.4.14...@rytass/payments-adapter-ecpay@0.4.15) (2026-06-08)

### Features

- **payments-adapter-ecpay:** add ECTicket write-off API ([a42c6a1](https://github.com/Rytass/Utils/commit/a42c6a1f544addda6783ea8d5724ec2449cc3c85))

## [0.4.14](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-ecpay@0.4.13...@rytass/payments-adapter-ecpay@0.4.14) (2026-06-08)

### Bug Fixes

- **payments-adapter-ecpay:** compute ticket CheckMacValue over plaintext ([fc3736b](https://github.com/Rytass/Utils/commit/fc3736b724aeeee3030e7f355ed878de0f4d208a))
- **payments-adapter-ecpay:** MAC verify & type safety ([20a50d1](https://github.com/Rytass/Utils/commit/20a50d1f6ae735ce72ff42ca8c0d6e26b1eb9f3b))

## [0.4.13](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-ecpay@0.4.12...@rytass/payments-adapter-ecpay@0.4.13) (2026-05-18)

### Bug Fixes

- **payments-adapter-ecpay:** tighten ticket gateway input validation and parsing ([d540853](https://github.com/Rytass/Utils/commit/d540853df31b6d98548b8a5033077bdc756ce1d8))

### Features

- **payments-adapter-ecpay:** add ECPayTicketGateway for ECTicket APIs ([2e029f8](https://github.com/Rytass/Utils/commit/2e029f84d903427e36ed2e78e6bbb645d64eaa64))
- **payments-adapter-ecpay:** add framework-agnostic ticket callback handlers ([472c5eb](https://github.com/Rytass/Utils/commit/472c5eb307e8aea840c608ff01a3046be671e514))
- **payments-adapter-ecpay:** support disabling background poll via issuePoll: false ([fe81be5](https://github.com/Rytass/Utils/commit/fe81be5f8e169ab867100ff7a28443a49ea9d2e1))

## [0.4.12](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-ecpay@0.4.11...@rytass/payments-adapter-ecpay@0.4.12) (2026-02-24)

### Bug Fixes

- upgrade axios to ^1.13.5 and lodash to ^4.17.23 for security patches ([55793c3](https://github.com/Rytass/Utils/commit/55793c3be6da21bae8221316b0e4bfbd79463293))

## [0.4.11](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-ecpay@0.4.10...@rytass/payments-adapter-ecpay@0.4.11) (2025-12-05)

**Note:** Version bump only for package @rytass/payments-adapter-ecpay

## [0.4.10](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-ecpay@0.4.9...@rytass/payments-adapter-ecpay@0.4.10) (2025-12-04)

**Note:** Version bump only for package @rytass/payments-adapter-ecpay

## [0.4.9](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-ecpay@0.4.8...@rytass/payments-adapter-ecpay@0.4.9) (2025-10-17)

**Note:** Version bump only for package @rytass/payments-adapter-ecpay

## [0.4.8](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-ecpay@0.4.7...@rytass/payments-adapter-ecpay@0.4.8) (2025-09-22)

**Note:** Version bump only for package @rytass/payments-adapter-ecpay

## [0.4.7](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-ecpay@0.4.6...@rytass/payments-adapter-ecpay@0.4.7) (2025-09-15)

### Bug Fixes

- resolve all security vulnerabilities detected by GitHub audit ([0fcdf72](https://github.com/Rytass/Utils/commit/0fcdf72a8a4b1708c09ab0124dfc44e0ea781f2f))

## [0.4.6](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-ecpay@0.4.5...@rytass/payments-adapter-ecpay@0.4.6) (2025-09-11)

### Features

- migrate to Nx project-based configuration ([c2d9ca4](https://github.com/Rytass/Utils/commit/c2d9ca46c00ace42bcbf69300dcc43a7346cb9aa))

### Tests

- migrate to standardized test structure ([b7dc99e](https://github.com/Rytass/Utils/commit/b7dc99ef85f5951480dfdae6198cefa252c15423))

### BREAKING CHANGES

- Test directory structure changed from **test** to **tests**

🤖 Generated with [Claude Code](https://claude.ai/code)

Co-Authored-By: Claude <noreply@anthropic.com>

## [0.4.5](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-ecpay@0.4.4...@rytass/payments-adapter-ecpay@0.4.5) (2025-09-09)

### Features

- add test:coverage script to all packages ([f73bce5](https://github.com/Rytass/Utils/commit/f73bce52024d453755824fa6af784f13da50061f))
- upgrade file-type from v16.5.4 to v21.0.0 ([eb8217b](https://github.com/Rytass/Utils/commit/eb8217b76c4a0d74061f782c082fd4183961bb12))

### BREAKING CHANGES

- file-type v21 is ESM-only, requires Node.js 18+

🤖 Generated with [Claude Code](https://claude.ai/code)

Co-Authored-By: Claude <noreply@anthropic.com>

## [0.4.4](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-ecpay@0.4.3...@rytass/payments-adapter-ecpay@0.4.4) (2025-08-19)

**Note:** Version bump only for package @rytass/payments-adapter-ecpay

## [0.4.3](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-ecpay@0.4.2...@rytass/payments-adapter-ecpay@0.4.3) (2025-07-30)

**Note:** Version bump only for package @rytass/payments-adapter-ecpay

## [0.4.2](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-ecpay@0.4.1...@rytass/payments-adapter-ecpay@0.4.2) (2025-07-29)

**Note:** Version bump only for package @rytass/payments-adapter-ecpay

## [0.4.1](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-ecpay@0.4.0...@rytass/payments-adapter-ecpay@0.4.1) (2025-07-28)

### Features

- **payments-adapter-ctbc-micro-fast-pay:** support one time checkout ([04088a0](https://github.com/Rytass/Utils/commit/04088a0d119b617ee19918539ad05c31565bd427))

# [0.4.0](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-ecpay@0.3.7...@rytass/payments-adapter-ecpay@0.4.0) (2025-07-28)

### Features

- **payments-adapter-ecpay:** implement bind card interface, replace ngrok version ([10a441f](https://github.com/Rytass/Utils/commit/10a441fd538cdf7decde4cf68f580a17b57d9efb))

## [0.3.7](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-ecpay@0.3.6...@rytass/payments-adapter-ecpay@0.3.7) (2025-06-28)

**Note:** Version bump only for package @rytass/payments-adapter-ecpay

## [0.3.6](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-ecpay@0.3.5...@rytass/payments-adapter-ecpay@0.3.6) (2025-06-25)

**Note:** Version bump only for package @rytass/payments-adapter-ecpay

## [0.3.5](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-ecpay@0.3.4...@rytass/payments-adapter-ecpay@0.3.5) (2024-11-29)

### Bug Fixes

- **payments-adapter-ecpay:** add query result status code ([e47419d](https://github.com/Rytass/Utils/commit/e47419d3ec3a6b417ca4f10e7e7fc48f7f0a7af5))

## [0.3.4](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-ecpay@0.3.3...@rytass/payments-adapter-ecpay@0.3.4) (2024-11-29)

**Note:** Version bump only for package @rytass/payments-adapter-ecpay

## [0.3.3](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-ecpay@0.3.2...@rytass/payments-adapter-ecpay@0.3.3) (2024-11-26)

### Bug Fixes

- **payments-adapter-ecpay:** add query result status code ([3c85bb7](https://github.com/Rytass/Utils/commit/3c85bb7dbef99ee2a9bc1a7959af6734efdac061))

## [0.3.2](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-ecpay@0.3.1...@rytass/payments-adapter-ecpay@0.3.2) (2024-11-09)

**Note:** Version bump only for package @rytass/payments-adapter-ecpay

## [0.3.1](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-ecpay@0.3.0...@rytass/payments-adapter-ecpay@0.3.1) (2024-10-07)

### Features

- **payments-adapter-happy-card:** new payment adapter happy card ([db76873](https://github.com/Rytass/Utils/commit/db76873e47a9ad44dbea02d19a0d1126fb2570c5))

# [0.3.0](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-ecpay@0.2.9...@rytass/payments-adapter-ecpay@0.3.0) (2024-10-07)

### Features

- **invoice-adapter-bank-pro:** new adapter: bank pro ([def2815](https://github.com/Rytass/Utils/commit/def281507eaa30fef550467b3fad6632e152ce17))

## [0.2.9](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-ecpay@0.2.8...@rytass/payments-adapter-ecpay@0.2.9) (2024-10-03)

### Bug Fixes

- correct card number existed ([7ceecb7](https://github.com/Rytass/Utils/commit/7ceecb72e67f9b007b5448123c437ba643041d79))

## [0.2.8](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-ecpay@0.2.7...@rytass/payments-adapter-ecpay@0.2.8) (2024-07-23)

**Note:** Version bump only for package @rytass/payments-adapter-ecpay

## [0.2.7](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-ecpay@0.2.6...@rytass/payments-adapter-ecpay@0.2.7) (2024-06-28)

### Bug Fixes

- **payments-adapter-ecpay:** correct card number existed ([8f285e4](https://github.com/Rytass/Utils/commit/8f285e4ac3c624effc47d755db0399f3a930fe5d))

### Features

- **payments-adapter-ecpay:** bound status detection ([203aa7d](https://github.com/Rytass/Utils/commit/203aa7dbefe6c4dd3e5777d570badd5be178dead))

## [0.2.6](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-ecpay@0.2.5...@rytass/payments-adapter-ecpay@0.2.6) (2024-04-24)

### Features

- **payments-adapter-ecpay:** add bind card with transaction method ([2708896](https://github.com/Rytass/Utils/commit/2708896d70095e7aac8bc0b796471e3cf9787ea7))

## [0.2.5](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-ecpay@0.2.4...@rytass/payments-adapter-ecpay@0.2.5) (2024-04-21)

### Bug Fixes

- **payments-adapter-ecpay:** correct member id on binding card mode ([ac8718e](https://github.com/Rytass/Utils/commit/ac8718e1b1a684df7c95e371e90c7db4b6204e14))

## [0.2.4](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-ecpay@0.2.3...@rytass/payments-adapter-ecpay@0.2.4) (2024-03-25)

### Features

- **payments-adapter-ecpay:** add queryBoundCard method ([f22e253](https://github.com/Rytass/Utils/commit/f22e2538bec20729b8dcf385c80ba82c0ad7a5ea))

## [0.2.3](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-ecpay@0.2.2...@rytass/payments-adapter-ecpay@0.2.3) (2023-12-07)

### Features

- **payments-adapter-ecpay:** add binding card url support ([fa1f747](https://github.com/Rytass/Utils/commit/fa1f7478a7db58fa52cc735f2d4905d1d9a212d0))

## [0.2.2](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-ecpay@0.2.1...@rytass/payments-adapter-ecpay@0.2.2) (2023-11-25)

### Features

- **payments-adapter-ecpay:** add bind card api ([1d94305](https://github.com/Rytass/Utils/commit/1d943059ea5a92167b0c46a91a871506749d5404))
- **payments-adapter-ecpay:** checkout with bound card ([a57e6b3](https://github.com/Rytass/Utils/commit/a57e6b3f13cec4f6dfdfff45b572cdb60e8c76f2))

## [0.2.1](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-ecpay@0.2.0...@rytass/payments-adapter-ecpay@0.2.1) (2023-10-12)

### Bug Fixes

- **payments-adapter-ecpay:** typo ([84015e6](https://github.com/Rytass/Utils/commit/84015e6f41d7ba8ea9e212346ed581559ab426fe))

# [0.2.0](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-ecpay@0.1.2...@rytass/payments-adapter-ecpay@0.2.0) (2023-08-12)

### Bug Fixes

- **payments-adapter-ecpay:** typo ([36f8819](https://github.com/Rytass/Utils/commit/36f8819c1c3c267ba5b49879ec376b00a59b00d9))

### Features

- **payments:** change order cache mode to async, thus prepare method be Promise ([da86d7c](https://github.com/Rytass/Utils/commit/da86d7cf414e11945144c9f104ad59660840c3f5))

## [0.1.2](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-ecpay@0.1.1...@rytass/payments-adapter-ecpay@0.1.2) (2023-08-09)

### Features

- **payments:** payment orders cache configurable ([b0621ed](https://github.com/Rytass/Utils/commit/b0621ed4c98ea1f54360c9b51b5599381a100e33))

## [0.1.1](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-ecpay@0.1.0...@rytass/payments-adapter-ecpay@0.1.1) (2023-06-05)

**Note:** Version bump only for package @rytass/payments-adapter-ecpay

# [0.1.0](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-ecpay@0.0.20...@rytass/payments-adapter-ecpay@0.1.0) (2023-05-20)

### Features

- **secret-adapter-vault-nestjs:** add env fallback feature, upgrade axios ([2b75b59](https://github.com/Rytass/Utils/commit/2b75b59926ad024a8c549bfdecaf49835df5a6f5))

## [0.0.20](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-ecpay@0.0.19...@rytass/payments-adapter-ecpay@0.0.20) (2023-03-31)

### Features

- **payments-adapter-hwanan:** expose parseCallbackMessage method ([e1cb310](https://github.com/Rytass/Utils/commit/e1cb31052f9977ec27a036903e0100abae721a91))

## [0.0.19](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-ecpay@0.0.18...@rytass/payments-adapter-ecpay@0.0.19) (2023-03-21)

### Bug Fixes

- **payments:** test cases on server listen close issue ([4454f88](https://github.com/Rytass/Utils/commit/4454f882244d078b91d207b0a2aa73bd5d61730b))

### Features

- **payments-adapter-hwanan:** add basic payment gateway without implements ([439a77a](https://github.com/Rytass/Utils/commit/439a77a2c639ff31f71918b59c3a1f05c8f4e058))
- **payments-adapter-hwanan:** add Hwa Nan Bank payment adapter ([c3736b1](https://github.com/Rytass/Utils/commit/c3736b12655854f3313833f0b6e7a66c6f588ab2))

## [0.0.18](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-ecpay@0.0.17...@rytass/payments-adapter-ecpay@0.0.18) (2023-02-02)

### Bug Fixes

- **payments-adapter-ecpay:** move ngrok to dependencies ([99ade80](https://github.com/Rytass/Utils/commit/99ade80448b99535df1699fd9502fd49972da9cd))

### Features

- **payments-adapter-newebpay:** add newebpay adapter for CREDIT/VACC/WEBATM ([b6cf908](https://github.com/Rytass/Utils/commit/b6cf9086990b662253907fcb93601c3c7116a077))
- **payments-adapter-newebpay:** refund api ([e002212](https://github.com/Rytass/Utils/commit/e00221268a36a0de1eb33386397fcb6239638c7e))

## [0.0.17](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-ecpay@0.0.16...@rytass/payments-adapter-ecpay@0.0.17) (2023-01-27)

### Features

- **payments-adapter-ecpay:** refund with emulator ([e40449e](https://github.com/Rytass/Utils/commit/e40449e82b1acb8178f2cf2478d14ccc9a2598db))
- **payments-adapter-ecpay:** resolve queried order item and use custom fields to store unit price ([e37055b](https://github.com/Rytass/Utils/commit/e37055b00ae0ab7aff747e070382fab8188dc463))

## [0.0.16](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-ecpay@0.0.15...@rytass/payments-adapter-ecpay@0.0.16) (2022-12-15)

### Features

- **payments-adapter-ecpay:** public default server handler ([5eb9faf](https://github.com/Rytass/Utils/commit/5eb9faf8e240b873add052ae9c9197e06f9312fa))

## [0.0.15](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-ecpay@0.0.14...@rytass/payments-adapter-ecpay@0.0.15) (2022-08-01)

### Bug Fixes

- **storages:** sync deps version and add missing [@types](https://github.com/types), correct import source ([649db9c](https://github.com/Rytass/Utils/commit/649db9cf04975689b00492afbe676edb0d495c0b))

## [0.0.14](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-ecpay@0.0.13...@rytass/payments-adapter-ecpay@0.0.14) (2022-07-04)

**Note:** Version bump only for package @rytass/payments-adapter-ecpay

## [0.0.13](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-ecpay@0.0.12...@rytass/payments-adapter-ecpay@0.0.13) (2022-07-04)

**Note:** Version bump only for package @rytass/payments-adapter-ecpay

## [0.0.12](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-ecpay@0.0.11...@rytass/payments-adapter-ecpay@0.0.12) (2022-07-01)

### Features

- **payments-adapter-ecpay:** add channel on additionalInfo and asyncInformations for type infer ([e6ff2ac](https://github.com/Rytass/Utils/commit/e6ff2ac0200dfc201e03d01d3ea2e37717d31bd4))

## [0.0.11](https://github.com/Rytass/Utils/compare/@rytass/payments-adapter-ecpay@0.0.10...@rytass/payments-adapter-ecpay@0.0.11) (2022-06-30)

### Features

- **payments-adapter-ecpay:** add onInfoRetrieved listener for payment gateway ([0277dc7](https://github.com/Rytass/Utils/commit/0277dc72f1c14bc7112f8040ff3fb79708e2eaac))

## 0.0.10 (2022-06-17)

### Features

- **payment-adapter-ecpay:** add apple pay channel ([981d129](https://github.com/Rytass/Utils/commit/981d129afb6a55b40f4d24deb2c3969993415571))
- **payments-adapter-ecpay:** add async informations endpoint and async payment results update ([5d8f365](https://github.com/Rytass/Utils/commit/5d8f3652e7dc1a7f02853a4fc59f307f4e0c7925))
- **payments-adapter-ecpay:** add barcode channel ([b05cd9c](https://github.com/Rytass/Utils/commit/b05cd9c3fa1e74ecab32d11e2287a0002a9ef822))
- **payments-adapter-ecpay:** add CVS checkout channel ([485ed86](https://github.com/Rytass/Utils/commit/485ed8680253405cf0c103d65ed4e0cc6c4fca9a))
- **payments-adapter-ecpay:** add virtual account bank limit feature ([28e74e9](https://github.com/Rytass/Utils/commit/28e74e918c77691cfc9398cf59f0be7874c40cd0))

## 0.0.9 (2022-06-07)

## 0.0.8 (2022-05-22)

## 0.0.7 (2022-05-02)

## 0.0.6 (2022-04-21)

## 0.0.5 (2022-04-21)

### Bug Fixes

- **payments:** export all typings from @rytass/payments ([46ca49d](https://github.com/Rytass/Utils/commit/46ca49d43be5468d1eac7cf7ec1daf27ab5a5e5b))
- **payments:** export ECPayOrder and ECPayOrderItem ([fe6e465](https://github.com/Rytass/Utils/commit/fe6e4653b41925067d085eb8c7c9ef85d070b415))

### Features

- **payments:** callback handler for ECPayPayment virtual account order ([e14a039](https://github.com/Rytass/Utils/commit/e14a03960d6177f25db485fee2e693365bf3b524))
- **payments:** virtual account feature on ECPayPayment ([4c3762b](https://github.com/Rytass/Utils/commit/4c3762b68b033aaa217d6d8d12de2d7203ded8ce))

## 0.0.4 (2022-04-20)

### Features

- **payments:** add ECPayPayment query method implements ([64b0346](https://github.com/Rytass/Utils/commit/64b03465c814b9f996e28dfe4611d297bcbd7d99))
- **payments:** add installments, period features on ECPayPayment ([a765657](https://github.com/Rytass/Utils/commit/a76565723b46687cff65ebe49efc2eb57d3dee77))
- **payments:** add language support for ECPayPayment ([624b7da](https://github.com/Rytass/Utils/commit/624b7da2d31580eea53ed225294e27b69731e0db))
- **payments:** add memory card feature on ECPayPayment ([4ac7eb0](https://github.com/Rytass/Utils/commit/4ac7eb0797d2e1adf2e841dccba50bf8f2a4edcb))
- **payments:** add onServerListen options, optimize test case for async tasks ([893b5b6](https://github.com/Rytass/Utils/commit/893b5b6e8319aadcfedf2c16c78e09636ece173c))

## 0.0.3 (2022-04-18)

## 0.0.2 (2022-04-18)

## 0.0.1 (2022-04-18)

### Features

- **payments:** add ecpay payment credit commit flow ([9e7c684](https://github.com/Rytass/Utils/commit/9e7c684db25166c3a404f180e24e72d03b4515ac))

## [0.0.9](https://github.com/Rytass/Utils/compare/v0.0.8...v0.0.9) (2022-06-07)

**Note:** Version bump only for package @rytass/payments-adapter-ecpay

## [0.0.8](https://github.com/Rytass/Utils/compare/v0.0.7...v0.0.8) (2022-05-22)

**Note:** Version bump only for package @rytass/payments-adapter-ecpay

## [0.0.7](https://github.com/Rytass/Utils/compare/v0.0.6...v0.0.7) (2022-05-02)

**Note:** Version bump only for package @rytass/payments-adapter-ecpay

## [0.0.6](https://github.com/Rytass/Utils/compare/v0.0.5...v0.0.6) (2022-04-21)

**Note:** Version bump only for package @rytass/payments-adapter-ecpay

## [0.0.5](https://github.com/Rytass/Utils/compare/v0.0.4...v0.0.5) (2022-04-21)

### Bug Fixes

- **payments:** export all typings from @rytass/payments ([46ca49d](https://github.com/Rytass/Utils/commit/46ca49d43be5468d1eac7cf7ec1daf27ab5a5e5b))
- **payments:** export ECPayOrder and ECPayOrderItem ([fe6e465](https://github.com/Rytass/Utils/commit/fe6e4653b41925067d085eb8c7c9ef85d070b415))

### Features

- **payments:** callback handler for ECPayPayment virtual account order ([e14a039](https://github.com/Rytass/Utils/commit/e14a03960d6177f25db485fee2e693365bf3b524))
- **payments:** virtual account feature on ECPayPayment ([4c3762b](https://github.com/Rytass/Utils/commit/4c3762b68b033aaa217d6d8d12de2d7203ded8ce))

## [0.0.4](https://github.com/Rytass/Utils/compare/v0.0.3...v0.0.4) (2022-04-20)

### Features

- **payments:** add ECPayPayment query method implements ([64b0346](https://github.com/Rytass/Utils/commit/64b03465c814b9f996e28dfe4611d297bcbd7d99))
- **payments:** add installments, period features on ECPayPayment ([a765657](https://github.com/Rytass/Utils/commit/a76565723b46687cff65ebe49efc2eb57d3dee77))
- **payments:** add language support for ECPayPayment ([624b7da](https://github.com/Rytass/Utils/commit/624b7da2d31580eea53ed225294e27b69731e0db))
- **payments:** add memory card feature on ECPayPayment ([4ac7eb0](https://github.com/Rytass/Utils/commit/4ac7eb0797d2e1adf2e841dccba50bf8f2a4edcb))
- **payments:** add onServerListen options, optimize test case for async tasks ([893b5b6](https://github.com/Rytass/Utils/commit/893b5b6e8319aadcfedf2c16c78e09636ece173c))

## [0.0.3](https://github.com/Rytass/Utils/compare/v0.0.2...v0.0.3) (2022-04-18)

**Note:** Version bump only for package @rytass/payments-adapter-ecpay

## [0.0.2](https://github.com/Rytass/Utils/compare/v0.0.1...v0.0.2) (2022-04-18)

**Note:** Version bump only for package @rytass/payments-adapter-ecpay

## 0.0.1 (2022-04-18)

### Features

- **payments:** add ecpay payment credit commit flow ([9e7c684](https://github.com/Rytass/Utils/commit/9e7c684db25166c3a404f180e24e72d03b4515ac))
