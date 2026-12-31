"use server";

import { prisma } from "@/utils/prisma";
import { createClient } from "@/utils/supabase/server";
import { sessionReadFailed } from "@/lib/jobs/sessionRead";

type JobAlertModel = {
  findUnique(args: { where: { userId_region: { userId: string; region: string } } }): Promise<{ id: string; active: boolean } | null>;
  create(args: { data: { userId: string; region: string; active: boolean } }): Promise<unknown>;
  update(args: { where: { id: string }; data: { active: boolean } }): Promise<{ active: boolean }>;
  upsert(args: { where: { userId_region: { userId: string; region: string } }; create: { userId: string; region: string; active: boolean }; update: { active: boolean } }): Promise<unknown>;
  findMany(args: { where: { userId: string }; select: { region: true; active: true } }): Promise<{ region: string; active: boolean }[]>;
};

export async function toggleRegionAlert(region: string) {
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();
  if (sessionReadFailed(error)) return { success: false, error: "Could not update alerts" };
  if (!user) return { success: false, error: "Not authenticated" };
  if (region !== "ALL") return { success: false, error: "Could not update alerts" };

  const models = prisma as unknown as { jobAlert?: JobAlertModel };
  if (!models.jobAlert) return { success: false, error: "Alerts not initialized" };

  const existing = await models.jobAlert.findUnique({
    where: { userId_region: { userId: user.id, region } },
  });

  if (!existing) {
    await models.jobAlert.create({ data: { userId: user.id, region, active: true } });
    return { success: true, active: true };
  }

  const updated = await models.jobAlert.update({
    where: { id: existing.id },
    data: { active: !existing.active },
  });
  return { success: true, active: updated.active };
}

export async function getRegionAlertMap() {
  return (await getAccountAlerts()).alerts;
}

/** The account signed in and its alerts, from one read so they cannot belong to different people. */
export async function getAccountAlerts() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const models = prisma as unknown as { jobAlert?: JobAlertModel };
  if (!user || !models.jobAlert) return { account: user?.id, alerts: new Map<string, boolean>() };
  const rows = await models.jobAlert.findMany({
    where: { userId: user.id },
    select: { region: true, active: true },
  });
  return { account: user.id, alerts: new Map(rows.map((r) => [r.region, r.active] as const)) };
}

export async function setRegionAlert(region: unknown, active: unknown) {
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();
  if (sessionReadFailed(error)) return { success: false, error: "Could not update alerts" };
  if (!user) return { success: false, error: "Not authenticated" };
  if (region !== "ALL" || typeof active !== "boolean") return { success: false, error: "Could not update alerts" };

  const models = prisma as unknown as { jobAlert?: JobAlertModel };
  if (!models.jobAlert) return { success: false, error: "Alerts not initialized" };
  await models.jobAlert.upsert({
    where: { userId_region: { userId: user.id, region } },
    create: { userId: user.id, region, active },
    update: { active },
  });
  return { success: true, active };
}
