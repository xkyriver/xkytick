# XkyTick · Setup, configuration, tests and recovery

This file covers running XkyTick locally, configuring it without exposing secrets, testing it, publishing it once the owner authorizes that, and recovering from failures. The product rules are in [REQUIREMENTS.md](REQUIREMENTS.md). The evidence for each acceptance criterion is in [VERIFICATION.md](VERIFICATION.md).

## What runs where

| Part | Technology | Location |
| --- | --- | --- |
| PWA for the parent and the child | Svelte 5, TypeScript, Vite | `src/` (screens in `src/ui/`) |
| Landing page (`/` and `/pt/`; the app is at `/app/`) | HTML, CSS, a little TypeScript | `index.html`, `pt/index.html`, `src/landing/`, `public/landing-redirect.js` |
| Service worker (Web Push, app shell) | plain JS | `public/sw.js` |
| API, sign-in, live updates | Cloudflare Worker | `worker/index.ts`, `worker/auth.ts` |
| Family state, timers, ledger, alerts | one Durable Object with SQLite per family | `worker/family.ts` |
| Business rules (shared by the Worker and the tests) | TypeScript, synchronous SQL | `src/server/engine.ts`, `src/server/schema.ts`, `src/domain/` |

The engine never uses the device clock. Every deadline, alert and posting is computed on the server and driven by a single Durable Object alarm.

## Environments

| Environment | What it is for | Address and data | Sign-in and alerts |
| --- | --- | --- | --- |
| Lab | Automatic checks and trying things alone. Starts empty, deletes its data when it ends | This computer only | Simulated Google and push service; no account, key or `.dev.vars` needed |
| QA | Trying a version on real phones before the family gets it. Fictional data only | `https://xkytick-qa.xkyriver.com`, Worker `xkytick-qa`, its own Durable Object (**not published yet**) | Real Google and real alerts, with keys of its own |
| Production | The family | `https://xkytick.xkyriver.com`, Worker `xkytick` | Real |

The usual path of a change is lab, then QA, then production. Each publication needs the owner's explicit go-ahead.

```bash
npm run verify
```

`npm run verify` needs no preparation. It runs the types, the unit tests, the end-to-end run and the whole-system tests in the lab, in under a minute. The lab runs the bundle `wrangler deploy` would publish and answers every outbound call itself; a call it does not know fails the check. It cannot show how a real iPhone behaves (sound, locked screen, Safari): that is what QA is for.

```bash
npm run lab
```

`npm run lab` keeps an empty lab open at http://127.0.0.1:8797 with the local parent sign-in, until Ctrl+C.

The landing page's pictures come from the app's themes and its share cards from `scripts/og/`. Run these again after changing a theme or the cards' text, and commit the result:

```bash
node scripts/landing-art.mjs
```

```bash
scripts/og/render.sh
```

## Requirements

- Node.js 22 or later (the tests use `node:sqlite`).
- npm.
- A Chromium-based browser for the end-to-end script (any local install; set `CHROMIUM` to its path).
- A Cloudflare account only for publishing. Local development needs no account.

## Local development

```bash
npm install
```

```bash
cp .dev.vars.example .dev.vars
```

Fill `.dev.vars` (never commit it; `.gitignore` excludes it):

| Key | Local value |
| --- | --- |
| `SESSION_SECRET` | any long random string, for example `openssl rand -base64 48` |
| `DEV_LOGIN` | `true` enables the "Local test: sign in as parent" button, without Google |
| `ALLOWED_PARENT_EMAILS` | empty locally; a comma-separated list in production |
| `GOOGLE_CLIENT_SECRET` | empty locally unless you test the real Google sign-in |
| `VAPID_PRIVATE_JWK`, `VAPID_PUBLIC_KEY` | output of `npm run vapid` (local keys only) |

Run the app and the Worker together on http://127.0.0.1:8796:

```bash
npm run dev:worker
```

This builds the PWA into `dist/` and starts `wrangler dev` with a local Durable Object. The local data lives in `.wrangler/state/`. To start from an empty family, stop the server and delete that folder.

`npm run dev` serves only the PWA with hot reload (port 5176). It needs the Worker running for the API.

Phones on the same network cannot use alerts against a plain `http://` LAN address: Web Push and the service worker need a secure origin. Test alerts on a published test installation.

## Configuration

Plain settings live in `wrangler.jsonc` under `vars`:

| Variable | Meaning |
| --- | --- |
| `GOOGLE_CLIENT_ID` | OAuth client id of the parent sign-in (public) |
| `VAPID_PUBLIC_KEY` | public Web Push key (public) |
| `PUSH_CONTACT` | contact URL sent to push services (`https://` or `mailto:`) |
| `FAMILY_NAME` | name of the Durable Object of the installation's own family |
| `MAX_FAMILIES` | how many other families may register; `"0"` for none |
| `JURISDICTION` | where the data of the other families is kept (`"eu"`); must not change once one has registered |
| `DEV_LOGIN` | must stay `"false"` in any published installation |
| `PARENT_REBIND` | `"false"`; set to `"true"` only for one sign-in during recovery (see Recovery) |

Secrets are set with Wrangler and never written to the repository:

```bash
npx wrangler secret put SESSION_SECRET
```

```bash
npx wrangler secret put GOOGLE_CLIENT_SECRET
```

```bash
npx wrangler secret put ALLOWED_PARENT_EMAILS
```

```bash
npx wrangler secret put VAPID_PRIVATE_JWK
```

Generate the production VAPID pair with `npm run vapid` on the owner's machine. Put the private JWK in the secret and the public key in `wrangler.jsonc`. Changing the VAPID pair invalidates every existing subscription; each device must turn alerts on again.

### Google sign-in for the parent

1. In Google Cloud Console, create an OAuth client of type "Web application".
2. Authorized redirect URI: `https://<test-domain>/auth/callback`.
3. Scopes: `openid` and `email` only.
4. Put the client id in `GOOGLE_CLIENT_ID` and the secret in `GOOGLE_CLIENT_SECRET`.
5. Put the allowed parent addresses in `ALLOWED_PARENT_EMAILS`.

The first successful parent sign-in binds that Google account to the family. From then on only that account can sign in as the parent, even if other addresses are on the allowlist. An address outside the list is always refused.

### Other families

`ALLOWED_PARENT_EMAILS` names the parent of the installation's own family. Any other Google account may create a family of its own while registrations are open. They start closed; that parent opens and closes them in Settings → New families, without a new publication. Before opening them:

1. Make the contact address in the privacy policy and the terms receive mail (`privacy@xkytick.xkyriver.com`; another installation needs its own address and its own texts in `privacy/`, `terms/` and `pt/`). Here Cloudflare Email Routing forwards it to the owner: a literal rule in the zone, plus the three MX records and the SPF record on the subdomain, added on 28/12/2026 as ordinary DNS records. The owner confirmed that a test message arrived (28/12/2026). Do the same for `support@xkytick.xkyriver.com`, used by «Report a problem» (`src/lib/report.ts`) and the page footers: send a message from another account and see it arrive before publishing.
2. In Google Cloud Console, set the app's audience to External and publish it (“In production”), with the addresses of the landing page, the privacy policy and the terms. Done here on 28/12/2026. The app requests no sensitive scope, so only the branding needs verifying, for the sign-in screen to show the name and logo: upload the logo (`public/icon-512.png` at 120 × 120), then Verify branding and Publish branding. Google approved it the same day, in about a minute. Changing the name, logo or addresses there may need it again.
3. Have the texts reviewed: they cover data about children.
4. Say who answers for the data. Create `.env.local` in the project folder, on the computer that publishes, with one line: `XKYTICK_CONTROLLER="Full name"`. The four legal pages show it. Git ignores the file, so the name is on the site but never in the repository. Without it local builds say `xkyriver`, and `npm run deploy` refuses to publish.

When the terms or the policy change in a way that matters, tell the parents before it applies:

1. Publish the new text on the public pages, saying from what day it applies, and set `TERMS_CHANGE` in `src/lib/terms.ts` with that day and a sentence in both languages. Every parent sees it in the app until they tap «I have read it».
2. When the day comes, set `TERMS_VERSION` to the same date and publish. Leave `TERMS_CHANGE` as it is for those who have not opened the app yet.

A task from start to review writes about 80 rows (measured in the lab, 28/12/2026). The free plan allows 100,000 a day for the whole Cloudflare account, so about 1,200 tasks a day for all families together, less what other apps use. Past it, every family gets errors until midnight UTC; nothing is charged.

## Tests

```bash
npm run check
```

```bash
npm test
```

```bash
CHROMIUM=/usr/bin/chromium npm run e2e
```

- `npm run check` type-checks the PWA, the Worker and the tests.
- `npm test` runs the engine and domain tests (Vitest, in-memory SQLite, fake clock, simulated push service), plus the check that every interface string has a pt-PT translation.
- `npm run e2e` drives two browser profiles against `npm run dev:worker`: parent on a desktop viewport in en-US, child on an iPhone X sized viewport in pt-PT. It needs an empty local family (delete `.wrangler/state/` first). Screenshots go to `e2e-evidence/` (PNG files are not committed).

All test data is fictional ("Pip", "Juno", fake push endpoints). No test sends a real push.

## Publishing QA

QA shares no data, secret or key with production. The QA build shows a banner on every screen and installs as "XkyTick QA". First time only, once authorized:

1. In Google Cloud Console, create a separate OAuth client with the redirect URI `https://xkytick-qa.xkyriver.com/auth/callback`. Put its id in `env.qa.vars.GOOGLE_CLIENT_ID` of `wrangler.jsonc`.
2. Generate a new pair with `npm run vapid`. Put the public key in `env.qa.vars.VAPID_PUBLIC_KEY`.
3. Set the four secrets with `npx wrangler secret put <NAME> --env qa`, using new values, not production's.
4. Publish:

```bash
npm run deploy:qa
```

Always pass `--env qa` to any other Wrangler command meant for QA; without it the command acts on production.

## Publishing production

Publishing requires the owner's explicit authorization. The route is the custom domain in `wrangler.jsonc`; `workers_dev` is `false`, so there is no other address. For another installation:

1. Set the route for the agreed host in `wrangler.jsonc`, for example `"routes": [{ "pattern": "<host>", "custom_domain": true }]`.
2. Set the four secrets and the public vars listed above.
3. Run `npm run verify`.
4. Give the version a new number, below, then commit and push to `main`.
5. Run `npm run deploy`.
6. Send the new tag to GitHub: `git push origin v<version>`.
7. Open `https://<host>/`, sign in with an allowed Google account, create the child's profile and pair the child's phone.

### Version numbers

Every publication has its own number, MAJOR.MINOR.PATCH: PATCH for fixes, MINOR for new features.

1. Run `npm version patch --no-git-tag-version` or `npm version minor --no-git-tag-version`.
2. Add the version to `CHANGELOG.md` and, in plain words and both languages, to the top of `src/lib/news.ts`. A fix that nobody notices in the app stays out of the news.

`npm run deploy` runs `npm run verify` first and stops if a check fails. It also stops before building if the number is not newer than the last tag, if the changelog entry is missing (or the news, for a new feature), if nobody is named on the legal pages, or if the tree is not `main`, committed and pushed. After a successful deploy it creates the tag locally. If only the tag failed, run `node scripts/release.mjs tag`. Going back to an earlier build with `npx wrangler rollback` does not need a new number. QA (`npm run deploy:qa`) is not checked.

Everything stays inside the Workers Free plan: Durable Objects with SQLite storage, static assets and Web Push are free at this family's usage. Do not enable paid plans. Check usage in the Cloudflare dashboard after the first week.

### Installing on the phones

- iPhone (child and parent): open the address in Safari, Share → Add to Home Screen, open XkyTick from the icon, then pair (child) or sign in (parent). Turn alerts on inside the installed app. iOS 16.4 or later.
- Android: open in Chrome, install from the menu or the prompt, open from the icon, turn alerts on.
- Computer: any current browser. Alerts are optional; the parent can manage everything from the computer.

## Data migrations

The schema version is stored in the `meta` table and applied by `migrate()` in `src/server/schema.ts` when the Durable Object starts. To change the schema, append a new step to `MIGRATIONS`. Never edit a step that has already run in a published installation. Each step runs in a transaction.

## Recovery

| Situation | What to do |
| --- | --- |
| A balance looks wrong | Settings → Data → Check balances. It recomputes every balance from the movements. If it reports a difference, export the data before anything else and report it. |
| Routine backup | Settings → Data → Export the family data (JSON). It has the profiles, tasks, decisions, ledger, schedules and pending jobs. It has no sessions, devices, invitations or push subscriptions. |
| Restore into a new installation | Sign in as parent on an installation with no profiles, Settings → Data → Restore a copy into this empty installation, pick the JSON file. Balances, states and the next scheduled events come back. Devices must be paired again and alerts turned on again. Restoring into an installation that already has profiles is refused. |
| A family lost data by mistake, up to 30 days ago | See «Going back to an earlier moment» below. |
| A phone is lost | Settings → Devices → Remove access. Its session stops at once and it receives no more alerts. |
| The child's phone stopped getting alerts | Settings → Devices shows "push expired" when the push service dropped the subscription. Open the child's app and turn alerts on again. |
| The parent's Google account is lost | Put the new address in `ALLOWED_PARENT_EMAILS`, set `PARENT_REBIND` to `"true"` in `wrangler.jsonc`, deploy, sign in once with the new account, then set it back to `"false"` and deploy again. The new account becomes the parent and every old parent session ends. Data is kept. |

### Going back to an earlier moment

Cloudflare keeps 30 days of history of each family's database and lets the owner of the account download it as it was at a given moment. That only reads: the live family is not touched or woken up. Do it only when the family asks, or for your own.

1. Get the family's code: Settings → Data, on the parent's app. The installation's own family is `family`.
2. Download the moment before the mistake, in UTC, to a private folder outside this project. It needs [Cloudflare's `cf` tool](https://developers.cloudflare.com/durable-objects/observability/export-database/), version 1.2.0 or later, signed in to the account with `npx cf@latest auth login`. On the consent page choose «Edit Permissions», «Read only», and add only «Workers Scripts Write», which the download needs. Registered families use `--jurisdiction eu`; the installation's own family uses `none`.

```bash
npx cf@latest durable-objects export --worker xkytick --class FamilyObject --name FAMILY_CODE --jurisdiction eu --timestamp 2026-12-30T18:00:00Z --output ~/recovery/family.sqlite
```

3. If it answers `incomplete: true`, choose another moment. The last few changes before the moment may be missing.
4. Turn the file into a copy. The tool checks the ledger, restores the copy into an empty family in memory and shows the balances. If anything does not add up it writes nothing.

```bash
npm run recover -- ~/recovery/family.sqlite ~/recovery/copy.json
```

5. Confirm the balances with the family, and export its present data too (Settings → Data), in case the moment was the wrong one.
6. Put it back:
   - **Registered family**: hand the parent the copy. They erase the account, register again (registrations must be open) and restore the copy in Settings → Data.
   - **The installation's own family**: change `FAMILY_NAME` in `wrangler.jsonc` to a new name, publish, sign in and restore the copy. The old family stays as it was under the old name; putting the name back undoes the recovery.
7. Pair the devices again, then delete the downloaded file and the copy, and end the session with `npx cf@latest auth logout`.

Everything after the chosen moment is lost, and whatever was erased after it comes back: a child erased since then has to be erased again.

## Rollback

Cloudflare keeps previous Worker versions:

```bash
npx wrangler deployments list
```

```bash
npx wrangler rollback
```

A rollback restores the code, not the data. If a release ran a new migration, roll back only to a version that knows that schema, or restore an export into a fresh installation.
