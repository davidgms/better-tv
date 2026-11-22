# First install: choices and tips

Things worth knowing the first time Better TV goes on a TV. Each one says what happens, and the ways to handle it, so
you can pick the one that suits you.

## Warning: back up before updating the Developer Mode app

**Risk:** an update of LG's Developer Mode app can turn Developer Mode off. The TV then removes Better TV and the Home
helper, with everything kept on the TV: the photos sent from a phone, the settings made on the TV (city, shelf,
favorite teams, keys typed on the TV) and the remote control API's permission. Without a recent backup, they are gone:
the photos are only on the phone they came from, and the settings must be made again by hand.

**Before you update the Developer Mode app** (LG offers it when the app opens; the helper shows a warning each time it
does), make a full backup on the computer:

```bash
python3 webos/install.py <IP> --backup
```

It copies the photos and settings to `backup.local/` (every install does the same). `config.properties` and
`photos.local/` are already on the computer. After the update, if the apps are gone, follow "Developer Mode can switch
off" below: installing again puts everything back.

## The TV's IP address changes

Most home routers give the TV a new address (IP) now and then, often after the TV or the router restarts.

**This only matters for updates.** Better TV and the Home helper keep working on the TV whatever its address is. The
computer needs the current address only to install an update.

Pick one:

- **Do nothing (easiest).** When you want to update, open the Developer Mode app on the TV and read the IP it shows.
  Then install with that address: `python3 webos/install.py <new IP>`. The installer keeps one key file per address
  (`~/.ssh/bettertv_webos_<IP>`), so a new address asks for the passphrase again (Key Server must be on). To skip
  that, copy the old key file to the new name: it is the same TV, so the same key works.
  ```bash
  cp ~/.ssh/bettertv_webos_192_168_1_50 ~/.ssh/bettertv_webos_192_168_1_77
  ```
- **Reserve an address on the router (set once).** In the router's settings (usually a page like `192.168.1.1` in a
  browser, with the login printed on the router), find *DHCP reservation* or *static lease* and tie one address to the
  TV. The address then never changes. It takes a few minutes, but every router's page is different.

With an AI assistant, telling it the new address is enough: it copies the key and installs.

## Developer Mode can switch off, and then the apps go away

Better TV runs as a Developer Mode app. When Developer Mode is off, the TV removes Better TV and the Home helper.
This happens when:

- **The session runs out.** It lasts about 40 days. The Home helper presses **EXTEND** for you once a day (the same
  call the Developer Mode app makes; its log says `dev mode: extended`). Without the helper, open the Developer Mode
  app now and then and press **EXTEND**.
- **The Developer Mode app updates itself.** An update can turn *Dev Mode Status* off without asking. Nothing on the
  TV's side can stop that. Turning off automatic app updates in the TV's settings would, but then no app updates
  by itself.

- **LG's other rules** (LG's forum, 2024): at a restart, Developer Mode turns off if the TV restarted ten times without
  network, or if the same LG developer account signed in to Developer Mode on another TV (one TV per account; use
  another free account for a second TV).

Why YouTube and the other store apps stay: they come from the LG Content Store, signed by LG, and install like any
app. Developer Mode apps live in a separate developer area that belongs to the Developer Mode session; when the session
ends, the TV empties that whole area. The only ways around it are publishing on the Content Store (LG reviews it, and
the Home helper, a native app, can't go there) or rooting the TV (no public way for 2025 firmware as of 2026-11).

Nothing is lost on the computer. To bring them back: open Developer Mode, turn *Dev Mode Status* on (the TV
restarts), turn *Key Server* on, read the IP, then install both again:

```bash
python3 webos/build.py && python3 webos/install.py <IP>
python3 webos/home-helper/build.py && python3 webos/install.py <IP> --helper
```

The TV asks again to allow "Better TV Home helper": choose **Allow**.

**The photos and settings come back too,** from the last backup. Nothing on the TV outlives Developer Mode (the TV's
own storage is read-only to its apps), so the copy lives on the computer:

- The home screen sends a copy of its settings to the helper whenever they change (the TV deletes an app's
  localStorage with the app).
- Every `webos/install.py` run first copies the phone's photos and that settings copy from the TV to `backup.local/`
  (new photos only, so it's quick). It never empties the backup when the TV has been wiped.
- `--helper` on a wiped TV puts them back before the helper starts, and the home screen takes its settings back once.

So the backup is as recent as the last install. Photos sent after it are lost in a wipe (they are still on the phone).

**Sign that it happened:** Home opens LG's home again instead of Better TV.

## The Home helper (optional, recommended)

It makes the remote's Home key open Better TV. Without it, Better TV opens like any other app.

- The TV asks once to allow it. If the prompt timed out, it comes back at the next Home press.
- **Two quick Home presses** stay on LG Home, so LG's home is always one step away.
- To remove it: `python3 webos/install.py <IP> --helper --uninstall`.

## Keys for the film cards (optional)

The film cards need free keys. Without them the cards show what is missing, and the rest of the home works.

- **TMDB** (films, posters, where to watch): a free key at https://www.themoviedb.org/settings/api. Put it in
  `config.properties` as `tmdb_key=` or type it on the TV.
- **MDBList** (Rotten Tomatoes, IMDb and Letterboxd notes): a free key at https://mdblist.com/preferences (API
  Access). Put it in `config.properties` as `mdblist_key=` or type it on the TV (Ajustes > Seções > Filmes).

Keys are private: keep them in `config.properties` (never shared or committed) or on the TV.

## Photos for the banner (optional)

Two ways:

- **From a phone** (the photo page's QR code on the TV): they live on the TV, with a copy in `backup.local/` at each
  install.
- **From the computer:** put pictures in `photos.local/`, then build and install again. They are packed into the app,
  so they come back with any install; keep it to a few, since they make the app bigger.

## Removing everything

```bash
python3 webos/install.py <IP> --uninstall
python3 webos/install.py <IP> --helper --uninstall
```

Then you can turn Developer Mode off in its app. The TV is left as it was.
