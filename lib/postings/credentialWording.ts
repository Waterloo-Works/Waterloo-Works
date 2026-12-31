// Decides whether a line that names a credential can stay public. A password can be any words, so nothing here
// tries to recognize one: a line stays only when its wording is plainly about the work, and is dropped otherwise.
// Hiding a sentence costs less than showing a password.

const role = "(?:engineer|developer|architect|analyst|specialist|manager|designer|intern|administrator|consultant|researcher|scientist|technician|co-?op)s?";
const roleNext = new RegExp(`^ ${role}\\b`, "i");
// What people build or do with a credential, named straight after it, as in "password reset" or "API key management".
const work = [
  "management", "resets?", "recovery", "rotation", "auth", "authentication", "validation", "verification",
  "encryption", "hashing", "storage", "security", "polic(?:y|ies)", "handling", "generation", "issuance", "exchange",
  "revocation", "expiry", "expiration", "lifecycle", "vaults?", "protection", "strength", "hygiene", "requirements",
  "log-?ins?", "sign-?ins?", "flows?", "workflows?", "support", "tools?", "tooling", "services?", "systems?", "servers?", "platforms?",
  "infrastructure", "apis?", "endpoints?", "middleware", "providers?", "stores?", "secrets", "tokens?", "schemes?",
  "changes?", "lifetimes?", "experience", "safety", "theft", "leaks?", "cracking", "guessing", "attacks?",
].join("|");
const workNext = new RegExp(`^ (?:${work}|${role}|without)\\b`, "i");
const titled = new RegExp(`^(?: (?:${work}|&|and)){0,3} ${role}\\b`, "i");
const states = /^ (?:is|are|was|were|will be|must be|should be|has been)(?: (?:not|never|always|also|only|being|securely|automatically))* (?:important|critical|essential|required|needed|optional|mandatory|stored|hashed|encrypted|kept|rotated|issued|protected|salted|verified|validated|checked|refreshed|revoked|expired|managed|handled|logged|replaced)\b/i;
const joined = new RegExp(`^ (?:(?:and|or|&) (?:(?:\\S+ ){0,2}(?:${work})\\b|(?:e-?mail|username|account|pin)s?[.,;]?$)|in (?:logs?|plain ?text|code|transit|git|memory|cookies|headers)\\b)`, "i");

const introducesValue = /[:=→⇒>"“‘«(]| [-–—]+ /;
const introducesValueInTitle = /[:=→⇒>"“‘«]/;
// "Engineer, Authorization – Toronto" and "authorization (RBAC)" are ordinary; the same marks before a small letter are not.
const introducesCode = /[:=→⇒>"“‘«]| [-–—]+ (?=\p{Ll})|\((?!\p{Lu}[^)]*\))|^ (?:to|as|of|set|(?:and|or) (?:code|pin))\b/u;
const links = / (?:(?:will|must|should) be|has been|is|are|was|were)\b/gi;
const givenBefore = /\b(?:is|as|use|enter|type)(?: [\w'’-]+){0,3} $/i;
// A short later clause can hand over the value: "A password is required, use ..."
const givenAfter = /^(?:(?:and|so|then|just|please) )*(?:it(?:['’]s| is| was| will be)|use|enter|type|try) /i;

const eligibility = /\b(?:citizens?|residents?|permits?|visas?|eligib\w+|entitled|legally|sponsor\w*)\b/i;
const plainWords = /^[\p{L} ,/'’()&-]+[.!]?$/u;
const eligibleBefore = /\b(?:work|employment|legal|government) $/i;
const eligibleNext = /^ to (?:work|live|be employed)\b/i;
// Words that make "Identity and Authorization – Toronto" a job title. A listing whose title is dropped goes unavailable.
const titleWords = new RegExp(`\\b(?:${role}|leads?|head|director|principal|staff|senior|junior|associate|team)\\b|\\b(?:identity|authentication|access|security|privacy)(?:,| and| &)* $`, "i");
const authorizationNext = new RegExp(
  `^ (?:${work}|${role}|and|or|for|across|in|is|are|was|required|needed|must|may|will|checks?|models?|rules?|logic|layers?|frameworks?|code|decisions?)\\b|${states.source}`, "i",
);
const grants = /^ (?:code|key|token|pin|number|string|header|id)s?\b/i;

const sentences = (text: string) => text.match(/.+?(?:[.!?](?= +[^\s\p{Ll}])|$)/gu)?.map(part => part.trim()) ?? [];

// "Authorization: Canadian citizens only" is a requirement, not a header.
export const statesEligibility = (clause: string) => {
  const [first = ""] = sentences(clause);
  return eligibility.test(first) && plainWords.test(first);
};

const knownNames = /^(?:oauth|openid|saml|oidc|sha|aes|rsa|md|tls|ssl|http|ipv|soc|utf|argon|ed|fido|pkcs|x|base|python|java|html|css|php|swift|windows|ios|android|covid|c\+\+)-?v?\d{1,3}(?:[.-]\d{1,3})*$|^(?:es20\d\d|iso-?\d{4,5}|ed25519)$/i;
const quantity = /^(?:(?:cad|usd|ca|us|c)?[$€£])?\d+(?:[.:^⁄-][$€£]?\d+)*(?:\+|%|k|m|b|h|hrs?|x|st|nd|rd|th|am|pm)?$/i;

// A mix of letters, digits and symbols that is not a known name, an amount or a date.
function looksGenerated(word: string) {
  return word.split(/[/&,–—]/).some(piece => {
    const bare = piece.replace(/^[^\p{L}\p{N}$€£]+|[^\p{L}\p{N}#+%]+$/gu, "").replace(/\+$/, "");
    if (/^\d{6,}$/.test(bare)) return !/00$/.test(bare);
    return !(bare.length <= 4 || /^[\p{L}\p{M}'’.-]+$/u.test(bare) || quantity.test(bare) || /^\d{1,3}(?:-\p{L}+)+$/u.test(bare) ||
      knownNames.test(bare));
  });
}

// Whether some "is" or "was" is followed by anything but an ordinary statement.
const linksValue = (sentence: string) => [...sentence.matchAll(links)].some(link => !states.test(sentence.slice(link.index)));

function plainlyWork(name: string, before: string, ending: string) {
  const after = /^bearer$/i.test(name) ? ending.replace(/^ tokens?\b/i, "") : ending;
  if (/^ *[:=]? *$/.test(after)) return true;
  if (!/^[ :=]/.test(after)) return !/^\/\w+ *[:=]/.test(after);
  const [own = ""] = sentences(after);
  const rest = " " + own;
  const authorization = /^authorization$/i.test(name);
  if (authorization && (/^ *[:=]/.test(after) || eligibleBefore.test(before) || eligibleNext.test(after))) return true;
  const clauses = after.split(/[.!?,;](?= |$)/).map(clause => clause.trim());
  // After "is required" any such clause is about the credential. Elsewhere only a short one is.
  if (clauses.some(clause => givenAfter.test(clause) && (states.test(rest) || clause.split(" ").length <= 5))) return false;
  if (authorization) {
    if (grants.test(rest) && !workNext.test(rest.replace(grants, ""))) return false;
    if (/ [-–—]+ /.test(rest) && !titleWords.test(before) && !titleWords.test(rest)) return false;
    // "Improve authorization performance" is ordinary mid-sentence. A capital letter there reads as a label.
    const labels = /(?:^|[.!?]) *$/.test(before) ? /^ \p{Ll}/u : /^A/.test(name) && /^ \p{Ll}+[.!]?$/u;
    if (labels && labels.test(rest) && !authorizationNext.test(rest)) return false;
    return !introducesCode.test(rest) && !linksValue(rest);
  }
  if (titled.test(rest)) return !introducesValueInTitle.test(rest);
  if (introducesValue.test(rest) || linksValue(rest)) return false;
  return workNext.test(rest) || states.test(rest) || (joined.test(rest) && !givenBefore.test(before));
}

// `line` is the whole line, with any recognized value already cut out of it.
export function couldHoldCredential(line: string, label: RegExp) {
  const text = line.replace(/[*\x60]/g, "").replace(/(?:https?:\/\/|www\.)\S+|\S+@\S+\.\S+/gi, "");
  const names = [...text.matchAll(new RegExp(label.source, "gi"))];
  if (text.replace(new RegExp(label.source, "gi"), " ").split(/\s+/).some(looksGenerated)) return true;
  return names.some(found => {
    const end = found.index + found[0].length;
    return !plainlyWork(found[1], text.slice(0, found.index), text.slice(end));
  });
}

// Whether a value cut from `line` ended where it seemed to. Otherwise the words after it may be the rest of it.
// `single` means the value cannot contain spaces.
export function endsValue(value: string, after: string, single: boolean) {
  if (!after.trim() || roleNext.test(after)) return true;
  if (/[.!?]$/.test(value)) return /^ +["“(]?[\p{Lu}\p{N}]/u.test(after);
  if (/^[.!?)]+(?: |$)/.test(after)) return true;
  return single && /^ +["“(]?\p{Lu}[\p{L}'’-]* +\p{Ll}/u.test(after);
}
