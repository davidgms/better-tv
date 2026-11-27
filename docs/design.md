# Better TV design: Graphite

Every screen, color and shape, with pictures: [design-system.md](design-system.md). This page keeps the reasons.

The look of the home screen, the drawer, the sheets and the games page (the `MARK: - Graphite` block at the end of
`web/home.css`). It replaced "Dusk" on 2026-11-05. The layout did not change: only colors, surfaces, focus,
corners and feedback, plus a few labels and one spacing fix.

## How it was chosen

Five versions were drawn on a Design canvas ("Better TV Graphite") before any code: the home, the sheets with every
state, and the drawer. A (Brasa): orange focus, purple "on". B (Ameixa): purple focus, orange "on". C (Carvão): the
focus turns light. D: a mix the user asked for. E: D with small corners. **E with 8 px corners was picked on
2026-11-06.**

## Why Dusk was replaced

Dusk read as "made by AI". It had most of the common tells of generated interfaces:

| Dusk had | Why it reads as generated |
|---|---|
| A purple radial glow in a corner of a near-black page | "Ambient glow": the most repeated AI background |
| Purple-tinted blacks and lavender grays everywhere | The purple-on-dark default palette |
| A thin orange line on the top edge of every card, chip and tile | A decorative edge with no meaning |
| Orange glows (colored box-shadows) under focused items | Glowing accents on dark |
| 32 to 40 px corners | Extreme radius |
| Overshoot (bounce) easing on every focus move | Bounce or elastic easing |
| Orange for focus, for "on", for the chosen tab, for dates and for the weather icon | One accent for everything, so it means nothing |

It also had real problems: white text on the orange focus fills was 2.4:1 and 2.9:1 (WCAG AA asks 4.5:1), the
chosen tab in the Next games sheet looked focused while the focus was on a row, and a focused row was a muddy brown.

## The rules

1. **Graphite carries the screen.** Dark grays with a little plum in them, not black (`#0E0D10`): no pure black, no
   pure white text (they bloom on TV panels). Surfaces get lighter as they rise (Material's dark theme): background,
   card, raised, dialog. One shade, the only gradient: the page turns dark plum (`#1C1428`) toward the bottom.
2. **Two dark accents, each with a job.** Ember (orange): the focus ring, what is on or chosen (a switch, the chosen
   tab, the chosen dropdown option, the photo shown now) and today's games (other days are white). Plum (purple): a
   system button with focus (top right, the games card's button, the drawer keys) and the meters. Nothing else is
   colored, so the eye finds the focus at once.
3. **No decoration.** No glows, no colored shadows, no top edges, no glass. A card is a flat surface with a faint
   1 px edge. Shadows were dropped too: they don't show on graphite and cost old TVs a repaint.
4. **Focus is a border or a fill, never only a shadow.** Lite TVs (1 GB) turn every box-shadow off.
   - App tiles, All Apps, rows, the games page: a 3 px ember ring. On a tile the ring has a 2 px dark gap inside, so
     it shows on an orange logo too. A focused row also lightens.
   - System buttons: a plum fill with white text inside a 3 px light plum ring (`::after`).
   - Size: 1.05 to 1.1 (Google's TV defaults are 1.025, 1.05 and 1.1). No overshoot.
   - Corners: 8 px on a tile or a button, 10 on a card, 12 on a dialog, 7 on a row. Small, never square.
5. **Every state looks different.** Focused, pressed, on, off and disabled are never told apart by color alone:
   switches also move their knob (gray when off, white when on), the chosen tab also has an edge.
6. **Pressed shows.** OK makes the focus sink back for 150 ms (`pressed()` in `home.js`, `.press` in the CSS), so the
   press is seen before an app takes a second to open. A system button also turns a darker plum, a row warms. With the Magic Remote, pointing is the same as focus: there
   is no separate hover look.

## Tokens

| Token | Value | Use |
|---|---|---|
| background | `#0E0D10`, shading to `#1C1428` | the page, the games page |
| card | `#17161A` | photos, games, drawer panels and keys, game rows |
| raised | `#201E24` | chips, round buttons, dropdown buttons, tabs |
| dialog | `#28262D` | sheets, menus, the toast |
| focused row | `#34303D` | a focused row in a sheet or a dropdown |
| edge | `rgba(255,255,255,0.06)` | the 1 px edge of a surface |
| text / muted / hint | `#EDEBF0` / `#A9A5B0` / `#97939F` | |
| off | `#8C8894` | an input with no signal |
| ember | `#E86A2C` | the focus ring |
| ember on | `#C8561E` | a switch that is on, the edge of the chosen tab (on `#3A1E10`) |
| ember light | `#F08A4B` | today's games, the chosen option, the photo shown now |
| plum | `#4A2F7A`, ring `#A07CEB` | a system button with focus |
| plum pressed | `#33205A` | a system button while OK is down |
| meter | `#8A62D8` | CPU and RAM |
| warning / danger | `#E8B04A` / `#E5484D` | |

Contrast (WCAG 2, measured when it was made): text on background 16.4:1, muted on a dialog 6.2:1, hint on a dialog
5.0:1, white on plum 10.6:1, plum ring on background 6.1:1, ember ring on background 6.0:1 (5.7:1 behind the
shelf), today on a card 7.2:1, a switch that is on against a dialog 3.4:1, an input with no signal 5.2:1.

The smallest text is 22 px (about 11 sp on Google's TV scale): the league under a game went from 19 and 21 px to 22.

## Labels and hints

The rule: a hint only for what the screen doesn't already show.

- Removed "Back closes." (About, My Photos): every TV sheet closes with Back.
- Removed "OK turns a championship on or off.": the switches show it.
- Kept "← → switch tabs · OK opens" and "OK adds or removes an app. ← → change the order.": these are not visible.
- The Sports and Esports tabs got an icon each: in Portuguese "Esportes" and "eSports" differ by one letter.
- Portuguese only (a hand-made catalogue): "Recente" → "Último app", "Widget do clima" → "Mostrar o clima",
  "Widget de cotações" → "Mostrar as cotações" ("widget" is jargon), "Todos os jogos" → "Tudo" (in Portuguese "jogos"
  is both a match and a video game), "Buscar time, campeonato ou jogo" → "Buscar time ou campeonato" (it was cut off).
- The toast moved below the header: it covered the date.
- Portuguese: "Ajustes do Início" and "Configurações" → "Ajustes" (the drawer key cut it off as "Ajustes do Iní...";
  the gear button, the drawer key and the sheet open the same place, so they have one name). "Ajustes da TV" stays.

## Spacing

The line on the shelf stands in the middle between the recent app ("Último app") and the other apps: 38 px on each side (it was 20 and
56). The left arrow, when the shelf has scrolled, still fits between the line and the first app.

## Sources

- Google, TV design: [Color on TV](https://developer.android.com/design/ui/tv/guides/foundations/color-on-tv),
  [Focus system](https://developer.android.com/design/ui/tv/guides/styles/focus-system)
- Google, [Material dark theme](https://m2.material.io/design/color/dark-theme)
- W3C, focus contrast: [Focus Appearance (DAISY summary)](https://kb.daisy.org/publishing/docs/wcag/focus-appearance.html)
- Amazon, [Fire TV design guidelines](https://developer.amazon.com/docs/fire-tv/design-and-user-experience-guidelines.html)
- AI design tells: [impeccable.style/slop](https://impeccable.style/slop),
  [925 Studios](https://www.925studios.co/blog/ai-slop-design-tells),
  [Superdesign](https://superdesign.dev/blog/why-ai-design-looks-generic)

## Light mode: Lavanda

Picked on 2026-11-06 from three versions (Papel, Névoa, Lavanda) on the "Better TV Modo claro" canvas. Dark stays the
default. The header has a round button between Wi-Fi and the screensaver: a sun in dark mode ("Modo claro"), a moon in
light mode ("Modo escuro"). Home Settings has a "Modo" row too. The change is instant, with no reload, and
`index.html` paints the right color from the first frame (`btv.light`).

How it is built: `body.light` sits over the dark rules (`body.night` stays on). `tools/lavanda.py` writes the last block
of `web/home.css`: every dark rule that sets a color comes again under `.light`, with the same selectors made one class
stronger and kept in the same order, its colors swapped through one table. A few hand-written fixes come after it,
where one dark color has two light ones. `tools/check.sh` fails when the block is out of date, so a dark change is
followed by `python3 tools/lavanda.py`. The TVs have no CSS variables (Chrome 38).

| Token | Dark | Lavanda |
|---|---|---|
| page | `#0E0D10` → `#1C1428` | `#E2D3F5` → `#CBB2EC` |
| card / raised / dialog | `#17161A` / `#201E24` / `#28262D` | `#FFFFFF` / `#ECE4F8` / `#FFFFFF` |
| focused row | `#34303D` | `#ECE2F8` |
| text / muted / hint | `#EDEBF0` / `#A9A5B0` / `#97939F` | `#1C1426` / `#3A2F4A` / `#443954` |
| focus ring, stars, bells | `#E86A2C`, `#F08A4B` | `#D9581C` |
| "Hoje", the chosen option | `#F08A4B` | `#B54A14` |
| chosen tab, star filter on | `#3A1E10` | `#FADFD0` |
| switch off | `#3E3B44`, knob `#A9A5B0` | `#CDBDE3`, knob `#584C6C` |
| button focus | `#4A2F7A`, ring `#A07CEB` | `#4A2F7A`, ring `#9C7AE6` |

In the light mode, cards and dialogs get a soft plum shadow and the app tiles a small one. Lite TVs (1 GB) drop all
shadows, so there the cards keep only their edge. The screensaver and the dim layer stay dark in both modes. Team and
championship logos use their light versions (Liquipedia's `lightmode` file, ESPN's `500` instead of `500-dark`) and
fall back to the dark ones. Header buttons and the weather chip are white on the page. On the photo, the date
pill is light (white, 92%) and the dots stay light in both modes. The switches are round again in both modes (22 px; the knob 18).
