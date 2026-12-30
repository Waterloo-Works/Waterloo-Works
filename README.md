This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

## Waterloo MCP

The Streamable HTTP endpoint is `/api/mcp`. The setup page at `/job-search/connect` displays the URL for the configured `NEXT_PUBLIC_APP_URL`.

Run the app with its usual database configuration, then connect Codex to your local server:

```bash
codex mcp add waterloo --url http://localhost:3000/api/mcp
```

The server exposes `search_jobs`, `get_job`, and `create_shortlist_link` for approved public listings. Shortlist links open Job Search for the user to review and bookmark. Bookmarks use the existing Waterloo sign-in flow.

`submit_feedback` saves a user's note in the `Feedback` table, which also receives notes from the feedback form at `/feedback`. A note sent from the form while signed in records the sender's user id; signed-out and MCP notes record none. The two share a site-wide limit of 200 notes a day. Create that table once with `prisma/migrations/manual_feedback.sql` before deploying code that sends feedback.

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

## Job attachments

Before deploying, apply `prisma/migrations/manual_job_attachments.sql` once to the Supabase database used by the app, then regenerate the Prisma client. The migration adds the job attachment table and a private `job-attachments` bucket. Keep the bucket private with no direct client access, including through existing storage policies.

Set `SUPABASE_SECRET_KEY` as a server-only runtime secret for the same project as `NEXT_PUBLIC_SUPABASE_URL`. Never expose it through a public variable. The server uses it for this bucket and to count Supabase's sign-in limits per visitor (see Security & Configuration Tips in `AGENTS.md`). Uploads and downloads need this secret, not ordinary job submissions.

Without the secret, the attachment field on Post a job and Edit job stays hidden, saved files get no links on any page, and job submissions and edits still save without files. Setting the secret brings the field and the links back with no code change. The migration is still needed before the secret is set.

Posters can attach up to three PDFs, Word documents, JPEGs or PNGs (5 MB each). Files upload to Supabase Storage on submit, not selection. Posters can download their saved files from My job submissions or the editor. Only the poster and admins can download them until approval. Editing returns the listing and its files to review. The separate draft editor (`/draft-job` on waterloo.app, `/post-job` on preview) does not submit jobs.

## Archived jobs

Before deploying, apply `prisma/migrations/manual_job_archive.sql`, let it commit, then apply `prisma/migrations/manual_job_archive_check.sql`. Regenerate the Prisma client. The first file adds an `ARCHIVED` status and two empty columns. The second file checks that an archived job has a time and a reason, and that every other job has neither. Neither file changes existing rows.

Deploy the reader to both sites before storing any `ARCHIVED` value. A site that does not know the status cannot read a row that uses it. `scripts/archive-closed-mecka.ts` reads a JSON check from standard input and prints an update only for a row that still matches, with every reading of that application showing Job not found. It does not connect to a database. Apply a printed statement only after both sites can read `ARCHIVED` and there is separate consent. Keep the returned `updatedAt` for that row's rollback. A mismatch is printed as a skip and changes no row.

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
