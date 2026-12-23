export const roles = ["engineering", "ops", "research"] as const;
export type Role = typeof roles[number];

export function selectedRoles(csv: string | null) {
  const values = new Set(csv?.toLowerCase().split(","));
  return new Set(roles.filter(role => values.has(role)));
}

// Match public role titles and team tags only. Descriptions often mention other teams.
export function classify({ position, tags }: { position: string; tags: readonly string[] }) {
  const group = [position, ...tags].join(" ");
  const recruiting = /\b(recruit(er|ment|ing)|talent acquisition)\b/i.test(position);
  return {
    engineering: !recruiting &&
      !/\b(product manager|it manager|head of it|supply chain|procurement|sourcing)\b/i.test(position) &&
      /\b(engineer(ing)?|developer|technical staff|software|infrastructure|sre|devops)\b/i.test(group),
    ops: /\b(operations?|ops|facilities|supply chain|procurement|logistics|office manager)\b/i.test(group),
    research: !recruiting &&
      /\b(research(er|ers)?|sciences?|r&d|labs|machine learning|foundation models)\b/i.test(group),
  };
}

export function filterByRole<T extends Parameters<typeof classify>[0]>(
  jobs: T[], selected: ReadonlySet<Role>,
) {
  const counts = { engineering: 0, ops: 0, research: 0 };
  // Count against the other active filters, so toggling a second focus always
  // shows its available matches, including any overlap with the first one.
  const results = jobs.filter(job => {
    const matches = classify(job);
    for (const role of roles) if (matches[role]) counts[role]++;
    return !selected.size || roles.some(role => selected.has(role) && matches[role]);
  });
  return { results, counts };
}
