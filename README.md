# VolunLocate

Student volunteer opportunity finder for Alpharetta and North Atlanta. Students enter a ZIP
code, browse upcoming opportunities sorted by date and distance, open details with a signup
link, and save favorites in their browser.

Listings are real opportunities from local organizations, curated by hand from each
organization's official website. VolunLocate never registers anyone: every listing links to the
organization's own sign-up page, application or shift calendar. There is no database, automated
collection or login yet.

## Running locally

Requires Node.js 22.18 or newer.

```bash
npm install
npm run dev        # http://localhost:3000
npm test           # logic tests (Node's built-in test runner)
npm run typecheck
npm run lint
npm run build
npm run catalog:check            # catalog report: errors, gaps, stale listings
npm run catalog:check -- --links # also requests every signup, source and image URL
```

## Project layout

| Path | Purpose |
| --- | --- |
| `src/config/site.ts` | App name, tagline, region, page size and storage key prefix. Change branding here. |
| `src/config/image-sources.ts` | Official image hosts and paths that listing photos may load from. |
| `src/app/globals.css` | Design tokens. Brand colors are the `--brand-*` variables. |
| `src/app/` | Routes: `/` (search), `/events/[id]` (details), `/saved` (favorites). |
| `src/components/` | UI components. |
| `src/data/catalog.ts` | The curated catalog of real listings, with editing rules at the top. |
| `src/data/catalog-exclusions.ts` | Candidates that were researched but left out, and why. |
| `src/lib/catalog-rules.ts` | Data-quality rules every listing must pass (tests and `catalog:check`). |
| `src/data/ga-zip-centroids.json` | Georgia ZIP center points from the U.S. Census 2024 ZCTA Gazetteer. |
| `src/lib/events.ts` | Data access over the catalog. Swap this for a database later; the UI won't need to change. |
| `src/lib/filters.ts` | Filtering, sorting and URL query handling. |
| `src/lib/types.ts` | The listing model shared by curated, collected and submitted opportunities. |
| `scripts/build-zip-data.mjs` | Regenerates the ZIP file from a Census download. |

## How it works

- **Distance:** straight-line miles from the Census center point of the student's ZIP code to
  the event, rounded to whole miles. No geocoding request is made when someone searches. A ZIP
  center can be a mile or more from a student's home, and driving distance is usually longer.
- **Filters** live in the URL (`/?zip=30009&cat=environment&age=14`), so searches can be shared
  and survive a reload.
- **Two kinds of listings:** dated events (one listing per occurrence) and ongoing roles, such as
  weekly pantry shifts, which have a schedule instead of a date (`src/lib/types.ts`). Date filters
  apply to dated events only; the results note how many ongoing roles a date filter is hiding.
  Events spanning several days match any date range they overlap. Ongoing roles drop off the site
  when their details haven't been re-verified for 90 days (`src/lib/opportunities.ts`).
- **Openings vs. programs:** a listing can be a real, ongoing program while its sign-up page has
  nothing open. Each listing records what its sign-up page showed and when (`availability`):
  open, full, no openings listed, waitlist, not open yet, or unverified when the page can't be
  checked (`src/lib/availability.ts`). Only "open" and "waitlist" listings show the organizer's
  sign-up wording ("Choose a shift…"); the rest get a neutral "Check … for openings" link and a
  notice. Checks expire (7 days for events, 14 for ongoing roles, 30 for waitlists and opening
  dates), after which the listing says openings aren't confirmed.
- **Ages:** listings without age information show "Age requirement not listed" and are never
  hidden by the age filter.
- **Favorites** are stored in `localStorage` on the student's device. There are no accounts.
- **Dates and times** always render in Eastern Time. Date-dependent content renders in the
  browser, because pages are prerendered at build time.

## Maintaining the catalog

Each listing records its official `sourceUrl`, the organization's own `signup` destination and
the date it was last checked (`lastVerifiedAt`). Only facts stated on the official page are
entered; anything unknown stays null and shows as such (for example "Age requirement not
listed" or "Time not announced yet").

- **Dated events** disappear automatically once they end. Mark a cancelled event with
  `isCancelled: true` or delete it.
- **Ongoing roles** disappear 90 days after `lastVerifiedAt`. Re-check the source and update
  the date to keep them listed.
- **Availability** must come from looking at the sign-up page itself. Record the date in
  `availability.checkedAt` and describe what it showed. Use `"unverified"` with no date when it
  can't be checked: VolunteerHub calendars are login-and-JavaScript apps whose robots.txt
  disallows automated visits, so they're unverified unless someone checks them by hand.
- **Photos** come only from the organization's own pages, are credited on the listing, and must
  match a host in `src/config/image-sources.ts`. Logo-only images aren't used; listings without
  a suitable photo show category artwork.
- **Locations** record their precision: a street address, a named place such as a park, an
  approximate area (neighborhood or ZIP code), or several sites.
- `npm run catalog:check` lists gaps, approximate data and stale or expired listings, and exits
  with an error when something must be fixed. With `--links` it requests every URL except
  VolunteerHub sign-up pages, whose robots.txt disallows automated requests.
