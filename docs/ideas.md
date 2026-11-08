# Ideas (after the full review)

Feature ideas the user gave, kept for when the full review and its fixes are done. Each starts as a design
(versions on a canvas, the user picks) before any code.

## Movies on the home (2026-11-07)

- The home's left card can be **either the photos or movie picks**: the user chooses which in Settings.
- The old TMDB picks code (posters, tabs, a key) is still in `web/data.js` and `web/home.js`, unreachable today (no
  screen saves the key): reuse what fits, or replace it.
- The games card's place could also show movies: **Rotten Tomatoes** recent picks or rankings, or **Letterboxd**
  recent reviews from friends, or something that joins them with the movie picks.
- Check what each source allows (an API, a key, rate limits) before designing.
