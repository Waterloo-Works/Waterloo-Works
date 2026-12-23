// A mention is evidence in a public posting, not a required qualification.
export const keywords = [
  "python", "c++", "typescript", "javascript", "rust", "kotlin", "swift", "java", "sql",
  "react", "android", "ios", "aws", "linux", "docker", "kubernetes", "snowflake", "mongodb",
  "machine learning", "computer vision", "pytorch", "cuda", "robotics", "ros", "embedded",
  "cad", "pcb", "solidworks", "figma", "analytics", "data science", "accounting", "payroll", "b2b",
] as const;
const patterns = keywords.map(k => new RegExp("(?:^|[^a-z0-9])" + k.replaceAll("+", "\\+") + "(?=$|[^a-z0-9])", "i"));
export function mentions(title: string, tags: string[], body: string) {
  const text = [title, ...tags, body].join(" ").replace(/\s+/g, " ");
  return keywords.filter((_, i) => patterns[i].test(text));
}
