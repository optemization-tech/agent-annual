const uuid = /[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}/i;
const secret = /(?=[a-z]*\d)(?=\d*[a-z])[a-z0-9]{20,}|^(?:sk|pk|ghp|gho|xox[a-z]|ntn|secret)[-_][a-z0-9_-]{12,}$/i;

// Names are free text from history. Keep short labels only: no paths, prose,
// addresses, identifiers or anything shaped like a credential.
export function safeName(value) {
  if (typeof value !== 'string') return;
  const name = value.trim();
  if (!/^[\p{L}\p{N}][\p{L}\p{N} ._:&+()-]{0,63}$/u.test(name)) return;
  if (name.split(/\s+/).length > 6 || uuid.test(name) || secret.test(name)) return;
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

// The same server is spelled differently in each tool and in its settings.
export function connectorName(value) {
  if (typeof value !== 'string') return;
  let name = value.trim().replace(/^user-/, '');
  if (/^claude[._ ]ai[_ ]/i.test(name)) name = name.slice(10).replaceAll('_', ' ');
  name = name.replace(/^plugin[-_:](.+)[-_:]\1$/i, '$1').replace(/^plugin[-_:]/i, '');
  return safeName(name.replace(/[\s_-]+$/, ''));
}

export const connectorKey = name => name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '_');
