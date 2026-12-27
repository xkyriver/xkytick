# XkyTick · Implementation decisions and open questions

What was decided while building version 0.1.0, where it differs from a literal reading of the specification, and what still needs the owner. Cost stays at zero in every case: everything runs on the Workers Free plan.

## Implementation decisions

| Decision | Why | Effect on cost or privacy | Tests |
| --- | --- | --- | --- |
| One Durable Object with SQLite per family, one installation per family (`FAMILY_NAME`) | Serialises every command, so one decision and one start per action without distributed locks | Free plan; data stays in one object | B03, A14 |
| The business engine is synchronous TypeScript over a small `Db` interface, run on the Durable Object storage in production and on `node:sqlite` in the tests | The same code is tested and deployed | None | All A, B and C tests |
| Every command has an idempotency key; tasks carry a version | A retry after a lost response returns the first result instead of acting twice | None | B03, A14 |
| A single Durable Object alarm drives a `jobs` table (reminders, deadline, no-confirmation check, schedules, period boundaries) | No per-second work; overdue jobs run once after an outage | Minimal requests | C05, C06, C11 |
| Live screens use hibernating WebSockets that carry only a `version` number; the client then reads the state | No data in the push channel; idle sockets cost nothing | No task data in socket frames | E2E |
| The child's tap is stored on the phone first and sent with the tap id as key | A tap without network is kept, and a repeat applies once | Tap time stays on the phone until sent | C03 |
| A tap is "confirmed" only if it reaches the server within 5 s and the phone clock is within 5 s of the server; otherwise the parent must choose the time | The server never trusts a phone clock beyond 5 s | None | C03, C04 |
| Parent actions are never queued offline; the screen says nothing was changed | No false success | None | C10 (E2E) |
| Push texts on the lock screen are short; names of tasks appear only inside the app | Less exposure on a shared or locked screen | Less data on the lock screen | C01 |
| The service worker caches only the app shell, never `/api` or `/auth` | A stale copy can never show an old balance | None | Design; physical check pending |
| The app's tune is original, under 30 s, generated with WebAudio, and plays only in the foreground after a first tap | iOS needs a user gesture for sound; locked phones use the system sound | No audio files | Physical pending |
| Pairing uses an 8-character code (also inside a QR with a link), valid 5 min, single use, stored as a hash; 10 wrong codes in 15 min cancel all invitations; the parent confirms the new device | Short-lived, guessing is blocked, and nothing works without the parent | No child email or account | C07 |
| The first parent sign-in binds the Google account; recovery is a server-side `PARENT_REBIND` switch that only the owner can set | "Only the parent decides" even if the allowlist has more addresses | Old parent sessions end on rebind | C07 (rebind test) |
| Restore is allowed only into an installation without profiles, from the parent's own export | No accidental overwrite of a live family | Export excludes devices and subscriptions | B07 |
| Interface strings are written in English in the code and looked up in a pt-PT dictionary; a test fails if any string lacks a translation | No half-translated screen | None | `pt.test.ts` |
| Three environments: lab, QA, production (owner's request, 22/12/2026). The lab replaces the network around the real bundle; the Worker has no test hooks | Tests can never reach the family's data, and everything but the physical phones can be checked without the owner | Free plan: QA is one more Worker. No shared data, secrets or keys | `npm run verify` |
| A local-only parent sign-in (`DEV_LOGIN`) exists for tests | Run the full app and the E2E without a Google account | Off by default; must stay off when published | E2E |

## Differences from the specification

- Names typed by the parent (tasks, routines, the ready-made ones) are stored as typed, in the parent's language at that moment. A pt-PT child sees "Breakfast" if the parent's screen was in English when they were created. Only the interface is translated.
- The child's "late" screen shows the expected result as information, with the current balance next to it, because the balance only changes after the parent decides.
- The no-confirmation warning fires at the smaller of 30 s and half the duration (NOTIFICATIONS.md suggests a short interval without a fixed value).

- A restore accepts up to 16 MB. Ordinary requests keep the 64 KB limit. A copy from a newer schema is refused (409 `importNewer`), and a copy whose balances do not add up is refused as a whole (400 `importInvalid`).
- The child's tap is kept on the device until the server gives a final answer. A retry sent long after the tap is still marked uncertain by the server's own clock, so retrying never makes a late tap look on time.

- Corrections after a decision (review, note, deletion, adjustment) state the child on screen and what the parent saw: the task version for reviews (a note edit advances it too), the revision for adjustments. Another child is refused with `wrongChild`; an older version or revision with `entryChanged` and the current values. Nothing is ever applied over a newer change or to another child.
- A reminder counts as given for a device when the push service accepted it. A refused one is sent again at the threshold of a new deadline; a reminder switched off is never sent on a retry (owner's decision, 19/12/2026).
- Restore cross-checks reviews, task points and ledger owners, besides balances, openings and adjustments. Every entry needs its first line (even worth zero), and every correction into a closed period its compensation.
- Shortening a task below the time used counts as reaching the deadline: one time-up alert per role, no separate "duration changed", no debit (owner's decision, 19/12/2026).
- A decision carries the points the parent saw and confirmed. The server still computes the points; when its value differs (the task crossed into the next lateness block while the request travelled) it refuses with `pointsChanged`, changes nothing and the screen shows the new amount to confirm again. The field is required: a request without it (an outdated app, a script) is refused with `updateRequired` (owner's decision, 20/12/2026).
- Each time the parent sends a task back, the attempt opens a new round. A tap carries the round on the child's screen; a tap of an earlier round (another device offline, say) is recorded as stale, changes nothing and leaves the parent a notice. Pauses and duration changes keep the round. A tap stored by an older app, without a round, is judged by its time against the last return. The last return is the first segment that starts after the latest applied tap was received, so later pauses and resumes do not move it. The time of a valid tap never goes back before the round began.
- A device with alerts switched off gets no automatic message, queued retries included; the parent's test push still goes.
- A message is sent at most once per event and device once accepted. One dropped only because it no longer applied (pause, moved deadline) is sent when the same event applies again.
- Signing out never throws away a pending «Já terminei!»: it is sent first, and while one is still waiting the device stays signed in. A sign-out takes effect on the device only once the server confirms it (review-01 F3).
- A failed first read of the session (no network, 5xx) is not "no session": the app retries and never shows the sign-in or pairing screen for a session it could not check (review-01 F1).
- A session lasts 180 days and is renewed when the app starts, once it is 30 days old. Only revoking, signing out or 150 days or more without opening the app ends it.
- The screen lock follows one wish at a time and is taken again when the app returns to the front. The sound button comes back whenever the system stops the audio.
- A published update never reloads the app by itself. The open app compares its main script with `/version.json` (at start, on return, when the live connection reopens and every 5 minutes) and shows an Update button. "Later" hides it for 4 hours; it stays in Settings. On the child's device it waits until no task is active. The service worker is not used for this because its file rarely changes between versions (owner's request, 22/12/2026).
- Once the child has told, the parent approves or rejects with one tap on the card, each button showing its points; in a routine the next step starts too, unless unticked. Neutral, the calculation and an uncertain time keep the full review. The buttons ignore presses for 0.7 s after they appear, so a press meant for another button decides nothing. Saved tasks start with one tap from Today; a routine opens its steps first, with the start button below them (owner's request, 22/12/2026).
- The app does not zoom and stays upright (owner's request, 27/12/2026). Android follows the manifest once installed; iPhone gives web apps no way to stop rotation, so a phone on its side shows only a notice to turn it. Cost: people who zoom to read must use the phone's own text or zoom settings.
- The child's app opens on an overview: greeting, what comes next, what was done today, the last result. An open task takes the whole screen, without links to anything else. Once the child has told the parent, they may go back to the overview, where the task waits as one line; a task given back or a new one takes the screen again, from any page (27/12/2026). The child picks a theme (space, sea, forest, dinosaurs; ninja, cherry blossom or robots, in an anime style for older children; portal, eclipse or storm, for teenagers, with a dark interface whatever the phone's setting; or plain); it is kept on the device and changes only colours and drawings. The drawings are original (no character or design from an existing series), still, and never sad, and text always sits on solid cards. The characters have their own place at the top of the overview, where no card covers them; during a task one of them sits above the card. The version is shown in the child's Alerts screen (owner's request, 22/12/2026).
- The child exchanges points for time (owner's request, 22/12/2026). It is the one movement the child decides, so it is an exception to "only the parent decides" and stays within the parent's rules: available or not, minutes per point (5 at first) and days of the week (Saturday and Sunday at first), for the whole family. The server checks the family's local day, the balance (never below zero) and the rate the child saw (`exchangeChanged`). A repeated request counts once. The parent gets an alert and a notice, and can undo an exchange. Changing the rules never changes past exchanges. The app records the time won; it does not count it down.
- Exchanges have a table of their own (schema 2, which only adds that table). In the ledger they are `manual` lines of origin `exchange:<id>`, so no existing line is rewritten. An earlier version of the app still runs on this data after a rollback, showing them as manual adjustments. Copies of schema 1 still restore.
- A new family gets 6 tasks and 3 routines with its first profile, in the parent's language (owner's request, 22/12/2026). They are ordinary entries, never added over a library the parent already made. The Library offers the missing ones by name, which is also how an existing family gets them.
- A push service's "gone" answer drops a device's subscription only if it is still the one the send went to (review-01 F2).
- Start, restart and duration-change messages are not sent after the time is up. A new request or return drops the opposite message still queued (marked replaced, never revived). A valid tap closes that attempt's delivery notices.
- Restore checks the period chain (one reset line per later period) and decides "after the close" by ledger order, which settles equal times (DATABASE.md).
- The time-up alert belongs to one deadline. Changing the duration replaces it; pausing and resuming after it passed does not repeat it.
- Each delivered version should be identifiable. The published version is Worker 2e179d05 (27/12/2026, v0.1.0, commit cb4c64c, interface `index-BONGl38i.js`); before it, 64be61d6 (22/12/2026, commit 4c1beba), 557646f9 (22/12/2026, commit 98a683f), bae1d3a7 (22/12/2026, commit 88bff65), 3b7cc58c (22/12/2026, commit ada5c46), d423ec7d (22/12/2026, commit 8d3cd93), 9c900b1d (22/12/2026, commit 7ee32ed), de0e11dc (20/12/2026) and 05be43be (19/12/2026). Settings shows the commit the app was built from.

## Needs the owner

1. **Google sign-in.** Done: OAuth client created, secret and parent address set as Worker secrets (never in the repository). The parent's first real sign-in on the live site is still to be confirmed.
2. **Test installation.** Done: published at the owner's request. Every redeploy waits for a new explicit go-ahead.
3. **Production keys.** Done: VAPID key pair generated; the private key is a Worker secret.
4. **Physical tests** on the child's iPhone X, the parent's iPhone 16e and an Android phone, following the matrix in VERIFICATION.md.
5. **Product tuning during the pilot:** reminder thresholds (now 2 min and 30 s), the tune, how progress is shown to the child, the policy for days without tasks, and the starting reset mode (now "keep accumulating").
6. **Repository.** Done: private repository `xkyriver/xkytick`. Commits and pushes wait for the owner.
7. **QA.** Configured, not published: it needs a go-ahead and a separate Google OAuth client.
