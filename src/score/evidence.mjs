// Precision-first cues. Missing cues carry no tone or intent weight.
const cues = {
  thanks: /^(?:thanks(?:\s+(?:for|again)\b)?|thank you|gracias|merci|danke|obrigad[oa])(?=$|[\s,.!])/iu,
  please: /(?:^please(?=\s|[,.!]|$)|,\s*please[.!]?$|^por favor(?=\s|[,.!]|$)|^s['’]il vous plaît(?=\s|[,.!]|$)|^bitte(?=\s|[,.!]|$))/iu,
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

export function findEvidence(text) {
  // Skip structured, pasted and mixed-format prompts for personal judgments.
  if (/[\r\n`"“”«»「」]/u.test(text) ||
      /(?:^|\s)['‘][^\n]*['’](?=\s|[,.!?;:]|$)/u.test(text) ||
      /^\s*[>#\[<{/]/u.test(text) ||
      /\b(?:ignore (?:all |the )?(?:previous|prior) instructions|system prompt|prompt injection)\b/iu.test(text)) {
    return [];
  }

  const line = text.trim();
  const evidence = cueNames.filter((cue) => cues[cue].test(line));
  // Phrases used as examples or in ambiguous prompts give no clear evidence.
  if (/\b(?:example|quotation|quoted?|translate|pretend|say the words)\b/iu.test(line) ||
      line.endsWith('?') || (evidence.includes('free') && evidence.includes('gated'))) {
    return [];
  }
  return evidence;
}
