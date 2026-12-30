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
