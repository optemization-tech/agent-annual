import { cueNames, findEvidence, wordCount } from './evidence.mjs';

const MIN_MESSAGES = 12;
const MIN_TONE_MESSAGES = 5;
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
  const { messages, average, short, evidence, hours, dated } = stats;
  const { please, thanks, gated, free, precise, advise, execute } = evidence;
  const overnight = hours.slice(0, 6).reduce((sum, hour) => sum + hour, 0);
  const candidates = [
    [please + thanks >= 5, 'The Good Neighbor', 'Please and thanks turned up often in your requests.'],
    [gated >= 4 && gated > free, 'The Checkpoint Keeper', 'You often asked for a pause before the next step.'],
    [free >= 4 && free > gated, 'The Delegator', 'You often gave the agent room to choose the next step.'],
    [precise >= 4, 'The Spec Writer', 'You often gave the agent a specific limit to work within.'],
    [advise >= 5 && advise > execute * 2, 'The Explorer', 'Requests for explanations and suggestions were a recurring move.'],
    [dated >= MIN_MESSAGES && overnight >= dated * 0.6, 'The Night Owl', 'Most of your dated messages arrived before 6 a.m. UTC.'],
    [average >= 60, 'The Context Builder', 'Your messages averaged at least 60 words.'],
    [short >= messages * 0.6, 'The Minimalist', 'Most of your messages ran to just a few words.'],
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
  let warm = 0;
  let sharp = 0;

  function onMessage({ text, at, author }) {
    if (author !== 'human' || typeof text !== 'string' || !text.trim()) return;
    messages++;
    const count = wordCount(text);
    short += Number(count <= 3);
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
    const score = messages >= MIN_MESSAGES && toneMessages >= MIN_TONE_MESSAGES
      ? Math.round(50 + 50 * (warm - sharp) / toneMessages)
      : null;
    const verdict = score === null ? null : verdicts[Math.min(4, Math.floor(score / 20))];

    const habits = { messages, avgWords, busiestMonth, hours: [...hours], observations: [] };
    if (messages) habits.observations.push(`Average length across ${messages} human messages was ${avgWords} words.`);
    if (dated) habits.observations.push(`The hourly chart uses ${dated} dated human messages and UTC.`);

    const { thanks, please, corrections } = evidence;
    const observations = [
      score === null
        ? 'There were too few clear tone cues for a verdict.'
        : `The local verdict uses ${toneMessages} messages with clear tone cues out of ${messages} human messages.`,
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
      persona: pickPersona({ messages, average: avgWords, short, evidence, hours, dated }),
    };
  }

  return { onMessage, finish };
}
