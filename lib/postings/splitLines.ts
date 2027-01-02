// Posters wrap long lines, so a phone number, address or passphrase can start on one line and end on the next.
// Each check reads only a short stretch on both sides of the break, so a long description costs its length.
import { looksGenerated, sentence, statesValue } from "./credentialWording.ts";
import { addressAcross, credentialAcross, isCredentialLabel, isCode, namesCredential, valueRunsOn } from "./postingText.ts";
import { phoneAcross } from "./publicPhones.ts";

// A Markdown link can keep its address on a line of its own, as in "[x]: /invite?token=demo". "[Pay]: $30/hour" is ordinary.
// The query part stops at the next bracket. Otherwise every "[x]:" in a long word reads on to the word's end.
const linkAddress = /(\[[^[\]]+\]: *)(?:<[^<>]*>|<?(?:[/#?]|\.{1,2}\/|[A-Za-z][A-Za-z+.-]*:\/\/|mailto:|www\.|(?:[a-z\d-]+\.)+[a-z\d-]+\/)\S*|[^\s?[]*\?[^\s=[]*=\S*)/g;
const emptyLink = /^\[[^[\]]+\]: *(?:"[^"]*"|'[^']*'|\([^()]*\))?$/;
export function withoutLinkAddress(line: string) {
  const text = line.replace(linkAddress, "$1");
  return text !== line && emptyLink.test(text) ? "" : text;
}

const near = 200;

// What is left of both lines when something private runs across the break between them.
export function cutAcross(first: string, second: string): [string, string] {
  const tail = first.slice(-near), head = second.slice(0, near);
  if (emptyLink.test(first) && !withoutLinkAddress(first + " " + second)) return ["", ""];
  const cut = addressAcross(tail, head) ?? phoneAcross(tail, head) ?? credentialAcross(tail, head);
  if (!cut) return [first, second];
  // The cut is counted from the start of the first line and from the end of the second.
  return [first.slice(0, first.length - tail.length + cut[0]).trimEnd(), second.slice(head.length - cut[1]).trimStart()];
}

const words = (line: string) => line.split(" ").length;
// "Python", "C++", "Node.js" or "OAuth2" under "API key:" is a heading or a list of skills. "maple" could be the value.
const ordinaryWord = /^[\p{Lu}\p{Lo}][\p{L}+#.&/-]*\d?[.,;:]?$/u;
// A full sentence after a label is the next paragraph, unless it is as short as "Maple syrup." or says "It is maple."
function startsParagraph(line: string, permit: boolean) {
  if (!sentence.test(line)) return false;
  const [, said] = / is ([^ ]+)$/i.exec(line) ?? [];
  return permit || (words(line) > 2 && !looksGenerated(line) && !(said && statesValue(said)));
}

// The second half of a passphrase has no mark of its own. It carries on in small letters, in the capitals of the first
// half, as one generated word, or up to the quote that closes it.
function carriesOn(line: string, half: string, adjacent: boolean) {
  const quotes = half.match(/["“”]/g)?.length ?? 0;
  if (quotes % 2 && /["”]/.test(line)) return true;
  if (/[:=]/.test(line) || words(line) > 6 || (/[.!?]$/.test(line) && words(line) > 2)) return false;
  return /^\p{Ll}[\p{Ll}'’-]*(?![\p{L}\p{N}])/u.test(line) || (words(line) === 1 && looksGenerated(line)) ||
    (adjacent && /^\p{Lu}/u.test(half) && /^\p{Lu}[\p{L} '’-]*$/u.test(line));
}

// Reads a description line by line and says how many lines go: none, this one because it is or carries on the value of a
// credential named above it, or this one and the bare label before it. A label left behind would claim the next line too
// when the public copy is read again, as a title change does.
export function credentialLines() {
  let expects: "value" | "code" | "rest" | undefined, permit = false, bare = false, half = "";
  return (line: string, marked: boolean, adjacent: boolean): 0 | 1 | 2 => {
    const hidden = expects === "value" ? !(marked && ordinaryWord.test(line)) && !startsParagraph(line, permit)
      : expects === "code" ? words(line) === 1 && (looksGenerated(line) || isCode(line))
      : expects === "rest" && !marked && carriesOn(line, half, adjacent);
    const lost = !hidden ? 0 : bare ? 2 : 1, value = hidden ? line : valueRunsOn(line);
    permit = bare = false;
    if (isCredentialLabel(line)) {
      expects = "value";
      permit = /authorization/i.test(line);
      bare = !hidden && !/[.!?;] /.test(line);
    } else if (value && !/[.!?;"”]$/.test(value) && expects !== "rest") {
      expects = "rest";
      half = value;
    } else expects = !hidden && namesCredential(line) ? "code" : undefined;
    return lost;
  };
}
