# Better TV design: Graphite

The look of the home screen, the drawer, the sheets and the games page (the `MARK: - Graphite` block at the end of
`web/home.css`). It replaced "Dusk" on 2026-11-05. The layout did not change: only colors, surfaces, focus and
feedback, plus a few labels.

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

1. **Graphite carries the screen.** Neutral grays, not black (`#0F0F11`): no pure black, no pure white text (they
   bloom on TV panels). Surfaces get lighter as they rise (Material's dark theme): background, card, raised, dialog.
2. **Two dark accents, each with one meaning.** Ember (orange) is only where the focus is. Plum (purple) is only what
   is on, chosen or soon: a switch that is on, the chosen tab, the chosen dropdown option, today's games, the meters.
   Nothing else is colored, so the eye finds the focus at once.
3. **No decoration.** No glows, no gradients, no colored shadows, no top edges, no glass. A card is a flat surface
   with a faint 1 px edge. Shadows were dropped too: they don't show on graphite and cost old TVs a repaint.
4. **Focus is a border or a fill, never only a shadow.** Lite TVs (1 GB) turn every box-shadow off.
   - Things with a picture (app tiles, All Apps, rows, the games page): a 3 px ember ring. On a tile the ring has a
     2 px dark gap inside, so it shows on an orange logo too.
   - Plain buttons (top right, the drawer keys, a dropdown option): a deep ember fill with white text.
   - Size: 1.05 to 1.1 (Google's TV defaults are 1.025, 1.05 and 1.1). No overshoot.
5. **Every state looks different.** Focused, pressed, on, off and disabled are never told apart by color alone:
   switches also move their knob (gray when off, white when on), the chosen tab also has an edge.
6. **Pressed shows.** OK makes the focus sink back for 150 ms (`pressed()` in `home.js`, `.press` in the CSS), so the
   press is seen before an app takes a second to open. With the Magic Remote, pointing is the same as focus: there
   is no separate hover look.

## Tokens

| Token | Value | Use |
|---|---|---|
| background | `#0F0F11` | the page, the games page |
| card | `#17171A` | photos, games, drawer panels, game rows |
| raised | `#1F1F23` | chips, round buttons, keys, dropdown buttons, tabs |
| dialog | `#27272C` | sheets, menus, the toast |
| focused row | `#333339` | a focused row in a sheet |
| edge | `rgba(255,255,255,0.06)` | the 1 px edge of a surface |
| text / muted / hint | `#ECECEF` / `#A6A6AE` / `#93939C` | |
| ember | `#E86A2C` | the focus ring |
| ember deep | `#B04A18` | the focus fill (white text on it) |
| plum | `#8A62D8` | switches on, meters |
| plum deep | `#3A2858` | the chosen tab |
| plum light | `#BBA2EC` | today's games, the chosen option |
| warning / danger | `#E8B04A` / `#E5484D` | |

Contrast (WCAG 2, measured when it was made): text on background 16.2:1, muted on a
dialog 6.2:1, hint on a dialog 4.9:1, white on ember deep 5.5:1, ember ring on background 5.9:1, plum light on a card
8.1:1. The ember deep fill against a raised surface is 3:1, so a focused button also changes clearly.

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

## Sources

- Google, TV design: [Color on TV](https://developer.android.com/design/ui/tv/guides/foundations/color-on-tv),
  [Focus system](https://developer.android.com/design/ui/tv/guides/styles/focus-system)
- Google, [Material dark theme](https://m2.material.io/design/color/dark-theme)
- W3C, focus contrast: [Focus Appearance (DAISY summary)](https://kb.daisy.org/publishing/docs/wcag/focus-appearance.html)
- Amazon, [Fire TV design guidelines](https://developer.amazon.com/docs/fire-tv/design-and-user-experience-guidelines.html)
- AI design tells: [impeccable.style/slop](https://impeccable.style/slop),
  [925 Studios](https://www.925studios.co/blog/ai-slop-design-tells),
  [Superdesign](https://superdesign.dev/blog/why-ai-design-looks-generic)
