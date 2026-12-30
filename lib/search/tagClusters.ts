// Job tags arrive from each company's own job board, so one team shows up under many names
// (Finance and Finance & Legal, People and People Ops). The Tags filter offers these clusters only.
export const tagClusters = [
  { value: "engineering", label: "Engineering" },
  { value: "research", label: "Research" },
  { value: "hardware", label: "Hardware" },
  { value: "design", label: "Design" },
  { value: "growth", label: "Sales & growth" },
  { value: "operations", label: "Operations & people" },
  { value: "finance", label: "Finance & legal" },
] as const;
export type TagCluster = typeof tagClusters[number]["value"];

// First match wins, so Hardware Engineering lands in Hardware and Machine Learning & Research in
// Research before the broader Engineering rule. Work-arrangement tags (On-site, Hybrid, Remote) map to
// no cluster: Location's Remote already matches remote roles. Each cluster's own value matches its
// rule, so a URL may carry either a cluster value or an original tag name from an older link.
const rules: [RegExp, TagCluster | null][] = [
  [/\b(on-?site|hybrid|remote|in[- ]office)\b/i, null],
  [/\b(hardware|robotics?|mechanical|electrical|manufacturing)\b/i, "hardware"],
  [/\b(research|labs?|machine learning|sciences?)\b/i, "research"],
  [/\b(engineering|software|infrastructure|platform|security|it|data|devops)\b/i, "engineering"],
  [/\b(design|creative|brand)\b/i, "design"],
  [/\b(sales|growth|marketing|partnerships?|delivery|gtm|business development|community|customer)\b/i, "growth"],
  [/\b(finance|legal|accounting|tax)\b/i, "finance"],
  [/\b(operations|ops|people|talent|recruiting|hr|facilities|workplace)\b/i, "operations"],
];

// Tags that match no rule stay out of the Tags menu; the search field still finds them.
export function tagCluster(tag: string): TagCluster | null {
  return rules.find(([pattern]) => pattern.test(tag))?.[1] ?? null;
}
