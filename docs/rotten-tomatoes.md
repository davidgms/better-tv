# The Rotten Tomatoes card

Rotten Tomatoes has no open API (Fandango licenses it). The card gets everything through MDBList (the user's free key)
and TMDB. Decided on 2026-11-13.

## Recentes

- Source: the public MDBList list `tbotcotw/recent-certified-fresh` (id 14604, "Certified Fresh - Recent": films
  Rotten Tomatoes certified in the last 90 days, about 60, rebuilt by MDBList every day).
  Found with `GET /lists/search?query=certified fresh`. The other candidates were the full Certified Fresh lists
  (`k0meta/certifiedfreshmovies`, 6,000+ films, too big for the TV) and `darktimes/certified-fresh-current-movies`.
- Order: newest `added_at` first (the latest certified), not the release date: the list holds a few films with release
  dates years ahead (a data error on MDBList's side), which are left out (release date after today).

## Nos seus apps

- Source: TMDB discover on the TV's apps (Brazil's providers), popular films of the last 3 years with 100+ votes,
  one page (20 films).
- Filter: Rotten Tomatoes 75 % or more from 80 reviews or more, from each film's MDBList note. That is Rotten Tomatoes'
  Certified Fresh rule for wide releases, without the top critics part (MDBList doesn't give it), so the card doesn't
  write "Certified Fresh" in this tab.
- Order: RT % (highest first), then year (newest first).

## Requests

- Each tab only while the card is in the layout and the tab is picked, at most once a day (kept in `btv.rt`).
- RT % per film with `GET /tmdb/movie/{id}` (the films card's notes, kept a week). MDBList's batch call
  (`POST /tmdb/movie`, 200 films) would be one request, but its CORS preflight answers 405, so the TV's page can't use it.
- Nos seus apps asks the notes one film at a time and stops once 8 films pass, so at most 20 notes (one discover
  page) per refresh.
- Worst case of MDBList calls a day, with no notes in the cache: Recentes 1 list + 8 notes, Nos seus apps 20 notes:
  29. With a failing network, the list is tried again every 10 minutes (144 a day at most) and the notes stop for 10
  minutes after a failure. MDBList's free key allows 1,000 calls a day; the films card adds about 2 notes per film shown.
  Notes are kept a week and shared with the films card, so most days ask far fewer.
