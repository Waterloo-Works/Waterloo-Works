"use client";

import Link from "next/link";
import { useActionState, useEffect, type ReactNode } from "react";
import { markAllRead } from "@/app/actions/notifications";

export type AlertJob = { jobId: string; company: string; position: string; location: string };
// The server words the age, because a minute can pass before the browser draws the same row.
type Alert = { id: string; job: AlertJob; readAt: Date | null; age: string };
type Props = { userId: string; alerts: Alert[]; listedAt: Date; children: ReactNode };

// Outlives the component, because Back draws the copy of Inbox the browser kept.
let lastRead: Awaited<ReturnType<typeof markAllRead>>;

export function InboxAlerts({ userId, alerts, listedAt, children }: Props) {
  // While a deploy switches over, the other release can answer the press, and Next then does not draw the page again
  // (lib/releaseActions.ts). The answer itself says which alerts are read.
  const [read, markRead] = useActionState(markAllRead, lastRead);
  useEffect(() => { lastRead = read; }, [read]);
  // The press marked every alert listed before it. An alert's own time cannot tell: it is set before the alert is stored.
  const pressed = read?.userId === userId && listedAt < read.readAt;
  const isRead = ({ readAt }: Alert) => pressed || !!readAt;

  return (
    <>
      <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-header text-h2 tracking-tight-04 text-foreground">Inbox</h1>
        {!alerts.every(isRead) && (
          <form action={markRead}>
            <button className="rounded-full border border-border bg-card px-3 py-1.5 text-sm text-muted-foreground shadow-sm hover:bg-muted">
              Mark all as read
            </button>
          </form>
        )}
        {alerts.length === 0 && (
          <Link className="inline-flex min-h-11 items-center text-sm underline underline-offset-4" href="/labs#alerts">Manage job alerts</Link>
        )}
      </header>

      {children}

      <ul className="space-y-3">
        {alerts.map((alert) => {
          const { id, job, age } = alert;
          const read = isRead(alert);
          return (
            <li key={id} className="flex items-start justify-between gap-3 rounded-2xl border border-border bg-card p-4">
              <div className="min-w-0">
                <h2 className={`font-header ${read ? "text-muted-foreground" : "text-foreground"}`}>
                  {job.position}
                  {!read && (
                    <span className="ml-2 inline-block size-2 rounded-full bg-sidebar-primary align-middle">
                      <span className="sr-only">Unread</span>
                    </span>
                  )}
                </h2>
                <p className="text-sm text-muted-foreground">{job.company} · {job.location}</p>
                <p className="mt-1 text-xs text-muted-foreground">{age}</p>
              </div>
              <Link
                href={{ pathname: "/job-search", query: { selected: job.jobId } }}
                className="shrink-0 rounded-full bg-primary px-3 py-1.5 text-sm text-primary-foreground hover:bg-primary/90"
              >
                View job
              </Link>
            </li>
          );
        })}
      </ul>
    </>
  );
}
