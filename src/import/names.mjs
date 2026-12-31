import { hash } from './hash.mjs';

const uuid = /[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}/i;

const credentials = [
  // Prefixes that only tokens use. A tool can rewrite "_" as "-".
  /(?<![a-z0-9])(?:gh[pousr]|github[-_]pat|gl(?:pat|dt|rt)|xox[a-z]|xapp|shp(?:at|ss)|dop[-_]v1|whsec|lin[-_]api|figd|dckr[-_]pat|[spr]k[-_](?:live|test)|sk[-_](?:ant|proj))[-_][a-z0-9_-]{6,}/i,
  // Prefixes that ordinary names use too. For the first, a long rest is enough,
  // so a name such as secret-santa-planner is left out as well.
  /(?<![a-z0-9])(?:sk|pk|secret)[-_][a-z0-9_-]{12,}/i,
  /(?<![a-z0-9])ntn_[a-z0-9_-]{6,}/i,
  /(?<![A-Za-z0-9])(?:npm|ntn|hf|pypi|sbp)[-_](?=[A-Za-z0-9]*(?:\d|[a-z][A-Z]))[A-Za-z0-9]{8,}/,
  /(?<![A-Za-z0-9])(?:AIza[\w-]{20,}|eyJ[\w-]{10,}|ya29\.)/,
  // Long runs with no word breaks.
  /(?=[a-z]*\d)(?=\d*[a-z])[a-z0-9]{20,}|[a-z]{32,}/i,
  /[A-Z0-9]{16,}/,
  // The same prefixes glued to a word, when a digit follows.
  /(?:gh[pousr]_|github[-_]pat[-_]|xox[abeprs]-|sk[-_](?:ant|proj)[-_])(?=[a-z0-9_-]*\d)[a-z0-9_-]{6,}/i,
  // A hash, also a short one such as a commit.
  /(?<![a-z0-9])(?=[0-9a-f]*\d[0-9a-f]*\d)(?=[0-9a-f]*[a-f])[0-9a-f]{7,}(?![a-z0-9])/i,
];

// Random text swaps between letters and digits, or between cases, again and again.
const numeronym = /^(?:i18n|l10n|a11y|o11y|utf\d+|h26\d|mp\d|gpt\d\w?)$/i;
function isScrambled(name) {
  const runs = name.match(/[A-Za-z0-9]+/g) ?? [];
  const swaps = (run, pattern) => run.match(pattern)?.length ?? 0;
  return runs.filter(run => run.length >= 4 && /\d/.test(run) && /[a-z]/i.test(run) && !numeronym.test(run)).length >= 3 ||
    runs.some(run => (run.length >= 8 && swaps(run, /\d(?=[a-z])|[a-z](?=\d)/gi) >= 4) ||
      (run.length >= 16 && swaps(run, /[a-z](?=[A-Z])/g) >= 6));
}

const addresses = [
  /(?<!\d)\d{1,3}([._-])\d{1,3}\1\d{1,3}\1\d{1,3}(?!\d)/, // IPv4
  /::|(?<![0-9a-z])(?:[0-9a-f]{1,4}:){7}/i, // IPv6
  /(?<![0-9a-z])(?:[0-9a-f]{2}[:-]){5}[0-9a-f]{2}(?![0-9a-z])/i, // MAC
  /(?<![a-z])localhost(?![a-z])/i,
  /:\d{2,5}(?![\p{L}\p{N}])|:\d{3}/u, // A port. pack:pdf and pack:2fa are names.
  /^(?:0x[0-9a-f]+|\d+)(?:\.(?:0x[0-9a-f]+|\d+)){0,3}$/i, // 127.1 and 0x7f000001 are hosts too.
  /(?<![\w.])127(?:\.\d+){1,3}(?![\w.])|0x[0-9a-f]{6,}/i,
  /[^\s_-][\s_-]at[\s_-].*[\s._-](?:com|net|org|io|dev|app|co|ai|example|invalid|test)$/i, // mira-at-acme-example
  // A host with its dots rewritten.
  /[\s_-](?:com|net|org|invalid|localdomain|lan|corp|internal)$/i,
  /_io$|-\w+-io$|_example(?:_[a-z]+)?$/i,
];

const paths = [
  /^[a-z]:(?!:)/i, // A Windows drive.
  /\.(?:json[lc]?|ya?ml|toml|mdx?|mdc|txt|csv|tsv|tsx?|jsx|[cm]js|py|rb|go|rs|sh|zsh|env|pem|key|crt|log|html?|xml|sql|db|sqlite|pdf|docx?|xlsx?|pptx?|zip|t?gz|png|jpe?g|svg|ini|conf|lock|bak)$/i,
  /^mcp__/i, // The id of one tool, not a name.
];

// db.internal.example is a host and ledger.js is a file, but Next.js and v1.2 are names.
const library = /^(?:alpine|chart|d3|deck|discord|ember|express|moment|nest|next|node|nuxt|p5|paper|react|socket|solid|svelte|three|vue)\.js$/i;
function hasHost(name) {
  return name.split(/[^\p{L}\p{N}._-]+/u).some(part => {
    const labels = part.split('.').filter(Boolean);
    const ending = labels.length > 1 && /^\p{L}{2,}/u.exec(labels.at(-1))?.[0];
    return Boolean(ending) && !library.test(part);
  });
}

// Seven or more digits in one run, once dates such as 2026-12-30 are set aside.
const date = /(?<!\d)(?:19|20)\d\d([._-]?)(?:0[1-9]|1[0-2])\1(?:0[1-9]|[12]\d|3[01])(?!\d)/g;
const hasPhone = name => (name.replace(date, 'x').match(/\p{Nd}[\p{Nd} ()._-]*\p{Nd}/gu) ?? [])
  .some(run => run.match(/\p{Nd}/gu).length >= 7);

// Names are free text from history. Keep short labels only: no paths, prose,
// addresses, identifiers or anything shaped like a credential.
export function safeName(value) {
  if (typeof value !== 'string') return;
  const name = value.trim();
  if (!/^[\p{L}\p{N}][\p{L}\p{N} ._:&+()-]{0,63}$/u.test(name)) return;
  if (name.split(/\s+/).length > 6 || uuid.test(name) || hasHost(name) || hasPhone(name)) return;
  if (isScrambled(name) || [...credentials, ...addresses, ...paths].some(pattern => pattern.test(name))) return;
  return name;
}

// A name that is not safe to show still stands for one skill or server. Keep a
// hash of it to count with. The findings replace it with a label such as Skill 3.
const mark = '\u0000';
export const orHidden = (name, value) => name ??
  (typeof value === 'string' && value.trim() ? `${mark}${hash(value.trim()).replace(/\D/g, '')}` : undefined);
export const isHidden = name => name.startsWith(mark);

export const isIdentifier = value => uuid.test(value);

export function skillName(value) {
  if (typeof value !== 'string') return;
  // A directory-scoped skill looks like apps/web:deploy. The folder is private.
  // Any other slash belongs to a path or a web address, which has no safe part.
  const scoped = /^(?!.*\.\.)[\w.-]+(?:\/[\w.-]+)+(?::[\w-]+)+$/.test(value);
  if (!scoped && /[\\/]/.test(value)) return;
  const name = scoped ? value.split(':').at(-1) : value;
  return safeName(name.replace(/^\$/, ''));
}

export const skillKey = name => name.split(':').at(-1).toLowerCase().replace(/[\s_]+/g, '-');

// Two spellings can mean one skill only if their plugins do not disagree.
export function sameSkill(one, other) {
  const plugin = name => name.includes(':') && name.slice(0, name.lastIndexOf(':')).toLowerCase();
  return skillKey(one) === skillKey(other) && (!plugin(one) || !plugin(other) || plugin(one) === plugin(other));
}

// Tools spell one type as general-purpose, generalPurpose or pack:general-purpose.
export const subagentKey = name =>
  name.split(':').at(-1).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '') || name;

const hostEnding = /^(?:com|net|org|io|local|lan|corp|example)$/i;

// The same server is spelled differently in each tool and in its settings.
export function connectorName(value) {
  if (typeof value !== 'string') return;
  let name = value.trim().replace(/^user-/, '');
  if (/^claude[._ ]ai[_ ]/i.test(name)) name = name.slice(10).replaceAll('_', ' ');
  name = name.replace(/^plugin[-_:](.+)[-_:]\1$/i, '$1').replace(/^plugin[-_:]/i, '');
  name = safeName(name.replace(/[\s_-]+$/, ''));
  // Tools write the dots of a host as underscores, as in mcp_acme_example.
  const labels = name?.split(/[._ ]/) ?? [];
  return labels.length > 2 && hostEnding.test(labels.at(-1)) ? undefined : name;
}

export const connectorKey = name => name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '_');
