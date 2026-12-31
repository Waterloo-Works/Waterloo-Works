import { InboxArt } from "@/components/CampusGoose";
import Link from "next/link";
import { listNotifications, markAllRead } from "@/app/actions/notifications";
import { getRegionAlertMap } from "@/app/actions/alerts";
import { createClient } from "@/utils/supabase/server";
import { timeAgo } from "@/lib/timeAgo";

export const dynamic = "force-dynamic";
export const metadata = { title: "Inbox" };

export default async function InboxPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return <section className="mx-auto max-w-3xl px-5 py-9 sm:px-10 sm:py-16">
    <h1 className="font-header text-h2 tracking-tight-04">Inbox</h1>
    <p className="mt-3 text-muted-foreground">Your job alerts and notifications.</p>
    <div className="mt-8 rounded-2xl border bg-card p-8 text-center">
      <InboxArt className="mx-auto mb-4 w-24"/>
      <h2 className="font-header text-2xl tracking-tight-02">See your job alerts</h2>
      <p className="mx-auto mt-2 max-w-xs text-sm leading-relaxed text-muted-foreground">Sign in to read your notifications.</p>
      <Link className="mt-5 inline-flex rounded-full bg-primary px-6 py-3 text-sm text-primary-foreground" href="/login?next=/inbox">Sign in</Link>
    </div>
  </section>;

  const notifications = await listNotifications();
  const alerts = await getRegionAlertMap();
  const unread = notifications.some((n) => !n.readAt);

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 md:px-8 md:py-14">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-header text-h2 tracking-tight-04 text-foreground">Inbox</h1>
        {unread && (
          <form action={markAllRead}>
            <button className="rounded-full border border-border bg-card px-3 py-1.5 text-sm text-muted-foreground shadow-sm hover:bg-muted">
              Mark all as read
            </button>
          </form>
        )}
        {notifications.length === 0 && (
          <Link className="inline-flex min-h-11 items-center text-sm underline underline-offset-4" href="/labs#alerts">Manage job alerts</Link>
        )}
      </header>

      {/* Show active job alerts so users can see subscriptions */}
      {user && Array.from(alerts.values()).some(Boolean) && (
        <div className="mb-4 rounded-2xl border border-border bg-card p-4 font-body text-sm text-muted-foreground">
          <div className="mb-1 font-medium text-foreground">Active job alerts</div>
          <div className="flex flex-wrap gap-2">
            {Array.from(alerts.entries())
              .filter(([, active]) => active)
              .map(([region]) => (
                <span key={region} className="rounded-full border border-border bg-card px-3 py-1">{region === 'ALL' ? 'Global' : region}</span>
              ))}
          </div>
        </div>
      )}

      <ul className="space-y-3">
        {notifications.map((n) => {
          const job = n.payload as { jobId: string; company: string; position: string; location: string };
          return (
            <li key={n.id} className="flex items-start justify-between gap-3 rounded-2xl border border-border bg-card p-4">
              <div className="min-w-0">
                <h2 className={`font-header ${n.readAt ? "text-muted-foreground" : "text-foreground"}`}>
                  {job.position}
                  {!n.readAt && (
                    <span className="ml-2 inline-block size-2 rounded-full bg-sidebar-primary align-middle">
                      <span className="sr-only">Unread</span>
                    </span>
                  )}
                </h2>
                <p className="text-sm text-muted-foreground">{job.company} · {job.location}</p>
                <p className="mt-1 text-xs text-muted-foreground">{timeAgo(n.createdAt)}</p>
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
    </div>
  );
}
