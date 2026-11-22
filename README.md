<div align="center">

# Better TV

**A fast, dark, ad-free home screen for LG webOS TVs, that really replaces LG's home.**

A fork of [Free My TV](https://github.com/simbasjungles/free-my-tv), focused on LG, with more features.<br>
No root. Open source. Built with Claude Code.

<img src=".github/preview.png" width="880" alt="The Better TV home screen: the clock, a photo banner, a Continue watching card and a shelf of ten apps">

</div>

> [!WARNING]
> **Better TV supports only LG webOS** (tested on an LG 50QNED80SRA, webOS 25). For Google TV, Android TV, Samsung
> or other TVs, use [Free My TV](https://github.com/simbasjungles/free-my-tv).

## What you get

- **The real home screen.** The *Home helper* opens Better TV when you press Home, when you leave an app back to LG
  Home, and when the TV turns on. Press Home twice quickly to stay on LG Home. No root.
- **Your apps, in your order.** Up to ten on the shelf, set in `config.properties` (`shelf_apps`) or on the TV.
- **Your photos** in a big banner that changes every few seconds.
- **Continue watching:** your last app, big, on its brand color.
- **Dark only,** with loading placeholders instead of empty spaces.
- **Fast.** The logos and the app list are kept between starts, so the shelf shows at once.
- **Weather and prices** in the drawer below the shelf (Open-Meteo, Binance).
- **Safe.** Nothing is uninstalled or changed on the TV. LG's home stays where it is.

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

With an AI assistant, open the folder in [Claude Code](https://claude.com/claude-code) and say *"Install Better TV on
my LG TV at 192.168.1.50. I live in Lisbon."*

**Photos for the banner:** put them in `photos.local/` and build and install again.

**Developer Mode** lasts a limited time. The Home helper presses **EXTEND** for you every day; without the helper, open
the Developer Mode app now and then and press it. If it runs out, the TV removes the apps; installing again brings them
back.

**Warning:** an update of LG's Developer Mode app can turn Developer Mode off, and then the TV removes Better TV with
its photos and settings. Before updating it, back up: `python3 webos/install.py 192.168.1.50 --backup`.

**First time?** [docs/first-install.md](docs/first-install.md) lists the choices: the TV's address changing, Developer
Mode switching off, the keys for the film cards.

**To remove it:** `python3 webos/install.py 192.168.1.50 --uninstall`, and the same with `--helper` for the helper.

## Settings

`config.properties` (made from [`config.example.properties`](config.example.properties) by the first build) holds your
city, the shelf's apps and order (`shelf_apps`), the currency, the temperature unit and the rest. Most of them can also
be changed on the TV in *Home Settings*. Change it, then build and install again.

## Privacy

No accounts, no analytics, no tracking. The app talks to Open-Meteo (with the coordinates you set), Binance only when
`show_crypto=true`, and TMDB only if you add a key. Your photos and settings stay on your computer and your TV.

## Credits

- Based on [Free My TV](https://github.com/simbasjungles/free-my-tv) by [@simbasjungles](https://github.com/simbasjungles) and its contributors (MIT).
- The LG version builds on what [@danielthejoker18](https://github.com/danielthejoker18) found in [FreeMyTvWebOS](https://github.com/danielthejoker18/FreeMyTvWebOS) (MIT).
- The Home helper's approach (reading the remote and watching the app in front, without root) follows [Clean Your TV](https://github.com/Razdva122/clean-your-tv-lg-webos) (MIT).
- Built with [Claude Code](https://claude.com/claude-code).
- Weather data by [Open-Meteo.com](https://open-meteo.com/) (CC BY 4.0). Prices from the [Binance](https://www.binance.com/) public API. This product uses the TMDB API but is not endorsed or certified by [TMDB](https://www.themoviedb.org/).
- Icons: [Material Symbols](https://fonts.google.com/icons) (Apache 2.0). Font: [Inter](https://rsms.me/inter/) (SIL OFL 1.1). Coin logos: [cryptocurrency-icons](https://github.com/spothq/cryptocurrency-icons) (CC0).

## License

[MIT](LICENSE).
