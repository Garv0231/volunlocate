# Maintaining VolunLocate

How the site and its automation work in detail. For an overview, see the [README](../README.md).

Student volunteer opportunity finder for Alpharetta and North Atlanta. Students enter a ZIP
code, browse upcoming opportunities sorted by date and distance, open details with a signup
link, save favorites in their browser, and keep a private log of their volunteer hours.

Listings are real opportunities from local organizations. Most are curated by hand from each
organization's official website; a weekly automatic discovery run proposes new dated events from
a few official calendars, and each proposal is reviewed before it's published. VolunLocate never
registers anyone: every listing links to the organization's own sign-up page, application or
shift calendar. There is no database or login.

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
npm run catalog:check -- --links # also requests signup, source and image URLs (robots.txt permitting)
npm run links:check          # reports broken links on the listings the site shows (runs weekly)
npm run catalog:update           # automatic check of official pages (prints a report, changes nothing)
npm run catalog:update -- --write  # also records re-confirmations in src/data/source-status.json
npm run catalog:discover         # look for new opportunities on official pages (prints a report, changes nothing)
npm run catalog:discover -- --write  # also updates src/data/collected.json and discovery-state.json
```

## Project layout

| Path | Purpose |
| --- | --- |
| `src/config/site.ts` | App name, tagline, region, page size and storage key prefix. Change branding here. |
| `src/config/image-sources.ts` | Official image hosts and paths that listing photos may load from. |
| `src/app/globals.css` | Design tokens for the dark-only theme ("Night Map"), roughly 70/25/5: near-black `#0B0D10` page; dark slate as an elevation ladder (`--raised` `#12161D` for toolbars and pills, `--surface` `#171D27` for cards and the `panel` utility, `--surface-lift` for a hovered card); electric blue `#3D8BFF` reserved for what you can act on or have selected. Availability uses the status colors (`--success`, `--pending`, `--warn`, `--danger`). Every text color is at least 4.5:1 on every surface (`tests/design-system.test.ts`). The `lift` utility is the card hover (a lighter surface, no glow), `font-display` the heading face (Bricolage Grotesque, headings and big numbers only) and `contours` the contour-line texture (`public/contours.svg`, generated once by `scripts/generate-contours.mjs` and used as a mask, so CSS sets its color). |
| `src/app/favicon.ico`, `icon.svg`, `apple-icon.png` | The site icon: an electric-blue location pin with a V on near-black. `favicon.ico` (16/32/48/96px) keeps the stable `/favicon.ico` URL; the 16 and 32px images and the Apple touch icon come from the size-tuned sources in `design/icon/`. |
| `src/components/ui.ts` | The button hierarchy (primary: solid blue; outline: blue outline, e.g. an unconfirmed sign-up; secondary: neutral slate; ghost; danger), chips and form fields. |
| `src/app/` | Routes: `/` (search), `/events/[id]` (details), `/saved` (favorites), `/hours` (hour tracker). |
| `src/components/` | UI components. |
| `src/data/catalog.ts` | The curated catalog of real listings, with editing rules at the top. |
| `src/data/collected.json` | Listings found by automatic discovery and accepted through a reviewed pull request. Written by the discovery run, not by hand. |
| `src/data/discovery-sources.ts` | The official pages discovery reads, the rules for each, each source's verified places, and how a find is worded as a listing. |
| `src/data/discovery-ignore.ts`, `src/data/discovery-state.json` | Finds we've decided not to list (with reasons), and each source's health. |
| `src/lib/discovery/` | Automatic discovery: extractors, validation, duplicate detection, the run itself and its report. |
| `.github/workflows/discovery.yml` | Runs automatic discovery weekly on GitHub Actions. |
| `src/data/catalog-exclusions.ts` | Candidates that were researched but left out, and why. |
| `src/data/source-checks.ts` | What the automatic checker verifies on each official page, and why some listings are checked by hand. |
| `src/data/source-status.json` | Written by the automatic checker: when each listing was last re-confirmed. |
| `src/lib/source-check/` | The automatic checker: robots.txt rules, polite fetching, evidence matching and the report. |
| `.github/workflows/catalog-check.yml` | Runs the automatic checker daily on GitHub Actions. |
| `.github/workflows/link-check.yml` | Runs the link check weekly on GitHub Actions. |
| `src/lib/catalog-rules.ts` | Data-quality rules every listing must pass (tests and `catalog:check`). |
| `src/data/ga-zip-centroids.json` | Georgia ZIP center points from the U.S. Census 2024 ZCTA Gazetteer. |
| `src/lib/events.ts` | Data access over the catalog. Swap this for a database later; the UI won't need to change. |
| `src/lib/filters.ts` | Filtering, sorting and URL query handling. |
| `src/lib/event-detail.ts` | What an event page shows and offers: when sign-up is linked, its wording, and notices. |
| `src/lib/local-store.ts` | Browser storage for favorites and hours, with the in-memory fallback and the "can this browser save?" check. |
| `src/config/security-headers.ts`, `src/config/site-url.ts` | HTTP security headers, and the production URL read from the environment. |
| `src/lib/saved.ts` | What the Saved page shows: current saved listings in date order, and which saved ones ended or were removed. |
| `src/lib/hours.ts` | Hour tracker rules: validation, totals, goal, CSV export, backup and restore. |
| `src/lib/hour-storage.ts` | The hour tracker's `localStorage` reads and writes, with in-memory fallback. |
| `src/lib/types.ts` | The listing model shared by curated, collected and submitted opportunities. |
| `scripts/build-zip-data.mjs` | Regenerates the ZIP file from a Census download. |

## How it works

- **Distance:** straight-line miles from the Census center point of the student's ZIP code to
  the event, rounded to whole miles, and labeled as straight-line on the page ("About 14 mi
  straight-line from ZIP 30009"). No geocoding request is made when someone searches. A ZIP
  center can be a mile or more from a student's home, and driving distance is usually longer.
  The Distance filter offers only distances with results under the other filters, each with its
  count, and always "Any distance" (`radiusChoices` in `src/lib/filters.ts`).
- **Directions:** a listing's page links to Google Maps and Apple Maps (no API key) only for a
  verified destination: a street address the organizer publishes, or a named venue's checked
  coordinates (`src/lib/directions.ts`). Approximate areas, sites shared after sign-up and
  multi-site programs get none. Travel times aren't shown: the free routing services carry no
  reliability guarantee and the search only knows a ZIP code's center, while the map apps route
  from the visitor's real location.
- **Signing up:** each listing's page has "How to sign up" near the top, with the openings
  status, where registration happens and the organizer's own link for that listing; the
  Openings tile links there too. On phones, a bar with the same link appears whenever that
  button is off screen.
- **Add to calendar:** each listing's page offers a prefilled Google Calendar link and an `.ics`
  file for Apple Calendar and Outlook (`src/lib/calendar.ts`, served at
  `/events/<id>/calendar.ics`), in Eastern Time with the sign-up link in the description. An event
  with no announced time is an all-day entry. An ongoing role has no date, so the student picks the
  day they plan to go and the entry says so; no date is made up. Cancelled listings and finished
  events don't get the button.
- **Filters** live in the URL (`/?zip=30009&cat=environment&age=14`), so searches can be shared
  and survive a reload. Changing a filter replaces the URL; moving between result pages adds a
  history entry, so Back returns to the previous page. Other query parameters on a shared link
  (such as a campaign tag) are kept. On phones the filters open in a bottom sheet; from tablet
  width they sit above the results. Either way, changes apply at once, and the active filters
  show as removable chips with "Clear all".
- **Category counts** show how many results each category would have under the other active
  filters (`categoryFacets` in `src/lib/filters.ts`, which runs the same filtering as the
  results). Categories with no current listings are hidden from the choices, but stay valid in
  URLs: a link to `?cat=seniors` still works and shows that category as selected, so it can be
  removed.
- **Two kinds of listings:** dated events (one listing per occurrence) and ongoing roles, such as
  weekly pantry shifts, which have a schedule instead of a date (`src/lib/types.ts`). Date filters
  apply to dated events only; the results note how many ongoing roles a date filter is hiding.
  Besides the ranges (this weekend, next 7 or 30 days), "Pick a date…" filters to one calendar
  day in Eastern Time (`?date=2026-12-05`), with a button to clear it. Events spanning several
  days match any date range or day they overlap. Ongoing roles drop off the site
  when their details haven't been re-verified for 90 days (`src/lib/opportunities.ts`).
- **Openings vs. programs:** a listing can be a real, ongoing program while its sign-up page has
  nothing open. Each listing records what its sign-up page showed and when (`availability`):
  open, full, no openings listed, waitlist, not open yet, or unverified when the page can't be
  checked (`src/lib/availability.ts`). Only "open" and "waitlist" listings show the organizer's
  sign-up wording ("Choose a shift…"); the rest get a neutral "Check … for openings" link and a
  notice. Checks expire (7 days for events, 14 for ongoing roles, 30 for waitlists and opening
  dates), after which the listing says openings aren't confirmed.
- **Ages:** listings without age information show "Age requirement not listed" and are never
  hidden by the age filter. When a source requires a parent at a stated age, cards say so ("Under
  16 needs a parent", from `guardianRequiredUnder`). When it says children need an adult but gives
  no age, `childrenNeedAdult` shows "Children need an adult (age not stated)". Neither affects
  the age filter.
- **Browser storage:** favorites and the hour log each live under one `localStorage` key, through
  one shared store (`src/lib/local-store.ts`). If the browser blocks or fills up storage (some
  private windows, blocked site data), changes are kept in memory for that tab and the site says
  so: the Saved and Hours pages show a warning as soon as they load (the store probes once with a
  throwaway key), and saving from any other page shows a one-time, dismissible notice. Nothing is
  ever reported as saved when it wasn't.
- **Favorites** are stored in `localStorage` on the student's device. There are no accounts. The
  Saved page lists dated events (soonest first) and ongoing roles separately, showing a listing only
  while the homepage would. Saved events that have ended, and listings removed from the catalog or
  not re-verified for 90 days, are counted in a note with a button to clear them
  (`src/lib/saved.ts`); they're never removed without that click.
- **Service hours filter:** the "Service hours" chip (`?hours=1`) shows only listings whose organization says, on its own page, that it can document volunteer hours for school. Each claim is in `src/data/service-hours.ts` with its source and date; a test requires the listing's own text to say the same. A listing without one may still document hours, so the site never says it doesn't.
- **Log hours shortcut:** saved opportunities (ongoing roles, and events that have started) and
  their pages link to `/hours?log=<id>`, which fills in the organization, activity and date (the
  event's own day, never a future one) and focuses the form. Hours are always typed by the student;
  the link carries only the listing's ID (`src/lib/hours-prefill.ts`).
- **Volunteer hours** (`/hours`) are a self-reported log kept only in the student's browser, in
  `localStorage` under `volunlocate:hours:v1`. Nothing is sent to a server, and VolunLocate doesn't
  verify hours. Entries hold an organization, an activity, a date, hours in quarter-hour steps
  and optional notes; the page shows totals for this month, this year and all time, and progress
  toward an optional goal (all hours, or this year's). Students can download a CSV (oldest first,
  with spreadsheet-formula characters neutralized) or a JSON backup, and restore a backup. A
  restore is validated in full before anything changes, and asks for confirmation before it
  replaces existing data. If stored data can't be read, it's never silently discarded: the page
  says so, offers the original for download, and copies it to `volunlocate:hours:v1:unreadable`
  before the next save. If the browser blocks storage, changes are kept in memory for that tab and
  the page warns that they'll be lost.
- **Dates and times** always render in Eastern Time. Date-dependent content renders in the
  browser, because pages are prerendered at build time. The home page's HTML still has real
  content: the first page of listings as of the build (`src/components/explorer-static.tsx`), which
  the live results replace. A link that carries a search shows the loading skeleton instead.
- **Not found:** URLs that match no route, and event URLs whose ID isn't in the catalog (for
  example, an event that ended and was removed), return HTTP 404 with the not-found page and a
  `noindex` tag. Every listing's page is prerendered, so the event route is marked
  `ensureStatic = "navigation"`: a request for an unknown ID waits for the page to render and
  call `notFound()` instead of streaming into a prerendered shell with a 200 status.
- **Motion** is small, runs once, and is never required. Headings and the first screen ease up
  into place with CSS alone (`rise`, and `RiseText` for the word-by-word headline), so they work
  without JavaScript. Content further down, and search results as they arrive, fade up as they
  scroll into view (`src/components/reveal.tsx`, an `IntersectionObserver`; no animation library).
  The hidden state is only ever applied in the browser to content that isn't on screen yet, so
  nothing is hidden if scripts don't run. Only opacity and `translate` animate, so nothing shifts
  the layout. With "reduce motion" on, nothing is hidden or animated at all.
- **Security headers** (`src/config/security-headers.ts`, applied in `next.config.ts`): a
  Content-Security-Policy limited to the site's own scripts, styles, fonts and images, no
  framing (`frame-ancestors 'none'`), `nosniff`, a strict referrer policy, a Permissions-Policy
  that turns off the camera, microphone and location, and HSTS in production. The policy allows
  inline scripts and styles because pages are prerendered and Next.js's hydration scripts can't
  carry a per-request nonce; there's no user-generated HTML, no cookies and no third-party code.
  The `X-Powered-By` header is off.
- **Search engines:** `/robots.txt` allows crawling; `/sitemap.xml` lists the explorer and each
  listing that was current when the site was built. The Saved and Volunteer hours pages and all
  not-found pages are `noindex`. Canonical links and the sitemap use the production address
  (see "Deploying" for how it's chosen and for Search Console verification).

## Deploying

The site is a standard Next.js app with no database, accounts or secrets. It needs a host that
runs the Next.js server (for image optimization and prerendering), such as Vercel, Netlify, or
any Node.js host running `npm run build` and `npm start`.

- **Production address:** the site is live at **https://volunlocate.vercel.app**, and canonical
  links, the sitemap, robots.txt and link previews use it by default (`src/config/site-url.ts`).
  On Vercel, the project's production domain (`VERCEL_PROJECT_PRODUCTION_URL`, set automatically)
  takes over if a custom domain is added. To force another address, set **`SITE_URL`** (a plain
  `https://` origin) where the site is **built**.
- **`GOOGLE_SITE_VERIFICATION`** (optional): the `content` value of the
  `<meta name="google-site-verification">` tag that Google Search Console gives you (pasting the
  whole tag works too). Set it in the Vercel project's environment variables and redeploy; the
  tag then appears on every page. It isn't a secret: it's published in the page. Values that
  don't look like a token are ignored.
- No other environment variables are needed. The catalog workflows use only GitHub's built-in
  token.
- Listings and their "last confirmed" dates are part of the build, so the site should be rebuilt
  whenever `main` changes (hosts with Git integration do this on every merge). Between builds
  nothing goes wrong: ended events and expired availability checks are hidden or relabelled in
  the visitor's browser, by date.
- After deploying, check: the homepage loads with a ZIP code; an event page opens;
  `/robots.txt` and `/sitemap.xml` show the right domain; an unknown URL such as
  `/events/not-real` returns 404; and the browser console shows no Content-Security-Policy errors.

**About page and problem reports.** `/about` explains how listings are checked, what the labels mean, and what happens to visitors' data (no accounts or advertising trackers; saved items and hours stay in the browser; page visits are counted with Vercel Web Analytics, described below). Set `REPORT_EMAIL` where the site is built to add a "Report a problem with this listing" link (a prefilled email) to every listing page and an address to the About page; nothing is shown until it's set, so no address is published by default.

**Page-view analytics.** Vercel Web Analytics counts page visits (`src/components/site-analytics.tsx`, production builds only). Before a view is sent, `redactPageView` (`src/lib/analytics.ts`) cuts its URL to the page's path, so ZIP codes, keywords, filters and "Log hours" links never leave the browser; the About page's "Your privacy" section says exactly this, so change both together. The script and its endpoints are served from the site's own domain, so the content security policy needs no new host. It only collects once Web Analytics is enabled for the project in the Vercel dashboard (Analytics → Enable), and it starts working from the first deployment after that. The Hobby plan includes 50,000 events a month with a one-month reporting window.

**Search engines.** Every page has a title, description, canonical link and Open Graph/Twitter
preview (`src/lib/metadata.ts`); event pages describe the listing from its own fields (date,
location in its tier's words, organizer, summary) and use its photo, if it has one, as the
preview image. When the same event repeats (same title, organizer and place), its later dates
name the next one as their canonical page, since only the date differs (`canonicalListing` in
`src/lib/seo.ts`). `/sitemap.xml` lists the home page and every other listing the site shows at
build time, dated by its last confirmation or by the last big change to listing pages
(`LISTING_PAGES_CHANGED` in `src/lib/seo.ts`), whichever is later; the home page and All
opportunities take the newest listing's date. `/robots.txt` allows everything and points to it. The
Saved and Volunteer hours pages are personal, so they're `noindex` and not in the sitemap, as
are listings that have ended or gone stale. Dated events at an exact address or named venue
carry Schema.org `Event` data; approximate, unannounced and multi-site listings don't, since
a structured location would claim more than the listing knows. Nor do listings in
`EVENT_MARKUP_EXCLUSIONS` (`src/data/structured-data.ts`): Keep Forsyth County Beautiful's
Community Action Crew, which is for high-school students, so its eligibility for Google's
general-public Event feature is questionable. The listings themselves stay. `organizer.url` comes
only from `ORGANIZER_WEBSITES` in the same file, where each homepage was checked by hand. `offers`
and `performer` are never set: Google defines them as ticket offers and performing artists, and
a volunteer sign-up is neither, so Search Console's warnings about them are expected.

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
- **Locations** have one of four tiers, plus "several sites" for multi-site programs (see
  `LocationPrecision` in `src/lib/types.ts`; `catalog:check` enforces them):
  - *Exact* (`address`): a geocoded street address.
  - *Venue* (`place`): a named place such as a park, with hand-checked coordinates.
  - *Approximate* (`area`): the coordinates are the center of an officially published boundary the
    source names (a ZIP code, city limits, an official neighborhood), never a map label or a guess.
    `locationSource` says which, and cards say "Approximate location".
  - *Not announced* (`undisclosed`): the organizer sends the site after sign-up. No coordinates,
    ever; `locationNote` says what the organizer states. Cards say "Location shared after sign-up"
    with no distance. A distance search never counts these as nearby; it says how many it left out,
    with a link to show them.
- `npm run catalog:check` lists gaps, approximate data and stale or expired listings, and exits
  with an error when a listing is malformed. Ended events and listings past re-verification are
  already hidden on the site, so they're listed under "Needs review" (add `--strict` to make them
  errors). With `--links` it requests every sign-up, source and photo URL through the same polite
  fetcher as the daily check. URLs that robots.txt (or a documented source exception) doesn't
  allow are skipped and listed for checking by hand. Pages that block automated visits are
  warnings, and only real failures (HTTP errors, wrong content, bad redirects) are errors.

**Partners.** `src/data/partners.ts` lists the organizations whose listings show a "Partner" label.
Add one only after it agrees in writing to be named as a partner; permission to use a photo isn't
enough. Remove it if the organization asks. Keep people's names and email addresses out of the file,
because the repository is public. The Terms page says what the label means.

## Automatic checks

`.github/workflows/catalog-check.yml` runs `npm run catalog:update` every day at 10:17 UTC
(about 6 AM in Atlanta) and on demand from the Actions tab ("Run workflow"). GitHub runs scheduled
workflows on a best-effort basis: they can start late or be skipped under load, and GitHub
disables them after 60 days without repository activity.

**What it checks.** For each listing it fetches the official page the listing was verified against
and looks for exact phrases recorded in `src/data/source-checks.ts`: the facts the listing depends
on (ages, program names, dates) and, where the page states it publicly, the availability status.
Trees Atlanta event pages are checked for the event's title, date and time.

| Source | Details | Availability |
| --- | --- | --- |
| Fulton County Library, Forsyth County Library, Sweep the Hooch | Automatic | Automatic (waitlist / not open yet wording) |
| Trees Atlanta event pages | Automatic (title, date, time, cancellation) | By hand: spots load from a Salesforce site whose robots.txt disallows crawlers |
| NFCC, ACFB, Furkids, Chattahoochee Nature Center | Automatic (ages, programs) | By hand: VolunteerHub disallows crawlers; Humanitru is a JavaScript app |
| Meals by Grace (2) | By hand | Automatic, from the public sign-up calendar (see the exception below) |
| LifeLine Animal Project | By hand: the site shows crawlers an anti-bot check | By hand: BetterImpact's application form has a `noindex, nofollow, noai` robots tag |
| Keep North Fulton Beautiful | Automatic (age rules, hours, address) | By hand: volunteers register with a form; no shifts are published |
| Foster Care Support Foundation | Automatic (ages, address) | By hand: the foundation doesn't publish open shifts |
| FOCUS | By hand: focus-ga.org refuses the checker's requests (HTTP 403) | By hand: opportunities are listed only inside its volunteer portal after you log in |

**What it changes.** Only `src/data/source-status.json`. For most sources it only moves a "last
confirmed" timestamp forward (ISO 8601 UTC) when the page still shows every expected phrase. The
one exception is the Meals by Grace sign-up calendar, which shows shift availability directly: it
can set "open" (an upcoming matching shift clearly shows "Register to Serve") or "full" (every
upcoming matching shift clearly shows "FULL"), with a one-line explanation in our own words. The site applies
those timestamps on top of the hand-entered values in `catalog.ts`. A confirmation only counts for
the status it confirmed, and never moves a newer hand check backwards. To avoid daily churn, a
timestamp is rewritten only once it's a third of the way to going stale (10 days for waitlists and
opening dates, 30 days for details). Re-running with the same evidence produces identical output.

**Warnings before a listing is hidden.** Ongoing roles are hidden 90 days after their details were
last verified. Roles whose pages are checked automatically get a fresh date every 30 days and never
get close. The ones checked only by hand (Meals by Grace, LifeLine, FOCUS) do, so the report lists
each role two weeks before it would be hidden, with its source link, under "Due for a hand check".
That keeps the review issue open until someone re-checks the page and updates `lastVerifiedAt`.

**Hand checks in a browser.** A hand check can be done in an automated browser when the site doesn't
object: no `robots.txt` rule against the page, no `noai` or similar tag, no login, and no anti-bot
page. Meals by Grace, the Nature Center's Humanitru application and Wellstar's pages qualify (checked
2026-12-31). VolunteerHub, BetterImpact, Wufoo and Trees Atlanta's Salesforce site don't, so a person
opens those. The daily check reads only the current month of the Meals by Grace calendar, so in the
last days of a month look at the next month by hand.

**What it never does.** It never changes a date, age, description, link or listing, never removes a
listing, and never invents a replacement URL. Apart from the Meals by Grace calendar, it never
changes a status either. A failed request, robots.txt refusal, anti-bot page,
timeout or unexpected response is reported as a warning and changes nothing. Missing or changed
wording becomes a review item, even if the page looks like it opened sign-up. When confirmations stop,
the existing freshness rules take over: the listing shows "Openings not confirmed" with the last
check date (7 days for events, 14 for ongoing roles, 30 for waitlists and opening dates).

**Meals by Grace exception.** Our general rule treats any robots.txt failure as "don't crawl".
`mealsbygrace.org` has no robots.txt at all: `/robots.txt` and any made-up path return the same 302
redirect to the invalid URL `http://` (checked 2026-10-21), the pages have no robots meta tags or
`X-Robots-Tag` header, and its Terms of Service and Privacy Policy say nothing about automated
access. RFC 9309 lets crawlers access a site with no robots.txt, so `ROBOTS_EXCEPTIONS` in
`src/data/source-checks.ts` allows exactly one path, `/Calendar.aspx`, and only while robots.txt
fails in exactly that way; a readable robots.txt would be obeyed instead. The calendar is fetched
once per run and only counts of open and full shifts are recorded. Today's shifts are ignored
(their deadline may have passed). Because the calendar shows one month at a time, "full" also
requires the page to show shifts at least 14 days beyond today; near the end of a month the result
is "review by hand" instead. No upcoming matching shifts, a shift with any other wording, a
changed page layout or a failed request means "review by hand" and the last reliable status is
kept. "No openings" is never set automatically.

One-off events on the calendar sometimes have irregular titles (in November 2026, "Big
Peach Dawson11/21/26" and "Halycyon 2026/11/26"). An entry without a readable name and date is
skipped, unless its text mentions a listing's shifts ("sunday" or "pantry"): then that listing's
result is "review by hand". If more than a quarter of the entries can't be read, the layout is
treated as changed. A "Signup to Sponsor" link (a meal-sponsorship form on the calendar, added
in November 2026) isn't a shift status and is ignored; any other unexpected link or wording
still makes a shift ambiguous. Regression tests use the titles and statuses of the real October
and November 2026 calendars (`tests/fixtures/meals-by-grace-calendars.ts`).

**When evidence stops supporting a status.** If a check reads the page successfully but the
evidence no longer supports the listing's current status (for example, every visible Meals by
Grace shift is full but fewer than 14 days are posted, or a library page no longer shows its
waitlist wording), the checker records an "unconfirmed" marker. The site then shows "Openings not
confirmed", keeping the last confirmed status and date as history. It never upgrades this to
"full" or refreshes the date. The marker clears when a later check confirms a status again or a
newer hand check is entered. Failed requests never set it.

**How results arrive.**
- When `source-status.json` changes, the workflow runs the tests, typecheck, lint, catalog check
  and build, then opens or updates one pull request from the `automation/catalog-status` branch.
  Nothing is pushed to `main`; merging the PR publishes the new dates. When a later run finds no
  changes compared with `main`, an open bot PR is out of date: it's closed with a comment and the
  branch is deleted (only if it still holds the bot's own commit). PRs and the issue are managed
  through GitHub's REST API by `scripts/sync-github.mts`.
- When something needs a person (wording changed, a date moved, an event ended, a status went
  stale, a link broke or redirected), it opens or updates one issue labelled `catalog-review`, and
  closes it when nothing needs review. When a check already flagged a listing's availability for
  review, the listing isn't listed a second time for its stale status.
- The report and issue also list hand-checked statuses that will stop being shown as current within
  3 days ("Due for a hand check"), with each listing's sign-up page, current status and last
  confirmation date. These only report: nothing changes until someone re-checks and updates
  `catalog.ts`.
- Separately, `.github/workflows/ci.yml` runs the tests, typecheck, lint, catalog check and build on
  every pull request (read-only permissions).
- Each run's full report is on the run's summary page in the Actions tab.

**Hand checks win.** Automated results apply only while they're newer than the hand check in
`catalog.ts`. A hand-entered date (`"2026-10-21"`) counts until the end of that day in Eastern
Time, so it always wins over automated evidence from the same day; full timestamps are compared
exactly. When you change a status by hand, also update its `checkedAt`, or a newer automated
result may replace it.

**Being a good citizen.** The checker identifies itself as `VolunLocateBot`, reads robots.txt for
every site and redirect, treats an unreachable robots.txt as "don't crawl", waits at least 2
seconds between requests to the same site (longer if Crawl-delay asks), retries only once, uses
20-second timeouts, and never logs in, runs JavaScript or tries to get past an anti-bot check.

**One-time setup.** In the repository settings under Actions → General → Workflow permissions,
enable "Allow GitHub Actions to create and approve pull requests". Without it the workflow can
check pages but can't open its pull request. No secrets are needed; it uses the built-in
`GITHUB_TOKEN`, limited to this repository.

## Weekly link check

`.github/workflows/link-check.yml` runs `npm run links:check` every Thursday at 09:38 UTC and on
demand. It requests every sign-up, source and photo link on the listings the site currently shows,
through the same polite fetcher as the daily check (robots.txt, waits, one retry).

- **While any link is broken** (an HTTP error, wrong content, a bad redirect or a site that can't be
  reached), one issue labelled `broken-links`, "Broken links on the site", lists it with the
  listings that use it. The issue closes itself when a later run finds none.
- **It only reports.** It never edits or removes a listing. When a page has moved, check the date,
  place and ages on the new page as well as the link: they may have changed too.
- **What it can't see:** links on sites that don't allow automated visits (listed under "Couldn't
  check"), and a page that still loads but no longer describes the event.
- The daily check reads only the pages it verifies facts on, so a sign-up link it doesn't read can
  break without it noticing. That's what this one is for.

## Automation monitor

`.github/workflows/monitor.yml` watches the daily catalog check, weekly discovery, the weekly link
check and CI on
`main` (`src/lib/automation/monitor.ts`). It runs after each of them finishes and once a day on
its own schedule (04:29 UTC), so a schedule that silently stops is still noticed.

- **What counts as a problem:** the latest finished run failed (or timed out, or was cancelled),
  or no run has succeeded within the expected time: 40 hours for the daily check, 9 days for
  discovery and the link check. Scheduled runs have arrived 7–13 hours after their cron time, so the limits allow
  for one late run. CI only counts pushes to `main`, not pull requests.
- **How you hear about it:** one issue labelled `automation-alert`, "Automation needs
  attention". GitHub notifies the repository's watchers when it opens, when its problems
  change (a comment), and when it closes after recovering. A run that finds the same problems
  as before changes nothing, so there's no repeat noise.
- **What a failure means for the site:** nothing is published or removed by a failed run (data
  only changes through a successful run's pull request), but listings aren't re-checked or
  discovered until it's fixed.
- It needs only `actions: read` and `issues: write`, for that job alone. If the monitor itself
  fails, GitHub's own failed-workflow email is the fallback.

## Publishing policy (shadow mode)

Every bot change is still merged by a person. The publishing policy
(`src/lib/automation/publish-policy.ts`) works out which changes *could* safely go live without
one, and both bot workflows add its verdict to the pull request and the run summary. It runs
in **shadow mode**: it publishes and merges nothing, and nothing acts on its verdict.

It judges the data files themselves (before and after the run), not the pipeline's account of
them, and puts each change in a tier:

- **routine**: nothing a visitor sees changes except a "last confirmed" date, or an ended event
  leaves (the site already hides it). Bookkeeping such as source health counts here.
- **validated**: a visible change that passed every automated rule and claims nothing new: a new
  listing at a verified place from a source that already has listings, a wording change, or a
  status downgraded to "Openings not confirmed".
- **review**: everything else. That includes:
  - any change to when, where, ages, sign-up or availability, and any cancellation;
  - removing a listing that hasn't ended;
  - a new source's first listing;
  - approximate or unannounced places;
  - anything the policy doesn't recognize.

"Validated" describes the form of a change (its dates, places, links and ages pass the rules),
never its content. Whether a listing describes the right event, in the organizer's own terms, is
only established by a person comparing it with the organizer's page. Every policy report says so.

A whole run is held for a person if any source failed or wasn't read completely, if its summary
is missing, or if it's bigger than the caps (`CAPS`).

**Evidence so far.** `scripts/backtest-policy.mts` replays the policy over every bot run in the
history, both merged runs and runs a later run replaced, and prints each verdict. On the 29 runs
up to 2026-11-24:

- **Routine level:** it would have published 1 run automatically. That run contained only
  confirmation dates, and none of those listings was later corrected.
- **Validated level:** it would have published 19 runs. It would also have rated a mislabeled
  listing as "validated": the Nov 23 run turned KFCB's "Anti-Litter TikToks" session into a
  "Litter Cleanup" with cleanup wording. A person caught it, and a code fix followed. Only an
  unrelated review item held that run back.

So new listings and wording changes are **not** safe to publish without a person. Validation
can't tell when a listing is the wrong *kind* of event. Enabling the routine level is a
separate decision, made only after more shadow runs agree.

## Automatic discovery

The daily check above only re-checks listings we already have. Discovery looks for ones we don't:
`.github/workflows/discovery.yml` runs `npm run catalog:discover` every Monday at 11:43 UTC and on
demand from the Actions tab. The guiding rule is that discovery may add coverage but never at the
cost of accuracy: when anything is unclear, it proposes nothing and says why.

**Sources** (`SOURCES` in `src/data/discovery-sources.ts`). Each is an organization's own page,
fetched only where its robots.txt allows, through the same polite fetcher as the daily check (one
request at a time per site, about 25 page requests a week in total).

| Source | How it's read | What happens to a find |
| --- | --- | --- |
| Trees Atlanta events calendar | Its event cards (title, "Sat Nov 21 \| 9am-12pm \| Place"), up to 3 pages | Weekend volunteer projects of a verified kind (planting, restoration, pruning, tree care) at a verified place are proposed |
| Chattahoochee Nature Center events | schema.org event data to find volunteer events, then each one's own page for its full list of dates | Habitat Restoration workdays are proposed, one listing per date |
| Keep Forsyth County Beautiful events | The event data Wix embeds in the page | Community Action Crew cleanups are proposed |
| Chattahoochee Riverkeeper cleanups | schema.org event data, plus each cleanup's own page | Proposes cleanups whose page states the youth rule and that the site is sent to registered volunteers ("Location shared after sign-up"); save-the-date pages go to review |
| NFCC and Dunwoody Nature Center volunteer pages | The names of the volunteer programs on the page | A name that isn't known is reported; ongoing roles are never listed automatically |

**How a find is judged**, in order (`src/lib/discovery/pipeline.ts`):

1. *Relevant?* It must match the source's volunteer wording, not be excluded (orientations,
   exhibits), and for Trees Atlanta be on a weekend. Rules in `discovery-ignore.ts` drop kinds
   we've decided not to list.
2. *Valid?* (`validate.ts`) Rejected outright: no readable date, a date that doesn't fall on the
   weekday the source names, already ended, ends before it starts, cancelled, a page that isn't an
   https link on the organization's own site, registration closed, or more than about 32 miles from
   Alpharetta. Sent to manual review: anything the source contradicts itself on, a start time
   before 6 AM or a duration over 12 hours (some event plugins publish the wrong UTC offset), a
   date more than 400 days out, a sign-up link on another site, no sign-up link where the event
   page isn't the place to sign up, and a place with no verified coordinates.
3. *Already listed?* (`matching.ts`) The same page on the same date is the same event, even under
   a new title (reported as a rename). Otherwise two events match only when they share an
   organizer and a date, start within 30 minutes of each other, and have nearly identical titles.
   "Tree Planting in Candler Park" and "Tree Planting in Grant Park" on the same morning are two
   events; the same project a week later is a series, not a duplicate.
4. *Can it be written up?* Each source has a `listing()` function that words the listing from
   facts the organization publishes. A kind of event nobody has verified goes to review instead.

**What's recorded.** Every field is one of: found on the source, missing (the source doesn't say),
unverified (hinted at but not clear enough to publish), or not applicable; the report lists them
per proposal. Ages are read only from explicit wording ("ages 13+", "under 16 must be accompanied
by an adult"), and the sentence is quoted in the report. Locations come from the source's own
coordinates, a source's fixed address, or that source's hand-checked `places`, never from a guess.
Places are per source: another organization's "Legacy Park" may be a different park. A source's
`areas` (confirmed official-boundary centers) give approximate locations for neighborhoods it names.
A source's `unannounced` rule lists a cleanup as "Location shared after sign-up" only when the
event's own page names no site and says both that the site is sent later and where it generally is.
**Sign-up is never marked open.** A proposed listing shows "Openings not confirmed" unless the
source says outright that the event is full or that registration hasn't opened.

**Review and publishing.** Nothing is published by the run. It opens or updates one pull request
(branch `automation/discovery`) that changes only `src/data/collected.json` and
`src/data/discovery-state.json`, with the full report as its description; a person checks each
proposal against its page and merges. It also keeps one issue, labelled `catalog-discovery`, listing
what needs a person: finds that couldn't be validated, new program names, and sources in trouble.
To clear an item, add the place to the source's `places` or the kind of event to the source's `listing()` (so it
can be proposed next time), or add an ignore rule (so it's left out). Don't edit `collected.json`
by hand: the next run would put it back.

**Keeping collected listings right.** Each run re-reads the sources. A changed date, time or title
updates the listing in place and keeps its ID, so students' saved lists still point at it. Ended
events are dropped. A listing whose source loaded completely but no longer shows it is flagged
first, and removed only if the next run doesn't find it either. A run with nothing new changes no
files, so it opens no pull request.

**Bulk-removal guard.** If a source loads but at least 3 of its current listings, and more than
half of them, are missing at once (`MASS_MISSING` in `src/lib/discovery/pipeline.ts`), that looks
like a page problem rather than a wave of cancellations. The read is treated as incomplete: nothing
is flagged or removed, and the source is reported as needing attention until a person checks the
page. Events that have ended don't count; they're dropped by date as usual.

**Audit trail.** Each bot commit says what it changed: discovery commits list every listing added,
updated, flagged or removed (with its source and the reason) and any source that wasn't read
completely; catalog-check commits list every change to `source-status.json`. Both link the run.
So `git log src/data/collected.json` is a record of why each listing came and went.

**When a source fails.** A failed request, a timeout, a robots.txt refusal, an anti-bot page or a
page whose structure changed is never read as "the events are gone": that source's existing
listings are left exactly as they are, and the problem is in the report and the issue. Anti-bot
checks are never worked around. `discovery-state.json` records each source's state (ok, failing,
blocked, changed, incomplete) and the date it began, and only changes when the state does.

**Adding a source.** The steps are at the top of `src/data/discovery-sources.ts`. In short: confirm
the page is official and permitted, pick an extractor, start in `review-only` mode, write
`listing()` only for kinds of opportunity you've verified, add verified places, add a fixture and
a test, then switch to `propose`.

**Limits.** Discovery proposes dated events only; ongoing roles need a person. It can't see open
spots anywhere (Trees Atlanta's and VolunteerHub's sign-up systems disallow automated visits), so
its listings never claim availability. Many Trees Atlanta projects are at parks that aren't among
its verified places yet, or in neighborhoods without a confirmed boundary center in its `areas`,
so they wait in the review issue until someone adds one.
Sites can change their markup or start blocking automated requests at any time; the run reports
that rather than guessing.
