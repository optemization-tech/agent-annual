import { cueNames, findEvidence, wordCount } from './evidence.mjs';

const MIN_MESSAGES = 12;
// Product display gates, not statistical confidence estimates.
const MIN_TONE_MESSAGES = 20;
const MIN_PERSONA_MESSAGES = 5;
const MIN_CUE_PERCENT = 10;
const meetsCoverage = (count, total, minimum, percent) =>
  count >= minimum && count * 100 >= total * percent;
const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const verdicts = [
  'The truce is still a work in progress.',
  'The robots penciled in a follow-up.',
  'The robots kept a seat open for you.',
  'The robots put in a good word.',
  'The robots saved you a seat up front.',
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

export function createScorer() {
  const evidence = Object.fromEntries(cueNames.map((cue) => [cue, 0]));
  const months = Array(12).fill(0);
  const hours = Array(24).fill(0);
  let messages = 0;
  let dated = 0;
  let words = 0;
  let short = 0;
  let long = 0;
  let courtesy = 0;
  let warm = 0;
  let sharp = 0;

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
    const supportive = cues.some((cue) => ['thanks', 'please', 'patient'].includes(cue));
    const impatient = cues.includes('impatient');
    if (supportive && !impatient) warm++;
    if (impatient && !supportive) sharp++;
  }

  function finish(facts) {
    const avgWords = messages ? Math.round(words * 10 / messages) / 10 : null;
    const peak = Math.max(...months);
    const busiestMonth = peak && months.filter((month) => month === peak).length === 1
      ? MONTHS[months.indexOf(peak)]
      : null;

    const toneMessages = warm + sharp;
    // Start at 50. Up to 50 points in either direction come from the balance
    // of explicit tone cues. Each message can contribute at most one vote.
    const score = messages >= MIN_MESSAGES && meetsCoverage(toneMessages, messages, MIN_TONE_MESSAGES, MIN_CUE_PERCENT)
      ? Math.round(50 + 50 * (warm - sharp) / toneMessages)
      : null;
    const verdict = score === null ? null : verdicts[Math.min(4, Math.floor(score / 20))];

    const habits = { messages, avgWords, busiestMonth, hours: [...hours], observations: [] };
    if (messages) habits.observations.push(`Average length across ${messages} messages labeled human was ${avgWords} words.`);
    if (dated) habits.observations.push(`The hourly chart uses ${dated} dated messages labeled human and UTC.`);

    const { thanks, please, corrections } = evidence;
    const observations = [
      `${toneMessages} rated and ${messages - toneMessages} unrated messages out of ${messages} labeled human.`,
      score === null
        ? 'A cue score requires at least 20 rated messages and 10% coverage.'
        : 'The cue score reflects only messages with a clear tone cue.',
    ];
    const observationsByCue = [
      [corrections, 'Correction cues'],
      [evidence.execute, 'Direct requests to act'],
      [evidence.advise, 'Direct requests for advice'],
      [evidence.precise, 'Requests with explicit numeric limits'],
      [evidence.patient, 'Explicit patience cues'],
      [evidence.impatient, 'Explicit impatience cues'],
      [evidence.gated, 'Explicit approval cues'],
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
      judgment: { score, verdict, thanks, please, corrections, observations },
      persona: pickPersona({ messages, courtesy, short, long, evidence, hours }),
    };
  }

  return { onMessage, finish };
}
