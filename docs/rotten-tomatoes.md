# The Rotten Tomatoes card

Rotten Tomatoes has no open API (Fandango licenses it). The card gets everything through MDBList (the user's free key)
and TMDB. First decided on 2026-11-13; made one list with a highlight the same day, after the user's feedback (the
tabs crowded the name and "Recentes" was unclear).

## The list

- Source: the public MDBList list `tbotcotw/recent-certified-fresh` (id 14604, "Certified Fresh - Recent": films
  Rotten Tomatoes certified in the last 90 days, about 60, rebuilt by MDBList every day).
  Found with `GET /lists/search?query=certified fresh`. The other candidates were the full Certified Fresh lists
  (`k0meta/certifiedfreshmovies`, 6,000+ films, too big for the TV) and `darktimes/certified-fresh-current-movies`.
- Films with a release date after today are left out: the list holds a few with dates years ahead (a data error on
  MDBList's side).
- The newest 12 (by `added_at`, the latest certified) get TMDB's details: their app on the TV and whether they are only
  in cinemas. Then the order is: on the TV's apps, then in cinemas, then the rest; each group latest first.
- The first film is the highlight (its TMDB backdrop, w780, the only big image), then 2 rows (4 in two columns).

## In cinemas

A film is "in cinemas" when TMDB's `release_dates` for the TV's country has a theatrical release (types 2 and 3) in the
last 120 days, no digital release (type 4) yet, and the film has no streaming (flatrate) offer in that country. It
comes with the details call every film already makes (`append_to_response=release_dates`), so no extra request.

## Requests

- Asked only while the card is in the layout, at most once a day (kept in `btv.rt`).
- RT % per film with `GET /tmdb/movie/{id}` (the films card's notes, kept a week), for the 5 films shown. MDBList's
  batch call (`POST /tmdb/movie`, 200 films) would be one request, but its CORS preflight answers 405, so the TV's page
  can't use it.
- Worst case a day: 1 MDBList list call + 5 notes, and 12 TMDB details. MDBList's free key allows 1,000 calls a day.
  With a failing network the list is tried again every 10 minutes and the notes stop for 10 minutes after a failure.
