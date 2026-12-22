# Makan Apa? 🍜

**Can't decide what to eat? Swipe or spin nearby food spots in Malaysia.**

[![Tests](https://github.com/jimmyytai0619/makan-picker/actions/workflows/ci.yml/badge.svg)](https://github.com/jimmyytai0619/makan-picker/actions/workflows/ci.yml)
[![Live app](https://img.shields.io/badge/live-eh--makan--apa.vercel.app-ff6f9c)](https://eh-makan-apa.vercel.app)

👉 **Try it:** https://eh-makan-apa.vercel.app (made for phones, works on laptops too)

<table>
  <tr>
    <td><img src="docs/screenshots/1-start.jpg" width="200" alt="Home screen: a pixel cat and dog lift the food cover to suggest a dish when tapped"></td>
    <td><img src="docs/screenshots/2-loading.jpg" width="200" alt="Loading screen with a catch-the-snacks mini game"></td>
    <td><img src="docs/screenshots/3-swipe.jpg" width="200" alt="Swipe cards for nearby restaurants"></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/4-spin-button.jpg" width="200" alt="After 2 likes, a Spin button appears above the buttons, with confetti"></td>
    <td><img src="docs/screenshots/5-roulette.jpg" width="200" alt="Pastel roulette wheel, with a Not this one button to take the winner off"></td>
    <td><img src="docs/screenshots/6-result.jpg" width="200" alt="The winner, with Google Maps, Waze and Share buttons"></td>
  </tr>
</table>

## Features

- **Two ways to decide:** 👆 **Swipe** (Tinder style: right = yum, left = nope) or 🎡 **Roulette** over every place nearby
- **Spin your picks:** after 2 likes, a *Spin* button appears (with confetti) so the wheel chooses between them
- **In a mall:** type its name to search only inside it, the mall and nearby, or only outside; floors show when the map has them
- **Closed? Pick another:** swap a place that turns out to be shut, no account needed
- **Not this one:** take the winner off the wheel and spin again; *Put it back* undoes it
- **Share:** send the winner with its map pin, or ask friends to choose from your picks
- **Exact location:** see your pin on a small map and drag it to where you'll be; GPS waits a few seconds for its sharpest reading
- **Real places near you:** type an area or use GPS; cafes, restaurants, fast food, bakeries and bubble tea from OpenStreetMap
- **Useful cards:** distance, address (or nearest road), cuisine, scheduled open / closed (Malaysia time), an exact coordinate pin plus a separate review search in Google Maps
- **Go there:** one tap opens directions in Google Maps or Waze
- **My Cafes:** paste cafes you saved on Instagram / Xiaohongshu and swipe or spin them too
- **Personal hiding:** hide a closed place for yourself only, with a *Hidden places* page to restore it
- **Remembered settings:** your last area, distance, craving and play style are ready next time; GPS is requested only when you tap it
- **Search recovery:** retry failed searches or reopen the last successful nearby results, labelled with their save time
- **Favourites and recent winners:** swipe right or save a favourite to keep places in the Library, revisit your last 20 different wheel winners, or exclude them from a new search
- **Fun while you wait:** a noodle-bowl loading screen with a catch-the-snacks mini game (and your best score)
- **Pastel candy design**, with "Reduce motion" respected for people who turn it on

## How it works

```mermaid
flowchart LR
  A[React app<br/>in the browser] -->|"SS15" → coordinates| N[Nominatim<br/>OSM address search]
  A -->|/api/places| P[Vercel function<br/>api/places.js]
  P -->|1st| O[Overpass<br/>3 free mirrors]
  P -.->|if all 3 fail| G[Geoapify<br/>backup]
  A -->|Google sign-in,<br/>saved lists| S[(Supabase<br/>Auth + Postgres)]
  A --> L[(Phone storage<br/>search settings,<br/>current picks, game score)]
  K[GitHub Action<br/>every day] -.->|keeps awake| S
```

| Part | Tool | Why |
|---|---|---|
| Screens | React 19 + Vite | Fast to build, made of small reusable pieces |
| Styling | Tailwind CSS v4 | Quick, consistent design |
| Backend | One Vercel serverless function | No server to look after; free plan |
| Map data | OpenStreetMap (Nominatim, Overpass) + Geoapify backup | Free, no Google bill |
| Accounts | Supabase (Google sign-in, Postgres, Row Level Security) | Each person can only read and change their own rows |
| Testing | Vitest (unit) + Playwright (phone-sized browser) | Both run on every pull request |
| Deploy | GitHub → Vercel | A merged pull request is live in about a minute |

- **Why a server in the middle?** Overpass rejects browser requests from the live site, but accepts server ones. The
  function also checks every input, tries the next mirror when one is busy, and lets Vercel's CDN
  cache answers for a day, so repeat searches are instant. If all three free Overpass mirrors fail, it asks Geoapify,
  which serves the same OpenStreetMap places.
- **Accounts:** "Sign in with Google" (Supabase Auth). Favourites, saved cafes, hidden places and recent winners are stored in the person's account (`user_places` table), so they follow them to any device. Row Level Security means each person can only read and change their own rows. Signed out, everything still works except saving. Lists kept on a phone before accounts existed are copied into the account at the first sign-in.
- **The roulette is honest:** the winner is picked first, then the exact rotation is calculated so the wheel stops on it.
  Tests check every wheel size from 1 to 25 and every pocket.

## Decisions (and trade-offs)

| Decision | Why | Trade-off |
|---|---|---|
| OpenStreetMap, not Google Places | Free, no credit card | No ratings or photos; the map rarely knows when a place closes (hence "Hide for me") |
| Geoapify as the last backup | In Nov 2026 all three free Overpass servers failed at once; Geoapify serves the same OSM data (same place ids) | Needs a free API key (`GEOAPIFY_API_KEY` in Vercel); free plan is 3,000 credits/day and asks for a "Powered by Geoapify" credit |
| Keep-alive job for Supabase | The free plan pauses a quiet database after ~1 week | A GitHub Actions run every day (`.github/workflows/keep-supabase-awake.yml`) |
| Own `/api/places` server function | Overpass blocks the live site's browser requests | A little more code, but also caching and a fallback |
| Lists in Supabase, per Google account | Lists follow you to any device; nothing personal is kept on the phone | Saving needs a sign-in; privacy page at `/privacy.html` |
| Hidden places are per person | One user cannot hide places for everyone (the Sep 2026 shared list could) | Each person hides closed places for themselves |

## Tech

React 19 · Vite · Tailwind CSS v4 · Vercel (hosting + serverless functions) · Supabase (Postgres) ·
OpenStreetMap (Nominatim + Overpass, Geoapify as backup) · Vitest · Playwright · GitHub Actions

## Engineering highlights

- **Automated tests** (Vitest unit tests and Playwright browser tests on a phone-sized screen), run by GitHub Actions on every pull request; Vercel builds a preview for each PR
- Every change goes through a branch, a pull request, the checks, a merge, and then a check of the **live** site
- Server input validation, safe links only (no `javascript:` URLs from map data), and no secrets in the browser
- Polite use of free services: a queue for Nominatim (max 1 request per second), caching, and only one retry when busy
- Swipe gestures with Pointer Events (touch, mouse and ← → keys), plus `aria-live` for screen readers

## Run it locally

```bash
npm install
npm run dev      # http://localhost:5173 (add -- --host to open it on your phone)
npm test         # run the tests
npm run build    # build like Vercel does
npm run test:e2e # mobile-layout browser regression tests (install Chromium first)
```

Signing in, favourites, saved cafes, hidden places and recent winners need the Supabase database (see `supabase/migrations/`). `/api/removed` only answers GET: the app never calls it, but the keep-awake GitHub job does, and it runs one tiny query so the free database stays awake.

## Environment variables

Set in Vercel → Settings → Environment Variables (Production and Preview). Run `vercel env pull .env.development.local` to use them with `npm run dev`; without them the app runs with no accounts.

| Name | Used by | What it does |
|---|---|---|
| `GEOAPIFY_API_KEY` | `api/places.js` | Optional. Turns on the Geoapify backup when every free Overpass server fails. Free plan, no card. |
| `VITE_SUPABASE_URL` | `src/services/supabase.js` (and `api/_removedStore.js`) | Supabase project address. Needed for sign-in and saved lists. |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | `src/services/supabase.js` | Supabase's public browser key (`sb_publishable_…`). Safe to expose: Row Level Security protects each person's rows. |
| `SUPABASE_URL` (or `NEXT_PUBLIC_SUPABASE_URL`) | `api/_removedStore.js` | Supabase address for the keep-awake ping in `/api/removed`. |
| `SUPABASE_SECRET_KEY` (or the older `SUPABASE_SERVICE_ROLE_KEY`) | `api/_removedStore.js` | Server-only Supabase key. Never sent to the browser. |
| `VERCEL` | `api/_removedStore.js` | Set by Vercel automatically; tells the server it is running on Vercel. |

## Project structure

```
api/            places.js (map search proxy) · removed.js + _removedStore.js (keep-awake ping for Supabase, GET only)
src/
  App.jsx       app state, search flow, which screen to show
  screens/      Filter · Swipe · Picks · Roulette · Result · Saved (My Cafes) · Removed · Library
  components/   RestaurantCard · SwipeableCard · LoadingScreen · Confetti · AccountBar (sign-in) · …
  hooks/        useAccount (who is signed in + their lists) · usePlaceAddress · useOpeningStatus
  services/     osm.js (all map calls) · supabase.js · userLists.js (lists in Supabase)
  utils/        pure, tested helpers (roulette maths, swipe, address, likes, …)
supabase/       migrations/ (database tables) · tests/ (security check) · config.toml (sign-in URLs)
public/         privacy.html
docs/           notes on how it was built
```

## Behind the scenes

- [`docs/PROGRESS.md`](docs/PROGRESS.md): my development notes, step by step
- [`docs/HOW-IT-WORKS.md`](docs/HOW-IT-WORKS.md): the full guide (one search followed through every file)
- [`docs/NOTES.md`](docs/NOTES.md): my first notes from Phase 1

Started on 10 Sep 2026 by [@jimmyytai0619](https://github.com/jimmyytai0619).

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright).
