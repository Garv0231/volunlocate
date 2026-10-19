# VolunLocate

Student volunteer opportunity finder for Alpharetta and North Atlanta. Students enter a ZIP
code, browse upcoming opportunities sorted by date and distance, open details with a signup
link, and save favorites in their browser.

> **Milestone 1 is a frontend preview.** Every event is a clearly labeled sample with a
> fictional organizer and a placeholder signup link (example.org). There is no database,
> event collection, or login yet.

## Running locally

Requires Node.js 22.18 or newer.

```bash
npm install
npm run dev        # http://localhost:3000
npm test           # logic tests (Node's built-in test runner)
npm run typecheck
npm run lint
npm run build
```

## Project layout

| Path | Purpose |
| --- | --- |
| `src/config/site.ts` | App name, tagline, region and storage key prefix. Change branding here. `samplePreview: true` marks pages noindex and labels titles "(Sample)"; set it to `false` once real events ship. |
| `src/app/globals.css` | Design tokens. Brand colors are the `--brand-*` variables. |
| `src/app/` | Routes: `/` (search), `/events/[id]` (details), `/saved` (favorites). |
| `src/components/` | UI components. |
| `src/data/sample-events.ts` | Sample events. Dates are generated relative to today. |
| `src/data/ga-zip-centroids.json` | Georgia ZIP center points from the U.S. Census 2024 ZCTA Gazetteer. |
| `src/lib/events.ts` | Data access. Swap this for a database later; the UI won't need to change. |
| `src/lib/filters.ts` | Filtering, sorting and URL query handling. |
| `src/lib/types.ts` | The event model shared by sample, collected and submitted events. |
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
- **Ages:** listings without age information show "Age requirement not listed" and are never
  hidden by the age filter.
- **Favorites** are stored in `localStorage` on the student's device. There are no accounts.
- **Dates and times** always render in Eastern Time. Date-dependent content renders in the
  browser, because pages are prerendered at build time.
