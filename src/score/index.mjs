import { createClock } from '../import/clock.mjs';
import { cueNames, findEvidence, wordCount } from './evidence.mjs';

const MIN_MESSAGES = 12;
// Product display gates, not statistical confidence estimates.
const MIN_TONE_MESSAGES = 20;
const MIN_PERSONA_MESSAGES = 5;
const MIN_CUE_PERCENT = 10;
// A longer silence between your messages ends one stretch of work.
const SESSION_GAP = 60 * 60_000;
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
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

const round = value => Math.round(value * 10) / 10;

function solePeak(values) {
  const top = Math.max(...values);
  return top > 0 && values.indexOf(top) === values.lastIndexOf(top) ? values.indexOf(top) : -1;
}

function longestStreak(dates) {
  let best = null;
  let run;
  for (const date of [...dates].sort()) {
    const day = Date.parse(date) / 86_400_000;
    run = run && day === run.day + 1 ? { ...run, day, days: run.days + 1, last: date }
      : { day, days: 1, first: date, last: date };
    if (!best || run.days > best.days) best = run;
  }
  return best && { days: best.days, first: best.first, last: best.last };
}

function longestSession(sessions, clock) {
  let best = null;
  for (const times of sessions.values()) {
    times.sort((a, b) => a - b);
    let start = 0;
    for (let index = 1; index <= times.length; index++) {
      if (index < times.length && times[index] - times[index - 1] <= SESSION_GAP) continue;
      const span = times[index - 1] - times[start];
      if (span > 0 && (!best || span > best.span)) best = { span, start: times[start], messages: index - start };
      start = index;
    }
  }
  return best && { minutes: Math.round(best.span / 60_000), messages: best.messages, date: clock(best.start).date };
}

function hourLabel(hour) {
  return `${hour % 12 || 12} ${hour < 12 ? 'AM' : 'PM'}`;
}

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
    [pattern(overnight), 'The Night Owl', 'Most of your messages had timestamps before 6 a.m. local time.'],
    [pattern(long), 'The Context Builder', 'Most of your messages contained at least 60 words.'],
    [pattern(short), 'The Minimalist', 'Most of your messages ran to just a few words.'],
  ];
  if (messages >= MIN_MESSAGES) {
    const match = candidates.find(([eligible]) => eligible);
    if (match) return { name: match[1], description: match[2] };
  }
  return { name: 'Still Unwritten', description: 'The available messages leave your crew card open.' };
}

export function createScorer({ timeZone } = {}) {
  const clock = createClock(timeZone);
  const evidence = Object.fromEntries(cueNames.map((cue) => [cue, 0]));
  const months = Array(12).fill(0);
  const hours = Array(24).fill(0);
  const weekdays = Array(7).fill(0);
  const lengths = new Map();
  const dates = new Set();
  const sessions = new Map();
  let longest = 0;
  let messages = 0;
  let words = 0;
  let short = 0;
  let long = 0;
  let courtesy = 0;
  let warm = 0;
  let sharp = 0;

  function onMessage({ text, at, author, session }) {
    if (author !== 'human' || typeof text !== 'string' || !text.trim()) return;
    messages++;
    const count = wordCount(text);
    short += Number(count <= 3);
    long += Number(count >= 60);
    words += count;
    longest = Math.max(longest, count);
    if (typeof at === 'string' || typeof at === 'number') {
      const date = new Date(at);
      if (Number.isFinite(date.getTime())) {
        const local = clock(date);
        months[Number(local.month.slice(5)) - 1]++;
        hours[local.hour]++;
        weekdays[local.weekday]++;
        dates.add(local.date);
        const length = lengths.get(local.month) ?? { messages: 0, words: 0 };
        length.messages++;
        length.words += count;
        lengths.set(local.month, length);
        if (session) {
          if (!sessions.has(session)) sessions.set(session, []);
          sessions.get(session).push(date.getTime());
        }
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
    const busiestMonth = MONTHS[solePeak(months)] ?? null;
    const busiestHour = solePeak(hours);
    const busiestWeekday = WEEKDAYS[solePeak(weekdays)] ?? null;

    const toneMessages = warm + sharp;
    // Start at 50. Up to 50 points in either direction come from the balance
    // of explicit tone cues. Each message can contribute at most one vote.
    const score = messages >= MIN_MESSAGES && meetsCoverage(toneMessages, messages, MIN_TONE_MESSAGES, MIN_CUE_PERCENT)
      ? Math.round(50 + 50 * (warm - sharp) / toneMessages)
      : null;
    const verdict = score === null ? null : verdicts[Math.min(4, Math.floor(score / 20))];

    const streak = longestStreak(dates);
    const session = longestSession(sessions, clock);
    const habits = {
      messages, avgWords, busiestMonth, hours: [...hours], weekdays: [...weekdays],
      busiestHour: busiestHour < 0 ? null : busiestHour, busiestWeekday,
      longestStreak: streak, longestSession: session, longestMessageWords: messages ? longest : null,
      messageLength: [...lengths].sort(([a], [b]) => a < b ? -1 : 1)
        .map(([month, length]) => ({ month, messages: length.messages, avgWords: round(length.words / length.messages) })),
      observations: [],
    };
    if (busiestHour >= 0) habits.observations.push(`Your busiest hour was ${hourLabel(busiestHour)}, local time.`);
    if (busiestWeekday) habits.observations.push(`${busiestWeekday} was your busiest day of the week.`);
    if (streak?.days > 1) habits.observations.push(`Your longest streak was ${streak.days} days in a row.`);

    const { thanks, please, corrections } = evidence;
    const coverage = [
      `${toneMessages} rated and ${messages - toneMessages} unrated messages out of ${messages} labeled human.`,
      score === null
        ? 'A cue score requires at least 20 rated messages and 10% coverage.'
        : 'The cue score reflects only messages with a clear tone cue.',
    ].join(' ');
    const observations = [];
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

    // The collector has already limited names to short safe labels. Copy fields
    // one by one so nothing else can pass. Warning details may hold local paths.
    const { schemaVersion, year, sources, setup, skills, connectors, subagents, hooks, rules, memory, warnings } = facts;
    const month = value => value && { month: value.month, count: value.count };
    return {
      schemaVersion,
      year,
      namesHidden: false,
      sources: sources.map(({ name, first, last, sessions, messages, days }) =>
        ({ name, first, last, sessions, messages, days })),
      setup: Object.fromEntries(
        ['skills', 'agents', 'connectors', 'hooks', 'rules', 'memory'].map((key) => [key, setup[key]]),
      ),
      skills: {
        top: skills.top.map(({ name, count, inferred, first, last }) => ({ name, count, inferred, first, last })),
        used: skills.used, installed: skills.installed, neverUsed: skills.neverUsed,
      },
      connectors: {
        top: connectors.top.map(({ name, calls, configured }) => ({ name, calls, configured })),
        used: connectors.used, configured: connectors.configured,
        neverCalled: connectors.neverCalled, unnamedCalls: connectors.unnamedCalls,
        unnamedServers: connectors.unnamedServers,
      },
      subagents: {
        top: subagents.top.map(({ name, runs }) => ({ name, runs })),
        used: subagents.used, mostInOneSession: subagents.mostInOneSession,
      },
      hooks: {
        count: hooks.count, events: [...hooks.events],
        topEvent: hooks.topEvent && { name: hooks.topEvent.name, count: hooks.topEvent.count },
        drop: hooks.drop, ...(hooks.drop ? { reason: hooks.reason } : {}),
      },
      ...Object.fromEntries(Object.entries({ rules, memory }).map(([key, metric]) => [key, {
        count: metric.count, busiestMonth: month(metric.busiestMonth),
        drop: metric.drop, ...(metric.drop ? { reason: metric.reason } : {}),
      }])),
      warnings: warnings.map(() => 'Some source data could not be read or verified.'),
      habits,
      judgment: { score, verdict, thanks, please, corrections, observations, coverage },
      persona: pickPersona({ messages, courtesy, short, long, evidence, hours }),
    };
  }

  return { onMessage, finish };
}
