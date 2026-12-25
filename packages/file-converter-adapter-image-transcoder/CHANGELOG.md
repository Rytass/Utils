# Change Log

All notable changes to this project will be documented in this file.
See [Conventional Commits](https://conventionalcommits.org) for commit guidelines.

# [0.4.0](https://github.com/Rytass/Utils/compare/%40rytass%2Ffile-converter-adapter-image-transcoder%400.3.2...%40rytass%2Ffile-converter-adapter-image-transcoder%400.4.0) (2026-12-24)

- build!: upgrade the dependencies that require Node.js 22 ([8a4f568](https://github.com/Rytass/Utils/commit/8a4f5684493c4f71933a7b60afc0ac1a5880f05e))
- chore!: require Node.js 22.15 or later ([44f5da2](https://github.com/Rytass/Utils/commit/44f5da2445be28f1e7f41c2929c11946b3592b5d))

### BREAKING CHANGES

- Google Cloud Storage errors are GaxiosError instead of
  ApiError, with the same code and message. More file formats are recognized,
  so the generated extension of iWork, iso, caf, dff and cpio files changes.
- Node.js 20 is no longer supported.

## [0.3.2](https://github.com/Rytass/Utils/compare/%40rytass%2Ffile-converter-adapter-image-transcoder%400.3.1...%40rytass%2Ffile-converter-adapter-image-transcoder%400.3.2) (2026-12-24)

### Bug Fixes

- **file-converter-adapter-image-transcoder:** forward source stream errors ([072546e](https://github.com/Rytass/Utils/commit/072546e6763a596ab8d7029764f6ea69c396793f))

## [0.3.1](https://github.com/Rytass/Utils/compare/@rytass/file-converter-adapter-image-transcoder@0.3.0...@rytass/file-converter-adapter-image-transcoder@0.3.1) (2026-10-21)

### Bug Fixes

- **file-converter-adapter-image-transcoder:** only set sharp concurrency when explicitly provided ([68ce04e](https://github.com/Rytass/Utils/commit/68ce04e0b6bea162f38566bf5e59f8105d43b302))

# [0.3.0](https://github.com/Rytass/Utils/compare/@rytass/file-converter-adapter-image-transcoder@0.2.0...@rytass/file-converter-adapter-image-transcoder@0.3.0) (2026-08-30)

Upgrades `sharp` from 0.34 to 0.35 for [GHSA-f88m-g3jw-g9cj](https://github.com/advisories/GHSA-f88m-g3jw-g9cj) — sharp below 0.35.0 bundles a libvips carrying CVE-2026-33327, CVE-2026-33328, CVE-2026-35590 and CVE-2026-35591, and decoding untrusted images is exactly what this package is for. 0.35.4 brings libvips 8.18.6.

Three consequences of that upgrade, none of them visible in this package's own API:

- **Node 20.9.0 is now the minimum**, declared as `engines.node`. sharp 0.35 dropped Node 18, and this package previously declared no engines at all — so the requirement would otherwise have surfaced as a runtime failure rather than at install time.
- **Lossy AVIF output changed.** sharp 0.35 tunes it with SSIMULACRA2-based metrics, so the same `quality` setting produces a different file. Re-check any size or fidelity budget calibrated against 0.34.
- **`limitInputChannels` now defaults to 5.** An image with more channels is rejected where it previously was not.

### Bug Fixes

- **file-converter-adapter-image-transcoder:** map jpg and tif to sharp canonical keys ([5e8041c](https://github.com/Rytass/Utils/commit/5e8041c2ef9c5bcc0cfdb2744612f9b562142a6f))

# [0.2.0](https://github.com/Rytass/Utils/compare/@rytass/file-converter-adapter-image-transcoder@0.1.16...@rytass/file-converter-adapter-image-transcoder@0.2.0) (2026-08-02)

### Bug Fixes

- widen internal [@rytass](https://github.com/rytass) dependency ranges to survive minor bumps ([fe1dd64](https://github.com/Rytass/Utils/commit/fe1dd6425f69a5098903f51bd62eefb29f2f5bd1))

## [0.1.16](https://github.com/Rytass/Utils/compare/@rytass/file-converter-adapter-image-transcoder@0.1.15...@rytass/file-converter-adapter-image-transcoder@0.1.16) (2026-05-18)

**Note:** Version bump only for package @rytass/file-converter-adapter-image-transcoder

## [0.1.15](https://github.com/Rytass/Utils/compare/@rytass/file-converter-adapter-image-transcoder@0.1.14...@rytass/file-converter-adapter-image-transcoder@0.1.15) (2026-02-24)

**Note:** Version bump only for package @rytass/file-converter-adapter-image-transcoder

## [0.1.14](https://github.com/Rytass/Utils/compare/@rytass/file-converter-adapter-image-transcoder@0.1.13...@rytass/file-converter-adapter-image-transcoder@0.1.14) (2025-12-05)

**Note:** Version bump only for package @rytass/file-converter-adapter-image-transcoder

## [0.1.13](https://github.com/Rytass/Utils/compare/@rytass/file-converter-adapter-image-transcoder@0.1.12...@rytass/file-converter-adapter-image-transcoder@0.1.13) (2025-12-04)

**Note:** Version bump only for package @rytass/file-converter-adapter-image-transcoder

## [0.1.12](https://github.com/Rytass/Utils/compare/@rytass/file-converter-adapter-image-transcoder@0.1.11...@rytass/file-converter-adapter-image-transcoder@0.1.12) (2025-09-15)

### Bug Fixes

- resolve all security vulnerabilities detected by GitHub audit ([0fcdf72](https://github.com/Rytass/Utils/commit/0fcdf72a8a4b1708c09ab0124dfc44e0ea781f2f))

## [0.1.11](https://github.com/Rytass/Utils/compare/@rytass/file-converter-adapter-image-transcoder@0.1.10...@rytass/file-converter-adapter-image-transcoder@0.1.11) (2025-09-11)

### Features

- migrate to Nx project-based configuration ([c2d9ca4](https://github.com/Rytass/Utils/commit/c2d9ca46c00ace42bcbf69300dcc43a7346cb9aa))

### Tests

- migrate to standardized test structure ([b7dc99e](https://github.com/Rytass/Utils/commit/b7dc99ef85f5951480dfdae6198cefa252c15423))

### BREAKING CHANGES

- Test directory structure changed from **test** to **tests**

🤖 Generated with [Claude Code](https://claude.ai/code)

Co-Authored-By: Claude <noreply@anthropic.com>

## [0.1.10](https://github.com/Rytass/Utils/compare/@rytass/file-converter-adapter-image-transcoder@0.1.9...@rytass/file-converter-adapter-image-transcoder@0.1.10) (2025-09-09)

### Bug Fixes

- downgrade file-type to v16.5.4 for compatibility ([ff99d49](https://github.com/Rytass/Utils/commit/ff99d491f581cbba91fb692d0846f1dd4cbe1958))

### Features

- add test:coverage script to all packages ([f73bce5](https://github.com/Rytass/Utils/commit/f73bce52024d453755824fa6af784f13da50061f))
- upgrade file-type from v16.5.4 to v21.0.0 ([eb8217b](https://github.com/Rytass/Utils/commit/eb8217b76c4a0d74061f782c082fd4183961bb12))

### BREAKING CHANGES

- file-type v21 is ESM-only, requires Node.js 18+

🤖 Generated with [Claude Code](https://claude.ai/code)

Co-Authored-By: Claude <noreply@anthropic.com>

## [0.1.9](https://github.com/Rytass/Utils/compare/@rytass/file-converter-adapter-image-transcoder@0.1.8...@rytass/file-converter-adapter-image-transcoder@0.1.9) (2025-08-19)

**Note:** Version bump only for package @rytass/file-converter-adapter-image-transcoder

## [0.1.8](https://github.com/Rytass/Utils/compare/@rytass/file-converter-adapter-image-transcoder@0.1.7...@rytass/file-converter-adapter-image-transcoder@0.1.8) (2025-06-06)

### Features

- **file-converter-adapter-image-transcoder:** add sharp concurrenct config ([75cc22f](https://github.com/Rytass/Utils/commit/75cc22f690dca25f6139cf626109f230f3eef559))

## [0.1.7](https://github.com/Rytass/Utils/compare/@rytass/file-converter-adapter-image-transcoder@0.1.6...@rytass/file-converter-adapter-image-transcoder@0.1.7) (2024-11-29)

**Note:** Version bump only for package @rytass/file-converter-adapter-image-transcoder

## [0.1.6](https://github.com/Rytass/Utils/compare/@rytass/file-converter-adapter-image-transcoder@0.1.5...@rytass/file-converter-adapter-image-transcoder@0.1.6) (2024-07-23)

**Note:** Version bump only for package @rytass/file-converter-adapter-image-transcoder

## [0.1.5](https://github.com/Rytass/Utils/compare/@rytass/file-converter-adapter-image-transcoder@0.1.4...@rytass/file-converter-adapter-image-transcoder@0.1.5) (2023-10-12)

**Note:** Version bump only for package @rytass/file-converter-adapter-image-transcoder

## [0.1.4](https://github.com/Rytass/Utils/compare/@rytass/file-converter-adapter-image-transcoder@0.1.3...@rytass/file-converter-adapter-image-transcoder@0.1.4) (2023-06-05)

**Note:** Version bump only for package @rytass/file-converter-adapter-image-transcoder

## [0.1.3](https://github.com/Rytass/Utils/compare/@rytass/file-converter-adapter-image-transcoder@0.1.1...@rytass/file-converter-adapter-image-transcoder@0.1.3) (2022-12-21)

### Features

- **deps:** upgrade sharp version ([98f7028](https://github.com/Rytass/Utils/commit/98f7028cc8783683a435118e1e7312b407cdc191))

## [0.1.2](https://github.com/Rytass/Utils/compare/@rytass/file-converter-adapter-image-transcoder@0.1.1...@rytass/file-converter-adapter-image-transcoder@0.1.2) (2022-12-21)

### Features

- **deps:** upgrade sharp version ([98f7028](https://github.com/Rytass/Utils/commit/98f7028cc8783683a435118e1e7312b407cdc191))

## [0.1.1](https://github.com/Rytass/Utils/compare/@rytass/file-converter-adapter-image-transcoder@0.1.0...@rytass/file-converter-adapter-image-transcoder@0.1.1) (2022-08-10)

**Note:** Version bump only for package @rytass/file-converter-adapter-image-transcoder

# [0.1.0](https://github.com/Rytass/Utils/compare/@rytass/file-converter-adapter-image-transcoder@0.0.11...@rytass/file-converter-adapter-image-transcoder@0.1.0) (2022-08-04)

**Note:** Version bump only for package @rytass/file-converter-adapter-image-transcoder

## 0.0.11 (2022-08-04)

**Note:** Version bump only for package @rytass/file-converter-adapter-image-transcoder

## [0.0.10](https://github.com/Rytass/Utils/compare/@rytass/storages-images-converter@0.0.9...@rytass/storages-images-converter@0.0.10) (2022-08-01)

**Note:** Version bump only for package @rytass/storages-images-converter

## 0.0.9 (2022-08-01)

### Features

- **storages:** extend basic converter typings and add @rytass/storages-images-converter ([bb18d67](https://github.com/Rytass/Utils/commit/bb18d6743135242301112b65d5d83028a90df2c9))
- **storages:** extends file type methods ([17de86f](https://github.com/Rytass/Utils/commit/17de86fc4c264f9ac11a26379674a6550088c99e))
- **storages:** rename type ([ce988af](https://github.com/Rytass/Utils/commit/ce988afa85fa3ae7de683d66ae82e18ac1e5c17c))
- **storages:** support custom converter options in convert function ([c77913b](https://github.com/Rytass/Utils/commit/c77913bf252701691e114434f7e126cd3bc05987))
