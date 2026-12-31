import { labels } from '../tone/head.mjs';
import { ownWords, pieces } from '../tone/text.mjs';
import { ladder } from './ladder.mjs';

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

// The browser cannot import the model file, so a test keeps this in step.
export const MODEL_SIZE = '135 MB';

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

const ratedLabels = new Set(['warm', 'neutral', 'curt', 'frustrated']);

function tally(groups, key, label) {
  if (!key) return;
  const group = groups.get(key) ?? { rated: 0, kind: 0, frustrated: 0 };
  group.rated++;
  group.kind += Number(label === 'warm');
  group.frustrated += Number(label === 'frustrated');
  groups.set(key, group);
}

const listed = (groups, name) => [...groups].sort(([a], [b]) => a < b ? -1 : 1).map(([key, group]) => ({ [name]: key, ...group }));

export function createTone({ keepText = false } = {}) {
  // Text stays in memory, only for a run that has the local model.
  const waiting = [];
  let counts = null;
  let failure = null;
  const byMonth = new Map();
  const byTool = new Map();
  let shortened = 0;

  return {
    add(text, { month, tool } = {}) {
      if (keepText) waiting.push({ text, month, tool });
    },
    async rate(classifier, onProgress) {
      const totals = Object.fromEntries([...labels, 'unsure'].map((label) => [label, 0]));
      const parts = waiting.splice(0).map(({ text, month, tool }) => ({ ...pieces(ownWords(text)), month, tool }));
      const unique = [...new Set(parts.flatMap(({ list }) => list))];
      const rows = await classifier.classify(unique, onProgress);
      const known = new Map(unique.map((piece, index) => [piece, rows[index]]));
      for (const { list, skipped, month, tool } of parts) {
        const label = combine(list.map((piece) => known.get(piece)));
        totals[label]++;
        if (ratedLabels.has(label)) {
          tally(byMonth, month, label);
          tally(byTool, tool, label);
        }
        shortened += Number(skipped > 0);
      }
      counts = totals;
    },
    fail(reason) {
      failure = reason;
      counts = null;
    },
    finish(messages) {
      const base = {
        score: null, verdict: null, tier: null,
        ladder: ladder.map((tier) => ({ ...tier })),
        messageTones: null,
        coverage: messages
          ? failure === 'model'
            ? 'The tone model could not finish, so there is no score.'
            : failure === 'download'
              ? 'The tone model could not be downloaded, so there is no score. Run the command again to retry.'
              : `Want a score? Run the local command with --tone, a one-time ${MODEL_SIZE} download.`
          : 'No score this year. There were no messages to read.',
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
          months: listed(byMonth, 'month'), tools: listed(byTool, 'name'),
        },
        coverage: enough
          ? `The tone model rated ${number(rated)} of the ${number(addressed)} messages you wrote to your agents.` +
            (aside ? ` It set aside ${number(aside)} with only pasted text.` : '')
          : `No score this year. The tone model was sure about ${number(rated)} of your ${number(messages)} messages, and that is too few.`,
      };
    },
  };
}
