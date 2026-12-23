const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// A term matches at the start of a word, so "intern" finds Internship but "ai" does not find "email".
// Text must already be lower case.
export function startsWord(text: string, term: string) {
  return new RegExp("(?:^|[^a-z0-9])" + escape(term)).test(text);
}

export { escape as escapeRegExp };
