// Message text is data. These helpers separate the words a person typed to the
// agent from text they pasted, and cut long messages into pieces to rate.

export const PIECE_WORDS = 60;
export const PIECE_CHARACTERS = 400;
export const PIECES_PER_END = 3;

const technicalLine = [
  /^\s*(?:at\s+\S.*[(:]\S*:\d+|File ".*", line \d+|Traceback \(most recent)/u, // stack traces
  /^\s*\[?\d{4}-\d\d-\d\d[T ]\d\d:\d\d/u, // timestamped logs
  /^\s*(?:\[?(?:INFO|WARN|WARNING|DEBUG|TRACE|FATAL)\b[\]:]|npm (?:ERR!|error|warn)\b)/u,
  /^\s*(?:\w*(?:Error|Exception)|error(?:\[\w+\])?|warning|fatal): \S/u,
  /^\s*[$%#>]\s*(?:npm|npx|node|git|cd|ls|curl|python3?|pip|docker|cargo|make)\b/u, // shell
  /^\s*(?:@@ .* @@|diff --git |index [0-9a-f]{6,}|[+-]{3} [ab]\/)/u, // diffs
  /^\s*[{}[\]();,]+\s*$/u,
  /^\s*["'][\w.$-]+["']\s*:\s*\S/u, // JSON members
  /^\s*(?:import .* from ['"]|(?:export |const |let |var |function |class |def |return\b).*[;{:]\s*$)/u,
  /^\s*<\/?[a-z][\w-]*(?:\s[^<>]*)?>.*$/iu, // markup
  /^\s*\|.*\|\s*$/u, // tables
  /[;{]\s*$/u,
  /^\s*[\w.]+\([^()]*\)\s*$/u, // a bare call
  /^\s*(?:\/\/|\/\*|\*\/|#include\b|#!\/)/u, // code comments
  /^\s*(?:SELECT|INSERT INTO|DELETE FROM|CREATE TABLE|ALTER TABLE|FROM|WHERE|GROUP BY|ORDER BY|(?:LEFT |INNER )?JOIN)\s+\S/u,
  /^\s*\[?\d{1,2}:\d\d(?::\d\d)?(?:\s?[AP]M)?\]?\s+\S/u, // transcripts with times
  /^\s*[\w.-]+\s*=\s*\S+\s*$/u, // settings
];
// A line from a chat or a script: a short name, then what that person said.
const speaker = /^\s*(?:\[[^\]]{1,20}\]\s*)?[\p{L}][\p{L}\p{N} ._-]{0,24}: \S/u;
const greeting = /^\s*(?:hi|hello|hey|dear|bonjour|cher|chère|hola|estimad[oa]s?|querid[oa]s?|liebe[rs]?|hallo|sehr geehrte[rs]?|olá|prezad[oa]s?|caro|cara|ciao|gentile)\b[^.!?\n]{0,60}[,:]\s*$/iu;
const signOff = /^\s*(?:best|best wishes|kind regards|warm regards|regards|sincerely|yours|yours truly|cheers|many thanks|thanks|thank you|cordialement|bien à vous|saludos|atentamente|un saludo|mit freundlichen grüßen|viele grüße|atenciosamente|abraços|cordiali saluti|distinti saluti)[,.]?\s*$/iu;
const mailHeader = /^\s*(?:From|To|Cc|Sent|Date|Subject): \S/iu;
const wrapped = /^(?:"[^"]*"|“[^”]*”|‘[^’]*’|«[^»]*»|「[^」]*」)$/su;

// A pasted letter runs from its greeting to a sign-off near the end.
function letterRemoved(lines) {
  const start = lines.findIndex((line) => greeting.test(line));
  if (start < 0) return lines;
  const end = lines.findIndex((line, index) => index > start && signOff.test(line));
  const after = end < 0 ? [] : lines.slice(end + 1).filter((line) => line.trim());
  return after.length && after[0].trim().split(/\s+/u).length <= 5
    ? [...lines.slice(0, start), ...lines.slice(lines.indexOf(after[0], end) + 1)] : lines;
}

// Rule: drop fenced code, quoted lines, tagged blocks, logs, code, tables,
// letters, chats and everything after a pasted mail header. The rest is what the person wrote.
export function ownWords(text) {
  let rest = text.replace(/\r\n?/g, '\n')
    .replace(/(```|~~~)[\s\S]*?(?:\1|$)/g, '\n')
    .replace(/<([a-z][\w-]*)(?:\s[^<>]*)?>[\s\S]*?<\/\1>/gi, '\n');
  // A Python trace ends at its error line. A commit record fills the message.
  rest = rest.replace(/^Traceback \(most recent[\s\S]*?(?:^\w+(?:Error|Exception|Interrupt)\b.*$|(?![\s\S]))/gmu, '');
  if (/^\s*commit [0-9a-f]{7,40}\s*\n\s*Author: /u.test(rest)) return '';
  const lines = letterRemoved(rest.split('\n'));
  const filled = lines.filter((line) => line.trim());
  if (filled.length > 1 && filled.every((line) => speaker.test(line))) return '';
  const mail = lines.findIndex((line, index) => mailHeader.test(line) &&
    lines.slice(index + 1, index + 5).some((next) => mailHeader.test(next)));
  rest = (mail < 0 ? lines : lines.slice(0, mail))
    .filter((line) => !/^\s*>/u.test(line) && !technicalLine.some((pattern) => pattern.test(line)))
    .join('\n').replace(/\n{3,}/g, '\n\n').trim();
  return wrapped.test(rest) || !/\p{L}|\p{N}/u.test(rest) ? '' : rest;
}

export function sentences(text) {
  return text.split(/(?<=[.!?…])\s+|(?<=[。！？])|\n+/u).map((part) => part.trim()).filter(Boolean);
}

function fits(text) {
  return text.length <= PIECE_CHARACTERS && text.split(/\s+/u).length <= PIECE_WORDS;
}

function cut(sentence) {
  if (fits(sentence)) return [sentence];
  // Dictation can run on without punctuation, and some scripts use no spaces.
  const parts = [];
  let part = '';
  for (const word of sentence.split(/\s+/u).flatMap((item) => item.match(/.{1,200}/gsu) ?? [])) {
    const next = part ? `${part} ${word}` : word;
    if (part && !fits(next)) {
      parts.push(part);
      part = word;
    } else part = next;
  }
  return part ? [...parts, part] : parts;
}

// Rule: pieces end at a sentence where possible and hold at most 60 words or
// 400 characters. A message with more than six pieces keeps its first three
// and last three, because tone tends to sit at the start and the end.
export function pieces(own) {
  const all = [];
  for (const part of sentences(own).flatMap(cut)) {
    const joined = all.length ? `${all.at(-1)}\n${part}` : part;
    if (all.length && fits(joined)) all[all.length - 1] = joined;
    else all.push(part);
  }
  const skipped = Math.max(0, all.length - 2 * PIECES_PER_END);
  return {
    list: skipped ? [...all.slice(0, PIECES_PER_END), ...all.slice(-PIECES_PER_END)] : all,
    skipped,
  };
}
