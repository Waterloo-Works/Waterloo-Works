import { InboxArt } from "@/components/CampusGoose";
import Link from "next/link";
import { listNotifications } from "@/app/actions/notifications";
import { getRegionAlertMap } from "@/app/actions/alerts";
import { createClient } from "@/utils/supabase/server";
import { InboxAlerts, type AlertJob } from "@/components/InboxAlerts";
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
    <div className="mt-8 rounded-2xl border bg-card p-8 text-center">
      <InboxArt className="mx-auto mb-4 w-24"/>
      <h2 className="font-header text-2xl tracking-tight-02">See your job alerts</h2>
      <Link className="mt-5 inline-flex rounded-full bg-primary px-6 py-3 text-sm text-primary-foreground" href="/login?next=/inbox">Sign in</Link>
    </div>
  </section>;

  const notifications = (await listNotifications()).map(({ id, payload, readAt, createdAt }) => {
    const { jobId, company, position, location } = payload as AlertJob;
    return { id, job: { jobId, company, position, location }, readAt, age: timeAgo(createdAt) };
  });
  const listedAt = new Date();
  const alerts = await getRegionAlertMap();

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 md:px-8 md:py-14">
      <InboxAlerts userId={user.id} alerts={notifications} listedAt={listedAt}>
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
      </InboxAlerts>
    </div>
  );
}
