# Change Log

All notable changes to this project will be documented in this file.
See [Conventional Commits](https://conventionalcommits.org) for commit guidelines.

# [0.4.0](https://github.com/Rytass/Utils/compare/%40rytass%2Fstorages-adapter-vercel-blob%400.3.0...%40rytass%2Fstorages-adapter-vercel-blob%400.4.0) (2026-12-30)

### Features

- **storages-adapter-vercel-blob:** accept expiresIn in url ([ce24a5c](https://github.com/Rytass/Utils/commit/ce24a5c92ebdc8c5f9b80baf7182702abdd325aa))

# [0.3.0](https://github.com/Rytass/Utils/compare/%40rytass%2Fstorages-adapter-vercel-blob%400.2.2...%40rytass%2Fstorages-adapter-vercel-blob%400.3.0) (2026-12-24)

- build!: upgrade the dependencies that require Node.js 22 ([8a4f568](https://github.com/Rytass/Utils/commit/8a4f5684493c4f71933a7b60afc0ac1a5880f05e))
- chore!: require Node.js 22.15 or later ([44f5da2](https://github.com/Rytass/Utils/commit/44f5da2445be28f1e7f41c2929c11946b3592b5d))

### BREAKING CHANGES

- Google Cloud Storage errors are GaxiosError instead of
  ApiError, with the same code and message. More file formats are recognized,
  so the generated extension of iWork, iso, caf, dff and cpio files changes.
- Node.js 20 is no longer supported.

## [0.2.2](https://github.com/Rytass/Utils/compare/%40rytass%2Fstorages-adapter-vercel-blob%400.2.1...%40rytass%2Fstorages-adapter-vercel-blob%400.2.2) (2026-12-24)

### Bug Fixes

- **storages-adapter-vercel-blob:** match blob urls by whole path segments and bound the url caches ([f5e87f5](https://github.com/Rytass/Utils/commit/f5e87f5700570d52ac32186e8ab69e19faf1d0c7))

## [0.2.1](https://github.com/Rytass/Utils/compare/@rytass/storages-adapter-vercel-blob@0.2.0...@rytass/storages-adapter-vercel-blob@0.2.1) (2026-10-19)

### Bug Fixes

- **storages-adapter-vercel-blob:** reject unnamed stream writes on source errors ([8cb7d13](https://github.com/Rytass/Utils/commit/8cb7d13ba80e134375736874944b27e7ef34e685))

# [0.2.0](https://github.com/Rytass/Utils/compare/@rytass/storages-adapter-vercel-blob@0.1.1...@rytass/storages-adapter-vercel-blob@0.2.0) (2026-08-02)

### Bug Fixes

- widen internal [@rytass](https://github.com/rytass) dependency ranges to survive minor bumps ([fe1dd64](https://github.com/Rytass/Utils/commit/fe1dd6425f69a5098903f51bd62eefb29f2f5bd1))

## [0.1.1](https://github.com/Rytass/Utils/compare/@rytass/storages-adapter-vercel-blob@0.0.3...@rytass/storages-adapter-vercel-blob@0.1.1) (2026-06-08)

### Features

- **storages-adapter-vercel-blob:** support private blobs ([a1ff3c5](https://github.com/Rytass/Utils/commit/a1ff3c5271709d6043d1756b05e6636ccb9d1b4f))

## [0.0.3](https://github.com/Rytass/Utils/compare/@rytass/storages-adapter-vercel-blob@0.0.2...@rytass/storages-adapter-vercel-blob@0.0.3) (2026-05-18)

**Note:** Version bump only for package @rytass/storages-adapter-vercel-blob

## 0.0.2 (2026-03-28)

### Features

- **storages-adapter-vercel-blob:** add Vercel Blob storage adapter ([fe1b426](https://github.com/Rytass/Utils/commit/fe1b4262480c18c443c23ebeb4c0186dc4fbf121))
