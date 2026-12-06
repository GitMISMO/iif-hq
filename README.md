# iif-hq
IIF Planning HQ: planning and tracking the Innovation Investment Fund (IIF) cycle, from kickoff to collections.
Live at https://resources.mismo.org/iif-hq/ (sign-in required).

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

## Checks
`npm install`, `npx playwright install chromium`, then `npm test` opens the page in a headless
browser against a pretend sign-in and a pretend save relay (`tests/harness.js`) with made-up sample
data (`tests/sample-reference.json`), and runs the checks in `tests/run.js`. Nothing real is read or
changed. Run them before uploading a new index.html (GitHub runs them again before publishing); when you add a feature, add a check for it.
The Back checks use the live `https://resources.mismo.org/assets/back.js` (or `MISMO_BACK=<file>`).
