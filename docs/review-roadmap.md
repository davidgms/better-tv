# Full review roadmap (2026-11-07)

A whole-project review, feature by feature, asked by the user on 2026-11-07. Each finished task becomes a PR (CI, a
review of the diff, merge). This file is the tracker: update the status column and the log at every step.

Status: `todo`, `doing`, `done` (with the PR), `cut` (with why).

## Baseline (before any change)

| What | Value |
|---|---|
| `BetterTV-webos.ipk` | 1203 KB (`InterVariable.ttf` alone is 880 KB) |
| Biggest sources | home.js 192 KB, home.css 119 KB, upload.html 119 KB, data.js 102 KB, tv.js 33 KB |
| TV home (50QNED80SRA) | JS heap 10 MB, 321 DOM nodes |
| TV idle CPU, 20 s on the home | WebAppMgr 828 + 367 jiffies (noisy: the TV's own processes are busier) |
| Tests | none: only `tools/check.sh` (catalogues, light mode, packages, ES5 syntax and calls, helper self-check) |

## Decisions

- **ES5 stays the floor** (A5, `temp/review/platform.md`). Engines: webOS 3 = Chromium 38, 4 = 53, 5 = 68, 6 = 79,
  22 = 87, 23 = 94, 24 = 108, 25 = 120. Moving to webOS 4 drops the 2016-17 TVs for Promise, fetch and CSS variables,
  but no grid; if the floor ever moves, make it webOS 5 (Chrome 68: grid, async/await).
- **Review method** (planning agent): one reviewer per code slice returns bugs, perf, dead code, comments, weight and
  security together (`temp/review/BRIEF.md`, reports in `temp/review/<slice>.md`). Removals wait for a "still used"
  check with the user. Comments are trimmed last, one file per PR, keeping the ones that say why.

## Phase 1: audits (read-only, in parallel)

| # | Task | Who | Status |
|---|---|---|---|
| A1 | Dead code: functions, CSS rules, strings, assets nothing uses; Free My TV leftovers (picks, Samsung) | agent | todo |
| A2 | Comments: the ones that repeat the code or run long, per file | agent | todo |
| A3 | Weight: what the package carries, unused symbols/icons, the fonts | agent | todo |
| A4 | APIs: every external call, its limits, a live check script | agent + main | todo |
| A5 | Platform: webOS versions and their Chromium; is ES5 still the right floor | agent (web) | done: keep ES5 (see below) |
| A6 | Performance: work at start, timers, polling, listeners, DOM size, costly CSS | agent | todo |
| A7 | File tree: does each file sit where it belongs | main | todo |

## Phase 2: feature reviews (correctness)

| # | Feature | Files | Status |
|---|---|---|---|
| F1 | Header: clock, greeting, weather and status chips, buttons | home.js, data.js | todo |
| F2 | Banner and gallery | home.js, photos.js | todo |
| F3 | Sports card and the games page (tree, rows, search, sources popup) | home.js, data.js | todo |
| F4 | Favorites page | home.js, data.js | todo |
| F5 | Shelf, recent app, drawer, All Apps | home.js, tv.js | todo |
| F6 | Settings sheets (settings, Apps exibidos, language, city, keys, about, My Photos) | home.js | todo |
| F7 | Screensaver, clock saver, dim | home.js | todo |
| F8 | Data sources (weather, prices, ESPN, TSDB, Liquipedia, Highlightly, Wikipedia, gym-scores) | data.js | todo |
| F9 | TV side (Luna, SSAP, launch, keys) | tv.js, zones.js, service/ | todo |
| F10 | Home helper (Home key, wake, photos, wiki, reminders, upload page) | webos/home-helper/ | todo |
| F11 | Build, install, tools | webos/*.py, tools/ | todo |

## Phase 3: tests

| # | Task | Status |
|---|---|---|
| T1 | `tools/test.mjs`: front feature tests on the preview build (headless Chromium, CDP), one scenario per feature | todo |
| T2 | Data parsers tested offline on saved answers (fixtures) | todo |
| T3 | Run the tests in CI (if ubuntu-latest's Chrome works) | todo |

## Phase 4: fixes (one PR each)

| # | Task | Status |
|---|---|---|
| X1 | Bugs from phase 2 | todo |
| X2 | Dead code out | todo |
| X3 | Comments trimmed | todo |
| X4 | Weight cut | todo |
| X5 | Performance fixes | todo |

## Phase 5: on the TV

Install, measure against the baseline, screenshot each screen, restore the TV.

## Phase 6: hand-off

The designer session writes the full design-pattern document (states, buttons, components, features, feedback,
colors, UX) for a human designer.

## Log

- 2026-11-07: roadmap written; baseline taken.
- 2026-11-07: 10 reviewers started (home1, home2, home3, css, data, tv, helper, tools, apis, platform); platform done.
