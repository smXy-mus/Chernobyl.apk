# Asset manager tests

Open `tests/asset-manager-offline.html` through a local HTTP server (not by double-clicking the file, because browser storage APIs require a secure context or localhost).

The test:
1. Serves one known byte payload through a stubbed fetch and verifies its SHA-256.
2. Confirms the first request is stored in IndexedDB or Cache API.
3. Releases its RAM copy, enables simulated offline mode, and reloads from persistent cache.
4. Requests an uncached asset while offline and verifies that the network-call counter does not increase.

A browser with neither IndexedDB nor Cache API reports a SKIP for the persistent-cache assertion; the runtime then warns that offline persistence cannot be guaranteed.
