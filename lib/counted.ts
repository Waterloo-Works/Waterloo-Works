/**
 * A count with its noun, as one piece of text: "18 openings". JSX on a page the server drew puts comments between the count,
 * the space and the noun. Chrome then leaves the space out of any name or description it builds from them, and a screen
 * reader is told "18openings".
 */
export function counted(count: number, one: string, many: string) {
  return `${count} ${count === 1 ? one : many}`;
}
