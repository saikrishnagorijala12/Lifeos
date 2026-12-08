# LifeOS – Personal Life Planner & Tracker

A single-page app to plan your day hour by hour, record what actually happened, and track food, water, weight, exercise, sleep, goals and any custom metric. A small Node server (no dependencies) handles accounts and stores each account's data.

## Run

```bash
npm install
npm run build && npm start   # app + server, http://localhost:4310
npm start & npm run dev      # development: server on 4310, app on http://localhost:5173 (proxies /api)
# Port taken? Use the same PORT for both: PORT=4400 npm start & PORT=4400 npm run dev
npm test                     # calculation, validation and server tests (Node's built-in runner)
```

## Data

- Sign up / sign in with a username and password. The server keeps everything in `server/data/` (or `LIFEOS_DATA`): `users.json` (usernames and scrypt password hashes), `<account id>.json` (that account's data) and `secret` (signs the 30-day session cookie; deleting it signs everyone out). Back up that folder.
- There is no password reset. Use **Settings → Export backup** regularly.
- Every save sends the whole data with its revision number; the server refuses a save from a stale tab or device instead of overwriting newer data.
- Data saved in the browser by older versions (`localStorage` key `lifeos`, plus `lifeos:<id>` profiles) is offered to the first account that signs in with no data, then removed from the browser.
- Use HTTPS (e.g. a reverse proxy) if the server is reachable beyond your own machine; passwords and cookies are otherwise sent in plain text.
- Imports are validated before anything is replaced, and your current data is downloaded first.
- The stored format has a `version`. When the shape changes, bump `VERSION` and add a step to `migrations` in `src/services/storage.ts`; old data and backups are upgraded on load and on import.

## How it fits together

- `src/types.ts`: all data shapes.
- `server/index.ts`: accounts, sessions, per-account data files, and serving `dist/`.
- `src/services/storage.ts`: defaults, validation, migrations (shared with the server). `src/services/api.ts`: calls to the server.
- `src/modules/auth/Auth.tsx`: sign-in screen; loads the account's data before the app opens.
- `src/services/calc.ts`: every number shown (day and period stats, goals, insights) is calculated here from raw entries; nothing derived is stored.
- `src/store.tsx`: one React context with the data, plus a single shared entry dialog (`open({ kind, init })`).
- `src/modules/*`: one folder per page. `src/components/forms/*`: all entry forms.

Design choices that keep it small:

- Sleep and exercise are activities whose category "counts as" sleep or exercise, so new categories (Cycling, Yoga…) feed those stats without code changes.
- Body measurements are preset custom trackers; any tracker you add appears on the dashboard, in goals and in reports.
- Daily targets (water, calories, protein, weight) are goals, so each target has one source of truth.
