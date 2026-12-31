import { readFileSync } from "node:fs";
import { after } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import type { Get } from "../postings/publicFetch.ts";
import type { Query } from "./closureStore.ts";

// Shapes recorded from jobs.ashbyhq.com on December 30, 2026, without their scripts and public tokens.
const mecka = "https://jobs.ashbyhq.com/mecka.ai";
export const itManager = mecka + "/20c9c82d-6e5b-48bd-9883-4c14338bddbf";
export const electronics = mecka + "/49a29226-4dc9-488e-8b50-ff8136f634d2";
export const mechanical = mecka + "/f157f968-6b89-4a8e-87d9-14681ad9e515";
export const listedJob = mecka + "/5df3ecca-5c93-44f4-981e-7d2f4e2f7eff";
export const meckaBoard = mecka;

const organization = { name: "Mecka AI", hostedJobsPageSlug: "mecka.ai" };
const idOf = (url: string) => url.split("/")[4];

export function shell(data: Record<string, unknown> = {}, init: ResponseInit = { status: 404 }) {
  const app = { environment: "production", maintenanceMode: false, organization: null, posting: null, jobBoard: null, ...data };
  return new Response(`<!DOCTYPE html>
<html lang="en"><head><title>Jobs</title></head><body><div id="root"></div>
    <script nonce="recorded">
      window.__appData = ${JSON.stringify(app)};
    </script></body></html>`, { ...init, headers: { "content-type": "text/html; charset=utf-8", ...init.headers } });
}

export const missingPage = () => shell();
export const openPage = (url: string, posting: Record<string, unknown> = {}) =>
  shell({ organization, posting: { id: idOf(url), title: "Role", isListed: true, ...posting } }, { status: 200 });
export const boardPage = (...urls: string[]) =>
  shell({ organization, jobBoard: { jobPostings: urls.map(url => ({ id: idOf(url), title: "Role" })) } }, { status: 200 });

type Reply = () => Response | Promise<Response>;

// Mecka AI's three roles as they stood. The board leaves out Mechanical Engineer, whose own page still works.
export function ashby(replies: Record<string, Reply> = {}) {
  const requests: { url: string; init?: RequestInit }[] = [];
  const recorded: Record<string, Reply> = {
    [mecka]: () => boardPage(listedJob),
    [listedJob + "/application"]: () => openPage(listedJob),
    [mechanical]: () => openPage(mechanical, { isListed: false }),
    [mechanical + "/application"]: () => openPage(mechanical, { isListed: false }),
    ...replies,
  };
  const get: Get = async (url, init) => {
    requests.push({ url, init });
    return (recorded[url] ?? missingPage)();
  };
  return { get, requests };
}

const migration = (name: string) => readFileSync(new URL("../../prisma/migrations/" + name, import.meta.url), "utf8");

async function open() {
  const db = new PGlite();
  await db.exec(`
    CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE waterloo_worker;
    CREATE TYPE "JobStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');
    CREATE TABLE public."Job" (
      id text PRIMARY KEY, company text NOT NULL, position text NOT NULL, "contactUrl" text,
      status "JobStatus" NOT NULL, "reviewedBy" text, "rejectionReason" text, "updatedAt" timestamp(3) NOT NULL
    );
    GRANT SELECT, INSERT, UPDATE, DELETE ON public."Job" TO waterloo_worker;
  `);
  for (const name of ["manual_job_archive.sql", "manual_job_archive_check.sql", "manual_job_closure_checks.sql"]) {
    await db.exec(migration(name));
  }
  return db;
}

// One database per test file, because each takes half a second to start. An open one holds the process for ten more.
let opened: Promise<PGlite> | undefined;
after(async () => (await opened)?.close());

// Has the real migrations and no rows, and works as the role the site connects with.
export async function jobsDatabase() {
  const db = await (opened ??= open());
  await db.exec(`RESET ROLE; TRUNCATE public."Job", public."JobClosure", public."JobClosureRun"; SET ROLE waterloo_worker`);
  const query: Query = async <T>(text: string, values: unknown[]) => (await db.query<T>(text, values)).rows;
  const addJob = (id: string, contactUrl: string | null, status = "APPROVED", position = id) => db.query(`
    INSERT INTO public."Job" (id, company, position, "contactUrl", status, "reviewedBy", "updatedAt")
    VALUES ($1, 'Mecka AI', $2, $3, $4, 'reviewer', '2026-12-29 17:00:00.123')`, [id, position, contactUrl, status]);
  const jobs = async () => (await db.query<Record<string, unknown>>(`SELECT * FROM public."Job" ORDER BY id`)).rows;
  const flags = async () => (await db.query<{ jobId: string; dismissedAt: Date | null; checkedAt: Date }>(
    `SELECT * FROM public."JobClosure" ORDER BY "jobId", "listingUpdatedAt", "sourceUrl"`)).rows;
  return { db, query, addJob, jobs, flags };
}
