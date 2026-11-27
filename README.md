<div align="center">

# Better TV

**A fast, clean home screen for LG TVs that really replaces LG's home.**<br>
Your apps, your photos, films and games, laid out the way you want. No root. Free and open source.

[![License: MIT](https://img.shields.io/badge/license-MIT-E86A2C)](LICENSE)
[![LG webOS 3+](https://img.shields.io/badge/LG-webOS%203%2B-4A2F7A)](#install)
[![No root](https://img.shields.io/badge/root-not%20needed-30D158)](#install)
[![Checks](https://github.com/davidgms/better-tv/actions/workflows/check.yml/badge.svg)](https://github.com/davidgms/better-tv/actions/workflows/check.yml)

<picture>
  <source media="(prefers-color-scheme: light)" srcset=".github/hero-light.jpg">
  <img src=".github/hero-dark.jpg" width="880" alt="The Better TV home screen: the clock, a films card, a Letterboxd list and a shelf of apps">
</picture>

[Before and after](#before-and-after) · [What you get](#what-you-get) · [Screens](#screens) · [Install](#install) · [No LG TV?](#no-lg-tv-make-it-yours) · [Design system](docs/design-system.md)

</div>

## Before and after

<table>
<tr>
<td width="50%"><img src="docs/screens/lg-home.jpg" alt="LG's own home screen: a big promo banner, category buttons, a long row of apps and LG's own cards"></td>
<td width="50%"><img src="docs/screens/dark/home.jpg" alt="The Better TV home screen: the clock, your photo, the next games and your apps"></td>
</tr>
<tr>
<td align="center"><b>Before:</b> LG's home. Promos, LG's own services and a long row of apps.</td>
<td align="center"><b>After:</b> Better TV. Your photos, your games, your apps. Nothing else.</td>
</tr>
</table>

## Made to be shared

Better TV started as a fork of [Free My TV](https://github.com/simbasjungles/free-my-tv). It took ideas from
[FreeMyTvWebOS](https://github.com/danielthejoker18/FreeMyTvWebOS) and [Clean Your TV](https://github.com/Razdva122/clean-your-tv-lg-webos),
and then went **LG only**, so every feature could be made fast and tested on a real TV.

I made it for my own TV, and I want **everyone** to use it. Install it, change it, fork it, share it. No accounts, no
ads, no tracking.

## What you get

- 🏠 **The real home screen.** The *Home helper* opens Better TV when you press Home and when the TV turns on. Press Home twice to stay on LG's.
- 🧩 **Your layout.** Pick one or two panels: photos, films, Letterboxd, Rotten Tomatoes, next games. Split them from 30/70 to 70/30.
- 📺 **Your apps, your order.** Up to ten apps on the shelf, each on its own brand color. Hide the rest.
- 🎬 **Films.** What's new, where to watch it, scores from Rotten Tomatoes, IMDb and Letterboxd. Needs a free TMDB key.
- ⚽ **Next games.** Football, basketball, American football, tennis, motorsport, esports and more. Star your teams.
- 🖼️ **Your photos.** In a banner, full screen and in the screensaver. With the Home helper, send them from your phone with a QR code.
- 🌙 **Screensaver.** Your photos, or films with their plot and score, or a clock with the weather.
- 🌤️ **Drawer.** Press ↓: TV inputs, weather, prices, CPU and RAM.
- 🎨 **Dark and light.** Graphite (dark) and Lavanda (light), one button away. 26 languages.
- ⚡ **Fast.** Made for slow TV chips. Logos and lists are kept between starts, so the home shows at once.

## Screens

<table>
<tr>
<td width="50%"><img src="docs/screens/dark/home.jpg" alt="Home with photos and next games"></td>
<td width="50%"><img src="docs/screens/dark/film-sheet.jpg" alt="A film's details"></td>
</tr>
<tr>
<td><img src="docs/screens/dark/drawer.jpg" alt="The drawer"></td>
<td><img src="docs/screens/dark/games-page.jpg" alt="Next games page"></td>
</tr>
<tr>
<td><img src="docs/screens/dark/saver-film.jpg" alt="Film screensaver"></td>
<td><img src="docs/screens/light/settings-sections.jpg" alt="Home Settings in light mode"></td>
</tr>
</table>

<div align="center">

**[See every screen, color and shape in the design system →](docs/design-system.md)**

</div>

## Install

You need an LG TV (webOS 3 or newer), and a computer with Python 3 on the same Wi-Fi.

1. **On the TV**, open the LG Content Store and install **Developer Mode**. Sign in with a free
   [LG developer account](https://webostv.developer.lge.com), turn on **Dev Mode Status** (the TV restarts), then turn
   on **Key Server**. Write down the IP address and the passphrase it shows.
2. **On your computer:**
   ```bash
   git clone https://github.com/davidgms/better-tv && cd better-tv
   python3 webos/build.py          # creates config.properties the first time: set your city there, then run it again
   python3 webos/install.py 192.168.1.50
   ```
   The first install asks for the TV's passphrase; updates don't.
3. **Make it the home screen** (optional, recommended):
   ```bash
   python3 webos/home-helper/build.py
   python3 webos/install.py 192.168.1.50 --helper
   ```
   The TV asks once whether to allow "Better TV Home helper": choose Allow.

> [!TIP]
> With an AI assistant, open the folder in [Claude Code](https://claude.com/claude-code) and say *"Install Better TV on
> my LG TV at 192.168.1.50. I live in Lisbon."*

**Photos for the banner:** put them in `photos.local/` and build and install again.

**Developer Mode** lasts a limited time. The Home helper presses **EXTEND** for you every day; without the helper, open
the Developer Mode app now and then and press it. If it runs out, the TV removes the apps; installing again brings them
back.

> [!WARNING]
> An update of LG's Developer Mode app can turn Developer Mode off, and then the TV removes Better TV with its photos
> and settings. Before updating it, back up: `python3 webos/install.py 192.168.1.50 --backup`.

**First time?** [docs/first-install.md](docs/first-install.md) lists the choices: the TV's address changing, Developer
Mode switching off, the keys for the film cards.

**To remove it:** `python3 webos/install.py 192.168.1.50 --uninstall`, and the same with `--helper` for the helper.

## Settings

Most settings are on the TV, in *Home Settings* (the gear). `config.properties` (made from
[`config.example.properties`](config.example.properties) by the first build) holds the same and a few more: your city,
the shelf's apps (`shelf_apps`), the currency, the temperature unit, the keys. Change it, then build and install again.

## No LG TV? Make it yours

Better TV is a web page (HTML, CSS and JavaScript in `web/`). Only the TV side is LG's: `web/tv.js` and `webos/`. So
it can move to another TV.

1. **Fork** this repo.
2. Open your fork with an AI coding assistant, like [Claude Code](https://claude.com/claude-code).
3. Ask it, for example:
   > *"This is a home screen for LG webOS TVs. Port it to my Samsung Tizen TV (or Google TV, Fire TV...).
   > Keep the look in docs/design-system.md. Start with web/tv.js and the build and install scripts."*
4. Share it back: open an issue here with a link, so others with your TV can find it.

[Free My TV](https://github.com/simbasjungles/free-my-tv), where Better TV came from, still has Google TV, Android TV
and Samsung versions.

## Privacy

No accounts, no analytics, no tracking. Your photos and settings stay on your computer and your TV. The app only asks
public services for data: Open-Meteo (weather, for the place you set), ESPN, TheSportsDB, Liquipedia and Wikipedia
(games), Binance (prices, only when on), and TMDB, Letterboxd, Rotten Tomatoes and MDBList (films; TMDB and MDBList
only with your key).

## Credits

- Based on [Free My TV](https://github.com/simbasjungles/free-my-tv) by [@simbasjungles](https://github.com/simbasjungles) and its contributors (MIT).
- The LG version builds on what [@danielthejoker18](https://github.com/danielthejoker18) found in [FreeMyTvWebOS](https://github.com/danielthejoker18/FreeMyTvWebOS) (MIT).
- The Home helper's approach (reading the remote and watching the app in front, without root) follows [Clean Your TV](https://github.com/Razdva122/clean-your-tv-lg-webos) (MIT).
- Built with [Claude Code](https://claude.com/claude-code).
- Weather data by [Open-Meteo.com](https://open-meteo.com/) (CC BY 4.0). Prices from the [Binance](https://www.binance.com/) public API. This product uses the TMDB API but is not endorsed or certified by [TMDB](https://www.themoviedb.org/).
- Icons: [Material Symbols](https://fonts.google.com/icons) (Apache 2.0). Fonts: [Sora](https://github.com/sora-xor/sora-font) and [Inter](https://rsms.me/inter/) (SIL OFL 1.1). Coin logos: [cryptocurrency-icons](https://github.com/spothq/cryptocurrency-icons) (CC0).
- Sample photos in the screenshots: [Unsplash](https://unsplash.com) (Unsplash License).

## License

[MIT](LICENSE).
