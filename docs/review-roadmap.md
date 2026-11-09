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
| A1 | Dead code: functions, CSS rules, strings, assets nothing uses; Free My TV leftovers (picks, Samsung) | agents | done (reports in temp/review/) |
| A2 | Comments: the ones that repeat the code or run long, per file | agents | found; trimming is X3 |
| A3 | Weight: what the package carries, unused symbols/icons, the fonts | agent | done (tools.md) |
| A4 | APIs: every external call, its limits, a live check script | agent + main | done: #52 `tools/api_check.mjs` (8 PASS) |
| A5 | Platform: webOS versions and their Chromium; is ES5 still the right floor | agent (web) | done: keep ES5 (see below) |
| A6 | Performance: work at start, timers, polling, listeners, DOM size, costly CSS | agents | done, inside each slice report |
| A7 | File tree: does each file sit where it belongs | main | todo |

## Phase 2: feature reviews (correctness)

| # | Feature | Files | Status |
|---|---|---|---|
| F1 | Header: clock, greeting, weather and status chips, buttons | home.js, data.js | reviewed (temp/review/) |
| F2 | Banner and gallery | home.js, photos.js | reviewed (temp/review/) |
| F3 | Sports card and the games page (tree, rows, search, sources popup) | home.js, data.js | reviewed (temp/review/) |
| F4 | Favorites page | home.js, data.js | reviewed (temp/review/) |
| F5 | Shelf, recent app, drawer, All Apps | home.js, tv.js | reviewed (temp/review/) |
| F6 | Settings sheets (settings, Apps exibidos, language, city, keys, about, My Photos) | home.js | reviewed (temp/review/) |
| F7 | Screensaver, clock saver, dim | home.js | reviewed (temp/review/) |
| F8 | Data sources (weather, prices, ESPN, TSDB, Liquipedia, Highlightly, Wikipedia, gym-scores) | data.js | reviewed (temp/review/) |
| F9 | TV side (Luna, SSAP, launch, keys) | tv.js, zones.js, service/ | reviewed (temp/review/) |
| F10 | Home helper (Home key, wake, photos, wiki, reminders, upload page) | webos/home-helper/ | reviewed (temp/review/) |
| F11 | Build, install, tools | webos/*.py, tools/ | reviewed (temp/review/) |

## Phase 3: tests

| # | Task | Status |
|---|---|---|
| T1 | `tests/front.mjs`: front scenarios on the preview (headless Chromium, CDP) | done: #53, 12 scenarios after #59 |
| T2 | `tests/data.mjs`: data.js in a node vm, offline | done: #53, 25 tests after #57 (one run once failed 7/25, not reproducible in 5 runs: watch) |
| T3 | Run the tests in CI (if ubuntu-latest's Chrome works) | done: #65 (Tests job) |

## Phase 4: fixes (one PR each)

| # | Task | Status |
|---|---|---|
| X1 | Bugs: helper #55, data #57, home #59 | done |
| X2 | Dead code: Samsung, #quotes, 16 symbols, 12 icons, config keys #56; day-look CSS #58 | done |
| X3 | Comments trimmed | done: #61 to #64 |
| X4 | Weight: ipk 1232 -> 1159 KB, home.css 119 -> 102 KB, no Inter for Latin (U+203A); one catalogue per language #66 (the TV parses about 12 KB, not 317 KB); left: Inter subset | partly |
| X5 | Performance: in #55, #57, #58, #59 | done; TV measure pending |

## Kept on purpose

- TMDB picks code (cards, tabs, key sheet, data.js picks): the user wants movies back as a feature (`docs/ideas.md`).
- The drawer's crypto prices card (visible): only the hidden `#quotes` strip went.

## Left to do

- X4 rest: subset Inter (ru, uk, el, vi).
- Helper: the upload token never expires (rotation needs a design).

## Phase 5: on the TV

Install, measure against the baseline, screenshot each screen, restore the TV.

Done 2026-11-09 (app at #67, helper 0.7.2, TV at 192.168.18.213):

| What | Baseline | After |
|---|---|---|
| `BetterTV-webos.ipk` | 1203 KB | 1157 KB |
| JS heap on the home | 10 MB | 9.5 MB |
| DOM nodes | 321 | 318 |
| Catalogues parsed at start | 26 (317 KB) | 1 (pt, 12 KB) |
| Idle CPU, 20 s, WebAppMgr | 828 + 367 jiffies | 156 + 124 jiffies (noisy, one sample) |
| Cold start (launch to first tiles) | - | 661 ms; first paint 276 ms, DOMContentLoaded 1066 ms |

Loading another catalogue on the TV (`I18N.load('de')`) took 34 ms. Home, Settings and the home after Back looked
normal; the helper restarted itself on the update and opened Better TV on Home.

## Phase 6: hand-off

The designer session writes the full design-pattern document (states, buttons, components, features, feedback,
colors, UX) for a human designer.

Done 2026-11-09 by the designer session: https://claude.ai/artifact/XpjANtf8eRtuQmUZKWdg24 (a Claude Doc).

## Log

- 2026-11-07: roadmap written; baseline taken.
- 2026-11-07: 10 reviewers started (home1, home2, home3, css, data, tv, helper, tools, apis, platform); platform done.
- 2026-11-07: all reports in. User: remove Samsung and #quotes; keep picks (future movies idea, #54). Merged #52-#59;
  each fix branch got an agent diff review first. TV was off for the install: measure pending.
- 2026-11-09: #66 one i18n catalogue per language, after an agent review (4 risks in the language switch, fixed). CI
  Chrome once took over 10 s to start: the front tests now wait 30 s. TV off: phase 5 still pending.
- 2026-11-09: phase 5 on the TV done (table above). Phase 6 request sent to the designer session.
- 2026-11-09: phase 6 done: the design guide is a Claude Doc (link in phase 6).
