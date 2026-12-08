# LifeOS – Personal Life Planner & Tracker

A single-page app to plan your day hour by hour, record what actually happened, and track food, water, weight, exercise, sleep, goals and any custom metric. A small Node server handles accounts and stores each account's data: in local files, or in S3 when deployed to AWS Amplify.

## Run

```bash
npm install
npm run build && npm start   # app + server, http://localhost:4310
npm start & npm run dev      # development: server on 4310, app on http://localhost:5173 (proxies /api)
# Port taken? Use the same PORT for both: PORT=4400 npm start & PORT=4400 npm run dev
npm test                     # calculation, validation and server tests (Node's built-in runner)
```

## Data

- Sign up / sign in with a username and password. Locally the server keeps everything in `server/data/` (or `LIFEOS_DATA`); with `LIFEOS_BUCKET` set, in that S3 bucket instead. Either way: `users.json` (usernames and scrypt password hashes), `<account id>.json` (that account's data) and `secret` (signs the 30-day session cookie; deleting it signs everyone out). Back up that folder, or turn on versioning for the bucket.
- There is no password reset. Use **Settings → Export backup** regularly.
- Every save sends the whole data with its revision number; the server refuses a save from a stale tab or device instead of overwriting newer data. Writes are conditional (S3 `If-Match`), so this also holds across several server instances.
- Data saved in the browser by older versions (`localStorage` key `lifeos`, plus `lifeos:<id>` profiles) is offered to the first account that signs in with no data, then removed from the browser.
- Use HTTPS (e.g. a reverse proxy) if the server is reachable beyond your own machine; passwords and cookies are otherwise sent in plain text.
- Imports are validated before anything is replaced, and your current data is downloaded first.
- The stored format has a `version`. When the shape changes, bump `VERSION` and add a step to `migrations` in `src/services/storage.ts`; old data and backups are upgraded on load and on import.

## Deploy to AWS Amplify

Amplify serves the built files from its CDN and runs the server (bundled by `npm run build:amplify`) for `/api/*` and `/`. Server instances can only write to `/tmp` and come and go, so data lives in S3. Config: `amplify.yml` (build) and `deploy-manifest.json` (routes, Node 24 runtime).

1. **Git:** push this project to GitHub, GitLab, Bitbucket or CodeCommit. Amplify deploys server apps only from a repository.
2. **S3 bucket:** create one in the region you will use, with *Block all public access* on. Turn on versioning, so an overwritten or deleted file can be recovered.
3. **IAM role** for the server. Trust policy: service `amplify.amazonaws.com` may `sts:AssumeRole`. Permissions:
   ```json
   {
     "Version": "2012-10-17",
     "Statement": [
       { "Effect": "Allow", "Action": ["s3:GetObject", "s3:PutObject"], "Resource": "arn:aws:s3:::YOUR-BUCKET/*" },
       { "Effect": "Allow", "Action": "s3:ListBucket", "Resource": "arn:aws:s3:::YOUR-BUCKET" }
     ]
   }
   ```
   `s3:ListBucket` matters: without it S3 answers "access denied" instead of "not found" for a new account's empty data, and sign-up fails.
4. **Amplify console:** *Create new app* → connect the repository and branch (it picks up `amplify.yml`). Then:
   - *Environment variables:* `LIFEOS_BUCKET` = the bucket name, `LIFEOS_REGION` = its region (e.g. `eu-west-1`).
   - *App settings → IAM roles → Compute role:* attach the role from step 3 to the branch.
5. **Deploy** (push, or *Redeploy this version* after changing settings). Open the `*.amplifyapp.com` URL and create an account.

Moving existing local accounts: `aws s3 cp server/data/ s3://YOUR-BUCKET/ --recursive --exclude "*.tmp"` (includes `secret`, so existing sign-ins stay valid).

## How it fits together

- `src/types.ts`: all data shapes.
- `server/index.ts`: accounts, sessions, storage (files or S3), and serving `dist/`. `server/start.ts` runs it locally; `server/amplify.ts` is the Amplify entry.
- `src/services/storage.ts`: defaults, validation, migrations (shared with the server). `src/services/api.ts`: calls to the server.
- `src/modules/auth/Auth.tsx`: sign-in screen; loads the account's data before the app opens.
- `src/services/calc.ts`: every number shown (day and period stats, goals, insights) is calculated here from raw entries; nothing derived is stored.
- `src/store.tsx`: one React context with the data, plus a single shared entry dialog (`open({ kind, init })`).
- `src/modules/*`: one folder per page. `src/components/forms/*`: all entry forms.

Design choices that keep it small:

- Sleep and exercise are activities whose category "counts as" sleep or exercise, so new categories (Cycling, Yoga…) feed those stats without code changes.
- Body measurements are preset custom trackers; any tracker you add appears on the dashboard, in goals and in reports.
- Daily targets (water, calories, protein, weight) are goals, so each target has one source of truth.
