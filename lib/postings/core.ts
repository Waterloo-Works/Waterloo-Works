import { classify } from "../search/rolePresets.ts";

type Role = { id: string; position: string; tags: readonly string[] };
export type CorePick = { rank: number; reason: string };

// Match the work itself, excluding employer introductions, requirements and perks.
function scope(body: string) {
  const sections = body.split(/^## +/m);
  if (sections.length === 1) return body;
  return sections.slice(1).filter(section =>
    /^(?:what you(?:['’](?:ll|d)| will) (?:do|own|work on|be doing|build)|(?:about )?the role|responsibilities|overview|your impact|the work|key responsibilities|example projects)\b/i.test(section),
  ).join("\n");
}

// First matching pair wins. Both a system and a related constraint must be present.
// Repetition, seniority, employer, compensation and posting dates carry no weight.
const rules = [
  [/\b(?:distributed workload orchestration|compute fleets?|cloud infrastructure|kubernetes|compute clusters?|control plane)\b/i,
    /\b(?:capacity planning|availability|throughput|fault tolerance|failover|recovery time|SLOs?)\b/i],
  [/\b(?:network architecture|video streaming|real-time transport|network protocols?|packet routing)\b/i,
    /\b(?:latency budget|packet loss|congestion control|jitter|bandwidth)\b/i],
  [/\b(?:video and sensor data|data pipelines?|model serving|distributed storage|stream processing|distributed GPU compute)\b/i,
    /\b(?:throughput|reliability|backpressure|latency|fault tolerance|data loss|availability)\b/i],
  [/\b(?:distributed (?:systems|workflow orchestration)|device infrastructure|workload schedul(?:ing|ers?))\b/i,
    /\b(?:trace correlation|distributed tracing|reliability|throughput|scaling limits|concurrency|failure recovery)\b/i],
  [/\b(?:real-time controllers?|feedback controllers?|inverse kinematics|motion control|parallel rollouts)\b/i,
    /\b(?:latency|time synchronization|drift|safety limits|measured data|timing errors?|collision constraints)\b/i],
  [/\b(?:PCB layout|camera boards?|power sequencing|embedded firmware|board bring-up)\b/i,
    /\b(?:signal integrity|thermal (?:cycling|behavior|management)|power budget|timing constraints|power consumption)\b/i],
] as const;

export function systemEvidence(job: Role, body: string) {
  if (!classify(job).engineering) return;
  const work = scope(body);
  for (const [priority, [system, constraint]] of rules.entries()) {
    const subject = system.exec(work)?.[0];
    const limit = constraint.exec(work)?.[0];
    if (subject && limit) return { priority, reason: subject[0].toUpperCase() + subject.slice(1) + " · " + limit };
  }
}

export function byTitle(a: Role, b: Role) {
  const x = a.position.toLowerCase(), y = b.position.toLowerCase();
  return x < y ? -1 : x > y ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

// Global ranks stay the same across locations, paginated API results and shared links.
export function rankCore(rows: Role[], docs: { body: string }[]) {
  const ranked = rows.flatMap((job, index) => {
    const match = systemEvidence(job, docs[index].body);
    return match ? [{ job, ...match }] : [];
  }).sort((a, b) => a.priority - b.priority || byTitle(a.job, b.job));
  return new Map<string, CorePick>(ranked.map(({ job, reason }, i) => [job.id, { rank: i + 1, reason }]));
}
