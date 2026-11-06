#!/usr/bin/env bash
# What CI runs on every pull request (.github/workflows/check.yml). Run it before you push:
#
#   tools/check.sh   # translations, the light mode's colors, the LG packages (app and Home helper), the helper's self-check, and ES5
#                    # (needs Python 3 and Node)
set -euo pipefail
cd "$(dirname "$0")/.."

python3 tools/translate.py --check
python3 tools/lavanda.py --check   # the light mode's colors, made from the dark ones
node webos/home-helper/home-helper.js --test

# The generic package lands where your own build leaves yours (with your city, photos and TMDB key):
# keep yours and put it back afterwards, so the next install isn't the generic one.
packages="BetterTV-webos.ipk HomeHelper-webos.ipk"
kept="$(mktemp -d)"
for p in $packages; do if [ -f "$p" ]; then cp "$p" "$kept/"; fi; done
trap 'for p in $packages; do if [ -f "$kept/$p" ]; then mv "$kept/$p" "$p"; else rm -f "$p"; fi; done; rm -rf "$kept"' EXIT
python3 webos/build.py --generic
python3 webos/home-helper/build.py

# webOS 3 runs a Chromium from 2015 to 2017: web/ has to be ES5, in syntax...
for f in web/*.js webos/service/*.js; do npx --yes acorn@8.14.0 --ecma5 --silent "$f"; done
# ...and in what it calls. These parse fine but don't exist there (wrap a feature check in try, as strings.js does).
if grep -nE '\.(includes|startsWith|endsWith|padStart|padEnd|repeat|find|findIndex|closest)\(|Object\.(assign|entries|values)\(|Array\.from\(|\bPromise\b|\bfetch\(|new (Map|Set|WeakMap)\b' web/*.js; then
  echo "web/ calls something older TVs don't have (above)." >&2
  exit 1
fi
# Two functions with one name in the same scope: the later one silently wins (a banner "move" once replaced the
# remote's "move" in home.js, and the shelf went blank). Checked at the top level and in each file's main wrapper
# (indent 0 or 2), where all of these files keep their functions.
dupes=$(for f in web/*.js webos/home-helper/*.js; do
  grep -nE '^ {0,2}function [A-Za-z_$][A-Za-z0-9_$]*\(' "$f" | sed -E "s#^[0-9]+:( *)function ([A-Za-z0-9_\$]+).*#$f:\1\2#"
done | sort | uniq -d)
if [ -n "$dupes" ]; then
  echo "$dupes"
  echo "A function name is declared twice in one scope (above): rename one." >&2
  exit 1
fi
# Nor do they have CSS custom properties, grid or backdrop-filter (home.css says why).
if grep -nE '(^|[{;])[[:space:]]*(--[a-zA-Z-]+[[:space:]]*:|[a-z-]+[[:space:]]*:[^;{}]*var\(|display[[:space:]]*:[[:space:]]*(inline-)?grid([^a-z-]|$)|grid-[a-z-]+[[:space:]]*:|(-webkit-)?backdrop-filter[[:space:]]*:)' web/*.css; then
  echo "web/ uses CSS older TVs don't have (above)." >&2
  exit 1
fi

echo "All checks passed."
