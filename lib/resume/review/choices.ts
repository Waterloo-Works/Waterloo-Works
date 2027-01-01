import type { parse } from "./parse.ts";
import type { DocumentLink } from "./extract.ts";

export type Preview = { review: ReturnType<typeof parse>; links: DocumentLink[] };
export type Attachment = { action: "replace"; file: File } | { action: "remove" } | null;

export const labels = {
  currentRole: "Current role",
  location: "Location",
  school: "School",
  degree: "Degree",
  graduationYear: "Graduation year",
  linkedinUrl: "LinkedIn",
  githubUrl: "GitHub",
  personalWebsite: "Website",
  experienceSummary: "Experience summary",
};
type Key = keyof typeof labels;
export type Editable = Record<Exclude<Key, "graduationYear">, string> & {
  graduationYear: number | null;
  skills: string[];
};
export type Choice = { key: Key; value: string; checked: boolean; evidence: number[] };

export function proposals(result: Preview["review"], current: Editable): Choice[] {
  const history = result.workHistory
    .map((job) => [job.position + " at " + job.company, job.startDate + " – " + job.endDate].join(" · "))
    .join("\n");
  const values = { ...result.fields, experienceSummary: history } as Record<string, unknown>;
  return (Object.keys(labels) as Key[]).flatMap((key) => {
    const value = String(values[key] ?? "").trim();
    if (!value || value === String(current[key] ?? "")) return [];
    const evidence =
      key === "experienceSummary" ? result.workHistory.flatMap((j) => j.evidence) : result.evidence[key];
    const optIn = key === "experienceSummary" || (key === "currentRole" && result.uncertainCurrentRole);
    return [{ key, value, evidence, checked: !optIn && !current[key] }];
  });
}

export function selectedChanges(choices: Choice[], skills: string[], current: Editable) {
  const patch: Partial<Editable> = {};
  for (const { key, value, checked } of choices) {
    if (!checked || !value.trim()) continue;
    if (key === "graduationYear") patch.graduationYear = Number(value);
    else patch[key] = value.trim();
  }
  const existing = new Set(current.skills.map((s) => s.toLowerCase()));
  const extra = skills.filter((s) => !existing.has(s.toLowerCase()));
  if (extra.length) patch.skills = [...current.skills, ...extra];
  return patch;
}

export function undoImport<T extends Editable>(draft: T, previous: T, applied: Partial<Editable>): T {
  const next = { ...draft };
  for (const key of Object.keys(applied) as (keyof Editable)[]) {
    if (key === "skills") {
      const added = applied.skills!.filter((v) => !previous.skills.includes(v));
      next.skills = draft.skills.filter((s) => !added.includes(s));
    } else if (draft[key] === applied[key]) {
      Object.assign(next, { [key]: previous[key] });
    }
  }
  return next;
}
