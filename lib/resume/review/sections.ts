import type { Line } from "./index.ts";
import type { DocumentLink } from "./extract.ts";

type Role = { company: string; position: string; startDate: string; endDate: string; evidence: number[] };

function bullets(lines: Line[]) {
  const points: { text: string; evidence: number[] }[] = [];
  for (const line of lines) {
    if (/^[•▪●*-]\s*/.test(line.text)) {
      points.push({ text: line.text.replace(/^[•▪●*-]\s*/, ""), evidence: [line.id] });
    } else if (points.length) {
      const point = points.at(-1)!;
      point.text += " " + line.text;
      point.evidence.push(line.id);
    }
  }
  return points;
}

export function detailsForJobs(jobs: Role[], lines: Line[]) {
  return jobs.map((job, i) => {
    const begin = job.evidence.at(-1)!;
    const end = jobs[i + 1]?.evidence[0] ?? Infinity;
    const header = lines.find((l) => l.id === begin)?.text ?? "";
    const titleEnd = header.indexOf(job.position) + job.position.length;
    const rest = header.includes(job.position) ? header.slice(titleEnd).split(job.startDate)[0] : "";
    const after = rest.match(/^\s*[-–—|]\s*([\p{L}][\p{L}.,'’ -]{1,60})\s*\|?\s*$/u)?.[1]?.trim();
    // Strip the employer in “Developer - Kite Works, Toronto, ON”, but keep “York, ON”
    // when another column or line already supplies the employer “York”.
    const companyBefore = header.slice(0, titleEnd).includes(job.company) ||
      lines.some((l) => l.id !== begin && job.evidence.includes(l.id) && l.text.includes(job.company));
    const place = !companyBefore && after?.startsWith(job.company + ",") ? after.slice(job.company.length + 1).trim() : after;
    const location = place?.replace(/,+$/, "").trim();
    const highlights = bullets(lines.filter((l) => l.id > begin && l.id < end));
    return {
      ...job,
      ...(location && location !== job.company ? { location } : {}),
      ...(highlights.length ? { highlights } : {}),
    };
  });
}

export function readProjects(lines: Line[], links: DocumentLink[]) {
  const headers = lines.filter((l) => !/^[•▪●*-]/.test(l.text) && /^.{1,65}\s+[-–—|]\s+.+/u.test(l.text));
  const buttons = links.filter((a) => /^(?:view|visit|open)\s*(?:project|site)/i.test(a.label));
  return headers.map((l, i) => {
    const [name, ...summary] = l.text.split(/\s+[-–—|]\s+/u);
    const button = /(?:view|visit|open)\s+(?:project|site)\b/i;
    const label = summary.join(" – ");
    const anchor = button.test(label) ? buttons.findIndex((a) => a.page === l.page) : -1;
    const url = anchor >= 0 ? buttons.splice(anchor, 1)[0].url : undefined;
    return {
      name,
      description: label.split(button)[0].trim(),
      evidence: [l.id],
      ...(url ? { url } : {}),
      highlights: bullets(lines.filter((r) => r.id > l.id && r.id < (headers[i + 1]?.id ?? Infinity))),
    };
  });
}

// Explicit mentions only. A technology mentioned in a bullet is a suggestion, not a proficiency claim.
const vocabulary = [
  "TypeScript",
  "JavaScript",
  "Python",
  "C++",
  "C#",
  "Java",
  "Rust",
  "Scala",
  "Swift",
  "Kotlin",
  "Ruby",
  "PHP",
  "SQL",
  "React",
  "Next.js",
  "Node.js",
  "Vue",
  "Angular",
  "Django",
  "FastAPI",
  "Flask",
  "Celery",
  "Pydantic",
  "Rails",
  "GraphQL",
  "Redis",
  "PostgreSQL",
  "MySQL",
  "MongoDB",
  "Elasticsearch",
  "Snowflake",
  "Spark",
  "Kafka",
  "Docker",
  "Kubernetes",
  "Terraform",
  "AWS",
  "Azure",
  "GCP",
  "Linux",
  "Git",
  "PyTorch",
  "TensorFlow",
  "Pandas",
  "NumPy",
  "RAG",
  "MERN",
  "LLM",
  "NLP",
  "Greenhouse",
  "Salesforce",
  "Figma",
  "Tableau",
  "Power BI",
  "Excel",
  "SOC-2",
  "NIST 800-171",
];
const names = new Map(vocabulary.map((s) => [s.toLowerCase(), s]));
export const isTechnology = (name: string) => names.has(name.toLowerCase());
const pattern = new RegExp(
  "(?<![\\p{L}\\p{N}_])(" +
    vocabulary.map((s) => s.replace(/[.+]/g, "\\$&")).join("|") +
    ")(?![\\p{L}\\p{N}_])",
  "giu",
);
export const namesTechnology = (text: string) => text.search(pattern) >= 0;

export function skillMentions(lines: Line[]) {
  const found = new Map<string, Set<number>>();
  for (const line of lines) {
    if (!["Experience", "Projects"].includes(line.section)) continue;
    for (const m of line.text.matchAll(pattern)) {
      const name = names.get(m[1].toLowerCase())!;
      if (!found.has(name)) found.set(name, new Set());
      found.get(name)!.add(line.id);
    }
  }
  return [...found].map(([name, ids]) => ({ name, evidence: [...ids] }));
}
