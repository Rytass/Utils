# Change Log

All notable changes to this project will be documented in this file.
See [Conventional Commits](https://conventionalcommits.org) for commit guidelines.

# [0.6.0](https://github.com/Rytass/Utils/compare/%40rytass%2Fwms-base-nestjs-module%400.5.1...%40rytass%2Fwms-base-nestjs-module%400.6.0) (2026-12-24)

- chore!: require Node.js 22.15 or later ([44f5da2](https://github.com/Rytass/Utils/commit/44f5da2445be28f1e7f41c2929c11946b3592b5d))

### BREAKING CHANGES

- Node.js 20 is no longer supported.

## [0.5.1](https://github.com/Rytass/Utils/compare/%40rytass%2Fwms-base-nestjs-module%400.5.0...%40rytass%2Fwms-base-nestjs-module%400.5.1) (2026-12-24)

### Bug Fixes

- **wms-base-nestjs-module:** create locations without an explicit id and order transactions stably ([7e67028](https://github.com/Rytass/Utils/commit/7e67028baa3beccb50543dc4e4f485514ce4b6e8))
- **wms-base-nestjs-module:** drop a type import @nestjs/typeorm 12 no longer exposes ([b906701](https://github.com/Rytass/Utils/commit/b906701ae5b32161131da909a1e2786cfdf0b59b))

# [0.5.0](https://github.com/Rytass/Utils/compare/@rytass/wms-base-nestjs-module@0.4.1...@rytass/wms-base-nestjs-module@0.5.0) (2026-11-23)

### Bug Fixes

- **wms-base-nestjs-module:** store stocks.createdAt as timestamptz ([969683a](https://github.com/Rytass/Utils/commit/969683a4ba2b5a34cb071235bc9326331fcb9461)), closes [Rytass/WMS-Module#228](https://github.com/Rytass/WMS-Module/issues/228)

### BREAKING CHANGES

- `stocks.createdAt` changes from `timestamp` to `timestamptz`.
  TypeORM applies the change as DROP COLUMN + ADD COLUMN, so `synchronize: true`
  (or a generated migration) replaces every existing `createdAt` with the upgrade
  time. Before upgrading, turn synchronize off and convert the column, using the
  time zone your sessions had when they wrote the existing rows:
  `ALTER TABLE <schema>.<prefix>stocks ALTER COLUMN "createdAt" TYPE timestamptz`
  `USING "createdAt" AT TIME ZONE '<session time zone of past writes>';`
  There is no universal value for that time zone. See the package README.

## [0.4.1](https://github.com/Rytass/Utils/compare/@rytass/wms-base-nestjs-module@0.4.0...@rytass/wms-base-nestjs-module@0.4.1) (2026-11-23)

### Bug Fixes

- **wms-base-nestjs-module:** make the @nestjs/graphql peer optional ([1ce3a6a](https://github.com/Rytass/Utils/commit/1ce3a6aa7b0eea04d75a57d90d5f04fd901e4097)), closes [Rytass/WMS-Module#229](https://github.com/Rytass/WMS-Module/issues/229)

# [0.4.0](https://github.com/Rytass/Utils/compare/@rytass/wms-base-nestjs-module@0.3.0...@rytass/wms-base-nestjs-module@0.4.0) (2026-08-27)

### Features

- **wms-base-nestjs-module:** give the warehouse map entity table inheritance ([0271487](https://github.com/Rytass/Utils/commit/0271487f2fd525008f0e1218d1e650c3273bd732))

# [0.3.0](https://github.com/Rytass/Utils/compare/@rytass/wms-base-nestjs-module@0.2.0...@rytass/wms-base-nestjs-module@0.3.0) (2026-08-27)

### Features

- **wms-base-nestjs-module:** export resolved entity tokens for layered modules ([0b3fe5f](https://github.com/Rytass/Utils/commit/0b3fe5f6edf651ee55207393f820f834eaf68e5b))

# [0.2.0](https://github.com/Rytass/Utils/compare/@rytass/wms-base-nestjs-module@0.1.12...@rytass/wms-base-nestjs-module@0.2.0) (2026-08-02)

### Bug Fixes

- **wms-base-nestjs-module:** declare missing NestJS and TypeORM peer dependencies ([ffb8d87](https://github.com/Rytass/Utils/commit/ffb8d8790abe965a78e9622240c0c2dc9aa8b3be))

## [0.1.12](https://github.com/Rytass/Utils/compare/@rytass/wms-base-nestjs-module@0.1.11...@rytass/wms-base-nestjs-module@0.1.12) (2026-05-18)

**Note:** Version bump only for package @rytass/wms-base-nestjs-module

## [0.1.11](https://github.com/Rytass/Utils/compare/@rytass/wms-base-nestjs-module@0.1.10...@rytass/wms-base-nestjs-module@0.1.11) (2026-03-11)

### Features

- **api:** add batch table inheritance ([9a916f1](https://github.com/Rytass/Utils/commit/9a916f1f00956f8ef706022e050b2e192b5f9689))
- **api:** add typeorm import ([42dc662](https://github.com/Rytass/Utils/commit/42dc6627146a3e07a84b193601862bf18c1f6c05))

## [0.1.10](https://github.com/Rytass/Utils/compare/@rytass/wms-base-nestjs-module@0.1.9...@rytass/wms-base-nestjs-module@0.1.10) (2026-01-15)

**Note:** Version bump only for package @rytass/wms-base-nestjs-module

## [0.1.9](https://github.com/Rytass/Utils/compare/@rytass/wms-base-nestjs-module@0.1.8...@rytass/wms-base-nestjs-module@0.1.9) (2026-01-14)

### Features

- **wms-base-nestjs-module:** set generated uuid as pk for batch, location, material, and add unique key column ([14b5a89](https://github.com/Rytass/Utils/commit/14b5a89a9e8deedfe6977068e7bf031d2bb6833d))
- **wms-base-nestjs-module:** set relation column type to uuid and add index ([976c0fd](https://github.com/Rytass/Utils/commit/976c0fde7eca23c1d5bf63545d3170ece0df963f))

## [0.1.8](https://github.com/Rytass/Utils/compare/@rytass/wms-base-nestjs-module@0.1.7...@rytass/wms-base-nestjs-module@0.1.8) (2026-01-08)

### Bug Fixes

- **wms-base-nestjs-module:** fix service export ([ba0887a](https://github.com/Rytass/Utils/commit/ba0887af7e531af42771d3aac447f4279a7711eb))

## [0.1.7](https://github.com/Rytass/Utils/compare/@rytass/wms-base-nestjs-module@0.1.6...@rytass/wms-base-nestjs-module@0.1.7) (2025-12-05)

**Note:** Version bump only for package @rytass/wms-base-nestjs-module

## [0.1.6](https://github.com/Rytass/Utils/compare/@rytass/wms-base-nestjs-module@0.1.5...@rytass/wms-base-nestjs-module@0.1.6) (2025-09-16)

**Note:** Version bump only for package @rytass/wms-base-nestjs-module

## [0.1.5](https://github.com/Rytass/Utils/compare/@rytass/wms-base-nestjs-module@0.1.4...@rytass/wms-base-nestjs-module@0.1.5) (2025-09-16)

**Note:** Version bump only for package @rytass/wms-base-nestjs-module

## [0.1.4](https://github.com/Rytass/Utils/compare/@rytass/wms-base-nestjs-module@0.1.3...@rytass/wms-base-nestjs-module@0.1.4) (2025-09-15)

### Bug Fixes

- **wms-base-nestjs-module:** resolve ESLint rule violations in test files ([dc79d50](https://github.com/Rytass/Utils/commit/dc79d50fbb0ed9c8b82a23223b6018ff0246e119))

## [0.1.3](https://github.com/Rytass/Utils/compare/@rytass/wms-base-nestjs-module@0.1.2...@rytass/wms-base-nestjs-module@0.1.3) (2025-09-11)

### Bug Fixes

- **wms-base-nestjs-module:** correct CTE syntax in StockService ([709a895](https://github.com/Rytass/Utils/commit/709a895c4617cd997066cf3df11aa32843ac358f))

### Features

- align frontend-backend interfaces for WMS map range data ([5b883a7](https://github.com/Rytass/Utils/commit/5b883a7e69c9fab16cf426bf1becfabd3d4b5ba8))
- migrate to Nx project-based configuration ([c2d9ca4](https://github.com/Rytass/Utils/commit/c2d9ca46c00ace42bcbf69300dcc43a7346cb9aa))

### Tests

- migrate to standardized test structure ([b7dc99e](https://github.com/Rytass/Utils/commit/b7dc99ef85f5951480dfdae6198cefa252c15423))

### BREAKING CHANGES

- Test directory structure changed from **test** to **tests**

🤖 Generated with [Claude Code](https://claude.ai/code)

Co-Authored-By: Claude <noreply@anthropic.com>

## [0.1.2](https://github.com/Rytass/Utils/compare/@rytass/wms-base-nestjs-module@0.1.1...@rytass/wms-base-nestjs-module@0.1.2) (2025-09-09)

### Bug Fixes

- add file-type ESM compatibility and test fixes ([42de851](https://github.com/Rytass/Utils/commit/42de8515f7a111588206d9b2ffb7c20b382bb90d))
- **wms-base-nestjs-module:** 修復 warehouse-map 功能的程式碼品質問題 ([d2929fd](https://github.com/Rytass/Utils/commit/d2929fd15622228b1e4672e2bd08e89eaf61dc2c))

### Features

- add test:coverage script to all packages ([f73bce5](https://github.com/Rytass/Utils/commit/f73bce52024d453755824fa6af784f13da50061f))
- upgrade file-type from v16.5.4 to v21.0.0 ([eb8217b](https://github.com/Rytass/Utils/commit/eb8217b76c4a0d74061f782c082fd4183961bb12))
- Warehouse Location Map ([70006cf](https://github.com/Rytass/Utils/commit/70006cf1a3378f81b8d940609fa798d11e520884))

### BREAKING CHANGES

- file-type v21 is ESM-only, requires Node.js 18+

🤖 Generated with [Claude Code](https://claude.ai/code)

Co-Authored-By: Claude <noreply@anthropic.com>

## [0.1.1](https://github.com/Rytass/Utils/compare/@rytass/wms-base-nestjs-module@0.1.0...@rytass/wms-base-nestjs-module@0.1.1) (2025-08-19)

**Note:** Version bump only for package @rytass/wms-base-nestjs-module

# [0.1.0](https://github.com/Rytass/Utils/compare/@rytass/wms-base-nestjs-module@0.0.2...@rytass/wms-base-nestjs-module@0.1.0) (2025-07-28)

**Note:** Version bump only for package @rytass/wms-base-nestjs-module

## 0.0.2 (2025-06-30)

### Features

- **wms-base-nestjs-module:** rename module, fix type errors, export directly ([65de1df](https://github.com/Rytass/Utils/commit/65de1df6be2238aaf5a997413ac082e17bc708bd))
