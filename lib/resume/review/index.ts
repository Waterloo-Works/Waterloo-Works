export type Line = { id: number; text: string; page: number; section: string };
export type Index = Record<string, number[]>;

export function terms(text: string) {
  const folded = text.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();
  return [...new Set(folded.match(/[\p{L}\p{N}]+(?:\.[\p{L}\p{N}]+)*(?:\+\+|#|%)?/gu) ?? [])];
}

export function buildIndex(lines: Line[]): Index {
  const index: Index = Object.create(null);
  for (const line of lines) for (const term of terms(line.text)) (index[term] ??= []).push(line.id);
  return index;
}

export function search(index: Index, query: string) {
  const lists = terms(query).map((k) => (Object.hasOwn(index, k) ? index[k] : []));
  const [first, ...rest] = lists.sort((a, b) => a.length - b.length);
  if (!first?.length) return [];
  const sets = rest.map((list) => new Set(list));
  return first.filter((id) => sets.every((set) => set.has(id)));
}
