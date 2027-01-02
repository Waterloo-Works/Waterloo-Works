This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

## Browser pictures on GitHub

From a committed task branch, push its revision to a temporary branch. The numbers are viewport widths in pixels (one to six, 320–2560). Repeat after the change with the same widths and fixture.

```bash
ref=tmp/browser/390-1280/$(git rev-parse HEAD)
git push origin HEAD:refs/heads/$ref
```

Open **Actions → Browser pictures** for that commit. Download the `browser-` artifact within a day, then delete the temporary branch with `git push origin --delete "$ref"`. `results.json` lists the commit, each width and its PNG or failure stage. A failed check fails the job. The pictures share an 8 MB limit.

The default check fills the sign-in form without submitting it. To check another page, set `path` and the Playwright steps in `scripts/browser/journey.ts`. For a page that needs data, render its components with made-up props in `scripts/browser/page.tsx` using `@/` imports and set `path` to `/browser-check`. Only the browser job copies that file into the app. Keep temporary fixtures and journey edits out of the final change.

Branches, logs and artifacts are public. Use invented data only. GitHub builds once and runs Chrome with only loopback available. Nothing deploys. Use a separate check for real accounts or external services.

## Waterloo MCP

The Streamable HTTP endpoint is `/api/mcp`. The setup page at `/job-search/connect` displays the URL for the configured `NEXT_PUBLIC_APP_URL`.

Run the app with its usual database configuration, then connect Codex to your local server:

```bash
codex mcp add waterloo --url http://localhost:3000/api/mcp
```

The server exposes `search_jobs`, `get_job`, and `create_shortlist_link` for approved public listings. Shortlist links open Job Search for the user to review and bookmark. Bookmarks use the existing Waterloo sign-in flow.

`submit_feedback` saves a user's note in the `Feedback` table, which also receives notes from the feedback form at `/feedback`. A note from the form records the sender's user id only when that sign-in still matches the account the page showed. If it does not, the note stays on the page and is not saved. A page that showed nobody saves a signed-out note only when the sign-in service reports no session. A page that does not say which account it showed is not saved. MCP notes record none. The two share a site-wide limit of 200 notes a day. Create that table once with `prisma/migrations/manual_feedback.sql` before deploying code that sends feedback.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

## Worker start time

Cloudflare parses a Worker's whole main script before the Worker starts, and refuses a deploy that takes more than one second: `Script startup exceeded CPU time limit`, code 10021. The live version stays up. Nearly all of the site's code is the page server that Next and OpenNext build, so every deploy uploads it as a module of its own, and the first request that needs a page loads it.

`build.command` in both Wrangler configs runs `scripts/bundlePageServer.ts`, which bundles the page server into `.open-next/page-server`. `alias`, `base_dir`, `find_additional_modules` and `rules` then keep it out of the main script. If an OpenNext upgrade changes how its Worker loads the page server, the deploy stops and names the script to update.

`wrangler deploy` prints `Worker Startup Time`. If it climbs, profile the main script:

```bash
npx wrangler deploy --dry-run --config wrangler.jsonc --outfile .open-next/worker.bundle
npx wrangler check startup --worker .open-next/worker.bundle --outfile .open-next/startup.cpuprofile
```

Run both. Without `--worker`, `check startup` builds like a real deploy and writes to `RELEASE_FILES`.

## Files during a deploy

For up to a minute after a deploy, Cloudflare serves the old and the new version side by side. Each holds only its own scripts, styles and pictures, so a page from one can ask the other for a file it does not have and end on an error screen. Every deploy therefore first copies its files to a Workers KV store, `RELEASE_FILES`, and the Worker answers from there for a file its own version lacks (`lib/releaseFiles.ts`). waterloo.app and preview each have their own store.

`wrangler deploy` does the copying: `build.command` in both Wrangler configs then runs `scripts/storeReleaseFiles.ts`, before anything is uploaded. It then reads the store back. If the store cannot be written or lacks a file, the deploy stops and the live version stays. `--dry-run` writes nothing. The token or sign-in that deploys needs edit rights on Workers KV storage.

A form or button has the same problem: it calls a server action by an id that Next makes anew for each build, whatever the encryption key. So each deploy also stores the file and export name behind each id, and the Worker turns another release's id into its own (`lib/releaseActions.ts`). To keep a form on an open page working, export its action from a `"use server"` file and keep its name, file and argument count. An open page then runs the new version, so rename the action when an argument or the result changes meaning. Next does not draw the page again after such a call, so the page has to show the change from the action's answer (`components/InboxAlerts.tsx`). An action written inside a component is not covered, nor is a form sent without JavaScript. When there is no match, the page says to reload and keeps what was typed (`lib/actionError.ts`).

A file stays for 30 days after the last deploy that included it, so pages left open keep working too. If no deploy happens for longer than that, the next one is only half covered. A file removed from `public/` still answers for an hour after the deploy that removes it. To take it down sooner, delete it from the store:

```bash
npx wrangler kv key delete "/path/of/the/file.png" --binding RELEASE_FILES --remote --config wrangler.jsonc
```

Both versions have to store their files and actions and read the store. The first deploy that adds it, and any switch to or from a version older than that, is not covered.

## Job attachments

Before deploying, apply `prisma/migrations/manual_job_attachments.sql` once to the Supabase database used by the app, then regenerate the Prisma client. The migration adds the job attachment table and a private `job-attachments` bucket. Keep the bucket private with no direct client access, including through existing storage policies.

Set `SUPABASE_SECRET_KEY` as a server-only runtime secret for the same project as `NEXT_PUBLIC_SUPABASE_URL`. Never expose it through a public variable. The server uses it for this bucket and to count Supabase's sign-in limits per visitor (see Security & Configuration Tips in `AGENTS.md`). Uploads and downloads need this secret, not ordinary job submissions.

Without the secret, the attachment field on Post a job and Edit job stays hidden, saved files get no links on any page, and job submissions and edits still save without files. Setting the secret brings the field and the links back with no code change. The migration is still needed before the secret is set.

Posters can attach up to three PDFs, Word documents, JPEGs or PNGs (5 MB each). Files upload to Supabase Storage on submit, not selection. Posters can download their saved files from My job submissions or the editor. Only the poster and admins can download them until approval. Editing returns the listing and its files to review. The separate draft editor (`/draft-job` on waterloo.app, `/post-job` on preview) does not submit jobs.

## Archived jobs

Before deploying, apply `prisma/migrations/manual_job_archive.sql`, let it commit, then apply `prisma/migrations/manual_job_archive_check.sql`. Regenerate the Prisma client. The first file adds an `ARCHIVED` status and two empty columns. The second file checks that an archived job has a time and a reason, and that every other job has neither. Neither file changes existing rows.

Deploy the reader to both sites before storing any `ARCHIVED` value. A site that does not know the status cannot read a row that uses it. `scripts/archive-closed-mecka.ts` reads a JSON check from standard input and prints an update only for a row that still matches, with every reading of that application showing Job not found. It does not connect to a database. Apply a printed statement only after both sites can read `ARCHIVED` and there is separate consent. Keep the returned `updatedAt` for that row's rollback. A mismatch is printed as a skip and changes no row.

## Closed job checks

Once a day the production Worker reads the application page of each approved job on Ashby and flags the ones Ashby no longer has. Flags show in Admin with **Archive** and **Dismiss**. Nothing is archived or restored on its own: Archive reads the page again first and stops if the job opens, Ashby gives no clear answer or the listing changed. Dismiss keeps the job up and stays quiet until the listing is edited.

A job counts as closed only when its application page and its job page are both missing, and its employer's live Ashby board does not list it but still opens a job it does list. Ashby answers 404 with no job in the page data, and its script then writes "Job not found". An unknown employer gets the same 404, which is why the board has to agree. A job missing from the board alone is never closed, because unlisted jobs still take applications. The board is read between the two missing pages, afresh for every job, and a board that lists nothing settles nothing, so an outage does not pass for a closure. An employer's last job on Ashby is therefore never flagged. Timeouts, blocks, redirects, server errors and pages in any other shape change nothing. `lib/jobs/closureCheck.ts` holds these rules.

Before the first deploy with the check on, apply `prisma/migrations/manual_job_closure_checks.sql` once. It adds two empty tables. Admin works with or without them, but a run fails without them.

`wrangler.jsonc` turns the check on with `ASHBY_CLOSURE_CHECK_ENABLED` set to `"1"` and one schedule under `triggers`. It runs at 10:17 UTC, which is 2:17 AM Pacific in winter and 3:17 AM in summer.

To turn it off, set the switch to `"0"`, set `"crons": []` and deploy. Removing the `triggers` key leaves the old schedule running. Flags already found stay in Admin. Never add the schedule or the switch to `wrangler.preview.jsonc`: preview shares the production database, and the check refuses to run there.

A run reads at most 200 jobs, four at a time, with no more than four requests of eight seconds and 2 MB each per job. It starts no new job after ten minutes, and the next day carries on where it stopped. The `JobClosureRun` row holds the last run's date and how many jobs were open, closed or uncertain. If every job is uncertain, Ashby has probably changed its pages, and `closureCheck.ts` needs an update.

It costs one Worker request a day and its CPU time. On Cloudflare's Standard plan, use past the included amounts is $0.30 per million requests and $0.02 per million CPU milliseconds, and requests the Worker sends out are free. It uses no AI and no paid scraper.

## Gone application pages

Before deploying, apply `prisma/migrations/manual_job_source_gone.sql` once to the Supabase database used by the app, then regenerate the Prisma client. Apply it before the new code serves traffic: listing pages read the new column. It adds one empty column, so the previous code keeps working against the migrated table. Preview shares the production database and deploys on every merge, so apply it before merging code that reads the column.

When any server process reads Not Found or Gone for an approved job's application page, it stores the time on the job. From then on every server process shows that job without the board's text for a day, also when the page only fails, and asks the page again after that. A page that answers again clears the time. Storing it never moves the job's `updatedAt`, so an edit form or review opened earlier still saves. A saved change to the title, company or link clears the time, and the next public read asks the page again. An answer that a slower read stores after such a save does not reach the changed job. A page that answers any other way without the posting, or a board that leaves the job out, hides the text only in the process that read it. Preview shows these jobs too but stores nothing, as with every other job write there. `lib/postings/sourceGone.ts` holds the two statements.

## Job pay and equity

Before deploying, apply `prisma/migrations/manual_job_pay.sql` once to the Supabase database used by the app, then regenerate the Prisma client. Apply it before the new code serves traffic: listing pages read the new columns. It only adds columns and checks, so the previous code keeps working against the migrated table. Existing rows are not backfilled and keep showing their `salaryMin` and `salaryMax` text.

To roll back pay, redeploy a reader that still understands `ARCHIVED` if any job has that status, and leave the pay columns in place. A reader from before the archive status cannot load those rows. Replaced pay stays readable as text in `salaryMin` and `salaryMax`, but equity is not shown until the new code is back. A pay edit made by the previous code changes only the text, so the steps below keep a copy of the text to find those edits.

Both switches need job writes paused: no new submissions, edits, approvals, rejections or archives, for example by taking the site offline, and no request still in flight. A write that lands between the SQL and the switch is missed.

To switch to the previous code:

1. Pause job writes and wait for requests in flight to finish.
2. Record the pay text. The record holds unpublished pay, so create and lock it down in one transaction:

   ```sql
   BEGIN;
   CREATE TABLE public."JobPayBaseline" AS SELECT id, "salaryMin", "salaryMax" FROM public."Job";
   ALTER TABLE public."JobPayBaseline" ENABLE ROW LEVEL SECURITY;
   REVOKE ALL ON public."JobPayBaseline" FROM PUBLIC, anon, authenticated, waterloo_worker;
   COMMIT;
   ```

3. Deploy the previous code, and resume writes once only that version serves traffic.

To switch back to the new code:

1. Pause job writes and wait for requests in flight to finish.
2. Clear the structured cash only where the text changed, then drop the record. Equity and unchanged jobs stay as they are:

   ```sql
   BEGIN;
   UPDATE public."Job" AS j
   SET "cashMin" = NULL, "cashMax" = NULL, "cashCurrency" = NULL, "cashPeriod" = NULL
   FROM public."JobPayBaseline" AS b
   WHERE j.id = b.id
     AND (j."salaryMin" IS DISTINCT FROM b."salaryMin" OR j."salaryMax" IS DISTINCT FROM b."salaryMax");
   DROP TABLE public."JobPayBaseline";
   COMMIT;
   ```

3. Deploy the new code, and resume writes once only that version serves traffic.

Dropping the pay columns loses the currency, period and equity of those jobs.

Base pay is optional on the posting form. Admin review flags a job with no base pay or only one end of a range, so a reviewer can check local disclosure rules. `lib/postings/pay.ts` holds the accepted values and the display format.

## Job link import

`lib/postings/importJob.server.ts` reads one public job link into suggestions for the posting form. It fetches only from a deployed Cloudflare Worker that has the secret `JOB_IMPORT_EGRESS` set to `cloudflare-public`; everywhere else it answers `unavailable-here`. Set it once on a deployed Worker with `npx wrangler secret put JOB_IMPORT_EGRESS --config <the Worker's config>`. Never set it in `.dev.vars` or another local environment: local Workers can reach private network addresses.

Post a job shows this as **Fill from a link**, through `POST /api/jobs/import`. The route takes only the address, from a signed-in same-origin poster, and is off on preview. Each hour it allows 20 reads per account, 40 per client IP and 200 per site the reader contacts, redirects and board APIs included, counted as hashes in `MailLimit`. Pasted job text is read in the browser and never sent. A fill changes only fields the poster has not touched and saves nothing.
