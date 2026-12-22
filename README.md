# VolunLocate

**Find student volunteer opportunities near Alpharetta, Georgia.**

**Live site: [volunlocate.vercel.app](https://volunlocate.vercel.app/)**

VolunLocate gathers volunteer opportunities from local organizations' official websites into one searchable list. It's for students in Alpharetta and North Atlanta who want to find something nearby that they're old enough to do. Every listing links to the organization's own sign-up page, and there's no account to create.

![VolunLocate homepage showing opportunities near ZIP code 30009](docs/screenshot.png)

**Currently listing 29 opportunities from 19 organizations** (December 2026). The number changes as events pass and new ones are added.

## Features

- **Search by ZIP code**, with straight-line distances and results in date order
- **Filters** for date, distance, age, category and service hours, all stored in the URL so a search can be shared
- **Honest listing details:** age rules, sign-up status and when it was last confirmed. Anything the organization doesn't state is marked as unknown, not guessed
- **Saved opportunities and a volunteer-hours log** with CSV export, both kept in the browser
- **Responsive design** for phones and desktops

## How it works

Listings live in the repository as typed data, so there's no database. Scheduled GitHub Actions workflows help keep them current:

| Workflow | Schedule | What it does |
| --- | --- | --- |
| Catalog check | Daily | Rereads the official pages behind most listings and confirms the key details are still there. Anything that changed is flagged for review. |
| Discovery | Weekly | Reads selected organizations' event calendars, validates new events and opens a pull request. |
| Link check | Weekly | Tests the links on current listings and reports broken ones in an issue. |
| Monitor | Daily | Opens an alert if one of the other workflows fails or stops running. |

New listings are reviewed before they go live. The checkers follow each site's `robots.txt`, and a failed request never changes a listing. Listings that can't be checked automatically are reviewed by hand.

More detail: [docs/maintaining.md](docs/maintaining.md).

## Tech stack

- **App:** TypeScript, Next.js 16 (App Router), React 19, Tailwind CSS v4
- **Hosting and analytics:** Vercel
- **Automation and CI:** GitHub Actions

## Run it locally

Requires Node.js 22.18 or newer. No environment variables are needed.

```bash
git clone https://github.com/Garv0231/volunlocate.git
cd volunlocate
npm install
npm run dev
```

Then open <http://localhost:3000>.

## Tests

```bash
npm test                 # unit tests (Node's built-in test runner)
npm run typecheck        # TypeScript
npm run lint             # ESLint
npm run catalog:check    # validates the listing data
```

CI runs all four, plus a production build, on every pull request.

## What's next

- Add more organizations and opportunities around North Atlanta
- Connect more official calendars to weekly discovery
- Ask organizations to confirm their own listings

## About

Built by Garv Behl, a high school junior in Alpharetta, Georgia.
