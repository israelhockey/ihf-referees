# IHF Referees

Referee scheduling, tracking and pay for the Israel Ice Hockey Federation.

- **Refs** open their personal link → see open games → tap **Take it**. The **Me** tab shows their games, money this month and bonus progress (4 games = ₪100). Hebrew / English / Russian.
- **Admins** (Josh, Ofer, Tal) go to `#/admin` → weekly board (green = filled, red = open), assign refs, copy the WhatsApp message, send each ref their link, monthly pay table + CSV, and a Check tab for anything that doesn't match the website.
- **Daily sync** (GitHub Actions, ~05:15 Israel) reads ihfi.co.il: new/changed games, results, and the officials on each game sheet. **The website wins.**

## Rules built in
- A ref can drop a game up to 48h before (changeable in Settings); after that they must message Josh/Ofer.
- Can't take two spots on one game, a game within 90 minutes of another of theirs, or a game of a team they play/coach for.
- Only games marked final (by the website or an admin) are paid.

## Files
- `supabase/schema.sql`: database, rules, pay, ref and admin actions. Run once in Supabase SQL editor.
- `supabase/seed.sql`: this season's refs and games (from the spreadsheet + website).
- `scripts/sync.mjs`: the daily website reader.
- `src/`: the app (React + Vite). With no Supabase keys it runs in demo mode.

## Setup (one time)
1. Supabase → SQL editor → run `schema.sql`, then `seed.sql`, then the private phone-numbers file (not in this repo).
2. Supabase → Authentication → URL configuration: Site URL = the GitHub Pages address.
3. Supabase → Authentication → Users → invite each admin's email, then in SQL: `insert into admins(user_id, name) select id, 'Josh' from auth.users where email = '...';`
4. GitHub repo → Settings → Secrets → Actions: add `SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_KEY` (Supabase → Project settings → API keys).
5. GitHub repo → Settings → Pages → Source: GitHub Actions.
