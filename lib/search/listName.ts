/**
 * What a screen reader calls a list after a button has cleared part of its search. The totals alone can read the same as
 * before, and a status line is only read out when its words change.
 */
export function listName(list: string, { shortlist = false, words = "", filters = false }) {
  const limits = [shortlist && "in the shortlist", words.trim() && `matching ${words.trim()}`, filters && "with filters"].filter(Boolean);
  return ["Showing", !limits.length && "all", list, ...limits].filter(Boolean).join(" ");
}
