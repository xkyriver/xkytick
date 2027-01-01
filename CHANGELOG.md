# Changelog

Every published version, newest first. Numbers follow MAJOR.MINOR.PATCH: PATCH for fixes, MINOR for new features, and 1.0.0 when the owner considers the app stable. Each version has a git tag (`v0.2.0`). The short list shown in the app is in `src/lib/news.ts`; exact builds and checks are in [VERIFICATION.md](VERIFICATION.md).

## 0.17.2 (2027-01-01)

### Fixed
- On a phone, «Open in Gmail» opened the inbox in the browser, without the report. On an iPhone it now opens the Gmail app with the message written; on Android, the phone's mail app.

## 0.17.1 (2027-01-01)

### Changed
- «Open in Gmail», when reporting a problem, asks which Google account to use instead of taking the browser's first one. XkyTick still does not keep the address.

## 0.17.0 (2027-01-01)

### Added
- Settings → About: what the app is, its version and date, who makes it, and the links to the privacy policy, the terms and the source code. It takes the place of the «Version» line and still says when there is an update.

### Changed
- The footer on the parent's screens is only the signature; its links are in About.
- The notice after an update opens only the news this device has not seen, with «See all» at the end. Settings → What's new still has the whole list.

## 0.16.1 (2026-12-31)

### Added
- The privacy policy and the terms have a share card, in both languages.
- In Settings, «What's new» shows the date of the last news, and «New families» whether registrations are open.

### Changed
- The top of the landing page has the same slogan as its title and share card.
- American spelling everywhere in English («Organize», «colors», «canceled»).
- In Settings, the choices of appearance and language are read whole in both languages, and the languages are called «Português» and «English».
- The icon's file is now `favicon.svg`, as in every XKYRIVER app. The drawing is the same.

## 0.16.0 (2026-12-31)

### Added
- A wait of more than a second and a half shows phrases that change, with a turning sign, so the app does not look frozen. Screen readers hear only «Loading…».

### Fixed
- When the family cannot be read because of a server failure, the app says so instead of staying at «Loading…».

## 0.15.0 (2026-12-31)

### Added
- A family's data can be recovered as it was at any moment of the last 30 days, from Cloudflare's own history (SETUP.md, `npm run recover`). The parent finds the family's code, needed to ask for it, in Settings → Data. The privacy policy mentions the temporary copy this makes.

### Fixed
- An empty group no longer appears in Today when another task is added. It is still in Organise.
- «Last review» said «1 points» instead of «1 point».

## 0.14.0 (2026-12-31)

### Added
- The parent can choose light, dark or like the device, in Settings.
- One notice after an update with something new, once on each device. The news have their own line in Settings.
- Footer on the parent's screens with the version, «Report a problem», the legal pages and the source code. The landing and legal pages now share one complete footer.
- «Where is my data?» among the questions of the landing page, a site map and rules for search engines.

### Changed
- Dates are DD/MM/YYYY in both languages.
- Settings follow the order of the other XKYRIVER apps, with a Help group. The update notice says «Not now» instead of «Later».
- Problem report: the buttons are «Open in Gmail» and «Other email app». The emails are deleted no later than 12 months after the problem is solved; the policy said a year, without saying from when.

### Security
- Payments and USB are blocked for every page. `version.json` names the version and is never kept in a cache.

## 0.13.0 (2026-12-31)

### Added
- «Report a problem» in the parent's Settings: an email the parent sends from Gmail or their own email app, with technical details they can see and leave out. The app keeps nothing of it. The landing and legal pages link to the support address, and the privacy policy explains what a report carries.

### Changed
- The installed app's `id` is `/app/`, as in the other XKYRIVER apps. An Android phone that installed it before may treat it as another app; families, tasks and points are not affected.

## 0.12.2 (2026-12-31)

### Security
- Every page, file and answer now carries the same security headers. New: a Content-Security-Policy that runs only the app's own scripts, and Strict-Transport-Security. Files served straight by Cloudflare, `/app/` and the legal pages included, had none of the headers before.

## 0.12.1 (2026-12-31)

### Added
- «Sign out» at the end of the parent's Settings, to use another Google account. Until now it was only in Settings → Devices, where it stays too.

### Fixed
- After signing out, the start screen said that new families cannot register even when they can.

## 0.12.0 (2026-12-31)

### Added
- The parent can erase one child for good, in Settings → Children: profile, tasks, history, points and devices. The library and the other children stay.
- A change to the terms or the privacy policy is told to every parent in the app until they have read it.

### Changed
- The legal pages name who answers for the installation, taken from a setting that stays out of the repository. Publishing without it is refused.

### Fixed
- The scrambled form of a connection's address, and spent pairing codes, are erased when their time ends, not only at the next attempt.

## 0.11.0 (2026-12-31)

### Added
- Search for tasks in the Library and wherever a task is chosen (new task, routine steps). It ignores accents, accepts parts of words, both languages and similar words («televisão» finds «Desligar os ecrãs»). What is typed stays on the device.

## 0.10.0 (2026-12-31)

### Added
- The Library shows every task and routine there is, on two boards: in use and not in use. A task or routine taken out keeps the family's changes and can be used again; Today shows only what is in use.
- Twelve routines from the app instead of three, seen whole before using them. Each routine says whether it is from the app, from the app and changed, or made by the parent. A changed one can go back to the original; one made by the parent can be deleted for good.

### Removed
- The «Add suggestions» button, which the boards replace.

## 0.9.0 (2026-12-31)

### Added
- The Guardians of the Hours: eight invented characters, each with a drawing and a story. Each child goes by one, reads its story and is congratulated by it after an approved task. Two children of a family cannot share one.
- A list of about 75 tasks by category, 30 numbered missions for anything else, and lists of routines, groups and notes.

### Changed
- Nothing is typed freely any more, on the screen or on the server. Tasks, notes and guardians show in the language of each device, the history included.
- Names, notes and device names written before are converted or erased, also when an older copy is restored. Balances, times and decisions stay the same. This cannot be undone.
- Privacy policy, terms and home page say so.

## 0.8.2 (2026-12-31)

### Fixed
- Changing the parent's language also changes the names of the ready-made tasks and routines in the library. Names the parent wrote or edited stay as they are, as do tasks already started, scheduled or in the history. Nor does the change leave two entries with the same name.

## 0.8.1 (2026-12-29)

### Changed
- The task card on the child's screen wears the colour of the chosen theme. How the time is going now colours its outline, the bar and the label, instead of the whole card.

### Fixed
- One point is written «1 ponto», not «1 pontos».

## 0.8.0 (2026-12-28)

### Added
- Other families can register with a Google account, while registrations are open: after accepting the terms each one gets its own database. Registrations start closed; the parent of the installation's own family opens and closes them in Settings → New families.
- A registered family can erase its account and all its data in Settings → Account.
- Privacy policy and terms of use in English and Portuguese (`/privacy/`, `/terms/`, `/pt/privacy/`, `/pt/terms/`).
- Limits: families in total (`MAX_FAMILIES`), requests by connection, registrations by connection and day, changes by registered family and day, and how many profiles, tasks, routines and appointments a family keeps in use.

### Changed
- Wrong pairing codes block the connection that tried them, not the family.
- The Portuguese texts say «criança» and «os teus pais» instead of «filho» and «o pai».
- The landing page invites people to register only while that is possible.
- Refreshing the screens reads less from the database as the history grows (schema 3: indexes only).

## 0.7.0 (2026-12-28)

### Added
- A landing page in English (`/`) and Portuguese (`/pt/`), with two small screens to try and the child's themes, and a share card in each language.

### Changed
- The app has its own address, `/app/`. A device with a session still gets the app at `/`, so installed phones keep working as they are; new installations and pairing codes use `/app/`.
- A failed sign-in returns to the app's sign-in screen, not to the landing page.
- An address that does not exist answers 404 with a small page, instead of the app.

### Fixed
- Opening the app in the first minute after a publication could leave the screen empty for good: a page sent in place of a file not yet available was kept as that file. It is no longer kept, and copies already stored are dropped.

## 0.6.0 (2026-12-28)

### Changed
- The app's colours come from its logo: night blue, violet and gold, in light and dark mode. The parent's top bar shows the logo's sky.
- The child's Space and Plain themes wear the same colours, and the rocket in Space is the logo's. The other themes keep their own.
- Green, yellow and red are kept for how a task or its points are; buttons are no longer green.
- The star beside the points is gold.

## 0.5.1 (2026-12-27)

### Changed
- The parent's top bar shows the app's icon beside the name; tapping it opens Today.
- The connection label reads «Ligado» / “Connected” instead of «Em direto» / “Live”.

## 0.5.0 (2026-12-27)

### Changed
- The parent's Settings are a short list in four groups. Each line says how it is set and opens its own screen; language and time zone change in the list itself.
- A device waiting for confirmation is asked about once, on every settings screen.
- The pairing code leaves the screen once a device has used it.

### Fixed
- A choice not saved yet in «Points over time» was undone when anything else in the family changed.

## 0.4.0 (2026-12-27)

### Added
- «Organise» on the parent's Today screen: saved tasks and routines can be put in any order, by dragging or with buttons, and kept in named groups that open and close.
- The order and the groups are the same on every parent device; which groups are open is remembered on each device.

## 0.3.0 (2026-12-27)

### Changed
- New logo: a rocket with a tick in its window (original drawing, chosen by the owner).
- The service worker's store is renewed, so alerts show the new icon.

## 0.2.0 (2026-12-27)

### Added
- Version numbers that change with every publication, with a git tag for each.
- «What's new» in the parent's Settings.
- `npm run deploy` refuses to publish without a new version, its changelog entry and its news.

## 0.1.0 (2026-12-19 to 2026-12-27)

Published several times under the same number, before versioning started. The tag `v0.1.0` marks the last of them.

### 2026-12-27 (cc0e317)
- Added: the child can leave a finished task and return to it from the start screen.
- Added: a notice when a phone is on its side.
- Changed: no pinch or double-tap zoom.
- Fixed: a new or returned task did not take the screen when the child was on another page.

### 2026-12-22 (1dd8c08)
- Changed: characters have their own place, never behind cards; the overview fits an iPhone X.
- Removed: the Magic theme.

### 2026-12-22 (9419e89)
- Added: anime themes for older children and dark ones for teenagers.

### 2026-12-22 (2b67cc6)
- Added: start screen, themes and characters for the child; exchange of points for time; ready-made tasks and routines; preview of a routine before starting it.

### 2026-12-22 (4f8c498)
- Changed: the parent starts and reviews tasks with one tap.

### 2026-12-22 (0846f6a)
- Added: update button.
- Fixed: screens wider than the phone.

### 2026-12-22 (b08d00d)
- Added: lab and QA environments.
- Fixed: screen lock, sound, session renewal and schedule.

### 2026-12-20 (246584e)
- Fixed: findings of eight independent reviews.

### 2026-12-19
- First publication: timed tasks and routines, the parent's review, points, history, pairing and alerts.
