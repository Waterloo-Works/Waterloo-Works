// Decides whether a line that names a credential can stay public. A password can be any word, so the line stays only when
// the words before and after the name are all on one short list of words job posts use, and is dropped otherwise. Hiding a
// sentence costs less than showing a password. Three cases differ:
// - A line written like a title that names a role may hold a place, team, term or level, and any words before the name.
// - "Authorization" in a sentence is a feature of the product, and "work authorization" a requirement. Neither is judged.
// - A word mixing letters and digits, such as "Welcome2024", hides the line even where other words may stay.
// Anyone can post this text. Each name reads only a short stretch around it, every word is read once, and no pattern
// here may search to the end of a word or line from more than one start, so a hostile line costs only its length.

const list = (words: string) => words.trim().split(/\s+/);
const states = list(`required needed optional mandatory important critical essential stored hashed encrypted kept rotated
  issued protected salted verified validated checked refreshed revoked expired managed handled logged replaced`);
const roles = list("engineer developer architect analyst specialist designer intern administrator consultant researcher scientist technician lead co-op");
const nouns = list(`access account android api app audit auth authentication authorization bearer change client code cookie customer
  day encryption endpoint exchange experience expiration expiry file flow generation handling hashing hour infrastructure ios key
  lifetime limit log login management manager middleware minute month password pin platform policy product protection provider
  rate recovery requirement reset revocation role rotation safety secret security server service session sharing sign-in software
  staff storage store support system team token tool trouble user username validation vault verification work workflow`);
const known = new Set([...states, ...roles, ...nouns, ...list(`a an the and or of for to in on at by with without from across into as
  is are was were be been being will must should may can not no never always also only every each all any our your you we us
  their they it its this that if when before after have has build design implement own rotate share join safe commit
  improve keep knowledge manage title securely automatically rest transit plain text bcrypt jwt mfa oauth oidc saml sso`)]);
const algorithm = /^(?:oauth|saml|sha|aes|rsa|tls|ssl|argon|fido|http|ed)-?\d{1,3}(?:\.\d)?$/;

const isKnown = (word: string) => known.has(word) || known.has(word.replace(/s$/, "")) || known.has(word.replace(/ies$/, "y")) ||
  known.has(word.replace(/g?ing$/, "")) || algorithm.test(word);
const roleWord = new RegExp(`\\b(?:${roles.join("|")}|head|director|principal|(?:product|project|program) manager)s?\\b`, "i");

// Marks that hand over a value, and an "is" followed by anything but an ordinary statement.
const introduces = new RegExp(`[:=→⇒>"“‘«(]| [-–—]+ | (?:is|are|was|were|be|been)\\b(?! (?:(?:not|never|always|also|only|being|` +
  `securely|automatically) )*(?:${states.join("|")})\\b)`, "i");
// "Support - our password" gives a listed word first. A colon there is usually a heading.
const handsBack = /[=→⇒>"“‘«(]| [-–—]+ /;
// "Maple is the password" and "use maple as the password" give the value first.
const givenBefore = /\b(?:is|(?<!\b(?:such|well) )as|use|enter|type)(?: [\w'’-]+){0,3} $/i;

const eligibility = /\b(?:citizens?|residents?|permits?|visas?|eligib\w+|entitled|legally|sponsor\w*)\b/i;
const eligibleBefore = /\b(?:work|employment|legal|government) $/i;
const eligibleNext = /^ to (?:work|live|be employed)\b/i;
// "Identity and Authorization – Toronto" is a job title. A listing whose title is dropped goes unavailable.
const team = "(?:identity|authentication|access|security|privacy)";
const teamBefore = new RegExp(`\\b${team}(?:,| and| &)* $`, "i");
// "& Identity" and "(Winter 2027)" or "Engineer II" after authorization. A term or level stands alone or right after the
// role, since "Maple 2" could be a password.
const teamAfter = new RegExp(`^ (?:and|&) ${team}\\b`, "i");
const termOrLevel = new RegExp(`(?:^ ?|(?<=\\b(?:${roles.join("|")}) ))(?:(?:new grad|winter|spring|summer|fall|autumn)(?: 20[23]\\d)?|` +
  `20[23]\\d|i{1,3}|iv|v|l?[1-9])\\)?$`, "i");
// "UX Writer, Password Manager" is one phrase for the job, then only a feature. Anything more could be a value.
const jobBefore = /^(?:[\p{L}'’-]+ )*(?:agent|fellow|marketer|student|tester|writer)(?:, | \(| [-–—]+ )$/iu;
const isFeature = (own: string) => /\p{L}/u.test(own) &&
  own.toLowerCase().split(/[\s)&]+/).filter(Boolean).every(word => nouns.includes(word) || nouns.includes(word.replace(/s$/, "")));
// How much text around a name is read for that name alone.
const near = 200;

// "Authorization: Canadian citizens only" is a requirement, not a header.
export const statesEligibility = (clause: string) => {
  const [first] = clause.split(/(?<=[.!?]) /, 1);
  return eligibility.test(first) && /^[\p{L} ,/'’()&-]+[.!]?$/u.test(first);
};

const isPermit = (before: string, after: string) =>
  eligibleBefore.test(before) || eligibleNext.test(after) || /^ *[:=]/.test(after);

// Authorization is mostly a feature of the product. It names a credential when it reads as a label or introduces something.
const authorizationNext = /^ (?:(?:and|or) )?(?:is|are|was|were|will|must|should|has|to|as|of|set|codes?|keys?|tokens?|pin|number|string|header|id)\b/i;
function namesAuthorization(name: string, before: string, after: string) {
  const [sentence] = after.split(/[.!?](?= |$)/, 1), [, next = ""] = /^ +([\p{L}\p{N}'’-]+)/u.exec(sentence) ?? [];
  return /^A/.test(name) || /(?:^|[.!?] *)$/.test(before) || givenBefore.test(before) || introduces.test(sentence.replace(/\((?=\p{Lu})/gu, "")) ||
    (next !== "" && !isKnown(next.toLowerCase())) || authorizationNext.test(sentence);
}

// "Welcome2024", anywhere in the line. "OAuth2", "SHA-256" and "16-week" are ordinary.
const looksGenerated = (text: string) => text.split(/[\s/-]+/).some(word => word.length >= 6 && /\p{L}/u.test(word) && /\d\D*\d/.test(word));

const longestWord = 40;
function hasUnknownWord(text: string) {
  const words = text.toLowerCase().replace(/\b24\/7\b/g, " ").split(/[\s/:;.!?()&–—]+|,(?!\d)/)
    .map(word => word.length > longestWord ? word : word.replace(/^['’-]+|['’-]+$/g, "")).filter(Boolean);
  // "Every 90 days" and "for 3,000 staff" count something. A number on its own could be a code.
  return words.some((word, i) => !isKnown(word) &&
    !(/^\d{1,3}(?:,\d{3})*\+?$/.test(word) && nouns.includes((words[i + 1] ?? "").replace(/s$/, ""))));
}

// In a title, "Password Security Engineer, Toronto", a place or team may follow the role.
function titleHolds(before: string, rest: string, authorization: boolean) {
  const parts = rest.split(/, ?| ?\(| [-–—]+ /), role = roleWord.test(before + parts[0]), job = jobBefore.test(before);
  const [own, ...tail] = authorization && (role || job) ? parts.map(part => part.replace(teamAfter, "").replace(termOrLevel, "")) : parts;
  const place = tail.join(" ");
  // "Password Manager QA Engineer" and "Engineer, Password Manager Backend" name a part of the work.
  if (hasUnknownWord(role ? own.replace(/\b(?:backend|qa)\b/gi, "") : own) || (place && !own.trim() && !authorization)) return true;
  if (role || (authorization && teamBefore.test(before))) return !/^[\p{L}\s.)'’-]*$/u.test(place);
  return hasUnknownWord(place) || (!(job && (authorization || isFeature(own))) && hasUnknownWord(before));
}

// `line` is the whole line, with any recognized value already cut out of it.
export function couldHoldCredential(line: string, names: RegExp) {
  // Links and addresses are taken out later, whatever they say.
  const text = line.replace(/[*\x60]/g, "").replace(/(?:https?:\/\/|www\.)\S+/gi, "")
    .split(" ").filter(word => !(word.includes("@") && word.length <= 120)).join(" ");
  let checked = false;
  for (const found of text.matchAll(names)) {
    const end = found.index + found[0].length, authorization = /^authorization$/i.test(found[1]);
    const before = text.slice(Math.max(0, found.index - near), found.index), after = text.slice(end, end + near);
    if (authorization ? isPermit(before, after) : /^[\p{L}\p{N}'’-]/u.test(after)) continue;
    if (!checked && looksGenerated(text)) return true;
    checked = true;
    if (authorization && !namesAuthorization(found[0], before, after)) continue;
    if (givenBefore.test(before)) return true;
    // Every later name is in this rest too, so it is read once.
    // Right before a name, as in "secure password reset", "secure" cannot be the value.
    const lead = text.slice(0, found.index).replace(/\bsecure $/i, ""), rest = text.slice(end).replace(names, " ");
    const title = !/[:=→⇒>"“‘«]|(?:^|[\s(/])(?!(?:and|of|for|the)\b)\p{Ll}/u.test(text);
    if (title) return titleHolds(lead, rest, authorization);
    return handsBack.test(lead) || hasUnknownWord(lead) || (/[\p{L}\p{N}]/u.test(rest) && (introduces.test(rest) || hasUnknownWord(rest)));
  }
  return false;
}

const roleNext = new RegExp(`^ (?:${roles.join("|")})\\b`, "i");

// Whether a value cut from `line` ended where it seemed to. Otherwise the words after it may be the rest of it.
// `single` means the value cannot contain spaces.
export function endsValue(value: string, after: string, single: boolean) {
  if (!/\S/.test(after) || roleNext.test(after)) return true;
  if (/[.!?]$/.test(value)) return /^ +["“(]?[\p{Lu}\p{N}]/u.test(after);
  if (/^[.!?)]+(?: |$)/.test(after)) return true;
  return single && /^ +["“(]?\p{Lu}[\p{L}'’-]* +\p{Ll}/u.test(after);
}
