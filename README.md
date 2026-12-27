# iif-hq
IIF Planning HQ: planning and tracking the Innovation Investment Fund (IIF) cycle, from kickoff to collections.
Live at https://resources.mismo.org/iif-hq/ (sign-in required).

This file is the full guide: read it and you know how to work on IIF Planning HQ safely. DEVELOPING.md has the
check and publish details; DATA-INVENTORY.md lists the personal data it keeps; CHANGELOG.md is the history.

## What it does
Staff use it to run the yearly IIF cycle: the task list (due dates, owners, Done marks), decisions and risks (RAID), the
automations list (A01 and so on), and last cycle's figures with the starting plan. Roles (set per person in People & Access):
Admin and Staff change the plan, View is read-only.

## Where it lives
- Code: this repository (GitMISMO/iif-hq). The whole page is one file, `index.html` (about 210 KB), plus `tests/`.
- Data: the private GitMISMO/iif-hq-data (`data/tasks.json`, `raid.json`, `autos.json`, `reference.json`; also a read-only
  `reading-copy/` with the Dec 4, 2026 Smartsheet archive). Every save is a commit there. Never put data, a key or a
  token in this repository.
- Live page: GitHub Pages, https://resources.mismo.org/iif-hq/. Saves go through the resources.mismo.org save relay under
  the project key `iif-hq`; sign-in comes from the shared `/assets/session.js`.

## Build, test, publish
- Test: `npm ci`, `npx playwright install chromium`, `npm test` (see Checks below). Add a check for every feature.
- Publish: commit to `main`. The Checks and Publish workflow (`.github/workflows/checks.yml`) runs `npm test` and
  publishes `index.html` only if every check passes. A pull request runs the checks only. By hand:
  `gh workflow run checks.yml -R GitMISMO/iif-hq`. Roll back with `git revert` and push.
- Changes go through Change Notices in GitMISMO/mismo-connections (read its README.md and BUILD-STANDARDS.md first).
  Only change this system, never another system's repository or data.

## What it connects to
- Member 360 reads the due dates and Done marks of nine key tasks (t006, t014, t017, t033, t046, t063, t082, t903, t088)
  from `iif-hq/data/tasks` in iif-hq-data, read only, to show the IIF cycle timeline. One way only. Never rename or remove
  those task IDs: Member 360 would fall back to its built-in date. IIF Planning HQ only links to Member 360 for lender
  status.
- The save relay (reads and saves), `/assets/session.js`, `/assets/back.js`, `/assets/holiday.js` (shared, owned elsewhere)
  and Google Fonts. These are the only places the page may reach (page safety list, below).
- iif-hq-data's daily Storage Watch workflow checks file sizes.
- Errors on people's screens go to the save relay (`health/errors.json` in iif-hq-data; on since Dec 26, 2026, CN-723);
  iif-hq-data's Health Report workflow sends the last 24 hours' to the Failure Watcher (`data/health-report.json`).

## The rules and decisions
Set up the same way as Summit HQ. The plan lives in the private `iif-hq-data` repo and is saved
through the resources.mismo.org relay under the project key `iif-hq`. No token, secret or plan data is
ever kept in this repo.

Who can do what (set per person in People & Access):
- **Admin** and **Staff**: change the plan.
- **View**: read-only.

Before uploading a new copy of index.html, download the current one from GitHub first and
make changes to that copy, so nothing that changed since is undone.

Goes live only after its checks pass (CN-237): every change to main runs the Checks and Publish workflow,
which runs `npm test` and publishes only if every check passes; otherwise the live page stays as it was.
The page has a page safety list (Content-Security-Policy) naming the only places it may load code from or
send data to. See DEVELOPING.md.

Back and Forward: the browser's Back button goes to the last page you were on and closes an open
panel first (on a narrow screen, the open menu too); it never undoes a change. This comes from the
shared `/assets/back.js` (owned by Forms and shared pages), loaded right after `/assets/session.js`;
never copy it here or add `history.pushState` for this (CN-033). A new panel or drawer is registered
with `MismoBack.layer({isOpen, close})`, bottom layer first.

Masthead: Certification Management's, to the pixel (CN-053; `hub/standards/mismo-brand.md`). `--hq-h` is
68px (62px at 560px and under) and the left menu and side panel are placed from it, never from a fixed
number. The December hat comes from the shared `/assets/holiday.js` (loaded by session.js); never add
the old `.santa` / `#mismo-hat` / `data-season` hat back.

GitHub's hourly limit (CN-117): every tool on the save relay shares one GitHub account and its 5,000
calls an hour. This page re-reads tasks, decisions and automations every 2 minutes (3 when idle), the
starting plan every 15 minutes, and nothing while the tab is hidden (one catch-up read when it shows).
A rate-limit answer (HTTP 429, RATE_LIMITED, or "rate limit exceeded") pauses every relay call for 5
minutes or until the reset time given; a save made then is kept on the page and sent after, never
taken back. Don't shorten these timings.

Background problems (CN-120): no pop-up, banner or toast ever tells staff about something in the
background (GitHub's hourly limit, the save relay or its key, a read that failed on its own, missing
starting data). Each goes on System Health as a Problem or Warning with what's wrong, since when and
what fixes it, and clears once it works again. There's no System Health page yet, so it's one quiet line
under each page that only Jonna sees (never a count in the left menu); when the page can't open, she
also sees the cause on the opening card. A message about a person's own save stays, calmly worded,
and never names GitHub, the relay, a key, a flow, a job or a repository.

Storage watch (CN-274): the save relay takes at most 1 MB a file. Each time the page reads or saves a
part of the plan it measures it as stored in iif-hq-data; over 70% of 1 MB (716,800 bytes) it goes on
System Health as a Warning naming the file and its size, never a pop-up. iif-hq-data's daily Storage
Watch check fails then too, so the Failure Watcher picks it up. Each record keeps only its last 40
history entries, so no file is a log that only grows.

## Checks
`npm install`, `npx playwright install chromium`, then `npm test` opens the page in a headless
browser against a pretend sign-in and a pretend save relay (`tests/harness.js`) with made-up sample
data (`tests/sample-reference.json`), and runs the checks in `tests/run.js`. Nothing real is read or
changed. Run them before uploading a new index.html (GitHub runs them again before publishing); when you add a feature, add a check for it.
The page's clock is fixed in every check (Nov 25, 2026 by default), so no check depends on today's date
(CN-274); `HQ_TEST_NOW=2026-12-31T23:30:00 npm test` runs them on another date to prove it.
The Back checks use the live `https://resources.mismo.org/assets/back.js` (or `MISMO_BACK=<file>`).
