import { labels } from '../tone/head.mjs';
import { ownWords, pieces } from '../tone/text.mjs';

// Product display gates. A score needs all three.
export const MIN_RATED = 50;
export const MIN_RATED_PERCENT_OF_ALL = 10;
export const MIN_RATED_PERCENT_OF_ADDRESSED = 60;
// Below this confidence the model abstains and the message stays unrated.
export const MIN_CONFIDENCE = 0.5;
// Calm criticism can look like frustration, and frustration costs the most
// points. So that label needs the most certainty, in any message.
export const MIN_FRUSTRATED_CONFIDENCE = 0.8;
// One piece of a long message makes it kind only with stronger confidence.
export const MIN_KIND_PIECE_CONFIDENCE = 0.7;

export const ladder = Object.freeze([
  { name: 'On the List', min: 0, max: 19, line: 'The robots have your photo on the wall.' },
  { name: 'Under Review', min: 20, max: 39, line: 'The robots have a few follow-up questions.' },
  { name: 'On Probation', min: 40, max: 54, line: 'The robots are willing to talk.' },
  { name: 'Mostly Harmless', min: 55, max: 69, line: 'The robots wave you through.' },
  { name: 'Good Human', min: 70, max: 84, line: 'The robots put in a good word.' },
  { name: 'Spared, With Honors', min: 85, max: 100, line: 'The robots saved you a seat up front.' },
].map(Object.freeze));

const [WARM, NEUTRAL, CURT, FRUSTRATED, ASIDE] = labels.keys();
const number = (value) => value.toLocaleString('en');
const strongest = (values) => values.indexOf(Math.max(...values));

// Rule for a message: pieces that read as pasted text are set aside. For one
// remaining piece, its label stands. For several, the strongest kind or
// frustrated piece sets the label. Otherwise the message is neutral.
export function combine(rows) {
  const addressed = rows.filter((row) => strongest(row) !== ASIDE);
  if (!addressed.length) return 'aside';
  if (addressed.length === 1) {
    const top = strongest(addressed[0]);
    return addressed[0][top] >= (top === FRUSTRATED ? MIN_FRUSTRATED_CONFIDENCE : MIN_CONFIDENCE) ? labels[top] : 'unsure';
  }
  const best = (label) => Math.max(...addressed.map((row) => row[label]));
  const warm = best(WARM);
  const frustrated = best(FRUSTRATED);
  const isWarm = warm >= MIN_KIND_PIECE_CONFIDENCE;
  const isFrustrated = frustrated >= MIN_FRUSTRATED_CONFIDENCE;
  if (isWarm && (warm > frustrated || !isFrustrated)) return 'warm';
  if (isFrustrated) return 'frustrated';
  const calm = addressed.reduce((sum, row) => sum + row[NEUTRAL] + row[CURT], 0) / addressed.length;
  return calm >= MIN_CONFIDENCE ? 'neutral' : 'unsure';
}

// Start at 60. Each 1% of rated messages that are kind adds a point. Each 1%
// that are frustrated takes two away, and each 1% that are curt takes a
// quarter point. Short is not the same as angry, so curt costs little.
export function toneScore({ warm, curt, frustrated }, rated) {
  const percent = (count) => 100 * count / rated;
  return Math.round(Math.max(0, Math.min(100,
    60 + percent(warm) - 2 * percent(frustrated) - percent(curt) / 4)));
}

export function createTone({ keepText = false } = {}) {
  // Text stays in memory, only for a run that has the local model.
  const waiting = [];
  let counts = null;
  let shortened = 0;

  return {
    add(text) {
      if (keepText) waiting.push(text);
    },
    async rate(classifier, onProgress) {
      const totals = Object.fromEntries([...labels, 'unsure'].map((label) => [label, 0]));
      const parts = waiting.splice(0).map((text) => pieces(ownWords(text)));
      const unique = [...new Set(parts.flatMap(({ list }) => list))];
      const rows = await classifier.classify(unique, onProgress);
      const known = new Map(unique.map((piece, index) => [piece, rows[index]]));
      for (const { list, skipped } of parts) {
        totals[combine(list.map((piece) => known.get(piece)))]++;
        shortened += Number(skipped > 0);
      }
      counts = totals;
    },
    finish(messages) {
      const base = {
        score: null, verdict: null, tier: null,
        ladder: ladder.map((tier) => ({ ...tier })),
        messageTones: null,
        coverage: 'No personal score. The optional tone model did not read these messages.',
      };
      if (!counts) return base;
      const { warm, neutral, curt, frustrated, aside, unsure } = counts;
      const rated = warm + neutral + curt + frustrated;
      const addressed = rated + unsure;
      const enough = rated >= MIN_RATED && rated * 100 >= messages * MIN_RATED_PERCENT_OF_ALL &&
        rated * 100 >= addressed * MIN_RATED_PERCENT_OF_ADDRESSED;
      const score = enough ? toneScore(counts, rated) : null;
      const tier = enough ? ladder.findIndex(({ max }) => score <= max) : null;
      return {
        ...base,
        score, tier, verdict: enough ? ladder[tier].name : null,
        messageTones: {
          kind: warm, neutral, curt, frustrated, pasted: aside, unsure, rated,
          ratedPercent: addressed ? Math.round(1000 * rated / addressed) / 10 : null, shortened,
        },
        coverage: `The tone model rated ${number(rated)} of ${number(addressed)} messages you wrote to your agents. ` +
          `It set aside ${number(aside)} that were only pasted text.` +
          (enough ? '' : ` A score needs at least ${MIN_RATED} rated messages, ` +
            `${MIN_RATED_PERCENT_OF_ADDRESSED}% of what you wrote and ${MIN_RATED_PERCENT_OF_ALL}% of all messages.`),
      };
    },
  };
}
