# Developing IIF Planning HQ

Personal data kept for this system, and what the retention rule would clear: DATA-INVENTORY.md.

The page is one file, `index.html`, published at https://resources.mismo.org/iif-hq/.

## Checks
`npm ci`, `npx playwright install chromium`, then `npm test`. It opens the page in a headless browser against a
pretend sign-in and a pretend save relay with made-up sample data (`tests/`), so nothing real is read or changed.
When you add a feature, add a check for it in `tests/run.js`.

Accessibility scan (CN-500, Dec 12, 2026): `npm test` also runs axe-core (WCAG 2.0/2.1 A and AA) on every menu page and fails on any problem (labels, contrast, keyboard use). Fix the page, don't loosen the check. GitHub runs all checks on every push and pull request (`.github/workflows/checks.yml`).

No check may depend on today's date (CN-274): `tests/harness.js` fixes the page's clock at Nov 25, 2026, 2 PM
(a check fails if it can't), and sample dates are built from that. After changing a check, run it on a month's last
day and on Dec 31 too: `HQ_TEST_NOW=2027-02-28T23:30:00 npm test` and `HQ_TEST_NOW=2026-12-31T23:30:00 npm test`.

Storage watch (CN-274): the page measures each part of the plan on every read and save and puts any file over
716,800 bytes (70% of the relay's 1 MB) on System Health; iif-hq-data's daily **Storage Watch** workflow
(`tools/storage-watch.py`) fails for the same files, for the Failure Watcher.

Page errors (CN-722): the first script in `index.html` sends errors on people's screens to the save relay
(`POST /iif-hq/errors`: page, message, source, line, column, version; once per kind per page load, at most 10,
emails and long numbers blanked, no sign-in). The relay keeps them in iif-hq-data `health/errors.json` when the
`iif-hq` project has `"pageErrors": true` in projects.json (CN-723). iif-hq-data's **Health Report** workflow
(`tools/health-report.py`, every 6 hours) writes `data/health-report.json`, amber while any error was seen in
the last 24 hours; the Failure Watcher reads it.

## Goes live (publish steps)
Commit to `main` (or merge a pull request). The GitHub Actions workflow **Checks and Publish**
(`.github/workflows/checks.yml`) runs `npm test` first and publishes `index.html` to resources.mismo.org/iif-hq/
only when every check passes (CN-237, Dec 6, 2026, like the Assessor Portal). If a check fails, nothing is
published and the live page stays as it was. This holds once GitHub Pages' source for this repository is set to
"GitHub Actions" (Settings › Pages › Source, an admin setting; as of Dec 6, 2026 it is still "Deploy from a branch",
so main also goes live on its own, checked or not, until Jonna switches it). To publish again by hand: `gh workflow run checks.yml -R GitMISMO/iif-hq`.

Roll back: revert the commit on `main` (`git revert <commit>`) and push; the workflow checks and publishes the
earlier version.

## Page safety list (Content-Security-Policy)
The `<meta http-equiv="Content-Security-Policy">` near the top of `index.html` lists the only places the page may
load code from or send data to: this site (resources.mismo.org, for /assets/session.js, back.js and holiday.js),
the save relay, and Google Fonts. Anything else, such as an injected script sending records elsewhere, is refused
by the browser. If a change starts using a new place, add it to the list in the same change. Two checks in
`npm test` fail if the list is missing, comes after a script, is too loose, or blocks anything the page does.
