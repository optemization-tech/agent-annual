const words = new Intl.Segmenter(undefined, { granularity: 'word' });

export function wordCount(text) {
  let count = 0;
  for (const word of words.segment(text)) {
    if (word.isWordLike) count++;
  }
  return count;
}
