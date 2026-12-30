import { cueNames, findEvidence, wordCount } from './evidence.mjs';
import { createTone } from './tone.mjs';

const MIN_MESSAGES = 12;
// Product display gates, not statistical confidence estimates.
const MIN_PERSONA_MESSAGES = 5;
const MIN_CUE_PERCENT = 10;
const meetsCoverage = (count, total, minimum, percent) =>
  count >= minimum && count * 100 >= total * percent;
const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
function pickPersona(stats) {
  const { messages, courtesy, short, long, evidence, hours } = stats;
  const { gated, free, precise, advise, execute } = evidence;
  const overnight = hours.slice(0, 6).reduce((sum, hour) => sum + hour, 0);
  const cue = (count) => meetsCoverage(count, messages, MIN_PERSONA_MESSAGES, MIN_CUE_PERCENT);
  const pattern = (count) => meetsCoverage(count, messages, MIN_PERSONA_MESSAGES, 60);
  const candidates = [
    [cue(courtesy), 'The Good Neighbor', 'Please and thanks turned up often in your requests.'],
    [cue(gated) && gated > free, 'The Checkpoint Keeper', 'You often asked for a pause before the next step.'],
    [cue(free) && free > gated, 'The Delegator', 'You often gave the agent room to choose the next step.'],
    [cue(precise), 'The Spec Writer', 'You often gave the agent a specific limit to work within.'],
    [cue(advise) && advise > execute * 2, 'The Explorer', 'Requests for explanations and suggestions were a recurring move.'],
    [pattern(overnight), 'The Night Owl', 'Most of your messages had timestamps before 6 a.m. UTC.'],
    [pattern(long), 'The Context Builder', 'Most of your messages contained at least 60 words.'],
    [pattern(short), 'The Minimalist', 'Most of your messages ran to just a few words.'],
  ];
  if (messages >= MIN_MESSAGES) {
    const match = candidates.find(([eligible]) => eligible);
    if (match) return { name: match[1], description: match[2] };
  }
  return { name: 'Still Unwritten', description: 'The available messages leave your crew card open.' };
}

// Pass keepText only when the local tone model will rate the messages.
export function createScorer({ keepText = false } = {}) {
  const tone = createTone({ keepText });
  const evidence = Object.fromEntries(cueNames.map((cue) => [cue, 0]));
  const months = Array(12).fill(0);
  const hours = Array(24).fill(0);
  let messages = 0;
  let dated = 0;
  let words = 0;
  let short = 0;
  let long = 0;
  let courtesy = 0;

  function onMessage({ text, at, author }) {
    if (author !== 'human' || typeof text !== 'string' || !text.trim()) return;
    messages++;
    const count = wordCount(text);
    short += Number(count <= 3);
    long += Number(count >= 60);
    words += count;
    if (typeof at === 'string' || typeof at === 'number') {
      const date = new Date(at);
      if (Number.isFinite(date.getTime())) {
        dated++;
        months[date.getUTCMonth()]++;
        hours[date.getUTCHours()]++;
      }
    }

    const cues = findEvidence(text);
    for (const cue of cues) evidence[cue]++;
    if (cues.includes('please') || cues.includes('thanks')) courtesy++;
    tone.add(text);
  }

  function finish(facts) {
    const avgWords = messages ? Math.round(words * 10 / messages) / 10 : null;
    const peak = Math.max(...months);
    const busiestMonth = peak && months.filter((month) => month === peak).length === 1
      ? MONTHS[months.indexOf(peak)]
      : null;

    const habits = { messages, avgWords, busiestMonth, hours: [...hours], observations: [] };
    if (messages) habits.observations.push(`Average length across ${messages} messages labeled human was ${avgWords} words.`);
    if (dated) habits.observations.push(`The hourly chart uses ${dated} dated messages labeled human and UTC.`);

    const { thanks, please, corrections } = evidence;
    const observations = [];
    const observationsByCue = [
      [corrections, 'Corrections'],
      [evidence.execute, 'Direct requests to act'],
      [evidence.advise, 'Direct requests for advice'],
      [evidence.precise, 'Requests with explicit numeric limits'],
      [evidence.patient, 'Patient words'],
      [evidence.impatient, 'Impatient words'],
      [evidence.gated, 'Requests to wait for approval'],
      [evidence.free, 'Explicit permission to proceed'],
    ];
    for (const [count, label] of observationsByCue) {
      if (count) observations.push(`${label} appeared in ${count} messages.`);
    }

    // Collector fields are a trusted interface: source names and skill names
    // have already been allowlisted. Warning details may contain local paths.
    const { year, sources, setup, topSkills, agentMessages, warnings } = facts;
    return {
      year,
      sources: sources.map(({ name, first, last, sessions, messages, days }) =>
        ({ name, first, last, sessions, messages, days })),
      setup: Object.fromEntries(
        ['skills', 'agents', 'connectors', 'hooks', 'rules', 'memory'].map((key) => [key, setup[key]]),
      ),
      topSkills: topSkills.map(({ name, count }) => ({ name, count })),
      agentMessages,
      warnings: warnings.map(() => 'Some source data could not be read or verified.'),
      habits,
      judgment: { ...tone.finish(messages), thanks, please, corrections, observations },
      persona: pickPersona({ messages, courtesy, short, long, evidence, hours }),
    };
  }

  return { onMessage, rate: tone.rate, finish };
}
