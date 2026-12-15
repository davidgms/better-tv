# LG's screensaver and Better TV's

Tested on the 50QNED80SRA (webOS 25, 10.3.2-33) on 2026-11-27, without root. What LG's guides, other projects and
the TV itself say, and what Better TV does with it.

## How LG decides (seen on the TV)

- After about 3 minutes without a key, `com.webos.service.tvpower` asks every client signed up with
  `registerScreenSaverRequest {subscribe: true, clientName}` (a message with `timestamp` and `state: "Active"`).
- Each client answers `responseScreenSaverRequest {clientName, ack, timestamp}`. One `ack: false` keeps LG's away
  for 3 more minutes.
- **A client that says nothing counts as a yes.** LG waits about 5 s, then starts its screensaver
  (`com.webos.app.screensaver`, a Flutter app) even if another client said no. Seen three times: the helper said no at
  14:30:24, LG's started at 14:30:29.
- **`PalmServiceBridge.cancel()` does not sign a client out.** The name stays signed up and silent (registering it again
  gives -3 "already registered", hours later). This was the bug: the page signed up anew at each return to the front
  and cancelled the old bridge, so every return left a silent client, and the next request let LG's in over ours.
- **`registerScreenSaverRequest {subscribe: false, clientName}` signs a client out** (it answers `subscribed: false`,
  and the name can be used again). A closed luna connection does it too (a killed `luna-send-pub`, a restarted page).
- Signing up while LG is asking fails with -2 "com.webos.service.tvpower/power is busy".
- LG's screensaver does not show in the foreground app (SSAP `getForegroundAppInfo` still says the app under it).
  It shows as a `flutter-client -i com.webos.app.screensaver` process (`ps`).
- An update killed the helper with SIGKILL, but its `script`/`luna-send-pub` child lived on, still signed up.

## webOS 11.2.0 (43.22.73, December 2026)

- `PalmServiceBridge.cancel()` now signs the client out: registering the same name again works, and a
  `subscribe: false` after it answers -19 "The client is not registered". The page's sign-out after `cancel()` so
  logs "failed", which is harmless.
- The page in the background is frozen. When the TV reloads it (after a crash, or at the next open) it stays under
  the app in front, signed up while it thinks it is visible, and can't answer: LG's screensaver came in. The fix is
  the same as for Home: the helper stamps each open and the page calls `PalmSystem.activate()` for a fresh stamp.

## Possibilities, checked

| Idea | Source | True on this TV? |
|---|---|---|
| A setting or app key to turn LG's screensaver off | LG staff on LG's forum (2022, 2023, 2026): no API since webOS 6; it always runs except during full-screen video | True: nothing in LG's guides |
| `appinfo.json` `screenSaverProperties` (`preferredType`, `useGalleryMode`) | LG guide "Screen saver", appinfo reference | Only OLED TVs with webOS 5+; this TV is not OLED. Not tested |
| `navigator.wakeLock`, a looping muted video | LG forum | False (LG staff: wakeLock never resolves, a muted loop doesn't help) |
| Answer no to tvpower (`registerScreenSaverRequest` / `responseScreenSaverRequest`) | Kodi, RetroArch, Free My TV, clean-your-tv, other launchers | True, from a Developer Mode app and from the helper, **if every signed-up client answers** |
| `com.webos.surfacemanager.screenSaver/restartUserActivityTimer` (in the `public` group here) | the TV's luna permission files | Callable (`returnValue: true`), but **false** as a fix: called every 60 s, LG still asked at 3 minutes and showed its own |
| `com.webos.tas.screensaver/finish` (public) | the TV's luna permission files | No answer (the call hangs), LG's stays |
| SSAP `system.launcher/close {id: com.webos.app.screensaver}` | bscpylgtv | False: 403 (we did not launch it) |
| tvpower `getClientList`, `getPowerState` | webostv-research | Denied to Developer Mode |
| `setSystemSettings` `option.screenSaverTimer` (2 or 4 turns it off) | glasshouse (C5, root) | Root only; Developer Mode apps are denied the settings service |
| Replace LG's screensaver app (QML mount) | webosbrew Custom Screensaver | Root only, and on 10.3.2 the screensaver is Flutter (no QML file) |
| YouTube's own ambient screensaver | 9to5google | Only on Google TV, Android TV and Apple TV. On this TV the clock was LG's |

So LG's screensaver can't be turned off without root. It can be kept away, every time, by answering no from every
client in time, and Better TV's then shows instead. That is what Better TV does.

## What Better TV does

- **The page** (`web/tv.js` `holdScreenSaver`) signs up only while it is in front, and always answers: no while its
  own screensaver will show, yes with Off. When it goes to the background it signs out with `subscribe: false` (again
  after 5 s if busy), so it is never a silent client.
- **The helper** (`home-helper.js` `watchSaver`) signs its fixed name out first (one left by an earlier helper), then
  up, and answers every request: no over Better TV, and over another app with no video playing it says no and opens
  Better TV on its screensaver. Over HDMI and Live TV it says yes (no way to tell a film from a menu there). At an
  update it kills its `script` child before restarting.
- Without the helper, LG's screensaver runs over other apps, as LG made it.

## Sources

- https://webostv.developer.lge.com/develop/guides/screensaver
- https://webostv.developer.lge.com/develop/references/appinfo-json
- https://forum.webostv.developer.lge.com/t/keep-screen-on-prevent-screensaver-blackout/740
- https://forum.webostv.developer.lge.com/t/deactivate-screen-saber-on-smart-tvs/4804
- https://forum.webostv.developer.lge.com/t/request-for-guidance-to-prevent-app-from-entering-idle-screen-saver-mode-on-webos/28089
- https://github.com/rorygallagher2024/glasshouse/blob/main/docs/development/TV-RESEARCH.md
- https://www.webosbrew.org/pages/hidden-system-settings
- On the TV: `/usr/share/luna-service2/api-permissions.d/` (`com.webos.surfacemanager.api.json`,
  `com.webos.tas.screensaver.api.json`, `compat.api.json`)
