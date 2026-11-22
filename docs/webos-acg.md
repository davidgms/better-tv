# webOS ACG (Access Control Group) and newer webOS TVs

LG's notice (2026): ACG is active since webOS TV 26 Re:New and becomes mandatory with webOS TV 27 (March 2027). Apps
declare in `appinfo.json` which groups of Luna calls they use: `"requiredACG": [...]`, an empty array when they use
none. Source: https://webostv.developer.lge.com/develop/guides/acg-guide (read 2026-11-21).

## What LG says, per TV version

| webOS TV | ACG |
|---|---|
| 25 or older | Not supported (the field does nothing). |
| 26 Re:New | Optional. Without the field the app works as before. **With** the field, calls outside the listed groups are denied: `{"errorCode": -1, "returnValue": false, "errorText": "Denied method call ..."}`. |
| 27 or newer | Required. The webOS CLI (`ares-package`) refuses to pack without it, and Seller Lounge refuses the app. LG does not say what an installed Developer Mode app without it does at run time. |

Groups for an in-app JS service also go in the app's `appinfo.json`; a service has no declaration of its own.

## Why nothing changes yet

- `webos/build.py` packs the `.ipk` itself, not with `ares-package`, and Better TV is not on Seller Lounge: the March
  2027 blocks don't reach it.
- The test TV runs webOS 25, where the field does nothing, so a list can't be checked there.
- On webOS 26, adding the field can only take calls away. Five of our calls are not in LG's table (below); with the
  field they might be denied.

**When to add it:** when a TV on webOS 26 or newer can test it, or if a webOS 27 TV stops installing or running the
app. Then add the list below to `webos/appinfo.json`, install, and check each row on that TV.

## Our Luna calls and their groups

| Call | Where | Group (LG's table) | If denied |
|---|---|---|---|
| `com.webos.applicationManager/launch` | `web/tv.js`, helper | `application.launcher` | Apps don't open: needed. |
| `com.webos.applicationManager/getAppLoadStatus` | `web/tv.js` (known apps) | `application.query` | Fewer apps found. |
| `com.webos.service.tv.systemproperty/getSystemInfo` | `web/tv.js` (About) | `systemconfig.query` | About this TV shows less. |
| `com.palm.connectionmanager/getStatus` | `web/tv.js` (network, About) | `network.query` | No network state. |
| `com.webos.applicationManager/listLaunchPoints` | `web/tv.js` | not listed | Already denied to Developer Mode apps; the remote control API lists the apps. |
| `com.webos.service.tvpower/power/*ScreenSaverRequest` | `web/tv.js` | not listed | LG's screensaver runs instead of ours. |
| `com.webos.service.eim/getAllInputStatus` | `web/tv.js` (inputs) | not listed | Every HDMI shows as connected, no custom names. |
| `com.webos.service.systemservice/osInfo/query` | `web/tv.js` (About) | not listed | The webOS line falls back to `sdkVersion`. |
| `com.webos.notification/createToast` | helper (`luna-send-pub`) | not listed | No toast. |

`webos/install.py` runs its calls over SSH as the Developer Mode user (`appInstallService/dev/*`,
`activitymanager/create`, `launch`, `getSystemInfo`), not from the app, so they are outside the app's ACG. LG's guide
covers web apps; it says nothing about native apps like the Home helper.

The list, when it is time:

```json
"requiredACG": ["application.launcher", "application.query", "systemconfig.query", "network.query"]
```

Every call in `web/tv.js` already treats a refusal like an unanswered call and falls back, so a denied call costs a
feature, not the home screen.

## Other checks against LG's pages (2026-11-21)

- **Web engine:** webOS 26 is Chromium 132, 25 is 120, and webOS 3 is Chromium 38. The ES5 floor (`tools/check.sh`)
  still covers every TV.
- **Node for services:** webOS 26 has Node 20.12, 25 has 16.20, and 3.x has 0.12. `webos/service/service.js` and the
  helper use nothing removed in Node 20 (`Buffer.from` with a fallback for 0.12).
- **appinfo.json:** the icons match LG's sizes (`icon.png` 80x80, `largeIcon.png` 130x130). `requiredPermissions` is
  no longer on LG's appinfo page; it stays for older TVs.
- **webOS 3.x:** LG notes that the `getStatus` subscription doesn't work well there, so on webOS 3 the network chip
  may not update when the network changes. Nothing to fix until someone on webOS 3 reports it.
