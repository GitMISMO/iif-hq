# IIF Planning HQ: Data Inventory (Dec 12, 2026)

Written for GitMISMO/mismo-connections `DATA-RETENTION.md` (Jonna, Dec 5, 2026: 5 years without activity; 2 years for
email-only contacts). Writing this changed no data and cleared nothing. Counts only, no names.

## What personal data it holds, and where
This repository (`iif-hq`) holds only the page and its checks. It holds no plan data and no personal data except made-up
sample data in `tests/`. The personal data is in the private `iif-hq-data` repository, read and saved through the save relay.

| Where (iif-hq-data) | Personal data | How much |
|---|---|---|
| `data/tasks.json` | Task owners (first and last names, 170 entries across the tasks); the name and work email of whoever last changed a task (`updatedBy`) and of each history entry (`hist[].by`); names and work emails typed into task notes | 421 email mentions, 340 history entries |
| `data/raid.json` | Same fields for decisions and risks: `who`, `updatedBy`, `hist[].by`, names in notes | 54 email mentions, 39 history entries |
| `data/autos.json` | `updatedBy`, `hist[].by` (mostly `claude`), names in notes | 16 email mentions, 34 history entries |
| `data/reference.json` | Task owners in last cycle's starting plan (148 entries) and 4 email mentions | no lender or member contacts |
| `reading-copy/smartsheet-archive/` | One-time Dec 4, 2026 Smartsheet snapshot of the IIF workspace. Emails, phones, addresses and named contacts were removed before it was built; it names companies (lenders), not people. Staff first names may appear in row comments and notes | not updated |

Everyone in these files is MISMO or MBA staff, a vendor team (ICE) or a named role. There are no lender contacts,
members, or email-list sign-ups. Distinct work email addresses across data/: 5 (3 MISMO or MBA staff, 1 shared MISMO
mailbox, 1 outside lender-side address in a note). About a dozen distinct people are named as owners or editors.

Page errors (`health/errors.json`, CN-722) keep no names, accounts or addresses (emails and long numbers are blanked)
and are dropped after 14 days.

## What counts as activity here
A person's activity is being named as an owner of a task, or making a change in the page (each save records who and when
in `updatedBy`, `updatedAt` and `hist`), plus being named in a new note. Any of these starts the 5 years over.
There are no email-only contacts, so the 2 year rule does not apply.

## How long it keeps it today
Forever, with these limits: each record keeps its last 40 history entries (CN-274), and GitHub keeps every earlier
version of every file in iif-hq-data. Nothing is cleared automatically.

## How many people the rule would clear now
**0.** The earliest recorded change by anyone is Sep 26, 2026 (the plan was started then), the latest Dec 11, 2026, so
nobody has been inactive for 5 years, and there are no email-only contacts for the 2 year rule. The count in the Smartsheet
snapshot is also 0 people, since it holds no personal contact details (its 2021 to 2026 dates are company records,
not people).

## Not covered by the rule
Money figures (collections, payments) in `reference.json` and the archive are company totals kept under Accounting's
rules. Aptify, Higher Logic, Outlook and Mailchimp are MBA's and the vendors'.
