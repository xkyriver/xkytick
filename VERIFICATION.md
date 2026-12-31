# XkyTick · Verification and review hand-off

State on 31 December 2026, version 0.15.0. The installation runs Worker bcf3d620 (published 31/12/2026, interface `app-56xjf026.js`, commit 03e84be), which includes the review-01 fixes (F1–F4, below). This file maps every acceptance criterion in [ACCEPTANCE_CRITERIA.md](ACCEPTANCE_CRITERIA.md) to its evidence and lists what is still unverified. Setup and commands are in [SETUP.md](SETUP.md). Implementation decisions and open questions are in [DECISIONS.md](DECISIONS.md).

## Kinds of evidence

| Kind | What it proves | Where |
| --- | --- | --- |
| **Automated** | Business rules through the real engine and schema, with in-memory SQLite, a fake clock and a simulated push service | `npm test`: `src/server/acceptance.test.ts`, `src/domain/*.test.ts`, `src/lib/i18n/pt.test.ts` |
| **Simulation** | The PWA screens and the Worker with a local Durable Object, in two browser profiles (parent desktop en-US, child iPhone X viewport pt-PT), live updates, offline cases | `npm run e2e` (`scripts/e2e.mjs`), screenshots in `e2e-evidence/` |
| **Local server check** | Worker routes, origin checks, export and restore on the real Durable Object runtime | `wrangler dev` and curl, recorded below |
| **Physical** | Installation, sound, background push with the screen locked, real networks | Pending. Record on each phone the Worker version tested (bcf3d620 today) and the version shown in the parent's Settings (0.15.0, 03e84be) |

A browser simulation never proves background reception on a locked phone.

## Results of this hand-off

| Command | Result |
| --- | --- |
| `npm run check` | 0 errors, 0 warnings (PWA, Worker and tests) |
| Owner's check of 0.12.2 on the iPhone, 31/12/2026 | Everything worked as expected |
| Registrations opened by the owner, 31/12/2026, on 0.12.2 | Checked as a visitor in Chromium: the landing page in both languages invites people to create a family, the app's start screen says the same, and the sign-in button reaches Google's page with the app's name. `/api/registrations` says open; without a session, reading a family, registering and the owner's switch answer 401. No errors in the console or in the few requests seen in the server log. Not checked: registering a family to the end on the live site |
| Rehearsal of the recovery on the owner's family, 31/12/2026 (owner's authorisation, `cf` 1.4.0) | Two moments downloaded from Cloudflare's history, 30/12 18:00 and 31/12 21:30 UTC, both `incomplete: false`. `npm run recover` accepted both: ledger and balances add up and each copy restores into an empty family in memory, the older one after conversion from its earlier schema. The balance of the second matches the parent's screen of that evening. Only read: the live family was not changed. The files were deleted and the session of the tool ended |
| Publication of 0.15.0, 31/12/2026 (`npm run deploy`, owner's authorisation), registrations open | Worker version bcf3d620 on xkytick.xkyriver.com, tag `v0.15.0`. The deploy ran `npm run verify` first (OK in 67 s), and the GitHub workflow passed on 03e84be. Every page, script and style matched the local build six reads in a row. Eight addresses answered as expected with the security headers, `version.json` names 0.15.0 and both privacy pages have the new sentence. The server log showed nine requests on this version, all without errors. Not checked: the family's code on a real phone, and the download from Cloudflare's history |
| Publication of 0.14.0, 31/12/2026 (`npm run deploy`, owner's authorisation), registrations open | Worker version 1a5c0b86 on xkytick.xkyriver.com, tag `v0.14.0`. The deploy ran `npm run verify` first (OK in 52 s), and the first run of the GitHub workflow passed on a565689. After two reads with older files, every page, script and style matched the local build six reads in a row. Fourteen addresses have the security headers, `version.json` is served with `no-store` and names 0.14.0, the site map has six pages. Five requests watched in the server log on this version had no errors |
| Owner's check of 0.13.0 on the iPhone, 31/12/2026 | Everything worked as expected, the problem report by email included |
| Publication of 0.13.0, 31/12/2026 (`npm run deploy`, owner's authorisation), registrations open | Worker version 83293dda on xkytick.xkyriver.com, tag `v0.13.0`. Every page, script and style matched the local build of 593a42c six reads in a row. The six public pages link to the support address, the manifest `id` is `/app/`, pages answer 200, `/api/registrations` says open, `/api/state` without a session answers 401. No request reached the server log in the 45 seconds it was watched |
| Publication of 0.12.2, 31/12/2026 (`npm run deploy`, owner's authorisation), registrations closed | Worker version 6fcf80ab on xkytick.xkyriver.com, tag `v0.12.2`. Every page, script and style matched the local build of 7e3eb4d six reads in a row. The six security headers are on pages, files, API answers, the sign-in redirect and the error page. Six pages opened in Chromium without a policy error in the console. The few requests seen in the server log had no errors |
| Publication of 0.12.1, 31/12/2026 (`npm run deploy`, owner's authorisation), registrations closed | Worker version 08176db9 on xkytick.xkyriver.com, tag `v0.12.1`. Every page, script and style matched the local build of e374b5d six reads in a row. Pages answer 200, `/api/registrations` says closed, `/api/state` without a session answers 401. The few requests seen in the server log had no errors |
| Publication of 0.12.0, 31/12/2026 (`npm run deploy`, owner's authorisation), registrations closed | Worker version 6d056858 on xkytick.xkyriver.com, tag `v0.12.0`. Every page, script and style matched the local build of 34898af six reads in a row. The name of who answers for the data is on the four legal pages, not on the app or the landing pages, and not in the repository. Pages answer 200, `/api/registrations` says closed, `/api/state` without a session answers 401. The few requests seen in the server log had no errors |
| Owner's check of 0.11.0 on the iPhone, 31/12/2026 | The task search worked as expected |
| Publication of 0.11.0, 31/12/2026 (`npm run deploy`, owner's authorisation), registrations closed | Worker version 92602aae on xkytick.xkyriver.com, tag `v0.11.0`. Every page, script and style matched the local build of 65dabf9 six reads in a row. App, landing and legal pages answer 200, `/api/registrations` says closed, `/api/state` without a session answers 401. The few requests seen in the server log had no errors |
| Owner's check of 0.10.0, 31/12/2026 (reported by the owner) | Physical, iPhone: the library's boards worked as expected |
| Publication of 0.10.0, 31/12/2026 (`npm run deploy`, owner's authorisation), registrations closed | Worker version 06eae0a8 on xkytick.xkyriver.com, tag `v0.10.0`. In the first three reads some files still differed; then every page, script and style matched the local build of f62cf0f six reads in a row. App, landing and legal pages answer 200, `/api/registrations` says closed, `/api/state` without a session answers 401. The few requests seen in the server log had no errors |
| Owner's check after 0.9.0, 31/12/2026 (reported by the owner) | Physical, iPhone: after the conversion the balances are the same as before |
| Publication of 0.9.0, 31/12/2026 (`npm run deploy`, owner's authorisation), registrations closed | Worker version 1d993cf2 on xkytick.xkyriver.com, tag `v0.9.0`. Every page, script and style matched the local build of 2c00877 six reads in a row (`404.html` checked at a missing address). App, landing and legal pages answer 200, `/api/registrations` says closed, `/api/state` without a session answers 401. The owner then confirmed the balances (row above) |
| Publication of 0.8.2, 31/12/2026 (`npm run deploy`, owner's authorisation), registrations closed | Worker version 89e13e0b on xkytick.xkyriver.com, tag `v0.8.2`. Every page, script and style matched the local build of 0306fe2 six reads in a row. App, landing and legal pages answer 200, `/api/registrations` says closed, `/api/state` and `/api/registrations/settings` answer 401 without a session, `/auth/dev` 404, `/auth/login` goes to Google. Not seen: the change of language on the live site |
| Owner's rehearsal of a new family, 29–31/12/2026 (published 0.8.1, reported by the owner) | The owner opened registrations, and another real Google account created a family; the owner then had a parent and a child of it open in two browsers. Registrations were closed again. Found: the ready-made tasks stayed in English after changing to Portuguese, fixed in 0.8.2. Not reported yet: a whole task, the separation from the owner's family, erasing the account |
| Publication of 0.8.1, 29/12/2026 (`npm run deploy`, owner's authorisation), registrations closed | Worker version 3509bf84 on xkytick.xkyriver.com, tag `v0.8.1`. In the first four reads some files still differed; then every page, script and style matched the local build of fcd3ede six reads in a row. App, landing and legal pages answer 200, `/api/registrations` says closed, `/api/state` and `/api/registrations/settings` answer 401 without a session, `/auth/dev` 404, `/auth/login` goes to Google. Not seen: the new card on a real phone |
| Owner's two photos after 0.8.0 | Physical, on the published installation. A child's iPhone, still paired, shows a running task; its card was all green and read «1 pontos», both changed in 0.8.1. A Google account that is not the owner's, in a private window, signs in and is refused, as registrations are closed. The photos do not show the version number |
| Publication of 0.8.0, 28/12/2026 (`npm run deploy`, owner's authorisation), registrations closed | Worker version d25d6aff on xkytick.xkyriver.com, tag `v0.8.0`. For under a minute some files still differed; then every page, script and style matched the local build of b7fd0ad six reads in a row. The four legal pages answer 200, `/api/registrations` says closed, `/api/registrations/settings` and `/api/state` answer 401 without a session, `/auth/signup` 401, `/auth/dev` 404. The Worker's live log showed no error, so the directory in the EU jurisdiction answers. Real Chromium at 375 px: landing pages, app and legal pages without page errors or sideways scrolling, and only the “closed” texts visible. Not verified: the owner's family on its devices, a registration by another real account, the request limit |
| Publication of 0.7.0, 28/12/2026 (`npm run deploy`, owner's authorisation) | Worker version 4e1747fa on xkytick.xkyriver.com, tag `v0.7.0`. In the first reads after the deploy some files still differed; then the pages, the app's and landing page's files, the service worker, the manifest and the share cards matched the local build of 0fc9d93 seven reads in a row. `/` gives the landing page to a visitor and the app to a request with a session cookie; `/app/` the app; a missing file and an unknown address answer 404; `/api/state` without a session 401; `/auth/dev` 404; `/auth/login` goes to Google and a failed return goes to `/app/`. In a real Chromium: a visitor in Portuguese reaches `/pt/`, the two screens work, and the app opens and reloads at the sign-in screen without errors. Not seen: an installed phone updating from 0.6.0, and the share card in a real message. Same items not observed as below |
| Publication of 0.6.0, 28/12/2026 (`npm run deploy`, owner's authorisation) | Worker version 9d555a2d on xkytick.xkyriver.com, tag `v0.6.0`. The live main script (`index-CR2nY1Lo.js`), style sheet, service worker and manifest are the same as the local build of 9119271, three reads in a row. Home, manifest and `/api/me` answer 200; `/api/state` without a session 401; `/auth/dev` 404; `/auth/login` goes to Google. The new colours were not seen on a real phone, in particular where the top bar meets the iPhone's status bar. Same items not observed as below |
| Publication of 0.5.1, 27/12/2026 (`npm run deploy`, owner's authorisation) | Worker version 629c21d7 on xkytick.xkyriver.com, tag `v0.5.1`. The live main script (`index-Dk6Pvhed.js`), style sheet, service worker and icon are the same as the local build of 7f39ef1, three reads in a row. Home, manifest and `/api/me` answer 200; `/api/state` without a session 401; `/auth/dev` 404; `/auth/login` goes to Google. The new top bar was not seen on a real phone. Same items not observed as below |
| Publication of 0.5.0, 27/12/2026 (`npm run deploy`, owner's authorisation) | Worker version 12fea561 on xkytick.xkyriver.com, tag `v0.5.0`. The live main script (`index-D3DI-VkX.js`), style sheet and service worker are the same as the local build of 1cac571, three reads in a row once the first seconds after the deploy had passed. Home, manifest and `/api/me` answer 200; `/api/state` without a session 401; `/auth/dev` 404; `/auth/login` goes to Google. Owner's report of the same day: tried on the iPhone, everything worked as expected (no measurements). Same items not observed as below |
| Publication of 0.4.0, 27/12/2026 (`npm run deploy`, owner's authorisation) | Worker version 092e3d3e on xkytick.xkyriver.com, tag `v0.4.0`. The live main script (`index-BAqRRlJ9.js`), style sheet and service worker are the same as the local build of 61bc7c9; the script and style sheet differed in one read seconds after the deploy and matched in the three reads that followed. Home, manifest and `/api/me` answer 200; `/api/state` without a session 401; `/auth/dev` 404; `/auth/login` goes to Google. Owner's report of the same day: tried on the iPhone, everything worked as expected (no measurements). Same items not observed as below |
| Publication of 0.3.0, 27/12/2026 (`npm run deploy`, owner's authorisation) | Worker version 1b6cd23b on xkytick.xkyriver.com, tag `v0.3.0`. The live main script (`index-BFZgHG8u.js`), service worker and five icon files are the same as the local build of 3909844; home, manifest and `/api/me` answer 200; `/api/state` without a session 401; `/auth/dev` 404; `/auth/login` goes to Google. The new icon was not seen on a real phone. Same items not observed as below |
| Publication of 0.2.0, 27/12/2026 (`npm run deploy`, owner's authorisation) | Worker version e58502ff on xkytick.xkyriver.com, tag `v0.2.0`. The live page serves `index-De3URaFV.js`, the same as the local build of 366cbaf, and `/version.json` names it (one read of the page seconds after the deploy still had the previous build); home, manifest and `/api/me` answer 200; `/api/state` without a session 401; `/auth/dev` 404; `/auth/login` goes to Google. Same items not observed as below |
| Publication of 27/12/2026 (`npm run deploy`, owner's authorisation) | Worker version 2e179d05 on xkytick.xkyriver.com. The live page serves `index-BONGl38i.js`, the same as the local build of cc0e317, and `/version.json` names it; home, manifest and `/api/me` answer 200; `/api/state` without a session 401; `/auth/dev` 404; `/auth/login` goes to Google. The owner then tested it on the child's iPhone (27/12/2026) and reported that everything worked as expected; the steps given were the update button, the version shown, turning sound on, no zoom, the rotation notice and the way back after a task. Reported by the owner, iOS version not recorded. Same items not observed as below |
| Sixth publication of 22/12/2026 (`npm run deploy`, owner's authorisation) | Worker version 64be61d6 on xkytick.xkyriver.com. The live page serves `index-Bp_ucelk.js`, the same as the local build of 1dd8c08, and `/version.json` names it; home, manifest and `/api/me` answer 200; `/api/state` without a session 401; `/auth/dev` 404; `/auth/login` goes to Google. The new layout was not seen on a real phone. Same items not observed as below |
| Fifth publication of 22/12/2026 (`npm run deploy`, owner's authorisation) | Worker version 557646f9 on xkytick.xkyriver.com. The live page serves `index-3aJao1M1.js`, the same as the local build of 9419e89; home, manifest and `/api/me` answer 200; `/api/state` without a session 401; `/auth/dev` 404; `/auth/login` goes to Google. `/version.json` still named the previous build in the first read and was right in six reads seconds later. Same items not observed as below |
| Fourth publication of 22/12/2026 (`npm run deploy`, owner's authorisation) | Worker version bae1d3a7 on xkytick.xkyriver.com. The live page serves `index-C21V0Reb.js`, the same as the local build of 2b67cc6, and `/version.json` names it; home, manifest and `/api/me` answer 200; `/api/state` without a session 401; `/auth/dev` 404; `/auth/login` goes to Google. Not observed: the upgrade to schema 2 on the family's own data, which runs when the app is next opened (tested with fictional data), and the items not checked on the live site below |
| Third publication of 22/12/2026 (`npm run deploy`, owner's authorisation) | Worker version 3b7cc58c on xkytick.xkyriver.com. The live page serves `index-Bc7TG9SI.js`, the same as the local build of 4f8c498, and `/version.json` names it; home, manifest and `/api/me` answer 200; `/auth/dev` answers 404; `/auth/login` goes to Google. Same items not checked on the live site as below |
| Second publication of 22/12/2026 (`npm run deploy`, owner's authorisation) | Worker version d423ec7d on xkytick.xkyriver.com. The live page serves `index-DFFb815f.js`, the same as the local build of 0846f6a, and `/version.json` names it; home, manifest and `/api/me` answer 200; `/auth/dev` answers 404; `/auth/login` goes to Google. Not checked on the live site: the parent's Google sign-in, pairing a phone, real Web Push, the update button on a real phone |
| Publication of 22/12/2026 (`npm run deploy`, owner's authorisation) | Worker version 9c900b1d on xkytick.xkyriver.com. The live page serves `index-CIqYS9JN.js`, the same as the local build of b08d00d; home, manifest and `/api/me` answer 200; `/auth/dev` answers 404; `/auth/login` goes to Google. Not checked on the live site: the parent's Google sign-in, pairing a phone, real Web Push |
| Publication of 20/12/2026 (`npm run deploy`, owner's authorisation) | Worker version de0e11dc on xkytick.xkyriver.com. The live page serves `index-DGMulFe9.js`, the same as the local build checked above; home and manifest answer 200; `/auth/dev` answers 404 (`DEV_LOGIN=false`). Not checked on the live site: the parent's Google sign-in, pairing a phone, real Web Push |
| `npm test` | 172 tests passed in 7 files (including `src/server/review.test.ts`, `src/lib/taps.test.ts` and `src/lib/store.test.ts` from the independent reviews and review-01). Run together with the reviewer's own files from rounds 2 to 9 (`taps-r2-atualizado`, `engine-r2`, `engine-r3-atualizado`, `engine-r4` to `engine-r9`): 249 passed, type check included |
| `npm run verify` (31/12/2026, working tree, **not published**: phrases while waiting) | VERIFY OK: types, unit tests, end to end and the whole-system tests. New: `src/lib/waiting.test.ts` (14 different phrases in each language, never the same twice in a row) and the lab part `waiting` (a long wait changes them in both languages, at the start, in the points history and in the progress; a short one says only «A carregar…»; screen readers get only the first; with reduced motion the words do not move and the sign turns slowly; a server failure or a lost network replaces them). Not checked: a real screen reader and a real phone |
| `npm run verify` (31/12/2026, the tree committed as 03e84be: recovery from Cloudflare's history, empty groups) | VERIFY OK: types, unit tests, end to end and the whole-system tests. New: `src/server/recover.test.ts` (balances, history and running task back; no device, session or alert address; changes still beside the main file; refusal of a moment without a family or children and of a history that does not add up); lab part `restore` (a registered family erases its account and comes back from its own database file, through `npm run recover`, with old sessions still closed and the other family untouched); lab part `organise` (a group left empty goes from Today and stays in Organise). Not checked: the download from Cloudflare itself (`cf durable-objects export`), which has no local equivalent |
| `npm run verify` (31/12/2026, the tree committed as a565689: XKYRIVER conventions) | VERIFY OK: types, unit tests, end to end and the whole-system tests. New: `src/lib/news-seen.test.ts` (one notice for what was missed, none for simple fixes or a first use); on a simulated iPhone X, light or dark wins over the device and survives a reload, the notice comes once, the footer has its four links (lab part `settings`); the six public pages have the same seven links in their language, every address in the site map answers 200, and `version.json` names the version with `no-store`. The steps of `.github/workflows/ci.yml` passed in a clean copy without secrets. Not verified: the new screens on a real iPhone |
| `npm run verify` (31/12/2026, the tree committed as 593a42c: problem report by email, manifest `id`) | VERIFY OK in 54 s: types, unit tests, end to end and the whole-system tests. New: `src/lib/report.test.ts` (errors by kind only, whole or not at all in the address); on a simulated iPhone X with a simulated Gmail, the email carries exactly what the screen shows, the typed text is in no request to our server, and the details can be left out (lab part `settings`). The owner confirmed that a message to `support@xkytick.xkyriver.com` arrives (31/12/2026). Not verified: the email app opening on a real iPhone, and the new `id` on an installed app |
| `npm run verify` (31/12/2026, the tree committed as 7e3eb4d: security headers) | VERIFY OK: types, unit tests, end to end and the whole-system tests. New: pages, files, API answers, a redirect and the error page carry every header (lab part `landing`); every browser page of every part fails the run if the policy stops something, sign-in, live updates, service worker, alerts and themes included; a simulated camera opens; an inline script is stopped. `wrangler dev` read the built `_headers` and gave the same on both sides, and the QA build has the file. Not checked: Safari on an iPhone, where the badge «Ligado» shows that live updates pass the policy, and the return from the real Google |
| `npm run verify` (31/12/2026, the tree committed as e374b5d: signing out at the end of the settings) | VERIFY OK: types, unit tests, end to end and the whole-system tests. New: signing out from the settings ends only that session, and a failure is said beside the button; with registrations open, the start screen then invites new families (lab part `settings`). Not checked on a physical phone |
| `npm run verify` (31/12/2026, the tree committed as 34898af: erasing one child, notice of changes to the terms, timely erasure of attempts, name on the legal pages) | VERIFY OK: types, unit tests, end to end and the whole-system tests. New: after erasing a child no row in any table carries any of their ids and the other child's rows are unchanged (`src/server/erase.test.ts`); on a simulated iPhone X, the confirmation, the child's session refused afterwards and the notice of a change (lab part `settings`, with an invented change); attempts and codes gone at their time (`src/server/directory.test.ts`, simulated clock). Not checked: the directory's alarm firing on Cloudflare after 15 minutes or a day, and anything on a physical phone |
| `npm run verify` (31/12/2026, the tree committed as 65dabf9: task search) | VERIFY OK: types, unit tests, end to end and the whole-system tests. New: the search without accents, by parts of words, in both languages and by similar words (`src/server/texts.test.ts`); on a simulated iPhone X, results in the library and in the routine form, and nothing typed in any request (lab part `library`). Not checked on a physical phone |
| `npm run verify` (31/12/2026, the tree committed as f62cf0f: the library's two boards) | VERIFY OK: types, unit tests, end to end and the whole-system tests. New: `src/server/library.test.ts` (tasks and routines out and back with the family's changes, history and appointments untouched, original restored, deletion only of the family's own, older families and copies recognised) and the lab part `library` on a simulated iPhone X and a computer. Not checked on a physical phone |
| `npm run verify` (31/12/2026, the tree committed as 2c00877: guardians and no free text) | VERIFY OK in 52 s: types, unit tests, end to end and the whole-system tests. New: `src/server/texts.test.ts` (typed text refused in every parent command, guardian unique, an older family and an older copy converted with the same balances and nothing typed left in any table); the lab checks that no parent or child screen has a field for free text. Not checked: a physical phone, and the conversion of the real installation's data |
| `npm run verify` (31/12/2026, the tree committed as 0306fe2: ready-made names follow the language) | VERIFY OK in 53 s: types, unit tests, end to end and the whole-system tests. New in `src/server/exchange.test.ts`: the names change with the parent's language, not with the child's, not over an edited name, not for a task under way, and never leave two alike |
| `npm run verify` (29/12/2026, the tree committed as fcd3ede: the card in the theme's colour) | VERIFY OK in 50 s: types, unit tests, end to end and the whole-system tests. New in the lab part `child`: the task card has each theme's colour and its text a contrast of at least 4.5, with the time in green, yellow, red and late, in every theme, light and dark |
| Version 0.8.0, before publishing (28/12/2026) | `npm run verify` OK in 53 s: types, 245 unit tests, end to end and the whole-system tests. New: `src/server/directory.test.ts`, and the lab part `families`: registering, refusals, four devices of other families trying to read and change one family, a cookie altered to point to another family, alerts, erasing, limits. Not verified: the EU jurisdiction and the request limit on Cloudflare (the local runtime has no jurisdictions), a real Google account that is not the owner's, and the texts by someone with legal knowledge |
| `npm run verify` (28/12/2026, the tree committed as 0fc9d93: landing page, no page kept as a file) | VERIFY OK in 52 s: types, 235 unit tests, end to end and the whole-system tests, including `landing`: which page each visitor gets, older links, the installed icon, the two screens to try and opening the app without a network. `scripts/sw.test.mjs` runs the real service worker and fails without the fix. Before this version the lab did not apply `run_worker_first`; now it does |
| `npm run verify` (28/12/2026, the tree committed as 9119271: colours of the logo) | VERIFY OK in 51 s: types, 233 unit tests, including the contrast of the base palette in light and dark mode, end to end and the whole-system tests, including the icon opening Today. Parent and child screens were seen in screenshots, in both modes |
| `npm run verify` (27/12/2026, the tree committed as 7f39ef1: icon in the top bar) | VERIFY OK in 50 s: types, unit tests, end to end and the whole-system tests; the bar was seen in a screenshot at 360 px. Tapping the icon has no test of its own |
| `npm run verify` (27/12/2026, the tree committed as 1cac571: tidier settings) | VERIFY OK: types, 202 unit tests, end to end and the whole-system tests, including `settings`: the list on a simulated phone, each screen and Back, a choice kept while the family changes, pairing from code to confirmation, language and time zone. On a real iPhone: see the owner's report above |
| `npm run verify` (27/12/2026, the tree committed as 61bc7c9: order and groups) | VERIFY OK in 50 s: types, 202 unit tests, end to end and the whole-system tests, including `organise`: dragging with a simulated finger (with the page scrolling along) and with a mouse, an interrupted drag, groups by buttons, open groups remembered, and a change from another device not overwritten. Dragging on a real iPhone: see the owner's report above |
| `npm run verify` (27/12/2026, the tree committed as 3909844: new logo) | VERIFY OK in 51 s: types, unit tests, end to end and the whole-system tests |
| `npm run verify` (27/12/2026, the tree committed as 366cbaf: version 0.2.0) | VERIFY OK in 51 s: types, 194 unit tests, end to end and the whole-system tests, including the version and news in the parent's Settings. The publication guard was also rehearsed in a copy of the repository: it refused uncommitted changes, an unpushed commit and a repeated number |
| `npm run verify` (27/12/2026, the tree committed as cc0e317: way back, no zoom) | VERIFY OK in 50 s: types, unit tests, end to end and the whole-system tests, including leaving a finished task and returning to it, a task given back while on another page, a two-finger pinch on a simulated phone (the same test fails without the fix) and the notice for a phone on its side |
| `npm run verify` (22/12/2026, the tree committed as 1dd8c08: characters' own place) | VERIFY OK in 52 s: types, unit tests, end to end and the whole-system tests, including that no card covers a character in any theme on three simulated screen sizes, and that the overview fits an iPhone X with simulated safe areas |
| `npm run verify` (22/12/2026, the tree committed as 9419e89: anime themes) | VERIFY OK in 52 s: types, 186 unit tests, end to end and the whole-system tests, including choosing an anime theme and the text contrast of a dark one |
| `npm run verify` (22/12/2026, the tree committed as 2b67cc6: exchange, starter library, child themes) | VERIFY OK: types, 186 unit tests, end to end and the whole-system tests, including `exchange` (closed day, new rate, lost answer counted once, undo) and `first` (the confirmation of the first profile stays). Rules and upgrade from schema 1: `src/server/exchange.test.ts` |
| `npm run verify` (22/12/2026, the tree committed as 4f8c498) | VERIFY OK in 48 s: types, 172 unit tests, end to end, and the whole-system tests on the real Worker bundle with simulated Google and push service: sign-in with published settings (forged state, unknown address and a second account refused), start, 30 s and time-up alerts on real alarms, receipt from the service worker, balance unchanged until the decision, expired subscription, export and restore into a second installation, session renewal, the screen lock through unrelated changes and a return to the app, the sound button after an interruption, the empty schedule text, the update button, one-tap start and review, the routine preview, the child's overview and themes, and the main screens at 360 px wide without sideways scrolling. The four before the button were seen failing before their fixes. Simulation only: no physical phone, no real Google or push service. |
| `npm run e2e` against a clean `npm run dev:worker` | 17 steps passed. The only console errors are the deliberate 403 (child tries a parent command) and the simulated offline requests |
| review-01 browser check (temporary script, child phone viewport, requests blocked on purpose) against a clean `wrangler dev` | F1: with `/api/me` failing at start the child sees «Não é possível contactar o servidor agora…», not the pairing screen, and recovers when the network returns, without reloading. F3: with a tap still to send, «Desemparelhar» keeps the device paired and the tap stored; once the network returns the tap is delivered first (task awaiting), a failed sign-out leaves the device paired, and a confirmed one signs out |
| Ninth reviewer's `escolha-r9.mjs` against a clean `wrangler dev` | Choosing the tap time, the receipt time and the tap time again previews 7, 3 and 7 without moving the balance; confirming records +2 (balance 7) |
| Eighth reviewer's `pausa-r8.mjs` against a clean `wrangler dev` | Tap, return, second tap held back, then pause and resume: the estimate stays at the tap's active time (about 4 s) and the receipt is about 34 s, so choosing the tap time keeps the on-time proposal |
| Seventh reviewer's `saldo-r7.mjs` and `reconfirmar-r7.mjs`, each against its own clean `wrangler dev` | The parent sees «5 → 3» and confirms at 57 s; the request, held back 5 s, reaches the server at about 62 s: HTTP 409, balance 5, task still running, new amount shown; only a second explicit confirmation records −4 (balance 1) |
| Sixth reviewer's `aviso-r6.mjs` against a clean `wrangler dev`, with the child's `/api/ack` blocked | After «Já terminei!» the server shows the task awaiting, received and opened, and the parent's panel no longer shows the "device has not confirmed" notice |
| Fifth reviewer's `rotas-r5.mjs`, after `browser-r4.mjs`, `perfil-r3.mjs` and `detalhes-r8.mjs` (updated for `expectedPoints`), against a clean `wrangler dev` | Back and Forward keep the chosen child; the direct link opens the task's child with its review; a slow answer for the previous child, released after choosing another, is ignored |
| Fourth reviewer's `browser-r4.mjs`, `perfil-r3.mjs` and `detalhes-r8.mjs` (updated for `expectedPoints`) against a clean `wrangler dev` | After «Details» on Today, choosing another child keeps that child and closes the review; Back returns to Today; a direct link to a task (in the open app or on a fresh load) selects the task's child with the review open; reopen tap, stale adjustment form and profile switch as in earlier rounds |
| Third reviewer's `perfil-r3.mjs` and extra profile checks against a clean `wrangler dev` | An adjustment form opened for one child and saved after switching to another: the form closes and both balances stay unchanged (14 and 7). A draft, an open review panel and a delete confirmation do not follow the switch; a direct link to another child's task selects that child; no balance moves |
| Second reviewer's browser checks against a clean `wrangler dev` | Reopening an already paired child app and tapping «Já terminei!»: 1 request, task awaiting; with one simulated 503, the retry is identical and the task reaches awaiting. With two children, an open «Cancel task» confirmation closes when the parent switches profile |
| curl against `wrangler dev`, restore of a large copy | A real export padded to 91 KB (above the old 64 KB request limit) restored into an empty installation over HTTP: 200, balance 7; second restore → 409 `notEmpty`; a 17 MB body → 413 `tooLarge` |
| curl against `wrangler dev` | Parent dev sign-in, child pairing and confirmation, start of a task; child `adjust` → 403; request without Origin or with a foreign Origin → 403; export of a family; restore into an empty installation (balance 7 and the running task back, only the parent device, ledger check OK); second restore → 409 `notEmpty` |

## Acceptance matrix

### Domain and calendar

| ID | Evidence | Kind | Notes |
| --- | --- | --- | --- |
| A01 | `A01 · template and edited copy` | Automated | The copy is a snapshot; the template keeps its values |
| A02 | `A02 · millisecond limits` (scoring) and `A02 · exact deadline … through the engine` | Automated | 599 999, 600 000, 600 001 ms → +2, +2, −2 |
| A03 | `A03 · later limits` (scoring and engine) | Automated | Includes D = 5 min, V = 3 |
| A04 | `A04 · no tap and no decision for 30 minutes` | Automated | Balance untouched, no periodic postings |
| A05 | `A05 · tap at 12 min, decision 18 min later` | Automated, simulation | E2E: tap freezes the time, parent decides later, balance moves once |
| A06 | `A06 · early tap returned by the parent` | Automated | UI: «Devolver para continuar» on the parent card |
| A07 | `A07 · pause, resume, add and remove time` | Automated | |
| A08 | `A08 · shorten below elapsed time, then extend` | Automated | UI shows the new proposal before confirming |
| A09 | `A09 · restart and a late tap from the old attempt` | Automated | |
| A10 | `A10 · four decisions in separate tasks` | Automated, simulation | E2E: approve +2, then a correction to neutral returns the balance to 5 |
| A11 | `A11 · two start orders and two children` | Automated | |
| A12 | `A12 · scheduled task meets a paused or pending one` | Automated | Parent gets a conflict notice with start, reschedule and cancel |
| A13 | `A13 · scheduled routine with both apps closed` | Automated | Server alarm starts step 1; the rest wait for the parent |
| A14 | `A14 · «Avaliar e iniciar a próxima» repeated after a network failure` | Automated, simulation | E2E: «Avaliar e iniciar a próxima» moves the child to step 2 |
| A15 | `A15 · scheduling across the Lisbon clock change` (calendar and engine) | Automated | Skipped time asks for another; ambiguous time asks which |

### Balance and data

| ID | Evidence | Kind | Notes |
| --- | --- | --- | --- |
| B01 | `B01 · negative balance compensated by a credit` | Automated | |
| B02 | `B02 · the DATABASE.md extract example` | Automated, simulation | E2E: ledger shows opening balance, the task and the correction |
| B03 | `B03 · simultaneous decisions from computer and phone` | Automated | Per-task version plus idempotency keys |
| B04 | `B04 · reset modes …` and `B04 · period boundaries` | Automated | Daily, weekly, monthly, permanent and manual, across the March change |
| B05 | `B05 · completion before midnight, decision after …` | Automated | |
| B06 | `B06 · statistics of a small week` | Automated, simulation | E2E: parent and child progress screens |
| B07 | `B07 · restore a fictional copy into an isolated installation` | Automated, local server check | Restore through `/api/import` on the Durable Object, see results above |

### Communication, interface and privacy

| ID | Evidence | Kind | Notes |
| --- | --- | --- | --- |
| C01 | `C01 · alert matrix, thresholds and languages` (3 tests) | Automated | Destinations, languages and thresholds with a simulated push service. Real delivery is physical |
| C02 | `C02 · provider accepts, phone does not confirm …` (2 tests) | Automated | Parent card shows sent, received, opened and "no confirmation" separately |
| C03 | `C03 · tap without network, reopen, reconnect` (3 tests) | Automated | The tap queue in `localStorage` is used by the PWA; its offline replay on a phone is physical |
| C04 | `C04 · local clock changes never move deadlines or points` | Automated, simulation | E2E: child offline while the parent starts a task; on return the child shows it and the balance is right |
| C05 | `C05 · repeated alarm, transient failure, expired subscription, obsolete reminder` | Automated | Tapping an old notification opens `/`, which always loads the current state |
| C06 | `C06 · a reminder and a balance reset at the same instant` | Automated | Durable Object restart is covered by the jobs table being re-read at start |
| C07 | `C07 · refused access` (3 tests) and the parent rebind test | Automated, local server check | Codes stored only as hashes; revoked devices lose sockets and pushes |
| C08 | `C08 · the child profile cannot act as the parent` | Automated, simulation | E2E: child `adjust` → 403 |
| C09 | `C09 · colour bands` | Automated, partly simulated | Bands use colour, text and a shape (●●○). Large text, reduced motion and screen reader on a phone are physical |
| C10 | E2E parent on a desktop browser without push | Simulation | Full management without alerts. Offline: a change is refused with "No connection: nothing was changed" and is not replayed later |
| C11 | `C11 · no per-second work` | Automated | Live screens get one small `version` message per change; polling only every 30 s when the socket is down |

## Physical matrix (pending)

The only physical results so far are the owner's three reports of 27/12/2026, on the iPhone, and two photos after 0.8.0 (rows above); the matrix below is still to be filled in. The installation is published (0.15.0, bcf3d620), with the review-01 fixes and the commit visible in the parent's Settings, so formal evidence for A01–C11 can be recorded.

| Device | Install and access | Foreground sound | Push closed and locked | No network and back | Screen on and resume |
| --- | --- | --- | --- | --- | --- |
| Child's iPhone X | Pending | Pending | Pending | Pending | Pending |
| Parent's iPhone 16e | Pending | Pending | Pending | Pending | Pending |
| Android with Chrome | Pending | Pending | Pending | Pending | Pending |
| Computer browser | Simulated (E2E) | Pending | Optional | Simulated (E2E) | Pending |

For each cell record the OS version, silent mode and Focus state, the time sent, the time shown and the sound heard. Repeat with permissions refused and with Focus on.

Known platform limits, not defects: iPhone does not let a web app stop the screen from rotating, so the app shows a notice instead; on iPhone, alerts only work in the app added to the Home Screen; with the screen locked the phone plays its own notification sound, not the app's tune; the screen wake lock only holds while the app is open in the foreground.

## How to reproduce a full routine

1. `npm install`, create `.dev.vars` as in SETUP.md with `DEV_LOGIN=true`.
2. `rm -rf .wrangler/state && npm run dev:worker`.
3. Open http://127.0.0.1:8796 in one browser profile, «Local test: sign in as parent».
4. Settings → Children → Add child → «Pair a device».
5. Open the same address in a second profile (or a private window), «Pair this device», type the code; confirm it in the parent's Settings.
6. Today → «Morning» (ready-made) → «Start routine».
7. In the child's window tap «Já terminei!». In the parent's window review with «Review and start the next».
8. Points: open an entry, correct it, delete it; Settings → Data → «Check balances» audits the ledger.
9. Settings → Data → «Export the family data» to keep a copy.

`npm run e2e` performs steps 3 to 8 automatically and saves screenshots.

## Profile boundaries

- Every request carries a signed, HttpOnly session cookie naming a device; the role and child come from the server-side devices table, never from the client.
- Child devices see only their own profile. Every parent command from a child session is refused (C08, E2E).
- Removing a device revokes its session, closes its sockets and stops its pushes (C07).
- The export has no sessions, devices, invitations or push subscriptions.
- Logs never contain cookies, codes, tokens or full push endpoints.

## Independent review of 19 December 2026

The reviewer reported ten problems in version 0.1.0. Each has a fix and a regression test; the reviewer's own seven reproductions were also run against the fixed code.

| # | Problem | Fix | Evidence |
| --- | --- | --- | --- |
| 1 | A tap was dropped on a transient server error, and a resend after reopening changed the request, so the server treated it as a different command | `src/lib/taps.ts`: the tap stays queued until the server answers for it (5xx, 429, timeouts and network failures are transient); the delay is stored on the first send and every retry is identical; one sender at a time, shared by all callers; in-memory fallback when storage fails | `src/lib/taps.test.ts` (automated) |
| 2 | Changing a reminder during a task removed the remaining alerts | `job()` in `engine.ts` revives a job that was replaced but never ran | `review.test.ts` "Review 2" (automated) |
| 3 | A time-up push that failed and was retried after an extension was still sent | `stillValid()` checks the time left (reminders) and that the time is really up (time-up alerts) at send time | `review.test.ts` "Review 3" (automated) |
| 4 | A version announced during a state read was lost | `store.svelte.ts`: a request during a read repeats the read, and the read repeats while the state is behind the announced version | Code review; e2e C04 (simulation) |
| 5 | Editing only the reason of a corrected adjustment from its first line reverted the total | Ledger rows carry the adjustment's current total (`currentValue`); the editor starts from it | `review.test.ts` "Review 5" (automated) |
| 6 | Restore refused any export above 64 KB | `/api/import` accepts up to 16 MB, validates the format, refuses copies from a newer schema and rolls back when any balance does not match its movements | `review.test.ts` "Review 6"; curl round-trip above (automated and simulation) |
| 7 | Changing the base of a daily reset removed the midnight alarm | Same as 2 (the boundary job has the same key) | `review.test.ts` "Review 7" (automated) |
| 8 | Indicators counted results outside the chosen dates | `computeStats` keeps only results whose local date is within the range | `review.test.ts` "Review 8" (automated) |
| 9 | After a note edit, the child's history kept the old note | The ledger returns the current note of each entry | `review.test.ts` "Review 9" (automated) |
| 10 | The "cannot alert" notice stayed after the child's app opened the task | The first valid receipt or open closes the notices of that attempt | `review.test.ts` "Review 10" (automated) |

Interface changes from the same review: the remaining time is rounded up (so it never shows 00:00 while time is left), the parent's tabs wrap instead of being cut, the delivery checklist is folded into one line that opens on tap, and scheduling a task with "also update the saved task" is a single operation (a refused time changes nothing).

The reviewer's B07 reproduction asserts that an export of 40 tasks stays below 64 KB. It still fails by design: the export is complete, and the restore limit was raised instead.

Not changed and left for the owner: showing cancelled tasks in the child's history, and filters in the parent's points history.

## Second independent review of 19 December 2026

The second review confirmed the first round of fixes and found seven more problems. Problem 1 was introduced by the first round's rewrite of the tap queue and never reached the published version.

| # | Problem | Fix | Evidence |
| --- | --- | --- | --- |
| 1 | After reopening a paired app with no pending tap, «Já terminei!» stayed on the device: an empty send finished at once and left a finished run in place, so later sends were skipped | `flushTaps()` returns at once on an empty queue, and a run always waits once before it can end, so it never stays behind | `taps.test.ts` "Review 2.1", the reviewer's `taps-r2` test (automated); reviewer's `proof.mjs` in Chromium (simulation) |
| 2 | An edit form opened before another change to the same entry could undo it | All five corrections (`reviseEvaluation`, `editNote`, `voidEvaluation`, `editAdjustment`, `voidAdjustment`) state what the parent saw: the adjustment revision, or the task version for reviews; a newer one refuses with `entryChanged` and the current values, which the form then shows. Note-only edits were not covered until the third review (see 3.3) | `review.test.ts` "Review 2.2" (automated) |
| 3 | A confirmation followed the parent to another child's task | The task card is recreated for each child, task and attempt; every dialog sends the task version seen when it opened | Browser check above (simulation) |
| 4 | A short extension after a failed time-up push gave two final alerts | The final alert is keyed by the deadline itself (the duration), and a queued one is valid only for that deadline; pause and resume past the deadline repeat nothing | `review.test.ts` "Review 2.4" (automated) |
| 5 | A late alarm sent the 2-minute reminder with 20 s left | The 2-minute reminder is skipped, at alarm and at send time, once 30 s or less remain | `review.test.ts` "Review 2.5" (automated) |
| 6 | The "cannot alert" notice and its push survived a cancellation | Cancel, restart and review close the delivery notices of the attempt; the push is valid only while the attempt is still unconfirmed | `review.test.ts` "Review 2.6" (automated) |
| 7 | A copy without the movements table restored with balance 0 | Every table must be present; every profile needs its opening entry; every adjustment must be fully in the ledger; otherwise nothing is restored | `review.test.ts` "Review 2.7" (automated) |

The reviewer's `browser-r2.mjs` sends corrections without a revision, so it no longer runs as written; its adjustment and profile-switch cases are covered by the tests and the browser check above.

## Third independent review of 19 December 2026

The third review confirmed the seven fixes of the second and found five more cases.

| # | Problem | Fix | Evidence |
| --- | --- | --- | --- |
| 3.1 | In Points, an adjustment form stayed open after switching child, and saving changed the previous child's balance | Every child-dependent screen is recreated when the selected child changes. Every correction also names the child on screen (`childId`), and the server refuses an entry of another child (`wrongChild`). A direct link to another child's task selects that child, and a late answer for an earlier row is dropped | `review.test.ts` "Review 3.1" (automated); `perfil-r3.mjs` and the profile checks above (simulation) |
| 3.2 | A copy missing a task's ledger line or its review restored with a wrong balance or an unreadable task | Restore also requires the current review of every reviewed task, the ledger total of each task equal to its current points (zero once deleted), and every ledger line owned by an entry of the same child; otherwise nothing is restored | `review.test.ts` "Review 3.2", with positive cases for neutral, corrected, deleted and closed-period reviews (automated) |
| 3.3 | Two note edits from the same revision overwrote each other | Review corrections state the task version, and a note edit now advances it (no points move) | `review.test.ts` "Review 3.3" (automated) |
| 3.4 | A reminder switched off was still sent on a retry | A queued reminder is valid only while switched on and only for the deadline it was planned for | `review.test.ts` "Review 3.4", for both reminders (automated) |
| 3.5 | A reminder refused by the push service was lost after extending the task | A reminder counts as given for a device only once the push service accepted it; it is sent again at the threshold of the new deadline, never twice to the same device (owner's decision, now in NOTIFICATIONS.md) | `review.test.ts` "Review 3.5" (automated) |

Protocol change: `reviseEvaluation`, `editNote` and `voidEvaluation` now carry `childId` and the task `version` instead of `revision`; `editAdjustment` and `voidAdjustment` carry `childId` and `revision`. Old clients get `badRequest` and reload with the new version.

## Fourth independent review of 19 December 2026

The fourth review confirmed the five fixes of the third and found five more cases.

| # | Problem | Fix | Evidence |
| --- | --- | --- | --- |
| 4.1 | Changing a reminder after the deadline passed but before its alarm ran removed both final alerts | Re-planning always keeps the deadline, due at once if it already passed; its alert is keyed by the deadline value, so an alerted deadline never repeats | `review.test.ts` "Review 4.1" (automated) |
| 4.2 | Restore accepted a copy missing a closed-period compensation (balance 0 → −4) or a neutral review's zero line | Every reviewed task and adjustment needs exactly one first line; every correction written into a closed period needs its compensation (same child, period, revision, opposite value), and every compensation its correction | `review.test.ts` "Review 4.2", with positive cases for the complete copy and a correction made before the period closed (automated) |
| 4.3 | After Today's «Details», choosing another child went back to the first | A manual choice of child removes the task reference from the address first; routes update at once; late answers after leaving the screen are dropped | `detalhes-r4.mjs` and the Back/direct-link checks above (simulation) |
| 4.4 | Switching off a device's alerts kept its queued retry | Switching off drops that device's queued automatic messages, and dispatch checks the device's current choice (the parent's test push is still sent) | `review.test.ts` "Review 4.4", with a second device that keeps its alerts (automated) |
| 4.5 | Shortening a task below the time used sent no final alert | One time-up alert per role, no separate "duration changed", task open, no debit (owner's decision, now in NOTIFICATIONS.md) | `review.test.ts` "Review 4.5" (automated) |

## review-01: joint review with the independent reviewer, 20 December 2026

An exchange with the reviewer after review 09 agreed that device tests alone were not enough: four client and delivery failures remained in the version published then, de0e11dc. They were fixed in commit 5171e51 and published on 22/12/2026 (Worker 9c900b1d).

| # | Problem in de0e11dc | Fix | Evidence |
| --- | --- | --- | --- |
| F3 | Signing out (or unpairing) with a «Já terminei!» still to send threw the tap away, even when the sign-out itself failed and the session stayed valid | Pending taps are sent first; while one is still waiting the device does not sign out and says why. Nothing is cleared on the device until the server confirms; a failed sign-out says so and can be repeated | `store.test.ts` "F3" (automated); review-01 browser check (simulation) |
| F1 | When the first read of the session failed (no network yet, a 5xx), the app showed the sign-in or pairing screen and never recovered without a reload | A temporary failure is "unknown", not "no session": the app says it cannot reach the server and tries again when the network returns, on focus, and with a growing delay; on success it starts syncing, sends pending taps and the push subscription | `store.test.ts` "F1" (automated); review-01 browser check (simulation) |
| F2 | A 404/410 about a device's old push subscription, arriving while the device installed a new one, erased the new one and what was queued for it | The result names the subscription the send went to; the device's subscription is dropped only if it is still that one | `review.test.ts` "review-01 F2", 404 and 410, with a control (automated) |
| F4 | After an accepted tap, if reading the state failed, the child saw «Já terminei!» and the clock running again | An accepted tap stays shown as sent until the state shows the decision request; a read that stays behind the announced version is repeated with a growing delay, also with the socket open | `store.test.ts` "F4" (automated) |

Also agreed, not done yet: a neutral text for the parent's notice about a tap from an earlier round (the rule stays), a build number visible in the app before formal device tests, model-based tests of the engine and client failure tests, and a restore test of the published data at the first real sign-in.

## Eighth independent review of 20 December 2026

The eighth review confirmed both fixes of the seventh and found two cases in how the server found the parent's "keep going", a regression of fix 7.2. The reviewer's patch (`revisoes-codex/08/proposta-08.patch`) was applied as is, with its comment reworded.

| # | Problem | Fix | Evidence |
| --- | --- | --- | --- |
| 8.1 | A pause and resume after the return was taken as the return: a valid tap's time moved to the resume, and an on-time finish could become a reject proposal | The return is the first segment that starts after the latest applied tap was received (the clock stands still while awaiting); later resumes do not count | `review.test.ts` "Review 8" (automated); `pausa-r8.mjs` (simulation in Chromium) |
| 8.2 | When the first tap arrived during a pause, no segment was closed by it, so an old tap without a round could still rewind the clock | Same fix: the return no longer depends on a segment closed by the tap | `review.test.ts` "Review 8", with and without a round (automated) |

## Seventh independent review of 20 December 2026

The seventh review confirmed the three fixes of the sixth and found two more cases.

| # | Problem | Fix | Evidence |
| --- | --- | --- | --- |
| 7.1 | Rejecting a running task: the parent confirmed −2, the request reached the server in the next lateness block and −4 was recorded without asking | The reviewer's patch, with the field required (owner's decision): the decision carries the confirmed points; a different value refuses with `pointsChanged` and changes nothing; a request without it refuses with `updateRequired` | `review.test.ts` "Review 7.1": 0, 1 and 2 ms after 19:59.999, an outdated request, a routine that does not advance (automated); `saldo-r7.mjs` and `reconfirmar-r7.mjs` (simulation in Chromium) |
| 7.2 | With two child devices, a tap made offline before the parent's "keep going" arrived later and rewound the clock from 7 to 3 minutes | Rounds: each return opens one; the tap carries the round on screen; a tap of an earlier round is stale and changes nothing; older taps without a round are judged by their time; a valid tap's time never goes before the round began | `review.test.ts` "Review 7.2", `taps.test.ts` (round sent, not reused in a later round, older tap sent without one) (automated) |

**Effect on direct API calls.** Scripts that send `evaluate` without `expectedPoints` are now refused, as an outdated app would be. The fourth reviewer's `detalhes-r4.mjs` does so; its eighth-round version `detalhes-r8.mjs` adds `expectedPoints: 2`, and with it `rotas-r5.mjs` passes as before. Likewise `taps-r2-atualizado.test.ts` replaces `taps-r2` (the tap now takes the round, 0 at the start) so that the type check passes with it.

## Sixth independent review of 19 December 2026

The sixth review confirmed the four fixes of the fifth and found three alert cases under delivery failures. The reviewer's proposed patch (`revisoes-codex/06/proposta.patch`) was applied as is, with one comment clarified.

| # | Problem | Fix | Evidence |
| --- | --- | --- | --- |
| 6.1 | A start or restart alert retried after a failure could reach the child after "time is up" | Start, restart and duration-change messages are not sent once the active time reaches the duration; a retry while time remains still goes out first | `review.test.ts` "Review 6.1" (automated) |
| 6.2 | A replaced "done" or "keep going" retry could be announced again when the task came back to the same state | Sending the task back drops the queued "done" message; a new valid tap drops the queued "keep going" message. These are marked replaced, so they are never revived. Two requests that were each current both reach the parent | `review.test.ts` "Review 6.2" (automated) |
| 6.3 | After a valid «Já terminei!» the parent's panel still said the device might not have received the task | A valid tap, which records receipt and opening, closes that attempt's delivery notices in the same operation; a tap from an older attempt does not | `review.test.ts` "Review 6.3" (automated); `aviso-r6.mjs` (simulation in Chromium) |

## Fifth independent review of 19 December 2026

The fifth review confirmed the five fixes of the fourth and found four more cases.

| # | Problem | Fix | Evidence |
| --- | --- | --- | --- |
| 5.1 | A final alert refused once and then dropped while it did not apply (pause, extension) was never sent when the deadline applied again | A message dropped only because it had become stale is marked so; when the same event applies again for an eligible device it is queued again, keeping its attempt count. Accepted messages, final failures, muted, revoked and expired devices are never revived | `review.test.ts` "Review 5.1", including a muted device (automated) |
| 5.2 | A copy missing a reset line restored the balance before the reset | Per child: one open period, the latest; earlier ones closed; every period after the first has exactly one reset line of its own (even worth zero). The reset value is not compared with today's base | `review.test.ts` "Review 5.2", with a later base change and two resets in a row (automated) |
| 5.3 | A valid copy was refused when a correction and the reset had the same millisecond | Whether a correction came after the close is decided by ledger order (after the reset line of the next period), not by time | `review.test.ts` "Review 5.3": 0 and 1 ms apart restore; a correction after the reset in the same millisecond still needs its compensation (automated) |
| 5.4 | An old "duration changed" retry reached the child after "time is up" | A new duration drops queued "duration changed" messages, and one is not sent once the time is up; a pause alone keeps it | `review.test.ts` "Review 5.4" (automated) |

## Review notes

- Code to read first: `src/server/engine.ts` (rules), `src/server/schema.ts` (tables), `worker/family.ts` (alarm, sockets, push), `worker/index.ts` (routes and checks), `src/ui/` (screens).
- Unverified: real Google sign-in by the parent on the live site, real Web Push delivery, every physical cell above. The interface changes of the review were checked by the e2e run and the type checker, not yet on a phone screen.
- When reporting a problem, include impact, steps, expected and observed result, the file and line, and a suggested fix.
