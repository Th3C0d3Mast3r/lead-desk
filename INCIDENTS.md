# Incidents

Six reported problems. Each has a test that failed before the fix and passes after it. Run them all with `npm test`.

`npm test` itself was also broken: `node --test test/` fails on Node 22 and later with "Cannot find module". The script now uses `node --test "test/*.test.js"`.

## 1. Late night leads missing from the summary

**How I found it:** In `digest.js` the end time has `+05:30` but the start time doesn't. I ran the function with the clock set to IST and then UTC. IST was fine. In UTC the day started at 5:30 AM IST.

**Cause:** The code (and the README) assumed the server clock is IST because it runs in Mumbai. Lambda uses UTC by default in every region. So leads from 12:00 to 5:30 AM IST were skipped and never showed up in any summary.

**Fix:** Add `+05:30` to the start time. The day calculation now lives in `server/lib/ist.js`, shared with "Leads today". The README is corrected.

**Test:** `test/digest.test.js` runs the summary with the server clock in UTC and in IST. Only the UTC one failed before the fix.

## 2. "Leads today" drops to zero

**How I found it:** The count was a variable in `app.js`. The README says production runs several copies of the API and shuts idle ones down.

**Cause:** Each copy had its own count, starting from 0. The number depended on which copy answered. On a laptop there is only one copy, so it looked fine.

**Fix:** Count today's leads from the database. "Today" now means the IST day.

**Test:** `test/stats.test.js` starts several copies of the API on one database and checks they agree. It also checks the day changes at IST midnight.

## 3. Leads list is slow

**How I found it:** The list route ran queries inside a loop. With the 400 sample leads that is 669 queries. At about 10 ms each, that is roughly 6.7 seconds. This is worked out from the README's number, not timed in production.

**Cause:** One query for the owner and one for the notes count, for every lead.

**Fix:** One query that joins the owner's name and a notes count grouped by lead. The request now makes 2 queries in total (the signed-in user, then the list), however many leads there are.

**Test:** `test/list.test.js` counts queries with 1 lead and with 51. It also checks that owner names, notes counts and order are correct.

## 4. Manager sees another team's leads

**How I found it:** `access.js` treated managers the same as admins, though the comment above it says "every lead in their team". Then I checked which routes use that rule.

**Cause:** Two problems:
- Managers had no team filter.
- Opening a lead by id, and adding a note to it, had no access check at all. Any user could read any lead by changing the id.

**Fix:** Managers are limited to their team. Both of those routes now use the same rule as the list. They return 404, so nobody can tell the lead exists.

**Test:** `test/access.test.js` checks list, open and add note for an admin, a manager and a member.

## 5. Notes show up empty

**How I found it:** The lead page reads `notes.content`. In a database with older notes, `content` was empty but `body` still had the text.

**Cause:** Migration `003` added `content` and was meant to copy the old text into it, but its condition was reversed: `WHERE content IS NOT NULL`. The column had just been added, so every row was NULL and nothing was copied. Notes written since then save both columns, so only older notes look empty. The text was never lost. `seed.js` also wrote only `body`, so sample notes were empty too.

**Fix:** New migration `004` copies `body` into `content` where `content` is NULL. `003` has already run in production, so editing it would do nothing. `seed.js` now writes both columns.

**Test:** `test/migrations.test.js` writes a note before `003`, migrates, and reads it through the API. It also checks that existing `content` is not overwritten.

## 6. Double thank-you emails and double leads

**How I found it:** I sent the same form twice at once with the same `submission_id`. It created two leads and two emails.

**Cause:** The form already sends the same `submission_id` for repeated taps, but the server only stored it and never checked it. The email was also sent before the lead was saved.

**Fix:**
- New migration `005` makes `submission_id` unique. The database has to enforce this, because two taps can reach two different copies of the API.
- The lead is saved first and the email is sent only if a new lead was created. A repeated tap gets the first lead's id back.
- If the email fails, the lead is kept and the error is logged. The email is not retried.
- Duplicates already in production are not deleted. `005` marks their `submission_id` with `#duplicate-<lead id>` so they can be found and reviewed.

**Test:** `test/submissions.test.js` sends five taps across two copies of the API and expects one lead and one email. `test/migrations.test.js` checks that `005` works when duplicates already exist.
