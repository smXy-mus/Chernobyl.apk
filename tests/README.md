# Asset manager tests

Open `tests/asset-manager-offline.html` through a local HTTP server (not by double-clicking the file, because browser storage APIs require a secure context or localhost).

```sh
python3 -m http.server 8080
```

Open `http://127.0.0.1:8080/tests/asset-manager-offline.html`.

The test:
1. Serves one known byte payload through a stubbed fetch and verifies its SHA-256.
2. Returns a deliberately corrupted payload and checks rejection after exactly three attempts.
3. Confirms the first request is stored in IndexedDB or Cache API.
4. Releases its RAM copy, enables simulated offline mode, and reloads from persistent cache.
5. Requests an uncached asset while offline and verifies that the network-call counter does not increase.

A browser with neither IndexedDB nor Cache API reports a SKIP for the persistent-cache assertion; the runtime then warns that persistence cannot be guaranteed.

## Adding remote runtime files

Add only finalized runtime files to `assets/manifest/runtime-assets.json`. Every remote record must contain:

- `id`, `url`, `type` (`texture`, `model`, or `audio`), `format`
- exact `size` in bytes
- actual 64-character `checksum` (SHA-256)
- `required` boolean, optional `zone` string

The manifest builder rejects missing hashes or sizes. Keep the 37 Part 2 source ZIPs in `asset-sources.json`; they are not game runtime files.


## Automated browser matrix

GitHub Actions installs the pinned Playwright 1.52.0 test dependency and runs `tests/run-asset-tests.mjs` in headless Chromium. It checks Cache API-only fallback, IndexedDB-only fallback, no persistent storage, quota/write failure, interrupted connections, timeout retries, exhausted network errors, oversized payload rejection, manifest-version invalidation, checksum corruption, offline-first startup with zero requests, zone preloading, explicit cache clearing, and zero-network offline cache hit/miss behavior. To run locally after `npm install --no-save playwright@1.52.0` and `npx playwright install chromium`, start `python3 -m http.server 8765` and run `node tests/run-asset-tests.mjs`. CI also runs `node --experimental-default-type=module tests/quest-manager-smoke.mjs`, `tests/engine-module-smoke.mjs` and `tests/engine-systems-smoke.mjs`.


## Engine smoke tests

- `engine-module-smoke.mjs` imports the full modular engine graph after the pinned Three.js runtime is downloaded and checks the Low/Medium/High framebuffer pixel ceilings.
- `engine-systems-smoke.mjs` exercises procedural world creation, instancing, AABB collision, player movement/jump/crouch, ceiling collision, state restoration, localStorage save/load/delete and zone load/release.

These are Node-side smoke tests. They do not measure actual GPU frame time, WebView RAM, visual quality, touch latency or Android device compatibility.
