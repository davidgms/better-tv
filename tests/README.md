# Tests

No npm dependencies. Both run from the repo root and need Node 22+ (built-in WebSocket) and python3.

- `node tests/front.mjs`: builds the preview, starts headless Chromium (env `CHROME`, else the Playwright cache,
  else `google-chrome` / `chromium` on PATH) and a stand-in Home helper with 12 generated photos, then drives
  `window.BetterTV` through one scenario per feature. Prints PASS/FAIL per scenario, exits 1 on any FAIL. About 50 s.
  If port 8090 is taken, the helper uses a free port and the built copy in `out/` is pointed at it.
- `node tests/data.mjs`: unit tests for the pure helpers in `web/data.js` (Prefs, formatting, weather codes) in a
  node `vm` with stubs; builds the preview first if `out/webos` is missing. Offline, under a second.

CI runs both in a separate `Tests` job (`.github/workflows/check.yml`), with `CHROME=google-chrome`.
