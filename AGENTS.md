# Repository Guidelines

## Project Structure & Module Organization
- Next.js 15 (App Router) using TypeScript and Tailwind.
- Key directories:
  - `app/` — routes, layouts, pages (e.g., `app/page.tsx`). API routes will live under `app/api/*`.
  - `components/` — reusable UI (e.g., `components/ui/*`, `components/Navbar.tsx`).
  - `hooks/` — React hooks (e.g., `hooks/use-toast.ts`).
  - `lib/` and `utils/` — helpers and pure utilities (keep side‑effects out).
  - `prisma/` — Prisma schema and client config (e.g., `prisma/schema.prisma`).
  - `public/` — static assets.
  - `providers/` — app providers (e.g., session).

## Build, Test, and Development Commands
- `pnpm dev` — run local dev server (Turbopack).
- `pnpm build` — generate Prisma client then build Next.js.
- `pnpm start` — start production server from `.next` build.
- `pnpm lint` — run ESLint (Next core web vitals + TS).

Example: `pnpm dev` then open http://localhost:3000.

## Preview Deploys
- preview.waterloo.app is the Cloudflare Worker `waterloo-labs-preview` (`wrangler.preview.jsonc`). Cloudflare Workers Builds redeploys it on every push to the `preview` branch; other branches do not build.
- Build command: `bash scripts/build-preview.sh` (public preview settings, then the OpenNext build and `scripts/preview-draft-docs.mjs`). Deploy command: `npx wrangler deploy --config wrangler.preview.jsonc`. Keep `--config`: without it Workers Builds would deploy the production config under the preview Worker's name.
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` is a Workers Builds build secret. Change public build settings in `scripts/build-preview.sh`, build settings in the Cloudflare dashboard (Worker → Settings → Build).
- Each deploy's asset URLs carry `dpl=<commit SHA>` (`next.config.ts` reads `WATERLOO_RELEASE`, then `WORKERS_CI_COMMIT_SHA`), so you can check which commit preview.waterloo.app serves. Deploy-hook and manual builds pass the branch name in `WORKERS_CI_COMMIT_SHA`, so `scripts/build-preview.sh` then sets `WATERLOO_RELEASE` from `git rev-parse HEAD`.
- Production (`waterloo-works`, `wrangler.jsonc`) is not connected and is deployed by hand.
- Every `wrangler deploy`, preview or production, first bundles the page server as a module of its own, so the Worker starts well inside Cloudflare's one-second limit. Keep `alias`, `base_dir`, `find_additional_modules` and `rules` in both Wrangler configs, and import nothing large at the top of `worker.mjs`. README, "Worker start time", has the details.
- It then copies the release's files and action names to its `RELEASE_FILES` store, so open pages keep loading and their forms keep working after it. Keep `build.command` in both Wrangler configs. Export every server action from a `"use server"` file, never inside a component: Next names those by position, so open pages lose them. Rename an action when an argument or the result changes meaning, because open pages keep calling it by name. README, "Files during a deploy", has the details.

## Coding Style & Naming Conventions
- Always use TypeScript (no `.js` files); 2‑space indentation; prefer named exports.
- Filenames: React components `PascalCase.tsx`; utilities `camelCase.ts`.
- Keep components presentational; place data‑fetching in route handlers or server components.
- TailwindCSS inline classes for styling; avoid CSS Modules/SCSS. Use `app/globals.css` only for resets/tokens.
- Linting: ESLint config in `eslint.config.mjs` (rules for unused vars, etc.). Fix warnings before PR.
- File length: aim for ≤300 LOC per file. Split long files and group by responsibility.
- Keep changes minimal and readable. Prefer simple, explicit code over clever abstractions.

## Supabase Usage
- Use the server‑side client for all Supabase access.
- Recommended: `@supabase/ssr` `createServerClient` in route handlers, server actions, or RSCs; manage cookies per Next.js docs.
- Do not initialize Supabase in the browser.

## Testing Guidelines
- No test runner configured yet. Recommended: Vitest or Jest + React Testing Library.
- Suggested naming: `*.test.ts(x)` colocated with source or under `__tests__/`.
- Aim for unit tests on pure functions in `lib/` and `utils/`; smoke tests for pages/components.

## Commit & Pull Request Guidelines
- Commits: concise, imperative subject (≤72 chars). Example: `feat: add upload form with SHA-256 hashing`.
- Group related changes; avoid noisy refactors in feature PRs.
- PRs must include: what/why, screenshots for UI, and any env/config notes. Link issues with `Closes #123`.
- Keep PRs small and focused; add checklists for follow‑ups when needed.
- Open every PR into `preview`, urgent fixes included. `main` takes only releases. Cut each release from one commit of `preview` on its own `release/<commit>` branch, and deploy and open the PR from that branch, never from `preview`, which changes with every merge. Review what the release adds: the merge, settings and migrations. Each change in it already had its own review. Merge the release PR with a merge commit, never squashed.

## Security & Configuration Tips
- Secrets in `/.env.local` (not committed). Prisma expects `DATABASE_URL` and `DIRECT_URL` when used.
- Use test credentials and Bitcoin Testnet keys in development only.
- Validate and sanitize all API inputs in `app/api/*`.
- Sign-in code requests carry a Cloudflare Turnstile token when `NEXT_PUBLIC_TURNSTILE_SITE_KEY` is set at build time. Supabase Auth's captcha protection holds the Turnstile secret; once it is on, Supabase refuses code requests without a valid token, so every deployed build needs the site key first. A build without the key shows no check. The key belongs to the Turnstile widget "Waterloo sign-in" (hostnames waterloo.app and preview.waterloo.app); `scripts/build-preview.sh` sets it for preview, and the hand-deployed production build needs it in its environment.
- Supabase Auth limits session refreshes and Google sign-in exchanges (150 per 5 minutes together), checks of emailed codes and links (30 per 5 minutes) and code requests per calling address, and it counts a request before its captcha check. The Worker calls it for everyone, so the Worker secret `SUPABASE_SECRET_KEY` (the project's `sb_secret_` key) lets the sign-in actions and the cookie-based server clients (`utils/supabase/visitorAuth.ts`) forward the visitor's address in `Sb-Forwarded-For`, and those limits then count per visitor. Supabase believes the address only while Authentication → Rate Limits → IP address forwarding is on. Without the key nothing is forwarded.
- Supabase skips its captcha for a call made as the secret key, so a code request the app has not checked itself sends that key only as the API key and keeps the public key as the caller (`lib/auth/signInCall.ts`). Supabase's captcha switch then decides, with nothing to change here. This needs the project's `anon` key, a JWT: with an `sb_publishable_` key in `NEXT_PUBLIC_SUPABASE_ANON_KEY`, these requests are not forwarded and share one limit again.
- The sign-in page charges `MailLimit` before calling Supabase, which counts email before the mail hook runs. Across sites sharing the database, the page allows 200 requests plus one every 90 seconds. Each IPv6 /48 also shares 60 requests plus one every five minutes. The page counts these from the first request but enforces the /48 limit only when less than half the site allowance remains.
- Supabase's emails-per-hour limit on `waterloo-works` is raised on purpose to its maximum, 2,147,483,647: do not lower it. Supabase counts a request before the mail hook can refuse it, so any lower number lets direct requests with the public key block everyone's codes. The mail hook (`app/api/auth/email/route.ts`) decides instead: it sends a sign-in code only while the destination address holds a live pass from the sign-in page (the pass names the address, not the request), sends an invitation from the shared daily allowance, and refuses all other mail. A new kind of email needs its own rule there.
- `TURNSTILE_RESERVE_SECRET_KEY` is the widget secret for overflow only. With `SUPABASE_SECRET_KEY` it lets a request that passes Turnstile use a separate 60 plus one every three minutes when either limit above stops it. Leave `TURNSTILE_SECRET_KEY` unset to keep the check optional for ordinary sign-in. Without a server-side check the reserve stays closed. Neither pool bypasses per-network or address limits. Together they allow at most 320 requests per hour and 1,700 per 24 hours. Direct Supabase calls do not pass through this gate.
- `TURNSTILE_SECRET_KEY` (the same widget's secret) is optional. Beside `SUPABASE_SECRET_KEY` it makes the app require the check itself, whatever Supabase's captcha switch says: a code request without a passed check is refused before any limit is charged. One that passed is made as the secret key, so it is forwarded with either kind of public key. Set it only on a Worker whose build has the site key, or every code request is refused.

## Design System — Tailwind‑First (Classes Only)

We use Tailwind tokens and the base layer as the design system. Do not introduce component wrappers for typography/surfaces. Author UI directly with the tokens below.

Type
- Fonts
  - Header: `font-header` → "205 Tf Exposure 0", Georgia, serif
  - Body: `font-body` → Neuehaasgroteskdisplay, Arial, sans-serif
- Sizes
  - `text-h2` → 3rem/1, weight 400
  - `text-h3` → 2.25rem/1, weight 400
- Line height
  - `leading-heading` → 1
  - `leading-body` → 1.2
- Letter spacing
  - `tracking-tight-04` (−0.04em) for h2
  - `tracking-tight-02` (−0.02em) for h3
  - `tracking-wide-01` (+0.01em) for body
- Base layer (globals)
  - `body` already applies body font, wide‑01 tracking, and leading‑body
  - `.heading-style-h2` and `h3` follow the spec for fallbacks

Color
- Brand aliases map to Tailwind theme variables so dark mode stays consistent:
  - `--base-color-brand--10` → `hsl(var(--background))`
  - `--base-color-brand--03` → `hsl(var(--foreground))`

Surfaces & Bits (utilities)
- Use DS utility classes when you don’t want to import components:
  - Card: `.ds-card` → `rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm hover:border-zinc-300`
  - Divider: `.ds-divider` → `border-t border-zinc-200`
  - Chip: `.ds-chip` → `rounded-full border border-zinc-200 bg-white px-3 py-1 text-sm`

Migration notes
- Prefer `font-header`/`font-body` over ad‑hoc `font-serif`/`font-sans`.
- Replace legacy `.font-title` usages with `font-header`.
- Avoid custom inline `letter-spacing`, `line-height`, or bespoke type sizes — use tokens.

PR checklist (design system)
- Typography uses `font-header`/`font-body` + `tracking-*` + `leading-*` tokens.
- Headings use `text-h2`/`text-h3` (or `.heading-style-h2`/`h3` defaults) — no custom sizes.
- Cards/dividers/chips use DS utilities; avoid one‑off card styles.
- No new design wrappers; if tokens are insufficient, extend Tailwind tokens instead.

## Explore UX — Implementation Plan
- Entry route: `/` redirects to `/explore`. The Explore page lives under `app/(shell)/explore/page.tsx` and uses a sidebar layout from `app/(shell)/layout.tsx` with `components/AppSidebar.tsx`.
- Job listings: Reuse the existing job structure and data from `app/actions/jobs.ts` and UI pieces (`components/FaviconImage`, `components/ShareButton`, `lib/formatEmploymentType`). Do not hardcode copy; listings are rendered from DB via `getJobs()`.
- Visual language: large whitespace, soft cards, quiet dividers, and unobtrusive chips.
  - Cards: use `.ds-card` or `Surface`.
  - Dividers: use `.ds-divider` or `Divider` sparingly.
  - Chips: use `.ds-chip` or `Chip`.
- Typography: use the Tailwind tokens above for headings/body. Avoid bespoke stacks.
- Sidebar: Minimal vertical nav with active pill and soft hover; neutral palette and subtle accent. File: `components/AppSidebar.tsx`.
- Auth flow: Middleware and auth callback redirect authenticated users to `/explore` and protect `/explore` alongside other private routes.
- Responsiveness: Sidebar is fixed on desktop (`w-64`); future work can slide it in on mobile using the existing shadcn sidebar primitives if needed.

Rationale: This preserves the proven jobs rendering while aligning the surface to a sleek, minimal aesthetic. The shell layout isolates navigation from content so Explore can evolve without touching the jobs codepath.
