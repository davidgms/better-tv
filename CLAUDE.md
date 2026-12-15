# Better TV: notes for Claude

Better TV is a fork of [Free My TV](https://github.com/simbasjungles/free-my-tv) (MIT), focused on LG webOS TVs, with
more features. Repo: https://github.com/davidgms/better-tv. Its main objectives, in this order:

1. **Better performance.** Nothing may make the TV slower: no heavy work at start, no big files, no always-on polling
   that costs CPU, memory or network. Measure on the TV before and after (the web inspector over SSH, below).
   A feature that makes the TV underperform is not wanted, however nice it looks.
2. **Better to use, per user.** Fewer presses, Better TV as the real home screen (webos/home-helper), the user's own
   apps and order.
3. **A better looking home.** Dark by default, with a light mode (Lavanda, `tools/lavanda.py`), clean, fast to draw.
4. **Useful things to add,** when they pass point 1.

Only LG webOS is built and tested. The Android (Google TV) and Samsung (Tizen) versions of Free My TV were removed;
`web/tv.js` still has Free My TV's Samsung branches, untested here. People with other TVs use Free My TV.

The person you're helping may not be technical. Keep it short and friendly, say what you're about to do on their TV
before you do it, and let them do the taps on the TV.

## Permissions and commit messages

Both are global rules, with **one exception granted for this repository on 2026-11-04: merging is allowed here.**
The global rule reserves merges for the human; in Better TV the agent may run `gh pr merge` as well. Everything else
about the global rule stands, and the exception does not travel to any other project.

What the exception does not change: **order and readiness are still checked before a merge, never assumed.** A
branch cut from another open branch merges after its parent, and a branch that conflicts is rebased and pushed first
rather than merged with conflicts resolved in the merge commit. `tools/check.sh` passes before a merge.

In short: `git commit`, `git push`, `gh pr create` and `gh pr merge` are allowed. Commits are one short title-like
line with no body and no AI co-author trailer, same-kind changes joined with `and`, a different kind after `&&`:

```
fix: photo server crash and Photos sheet polling && feat: weather chip
```

Rationale and trade-offs go in the PR description (Portuguese-BR), never in the commit body. `gh` must target this
repo (`gh repo set-default davidgms/better-tv`): left alone it opens PRs on the upstream Free My TV.

## Layout

- `web/`: the home screen (ES5 HTML, CSS and JS; webOS 3 runs Chrome 38). `home.js` is the screen, `tv.js` the TV's
  side (Luna, the remote control API), `data.js` weather, prices and settings, `strings.js` translations.
- `webos/`: `build.py` packs `BetterTV-webos.ipk` (web/, assets/, `config.properties`, `photos.local/`), `install.py`
  installs it over SSH, `service/` a JS service for the remote control API, `apps.py` the app list for webOS 3.
- `webos/home-helper/`: a native Developer Mode app (`io.bettertv.homehelper`) that makes Better TV the home screen:
  it reads the remote's Home key from `/dev/input` (listen only, never grabs), watches the app in front through the
  remote control API on 127.0.0.1:3000 (paired once on the TV) and opens Better TV when LG Home comes up or the TV wakes, and on its screensaver when LG's would show over another app. It also asks Liquipedia for the home screen
  (`wiki.js`: the app's own User-Agent, Liquipedia's pace, team logos kept on the TV). A persist
  activity (made by `install.py --helper`) starts it about a minute after the TV starts. Its log, pid and pairing key
  are in `/media/developer/temp/btv-home-helper.*` (the app's own folder is read-only), with the photos and a copy of
  the home screen's settings. An update restarts it by
  itself (it watches its file): the Developer Mode user can't kill its process.
- `assets/`: translations (`i18n/`), symbols, the font, the coin logos.
- `tools/`: `check.sh` (run before every push), `translate.py`, `webapp.py` (what the package holds), `make_zones.py`.

## Always

- Never commit `config.properties`, `photos.local/`, `backup.local/`, any key, or `temp/`.
- The TMDB key is theirs and secret: they paste it in `config.properties` or type it on the TV. Never print it.
- Don't change the TV's picture, sound, network or account settings.
- Keep a way back: two quick Home presses stay on LG Home; `install.py --helper --uninstall` removes the helper.
- `tools/check.sh` must pass: translations, both packages, the helper's self-check, ES5 syntax and calls, and no CSS
  old TVs lack. New UI text goes through `tr()` and needs every catalogue (`tools/translate.py`).

## Installing it on an LG TV

1. **On the TV** (they do it): LG Content Store → *Developer Mode* → sign in with a free LG developer account
   (webostv.developer.lge.com) → *Dev Mode Status* on (the TV restarts) → *Key Server* on. It shows the IP and a
   passphrase. The computer must be on the same network as the TV.
2. **Settings:** `config.properties` (the first `python3 webos/build.py` creates it from `config.example.properties`).
3. **Build:** `python3 webos/build.py` must end with `Built BetterTV-webos.ipk`.
4. **Install:** the first time needs the passphrase, typed by them in their own terminal (`!` in Claude Code can't
   answer the prompt): `python3 webos/install.py <IP>`. The unlocked key stays in `~/.ssh/bettertv_webos_<IP>`, so
   later installs run from your terminal.
5. **Home helper:** `python3 webos/home-helper/build.py && python3 webos/install.py <IP> --helper`. The TV asks once
   to allow "Better TV Home helper" (at the next Home press if the prompt timed out).
6. **Tell them:** Developer Mode lasts a limited time; the helper renews it every day (the same call as *EXTEND* in
   that app). If it runs out or a Developer Mode app update turns it off, the TV removes both apps; installing again
   brings them back.

## webOS facts (tested on a 50QNED80SRA, webOS 25 / 10.3.2-33, then webOS 11.2.0 / 43.22.73 from 2026-12)

- webOS 11 (Chrome 132): a page in the background is frozen (its timers stop). The TV can drop it and load it again,
  by itself (a crash) or at the next open, and that page is not put in front: it must call `PalmSystem.activate()`.
  It can't tell the two apart (same `launchParams`, `launchReason`), so the helper stamps each open (`at`) and the
  page comes up only for a fresh stamp. A bridge's `cancel()` now signs a screensaver client out (a later
  `subscribe: false` answers -19 "not registered").
- Developer Mode apps are denied `listLaunchPoints`, `getForegroundAppInfo`, `closeByAppId` and the settings service.
  The remote control API (SSAP, ws://127.0.0.1:3000, Origin `file://`) gives them after the TV's one-time prompt.
- The TV's icon urls (`http://127.0.0.1:3000/resources/<hash>/...`) change at every restart: Better TV keeps the
  logos it lifts per app id (`btv.logos` in localStorage).
- A native app runs as its own uid in the `compositor` group, so it can read `/dev/input/event*`. Node is v16.
- `tvpower/power/registerScreenSaverRequest` is open to Developer Mode apps. LG asks every client about every 3 minutes,
  even during a film (`com.webos.media/getForegroundAppInfo` gives `playState`); a "no" keeps its screensaver away,
  any "yes" lets it in, and so does a client silent for about 5 s. On webOS 10 a bridge's `cancel()` left the name signed up and
  silent; `{subscribe: false, clientName}` signs it out (docs/screensaver.md). A `clientName` can't register twice (-3 "already registered"). `luna-send-pub` prints only to a terminal (run it under `script -qc ... /dev/null` to read it).
- `luna-send-pub activitymanager/create` with `persist: true` and a launch callback fires once per TV start.
- A native app can listen on a LAN port (tested: the computer reached a server on the TV).
- Debugging the page: `ssh -f -N -L 9998:127.0.0.1:9998 -i ~/.ssh/bettertv_webos_<IP> -p 9922 -o
  HostKeyAlgorithms=+ssh-rsa -o PubkeyAcceptedKeyTypes=+ssh-rsa prisoner@<IP>`, then the Chrome DevTools protocol on
  127.0.0.1:9998 (screenshots, timings, evaluating code).

<!-- claude-reflect: learned rules (saved from the band; edit freely) -->
## Learned rules
- Commit, push, and merge completed changes yourself so the CI/CD workflow runs; don't leave work uncommitted or unpushed.
<!-- end claude-reflect -->
