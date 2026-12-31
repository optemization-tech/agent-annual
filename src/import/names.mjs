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
];

const addresses = [
  /(?<!\d)\d{1,3}([._-])\d{1,3}\1\d{1,3}\1\d{1,3}(?!\d)/, // IPv4
  /::|(?<![0-9a-z])(?:[0-9a-f]{1,4}:){7}/i, // IPv6
  /(?<![0-9a-z])(?:[0-9a-f]{2}[:-]){5}[0-9a-f]{2}(?![0-9a-z])/i, // MAC
  /(?<![a-z])localhost(?![a-z])/i,
  /:\d{2,5}(?![\p{L}\p{N}])/u, // A port. pack:pdf has letters after the colon.
];

// db.internal.example is a host, but Next.js and v1.2 are names.
const fileEnding = /^(?:[cm]?js|jsx|tsx?|json|ya?ml|toml)$/i;
function hasHost(name) {
  return name.split(/[^\p{L}\p{N}._-]+/u).some(part => {
    const labels = part.split('.').filter(Boolean);
    const ending = labels.length > 1 && /^\p{L}{2,}/u.exec(labels.at(-1))?.[0];
    return Boolean(ending) && !(labels.length === 2 && fileEnding.test(ending));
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
  if ([...credentials, ...addresses].some(pattern => pattern.test(name))) return;
  return name;
}

export const isIdentifier = value => uuid.test(value);

export function skillName(value) {
  if (typeof value !== 'string') return;
  // A directory-scoped skill looks like apps/web:deploy. The folder is private.
  const name = /[\\/]/.test(value) ? value.split(/[\\/]/).at(-1).split(':').at(-1) : value;
  return safeName(name.replace(/^\$/, ''));
}

export const skillKey = name => name.split(':').at(-1).toLowerCase().replace(/[\s_]+/g, '-');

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
