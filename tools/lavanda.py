#!/usr/bin/env python3
"""The light mode ("Lavanda", docs/design.md): its colors, made from the dark ones in web/home.css.

    python3 tools/lavanda.py          rewrite the Lavanda block at the end of web/home.css
    python3 tools/lavanda.py --check  exit 1 when the block is out of date (tools/check.sh)

The page is dark (body.night) with body.light on top for the light mode. Every rule that sets a color, a background,
a border, a shadow, a fill or a stroke comes again under .light, its colors swapped through COLORS: same selectors one
class stronger, in the same order, so the light mode follows the dark one's cascade exactly. FIXES, written by hand,
come after: where one dark color has two light ones, and what only the light mode has (shadows under its cards).
Run it after changing a dark color; there are no CSS variables on the TVs (Chrome 38).
"""
import re
import sys
from pathlib import Path

CSS = Path(__file__).resolve().parent.parent / "web" / "home.css"
START = "/* MARK: - Lavanda (light mode): made by tools/lavanda.py from the rules above. Don't edit by hand. */"
END = "/* end of Lavanda */"

# dark → light. A color not here stays (the plum of a focused button, the brand colors, white on plum).
COLORS = {
    "#0e0d10": "#E2D3F5", "#1c1428": "#CBB2EC", "#191222": "#E2D3F5",            # page, its shade, a tile's gap
    "#17161a": "#FFFFFF", "#1a191d": "#F5F0FA", "#26242b": "#E6DBF4",            # card, photo placeholders
    "#201e24": "#ECE4F8", "#28262d": "#FFFFFF", "#34303d": "#ECE2F8",            # raised, dialog, focused row
    "#edebf0": "#1C1426", "#a9a5b0": "#3A2F4A", "#97939f": "#443954",            # text, muted, hint
    "#6f6b77": "#76698C", "#8c8894": "#76698C",                                  # disabled, an input with no signal
    "#e86a2c": "#D9581C", "#f08a4b": "#D9581C", "#3a1e10": "#FADFD0",            # focus ring, stars, on (chosen)
    "#3e3b44": "#CDBDE3", "#2f2c35": "#BFA8E0", "#3a3740": "rgba(28, 20, 38, 0.13)",  # switch off, line, menu line
    "#a07ceb": "#9C7AE6", "#5a2e1a": "#F6D2BE",                                  # plum ring, a pressed row
    "#38343f": "#FFFFFF", "#46414f": "#ECE2F8",                                  # an app's menu, its focused action
    "#e8b04a": "#9A6200", "#30d158": "#1F8A3B", "#ff453a": "#C8261D",            # warning, prices up and down
    "#ff6b6f": "#C8261D",                                                        # a gauge at 85%, no connection
    "#f5f5f7": "#1C1426", "#f7f2ff": "#1C1426", "#ada4c2": "#3A2F4A",
    "rgba(255,255,255,0.06)": "rgba(60, 30, 90, 0.12)", "rgba(255,255,255,0.07)": "rgba(28, 20, 38, 0.13)",
    "rgba(255,255,255,0.08)": "rgba(60, 30, 90, 0.12)", "rgba(255,255,255,0.14)": "rgba(28, 20, 38, 0.14)",
    "rgba(255,255,255,0.05)": "rgba(28, 20, 38, 0.05)", "rgba(173,164,194,0.14)": "rgba(28, 20, 38, 0.13)",
    "rgba(255,255,255,0.95)": "#1C1426", "rgba(255,255,255,0.92)": "#1C1426", "rgba(255,255,255,0.85)": "#1C1426",
    "rgba(255,255,255,0.8)": "#1C1426", "rgba(255,255,255,0.7)": "#3A2F4A", "rgba(255,255,255,0.68)": "#3A2F4A",
    "rgba(255,255,255,0.65)": "#3A2F4A", "rgba(255,255,255,0.6)": "#3A2F4A", "rgba(255,255,255,0.42)": "#443954",
    "rgba(245,245,247,0.62)": "#3A2F4A", "rgba(245,245,247,0.6)": "#3A2F4A", "rgba(245,245,247,0.4)": "#443954",
    "rgba(237,235,240,0.4)": "rgba(28, 20, 38, 0.25)", "rgba(0,0,0,0.72)": "rgba(203, 178, 236, 0.94)",
    "rgba(48,209,88,0.2)": "rgba(31, 138, 59, 0.12)", "rgba(255,69,58,0.2)": "rgba(200, 38, 29, 0.1)",
}
PROPS = {"color", "background", "background-color", "background-image", "border", "border-color", "border-top",
         "border-bottom", "border-left", "border-right", "border-top-color", "border-bottom-color", "box-shadow",
         "fill", "stroke", "outline-color"}
BODY = {"night", "drawer-open", "has-recent", "no-key", "no-picks"}   # classes on <body>, beside .light
SKIP = re.compile(r"^(html|\.lite)\b|#saver|#dim\b|#ambient|#films \.arrow|#rtx \.(row\.)?lead")   # dark in both modes: the screensaver, dimming, the arrows on a film, the RT highlight

# By hand, after the made rules (same selectors, so they win by coming later).
FIXES = """
/* Today, the chosen option and the photo shown now: a darker ember. */
.light #sports .when b.today, .light #gamespage .row .when b.today { color: #B54A14; }
.light #gamespage .opt.on { color: #B54A14; }
.light #banner .dots span.on, .light #films .dots span.on { background: #B54A14; }
.light .toggle::after { background: #584C6C; }
.light .toggle.on::after { background: #FFFFFF; }
/* Layout's drawing: the canvas's own lavenders for the small cards. */
.light #settings .drawing .bar, .light #settings .drawing .card { background: #D9CBEE; }
.light #settings .drawing .card.first { background: #7A5A8E; color: #FFFFFF; }
/* The drawer is a page of its own: no black film over the light page when it opens. */
.light.night.drawer-open #sky .lift { opacity: 0; }
/* Sheets' own text was white; a typed field's too. */
.light .sheet, .light #citypick .row.field input, .light #keypick .row.field input { color: #1C1426; }
/* A tile on a card (a team with no logo, a gauge's track): raised, not the card's own white. */
.light #favpage .fcard .mono { background: #ECE4F8; }
.light #system .meter .track { stroke: #DCCFEE; }
/* Cards lift off the page a little (lite TVs keep only their edge). */
.light #banner, .light #sports, .light.night .glass {
  box-shadow: inset 0 0 0 1px rgba(60, 30, 90, 0.12), 0 14px 36px rgba(60, 30, 90, 0.18);
}
.light #settings .box, .light #shelfedit .box, .light #langpick .box, .light #citypick .box, .light #keypick .box,
.light #about .box, .light #photopick .box, .light #sportspick .box, .light #toast, .light #gamespage .gmenu,
.light #gamespage .menu { box-shadow: inset 0 0 0 1px rgba(60, 30, 90, 0.12), 0 30px 70px rgba(60, 30, 90, 0.30); }
.light.night .tile, .light .tile.focus, .light.night .tile.focus { box-shadow: 0 6px 18px rgba(60, 30, 90, 0.22); }
/* A focused header button's name: in a bubble, so it reads on the light page. */
.light.night .round .tip {
  left: 50%; width: auto; margin-left: 0; padding: 8px 16px; border-radius: 6px; color: #1C1426; background: #FFFFFF;
  -webkit-transform: translateX(-50%); transform: translateX(-50%);
  box-shadow: inset 0 0 0 1px rgba(60, 30, 90, 0.12), 0 8px 24px rgba(60, 30, 90, 0.16);
}
.light.night .round.last .tip { left: auto; right: -10px; -webkit-transform: none; transform: none; }
/* Controls right on the page are white like the cards; raised ones inside a white card stay lavender. */
.light.night .round, .light #status .chip, .light #gamespage .pick:not(.focus), .light #gamespage .search:not(.focus),
.light #gamespage .favbtn:not(.on):not(.focus), .light #favpage .search:not(.focus) { background: #FFFFFF; box-shadow: inset 0 0 0 1px rgba(60, 30, 90, 0.12); }
/* An input with no signal: white at 38% over the page, a fainter edge. */
.light.night .key.off:not(.focus) { background: #EDE4F9; box-shadow: inset 0 0 0 1px rgba(60, 30, 90, 0.05); }
/* The games page: the skeleton's blocks. */
.light #gamespage .ghost::before, .light #gamespage .ghost::after { background: #ECE4F8; }
/* The favorites' skeleton cards. */
.light #favpage .fcard.ghost::before, .light #favpage .fcard.ghost::after { background: #ECE4F8; }
.light #favpage .fcard.ghost::after { box-shadow: -25px 32px 0 -3px #ECE4F8; }
/* The Wi-Fi button's dot is ringed with the button's white. */
.light.night .round:not(.focus) .dot { box-shadow: 0 0 0 2.5px #FFFFFF; }
/* The Rotten Tomatoes highlight: white text on its film, in both modes. */
.light #rtx .row.lead .title { color: #FFFFFF; }
.light #rtx .row.lead .line { color: rgba(255, 255, 255, 0.85); }
.light #rtx .row.lead .stars { color: #F08A4B; }
/* The banner's chip sits on a photo: dark in both modes. */
.light #banner .chip, .light #films .chip { background: rgba(14, 13, 16, 0.8); color: #EDEBF0; }
.light #banner .chip .kc, .light #films .chip .kc { border-color: #8C8894; }
/* The gallery: lavender page and scrims, white pills and menu. */
.light #gallery { background: #E2D3F5; }
.light #gallery .scrim.top { background: -webkit-linear-gradient(top, rgba(226, 211, 245, 0.75) 0%, rgba(226, 211, 245, 0.54) 35%, rgba(226, 211, 245, 0.24) 70%, rgba(226, 211, 245, 0.07) 90%, rgba(226, 211, 245, 0) 100%); background: linear-gradient(180deg, rgba(226, 211, 245, 0.75) 0%, rgba(226, 211, 245, 0.54) 35%, rgba(226, 211, 245, 0.24) 70%, rgba(226, 211, 245, 0.07) 90%, rgba(226, 211, 245, 0) 100%); }
.light #gallery .scrim.bottom {
  background: -webkit-linear-gradient(bottom, rgba(226, 211, 245, 0.94) 0%, rgba(226, 211, 245, 0.82) 30%, rgba(226, 211, 245, 0.54) 58%, rgba(226, 211, 245, 0.2) 84%, rgba(226, 211, 245, 0.06) 94%, rgba(226, 211, 245, 0) 100%); background: linear-gradient(0deg, rgba(226, 211, 245, 0.94) 0%, rgba(226, 211, 245, 0.82) 30%, rgba(226, 211, 245, 0.54) 58%, rgba(226, 211, 245, 0.2) 84%, rgba(226, 211, 245, 0.06) 94%, rgba(226, 211, 245, 0) 100%);
}
.light #gallery .pill { background: rgba(255, 255, 255, 0.86); color: #1C1426; }
.light #gallery .tag { background: rgba(255, 255, 255, 0.75); }
.light #gallery .play { border-left-color: #D9581C; }
.light #gallery .count .dot, .light #gallery .menu .n { color: #3A2F4A; }
.light #gallery .th, .light #gallery .cell { background-color: #ECE4F8; }
.light #gallery .th.on::after, .light #gallery .cell.focus::after { border-color: #D9581C; }
.light #gallery .menu { background: #FFFFFF; box-shadow: inset 1px 0 0 rgba(60, 30, 90, 0.12); }
.light #gallery .menu .title { color: #1C1426; }
.light #gallery .cell .now { background: rgba(255, 255, 255, 0.9); color: #B54A14; }
/* On the photo: a light date pill and light dots, whatever the mode. */
.light #banner .info { background: rgba(255, 255, 255, 0.92); color: #1C1426; box-shadow: 0 4px 14px rgba(0, 0, 0, 0.25); }
.light #banner .dots span, .light #films .dots span { background: rgba(255, 255, 255, 0.6); box-shadow: 0 0 6px rgba(0, 0, 0, 0.6); }
/* The films' text sits on the film's own backdrop, under a dark scrim: white in both modes. */
.light #films .text, .light #films .notes .v { color: #FFFFFF; }
.light #films .meta { color: rgba(255, 255, 255, 0.85); }
.light #films .notes .src { color: rgba(255, 255, 255, 0.78); }
/* Apps exibidos: an app's menu floats with the plum shadow (its white edge would not show). */
.light #shelfedit .etile.off:not(.focus) { opacity: 0.6; }   /* white names on faded tiles: 45% is too faint on white */
.light #shelfedit .emenu { box-shadow: 0 10px 30px rgba(60, 30, 90, 0.25), inset 0 0 0 1px rgba(28, 20, 38, 0.13); }
""".strip()


def color_key(c):
    return re.sub(r"\s+", "", c.lower())


def swap(value):
    def one(m):
        return COLORS.get(color_key(m.group(0)), m.group(0))
    value = re.sub(r"rgba?\([^)]*\)|#[0-9a-fA-F]{3,6}\b", one, value)
    # Shadows of black on a light page: a faint plum.
    return re.sub(r"rgba\(0, ?0, ?0, ?([0-9.]+)\)", lambda m: "rgba(60, 30, 90, %s)" % round(min(0.2, float(m.group(1)) / 3), 3), value)


def lighten(selector):
    s = selector.strip()
    m = re.match(r"\.([a-z-]+)", s)
    if m and m.group(1) in BODY:
        return ".light" + s
    if s == "body":
        return "body.light"
    return ".light " + s


def rules(css):
    """(selectors, declarations) of each top-level rule, comments and at-rules out."""
    css = re.sub(r"/\*.*?\*/", "", css, flags=re.S)
    i, out = 0, []
    while True:
        open_ = css.find("{", i)
        if open_ < 0:
            return out
        head = css[i:open_].strip()
        depth, j = 1, open_ + 1
        while depth:
            depth += {"{": 1, "}": -1}.get(css[j], 0)
            j += 1
        if not head.startswith("@"):
            out.append((head, css[open_ + 1:j - 1]))
        i = j


def block(css):
    lines = [START]
    for head, body in rules(css):
        sels = [s for s in head.split(",") if s.strip() and not SKIP.search(s.strip())]
        if not sels:
            continue
        decls = []
        for d in body.split(";"):
            if ":" not in d:
                continue
            prop, value = d.split(":", 1)
            if prop.strip().lower() in PROPS:
                decls.append("%s: %s" % (prop.strip(), swap(value.strip())))
        if decls:
            lines.append("%s { %s; }" % (", ".join(lighten(s) for s in sels), "; ".join(decls)))
    lines.append(FIXES)
    lines.append(END)
    return "\n".join(lines) + "\n"


def main():
    text = CSS.read_text()
    dark = text.split(START)[0].rstrip() + "\n"
    new = dark + "\n" + block(dark)
    if "--check" in sys.argv:
        if new != text:
            print("web/home.css: the Lavanda block is out of date: python3 tools/lavanda.py")
            return 1
        print("Lavanda block up to date")
        return 0
    CSS.write_text(new)
    print("web/home.css: Lavanda block written (%d lines)" % new.count("\n", len(dark)))
    return 0


if __name__ == "__main__":
    sys.exit(main())
