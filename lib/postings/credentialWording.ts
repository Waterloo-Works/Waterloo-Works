// Titles and companies share the shape and ending checks below, not the vocabulary test. A password
// can be any word, so the line stays only when nothing around the name introduces a value and every word before and after
// it is on one short list of words job posts use. Hiding a sentence costs less than showing a password. Besides that list:
// - A plural like "API keys" needs a mark in its own sentence to trigger the word list.
// - A number that counts a listed thing may stay, as in "every 90 days".
// - "Work authorization" is a requirement, and "authorization" inside a sentence a feature of the product. Their lines
//   are not held to the list, but a word such as "Welcome2024" still hides the second kind.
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

// Marks that hand over a value, and an "is" followed by anything but an ordinary statement.
const introduces = new RegExp(`[:=→⇒>"“‘«(]| [-–—]+ | (?:is|are|was|were|be|been)\\b(?! (?:(?:not|never|always|also|only|being|` +
  `securely|automatically) )*(?:${states.join("|")})\\b)`, "i");
// “Password is maple.” can end a value, while “A password is required.” ends a requirement.
export const statesValue = (value: string) => /[.!?]$/.test(value) && introduces.test(" is " + value);
// "Support - our password" gives a listed word first. A colon there is usually a heading.
const handsBack = /[=→⇒>"“‘«(]| [-–—]+ /;
// "Maple is the password" and "use maple as the password" give the value first.
const givenBefore = /\b(?:is|(?<!\b(?:such|well) )as|use|enter|type)(?: [\w'’-]+){0,3} $/i;

export const eligibleBefore = /\b(?:work|employment|legal|government) $/i;
const eligibleNext = /^ to (?:work|live|be employed)\b/i;
// How much text around a name is read for that name alone.
const near = 200;
const sentenceEnd = /[.!?](?= |$)/;

const isPermit = (before: string, after: string) =>
  eligibleBefore.test(before) || eligibleNext.test(after) || /^ *[:=]/.test(after);

// Authorization is mostly a feature of the product. It names a credential when it reads as a label or introduces something.
const authorizationNext = /^ (?:(?:and|or) )?(?:is|are|was|were|will|must|should|has|to|as|of|set|codes?|keys?|tokens?|pin|number|string|header|id)\b/i;
function namesAuthorization(name: string, before: string, after: string) {
  const [sentence] = after.split(sentenceEnd, 1), [, next = ""] = /^ +([\p{L}\p{N}'’-]+)/u.exec(sentence) ?? [];
  return /^A/.test(name) || /(?:^|[.!?] *)$/.test(before) || givenBefore.test(before) || introduces.test(sentence.replace(/\((?=\p{Lu})/gu, "")) ||
    (next !== "" && !isKnown(next.toLowerCase())) || authorizationNext.test(sentence);
}

// "Welcome2024", anywhere in the line. "OAuth2", "SHA-256" and "16-week" are ordinary.
export const looksGenerated = (text: string) => text.split(/[\s/-]+/).some(word => word.length >= 6 && /\p{L}/u.test(word) && /\d\D*\d/.test(word));

const longestWord = 40;
function hasUnknownWord(text: string) {
  const words = text.toLowerCase().replace(/\b24\/7\b/g, " ").split(/[\s/:;.!?()&–—]+|,(?!\d)/)
    .map(word => word.length > longestWord ? word : word.replace(/^['’-]+|['’-]+$/g, "")).filter(Boolean);
  // "Every 90 days" and "for 3,000 staff" count something. A number on its own could be a code.
  return words.some((word, i) => !isKnown(word) &&
    !(/^\d{1,3}(?:,\d{3})*\+?$/.test(word) && nouns.includes((words[i + 1] ?? "").replace(/s$/, ""))));
}

// `line` is the whole line, with any recognized value already cut out of it.
export function couldHoldCredential(line: string, names: RegExp) {
  const text = line.replace(/[*\x60]/g, "").replace(/(?:https?:\/\/|www\.)\S+/gi, "");
  let checked = false;
  for (const found of text.matchAll(names)) {
    const end = found.index + found[0].length, authorization = /^authorization$/i.test(found[1]);
    const before = text.slice(Math.max(0, found.index - near), found.index), after = text.slice(end, end + near);
    if (authorization ? isPermit(before, after) : /^[\p{L}\p{N}'’-]/u.test(after)) continue;
    if (!checked && looksGenerated(text)) return true;
    checked = true;
    if (found[0].toLowerCase() === found[1].toLowerCase() + "s") {
      const lead = before.split(sentenceEnd).at(-1) ?? "", [rest] = after.split(sentenceEnd, 1);
      if (!introduces.test(rest) && !handsBack.test(lead) && !/\b(?:is|are) (?:the )?$/i.test(lead)) continue;
    }
    if (authorization && !namesAuthorization(found[0], before, after)) continue;
    if (givenBefore.test(before)) return true;
    // Every later name is in this rest too, so it is read once.
    // Right before a name, as in "secure password reset", "secure" cannot be the value.
    const lead = text.slice(0, found.index).replace(/\bsecure $/i, ""), rest = text.slice(end).replace(names, " ");
    return handsBack.test(lead) || hasUnknownWord(lead) || (/[\p{L}\p{N}]/u.test(rest) && (introduces.test(rest) || hasUnknownWord(rest)));
  }
  return false;
}

const roleNext = new RegExp(`^ (?:${roles.join("|")})$`, "i");
export const sentence = /^["“(]?\p{Lu}[\p{L}'’-]* +\p{Ll}[^.!?]*[.!?]$/u;

// A capital or a role may be another word of the value. Keep complete sentences after
// a punctuated value, or when the assignment itself sits between two sentences.
export function endsValue(value: string, after: string, before: string) {
  if (!after || roleNext.test(after)) return true;
  // Check only the edges after a closed value. Rescanning the whole paragraph per cut is quadratic.
  if (/[.!?;"'”’]$/.test(value) || /^[.!?;]/.test(after)) {
    return /^[.!?;]? +["“(]?\p{Lu}[\p{L}'’-]* +\p{Ll}/u.test(after) && /[.!?]$/.test(after);
  }
  return after.length <= near && /[.!?] $/.test(before) && sentence.test(after.trimStart());
}
