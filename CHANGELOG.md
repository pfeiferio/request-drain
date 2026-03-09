# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.2.0] - 2026-03-09

### Added

- `ShutdownHandle.pendingCount` — returns the number of requests/tasks that have been opened but not yet closed.

### Changed

- `ShutdownHandle.waitUntilIdle()` now returns `Promise<boolean>` instead of `Promise<void>`. Returns `true` if all requests completed before the timeout, `false` if the timeout expired.

## [1.1.1] - 2026-03-07

### Fixed

- Export `Task` type from the public index (was missing since 1.1.0)

## [1.1.0] - 2026-03-07

### Added

- `ShutdownHandle.startTask()` — track arbitrary async tasks (background jobs, queue processing, cleanup routines)
  within the same shutdown coordination. Returns a `Task` object with a `done()` method to signal completion.

## [1.0.0] - 2026-03-06

### Added

- Initial release
- `ShutdownRegistry` to coordinate multiple middleware shutdown handles
- `ShutdownHandle` with `request()`, `isShutdown`, `isIdle`, `waitUntilIdle()`, and `onAbort()`
- Automatic request release on `close` event
- Safe deduplication when a request passes through multiple middleware layers
