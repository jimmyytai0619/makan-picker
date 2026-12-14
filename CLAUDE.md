# makan-picker

## Hosting and data access
- **Vercel:** use the `vercel` CLI. The live address is `eh-makan-apa.vercel.app`; the old `makan-picker.vercel.app` still serves the same app (the Vercel project is still named `makan-picker`). The repo is linked (`.vercel/`, team `jimmyytai0619s-projects`) and logged in. The claude.ai Vercel connector answers 403 for this team even after approval.
  - Runtime logs keep only 30 min (Hobby plan): reproduce the request, then `vercel logs --environment production --query '<text>'`.
  - Preview URLs are behind Vercel login: test them with `vercel curl <url>/<path> --yes`.
- **Supabase:** project `makan-picker`, ref `dsglmibryexsyjdyalfi`, in the owner's own org. Keys are set by hand in Vercel; never reconnect the Vercel Supabase integration (removing it deleted the old database in Nov 2026).
  - Read status from `supabase projects list`. Its REST URL answers 401 even when the project is dead.
  - `supabase login` needs a TTY: ask the owner to run it in Terminal.
- **Accounts:** Google sign-in via Supabase Auth; each person's favourites, saved cafes, hidden places and recent winners are rows in `user_places`, read and written from the browser (`src/services/userLists.js`) and protected by Row Level Security. Schema: `supabase/migrations/`; security test: `supabase/tests/rls_user_places.sql`; auth URLs: `supabase/config.toml` (`supabase config push`). The owner doesn't want personal lists on phones: only search settings, current picks, the game score and Supabase's own sign-in session stay in localStorage.
- `/api/removed` (name is historical) only answers GET (and HEAD, for uptime checkers): it pings `user_places` once and returns `{"shared":true}`. The app never calls it; `.github/workflows/keep-supabase-awake.yml` calls it every day to keep the free database awake. The old `removed_places` table is no longer read or written.
- `supabase db query --remote=<ref>` and `supabase config push` need `--yes` for writes; ask the owner first.

## Map search
`api/places.js` tries 3 free Overpass mirrors, then Geoapify (`GEOAPIFY_API_KEY`, free plan, 3,000 credits/day, 1 + 1 per 20 places). Overpass is often down: before blaming the code, run one query against each mirror with curl. A new place type needs an entry in both `PLACE_TYPES` and `GEOAPIFY_CATEGORIES` (a test enforces it).

## Owner
Beginner: explain in plain words, and give Terminal steps for anything they must run themselves.
