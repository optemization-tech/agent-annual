// Report how often the tone model agrees with fictional labels. With --history,
// rate this computer's own history and print counts only, never message text.
import { parseArgs } from 'node:util';
import os from 'node:os';
import { join } from 'node:path';
import { collect } from '../src/import/index.mjs';
import { walk } from '../src/import/node.mjs';
import { createScorer } from '../src/score/index.mjs';
import { combine } from '../src/score/tone.mjs';
import { labels } from '../src/tone/head.mjs';
import { loadClassifier } from '../src/tone/model.mjs';
import { ownWords, pieces } from '../src/tone/text.mjs';

const { values } = parseArgs({ options: {
  history: { type: 'boolean' }, year: { type: 'string' }, threads: { type: 'string' },
  set: { type: 'string', multiple: true }, misses: { type: 'boolean' },
} });
const seconds = (start) => ((performance.now() - start) / 1000).toFixed(1);

try {
  const loading = performance.now();
  const classifier = await loadClassifier(values.threads ? { threads: Number(values.threads) } : {});
  console.log(`Model loaded in ${seconds(loading)} s.`);
  if (values.history) {
    const year = Number(values.year ?? new Date().getFullYear());
    const scorer = createScorer({ keepText: true });
    const reading = performance.now();
    const roots = ['.claude', '.codex', '.cursor'].map((name) => join(os.homedir(), name));
    const facts = await collect(walk(roots), { year, onMessage: scorer.onMessage });
    console.log(`History read in ${seconds(reading)} s.`);
    const rating = performance.now();
    await scorer.rate(classifier);
    const { habits, judgment } = scorer.finish(facts);
    console.log(`Rated in ${seconds(rating)} s.`);
    const { score, verdict, messageTones, thanks, please, corrections } = judgment;
    console.log(JSON.stringify({ messages: habits.messages, messageTones, score, verdict, thanks, please, corrections }, null, 2));
  } else {
    const sets = await import('../test/fixtures/tone.mjs');
    for (const name of values.set ?? ['existing', 'heldOut']) {
      const rows = sets[name];
      const parts = rows.map(({ text }) => pieces(ownWords(text)).list);
      const flat = parts.flat();
      const rated = await classifier.classify(flat);
      let next = 0;
      const seen = parts.map((list) => combine(list.map(() => rated[next++])));
      const table = Object.fromEntries(labels.map((label) => [label, {}]));
      rows.forEach(({ label }, i) => { table[label][seen[i]] = (table[label][seen[i]] ?? 0) + 1; });
      const agree = rows.filter(({ label }, i) => label === seen[i]).length;
      const unsure = seen.filter((label) => label === 'unsure').length;
      console.log(`${name}: ${agree} of ${rows.length} agree, ${unsure} unsure.`, JSON.stringify(table));
      if (values.misses) rows.forEach(({ text, label }, i) => {
        if (label !== seen[i]) console.log(`  ${label} -> ${seen[i]}: ${JSON.stringify(text.slice(0, 90))}`);
      });
    }
  }
  process.exit(0);
} catch (error) {
  // Error details could quote a record, so print only the kind.
  console.error(values.history ? `Stopped: ${error.name}` : error);
  process.exit(1);
}
