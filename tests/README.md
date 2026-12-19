# Asset manager tests

Open `tests/asset-manager-offline.html` through a local HTTP server (not by double-clicking the file, because browser storage APIs require a secure context or localhost).

```sh
python3 -m http.server 8080
```

Open `http://127.0.0.1:8080/tests/asset-manager-offline.html`.

The test:
1. Serves one known byte payload through a stubbed fetch and verifies its SHA-256.
2. Confirms the first request is stored in IndexedDB or Cache API.
3. Releases its RAM copy, enables simulated offline mode, and reloads from persistent cache.
4. Requests an uncached asset while offline and verifies that the network-call counter does not increase.

A browser with neither IndexedDB nor Cache API reports a SKIP for the persistent-cache assertion; the runtime then warns that persistence cannot be guaranteed.

## Adding remote runtime files

Add only finalized runtime files to `assets/manifest/runtime-assets.json`. Every remote record must contain:

- `id`, `url`, `type` (`texture`, `model`, or `audio`), `format`
- exact `size` in bytes
- actual 64-character `checksum` (SHA-256)
- `required` boolean, optional `zone` string

The manifest builder rejects missing hashes or sizes. Keep the 37 Part 2 source ZIPs in `asset-sources.json`; they are not game runtime files.
