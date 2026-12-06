# Developing IIF Planning HQ

The page is one file, `index.html`, published at https://resources.mismo.org/iif-hq/.

## Checks
`npm ci`, `npx playwright install chromium`, then `npm test`. It opens the page in a headless browser against a
pretend sign-in and a pretend save relay with made-up sample data (`tests/`), so nothing real is read or changed.
When you add a feature, add a check for it in `tests/run.js`.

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
