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

  async function markAll() {
    "use server";
    await markAllRead();
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 md:px-8 md:py-14">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-header text-h2 tracking-tight-04 text-foreground">Inbox</h1>
        {user && notifications.length > 0 && (
          <form action={markAll}>
            <button className="rounded-full border border-border bg-card px-3 py-1.5 text-sm text-muted-foreground shadow-sm hover:bg-muted">
              Mark all as read
            </button>
          </form>
        )}
      </header>

      {(!user || notifications.length === 0) && (
        <EmptyState />
      )}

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
        {notifications.map((n) => (
          <li key={n.id} className="rounded-2xl border border-border bg-card p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="font-header text-foreground">
                  {n.type === "job_alert" ? "New job posted" : "Notification"}
                </div>
                <div className="font-body text-sm text-muted-foreground">
                  {renderBody(n)}
                </div>
                <div className="font-body text-xs text-zinc-500 mt-1">{timeAgo(n.createdAt)}</div>
              </div>
              {n.type === "job_alert" && (
                <Link
                  href={{ pathname: "/job-search", query: { selected: (n.payload as { jobId: string }).jobId } }}
                  className="rounded-full bg-zinc-900 px-3 py-1.5 text-sm text-white hover:bg-zinc-800"
                >
                  View job
                </Link>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function renderBody(n: { type: string; payload: unknown }) {
  if (n.type === "job_alert") {
    const p = n.payload as { company: string; position: string; location: string };
    return (
      <span>
        {p.position} at {p.company} · {p.location}
      </span>
    );
  }
  return null;
}

function EmptyState() {
  return (
    <div className="rounded-2xl bg-card p-6 text-center ring-1 ring-border">
      <InboxArt className="mx-auto mb-3 w-20"/>
      <div className="font-header text-lg text-foreground">No notifications</div>
      <div className="font-body text-muted-foreground">New job alerts will appear here. <Link className="underline" href="/labs#alerts">Manage job alerts</Link></div>
    </div>
  );
}
