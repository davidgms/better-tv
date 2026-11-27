<div align="center">

# Better TV design system

**How Better TV looks: every screen, every color, every shape.**<br>
For anyone who wants to use it, change it or port it to another TV.

[Anatomy](#anatomy) · [Make it yours](#make-it-yours) · [Colors](#colors) · [Shapes](#shapes-and-focus) · [Type](#type) · [Every screen](#every-screen) · [Light mode](#light-mode-lavanda) · [Rules](#rules-in-short)

</div>

Better TV works like a web start page on your TV: a header, panels you choose, and a dock with your apps. It is plain
HTML, CSS and JavaScript (`web/`), so you can change it like any web page.

All pictures come from the real app, at 1920 × 1080. The photos are free samples from [Unsplash](https://unsplash.com),
and film images and data come from [TMDB](https://www.themoviedb.org).

## Anatomy

<img src="design/anatomy.jpg" alt="The home screen with five numbered zones: header, left panel, right panel, shelf and drawer">

## Make it yours

<img src="design/blocks.png" alt="Three layouts: photos and games, films and Letterboxd, one wide panel">

Panels to choose from: **Photos**, **Films**, **Letterboxd**, **Rotten Tomatoes**, **Next games**. One or two of them,
split from 30/70 to 70/30.

<table>
<tr>
<td width="33%"><img src="screens/dark/home.jpg" alt="Photos and next games"></td>
<td width="33%"><img src="screens/dark/home-films.jpg" alt="Films and Letterboxd"></td>
<td width="33%"><img src="screens/dark/home-rotten.jpg" alt="Rotten Tomatoes and next games"></td>
</tr>
<tr>
<td align="center">Photos + Next games</td>
<td align="center">Films + Letterboxd</td>
<td align="center">Rotten Tomatoes + Next games</td>
</tr>
</table>

## Colors

Two palettes, one switch: the sun or moon button in the header, or *Home Settings → General → Mode*.

<img src="design/palette-dark.png" alt="Graphite palette: page, card, raised, dialog, focused row, text, muted, hint, ember, ember light, ember on, plum, meter, warning, up, down">

<img src="design/palette-light.png" alt="Lavanda palette: page, card and dialog, raised, focused row, text, muted, hint, ember, ember text, chosen, plum, switch off">

<details>
<summary>Copy the hex codes</summary>

| Role | Graphite (dark) | Lavanda (light) |
|---|---|---|
| Page (top → bottom) | `#0E0D10` → `#1C1428` | `#E2D3F5` → `#CBB2EC` |
| Card | `#17161A` | `#FFFFFF` |
| Raised | `#201E24` | `#ECE4F8` |
| Dialog | `#28262D` | `#FFFFFF` |
| Focused row | `#34303D` | `#ECE2F8` |
| Text / muted / hint | `#EDEBF0` / `#A9A5B0` / `#97939F` | `#1C1426` / `#3A2F4A` / `#443954` |
| Focus ring (ember) | `#E86A2C` | `#D9581C` |
| "Today", chosen option | `#F08A4B` | `#B54A14` |
| Switch on, chosen tab edge | `#C8561E` | `#D9581C` |
| Chosen tab fill | `#3A1E10` | `#FADFD0` |
| Button focus (plum) | `#4A2F7A`, ring `#A07CEB` | `#4A2F7A`, ring `#9C7AE6` |
| Meter | `#8A62D8` | `#8A62D8` |
| Warning / up / down | `#E8B04A` / `#30D158` / `#FF453A` | `#9A6200` / `#1F8A3B` / `#C8261D` |

</details>

## Shapes and focus

<img src="design/shapes.png" alt="App tile, header button, row, card, sheet, switch, tab, key hint and meter, each with its corners and focus style">

## Type

<img src="design/type.png" alt="Sora type scale from the 104 px screensaver clock down to 22 px hints">

## Every screen

### Home

<table>
<tr>
<td width="50%"><img src="screens/dark/home.jpg" alt="Home with the first app focused"></td>
<td width="50%"><img src="screens/dark/home-top.jpg" alt="Home with the settings button focused"></td>
</tr>
<tr><td align="center">Focus on the shelf</td><td align="center">Focus on a header button (plum)</td></tr>
<tr>
<td><img src="screens/dark/home-banner.jpg" alt="Home with the photo banner focused"></td>
<td><img src="screens/dark/home-games.jpg" alt="Home with the games card focused"></td>
</tr>
<tr><td align="center">Focus on the photos: OK opens them</td><td align="center">Focus on the games card</td></tr>
<tr>
<td><img src="screens/dark/drawer.jpg" alt="The drawer: inputs, shortcuts, weather, prices, system"></td>
<td><img src="screens/dark/all-apps.jpg" alt="All Apps sheet"></td>
</tr>
<tr><td align="center">Drawer (press ↓)</td><td align="center">All Apps</td></tr>
</table>

### Films

<table>
<tr>
<td width="50%"><img src="screens/dark/films-focus.jpg" alt="Films card with focus and key hints"></td>
<td width="50%"><img src="screens/dark/film-sheet.jpg" alt="A film's details: scores, plot, where to watch"></td>
</tr>
<tr><td align="center">Films card: ← → another film</td><td align="center">A film: scores, plot, open the app that has it</td></tr>
</table>

### Next games

<table>
<tr>
<td width="50%"><img src="screens/dark/games-page.jpg" alt="Next games page with sports on the left"></td>
<td width="50%"><img src="screens/dark/games-row.jpg" alt="Next games page with a sport chosen"></td>
</tr>
<tr><td align="center">All games</td><td align="center">One sport</td></tr>
<tr>
<td><img src="screens/dark/settings-games.jpg" alt="Next games settings"></td>
<td><img src="screens/dark/championships.jpg" alt="Choose championships, by sport"></td>
</tr>
<tr><td align="center">Next games settings</td><td align="center">Choose championships</td></tr>
</table>

### Home Settings

<table>
<tr>
<td width="50%"><img src="screens/dark/settings-general.jpg" alt="Settings, General"></td>
<td width="50%"><img src="screens/dark/settings-display.jpg" alt="Settings, Display"></td>
</tr>
<tr><td align="center">General</td><td align="center">Display: dim, screensaver</td></tr>
<tr>
<td><img src="screens/dark/settings-sections.jpg" alt="Settings, Sections"></td>
<td><img src="screens/dark/layout.jpg" alt="Layout: panels, proportion and a live drawing"></td>
</tr>
<tr><td align="center">Sections</td><td align="center">Layout, with a live drawing</td></tr>
<tr>
<td><img src="screens/dark/shelf-edit.jpg" alt="Apps: the shelf's apps and the hidden ones"></td>
<td><img src="screens/dark/language.jpg" alt="Language list"></td>
</tr>
<tr><td align="center">Apps: what the shelf shows, in what order</td><td align="center">26 languages</td></tr>
<tr>
<td><img src="screens/dark/settings-tv.jpg" alt="Settings, TV"></td>
<td><img src="screens/dark/toast.jpg" alt="A toast under the header"></td>
</tr>
<tr><td align="center">TV</td><td align="center">A toast (short message)</td></tr>
</table>

### Photos and screensaver

<table>
<tr>
<td width="50%"><img src="screens/dark/photos.jpg" alt="Photo gallery, full screen with thumbnails"></td>
<td width="50%"><img src="screens/dark/saver-photo.jpg" alt="Screensaver with your photo and the clock"></td>
</tr>
<tr><td align="center">Your photos, full screen</td><td align="center">Screensaver: your photos</td></tr>
<tr>
<td><img src="screens/dark/saver-film.jpg" alt="Screensaver with a film's backdrop, title, score and plot"></td>
<td><img src="screens/dark/saver-clock.jpg" alt="Clock screensaver with the weather"></td>
</tr>
<tr><td align="center">Screensaver without photos: films</td><td align="center">Clock screensaver</td></tr>
</table>

## Light mode: Lavanda

Same screens, same layout. Only the colors change. The screensaver stays dark.

<table>
<tr>
<td width="33%"><img src="screens/light/home.jpg" alt="Light home"></td>
<td width="33%"><img src="screens/light/home-films.jpg" alt="Light home with films"></td>
<td width="33%"><img src="screens/light/home-rotten.jpg" alt="Light home with Rotten Tomatoes"></td>
</tr>
<tr>
<td><img src="screens/light/home-top.jpg" alt="Light home, header button focused"></td>
<td><img src="screens/light/drawer.jpg" alt="Light drawer"></td>
<td><img src="screens/light/all-apps.jpg" alt="Light All Apps"></td>
</tr>
<tr>
<td><img src="screens/light/films-focus.jpg" alt="Light films card focused"></td>
<td><img src="screens/light/film-sheet.jpg" alt="Light film details"></td>
<td><img src="screens/light/photos.jpg" alt="Light photo gallery"></td>
</tr>
<tr>
<td><img src="screens/light/games-page.jpg" alt="Light next games page"></td>
<td><img src="screens/light/games-row.jpg" alt="Light next games, one sport"></td>
<td><img src="screens/light/championships.jpg" alt="Light choose championships"></td>
</tr>
<tr>
<td><img src="screens/light/settings-general.jpg" alt="Light settings, General"></td>
<td><img src="screens/light/settings-sections.jpg" alt="Light settings, Sections"></td>
<td><img src="screens/light/layout.jpg" alt="Light layout"></td>
</tr>
<tr>
<td><img src="screens/light/shelf-edit.jpg" alt="Light apps editor"></td>
<td><img src="screens/light/language.jpg" alt="Light language list"></td>
<td><img src="screens/light/toast.jpg" alt="Light toast"></td>
</tr>
</table>

## Rules in short

1. **The page is calm, the focus is loud.** Grays carry the screen; only the focus and what is "on" get color.
2. **Ember** (orange) = focus and chosen. **Plum** (purple) = a system button with focus, and meters.
3. **No decoration.** No glows, no glass, no colored shadows. A card is a flat surface with a faint edge.
4. **Focus is a ring or a fill**, never only a shadow: cheap TVs turn shadows off.
5. **Never color alone.** A switch also moves its knob; a chosen tab also has an edge.
6. **Big enough for a sofa.** Nothing under 22 px. No pure white or pure black: they glow on TV panels.

The reasons, the contrast ratios and the history are in [design.md](design.md).

## Change the look

- Colors and shapes: `web/home.css`. The dark look is the `MARK: - Graphite` block.
- The light look is made from the dark one: run `python3 tools/lavanda.py` after a change. Don't edit its block by hand.
- The layout and the screens: `web/home.js` and `web/index.html`.
- The TVs run Chrome 38 (webOS 3): ES5 only, no CSS variables, no `gap` in flexbox. `tools/check.sh` checks this.
- See it on your computer without a TV: `python3 webos/build.py --preview`, then open `out/webos/index.html` in Chrome started with `--allow-file-access-from-files`.
