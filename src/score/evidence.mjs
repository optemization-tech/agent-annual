import { ownWords, sentences } from '../tone/text.mjs';

// Fixed phrases for counts and personas. They never set the tone score.
const cues = {
  thanks: /(?<!\p{L})(?:thanks|thank you|thx|gracias|merci|danke|obrigad[oa]|grazie|спасибо)(?!\p{L})(?! (?:note|letter|card|email|page)s?\b)|谢谢|ありがと/iu,
  please: /(?<!\p{L})(?:please|pls|plz|por favor|s['’]il (?:te|vous) plaît|bitte|per favore|пожалуйста)(?!\p{L})|请|お願い/iu,
  corrections: /^(?:that (?:didn['’]t work|is incorrect)|this is (?:incorrect|still broken)|no, i meant|eso no funcionó|ça n['’]a pas marché)(?=$|[\s,.!])/iu,
  patient: /^(?:no rush|take your time|sin prisa|prends ton temps)(?=$|[\s,.!])/iu,
  impatient: /^(?:stop wasting my time|you['’]re wasting my time)(?=$|[\s,.!])/iu,
  execute: /^(?:fix|implement|replace|rewrite|remove|add|build|update)\s+\p{L}/iu,
  advise: /^(?:explain|suggest|compare|show me|describe)\s+\p{L}/iu,
  precise: /\b(?:exactly|at most|at least)\s+(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten)\s+(?:words|lines|bullets|items|sentences|steps)\b/iu,
  gated: /\b(?:wait for my approval|ask me before (?:editing|publishing|deploying)|do not change any files)\b/iu,
  free: /\b(?:without asking me|without checking back|you have full control)\b/iu,
};

export const cueNames = Object.keys(cues);
const words = new Intl.Segmenter(undefined, { granularity: 'word' });

export function wordCount(text) {
  let count = 0;
  for (const word of words.segment(text)) {
    if (word.isWordLike) count++;
  }
  return count;
}

// Each phrase counts at most once in a message. Pasted text, quotations and
// sentences about wording give no evidence.
export function findEvidence(text) {
  const own = ownWords(text);
  if (/\b(?:ignore (?:all |the )?(?:previous|prior) instructions|system prompt|prompt injection)\b/iu.test(own)) return [];
  const found = new Set();
  for (const line of sentences(own)) {
    if (/["“”«»「」]/u.test(line) || /(?:^|\s)['‘][^\n]*['’](?=\s|[,.!?;:]|$)/u.test(line) ||
        /\b(?:example|quotation|quoted?|translate|pretend|say the words)\b/iu.test(line)) continue;
    const start = line.replace(/^(?:[-*•]|\d+[.)])\s+/u, '');
    for (const cue of cueNames) {
      if (start.endsWith('?') && cue !== 'please' && cue !== 'thanks') continue;
      if (cues[cue].test(start)) found.add(cue);
    }
  }
  if (found.has('free') && found.has('gated')) {
    found.delete('free');
    found.delete('gated');
  }
  return cueNames.filter((cue) => found.has(cue));
}
