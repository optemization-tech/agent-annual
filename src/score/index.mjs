import { createClock } from '../import/clock.mjs';
import { lostHistory } from '../import/index.mjs';
import { personaFor } from './persona.mjs';
import { createTone } from './tone.mjs';
import { wordCount } from './words.mjs';

// A longer silence between your messages ends one stretch of work.
const SESSION_GAP = 60 * 60_000;
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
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

// Pass keepText only when the local tone model will rate the messages.
export function createScorer({ timeZone, keepText = false } = {}) {
  const tone = createTone({ keepText });
  const clock = createClock(timeZone);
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

  function onMessage({ text, at, author, session, source }) {
    if (author !== 'human' || typeof text !== 'string' || !text.trim()) return;
    messages++;
    const count = wordCount(text);
    short += Number(count <= 3);
    long += Number(count >= 60);
    words += count;
    longest = Math.max(longest, count);
    let month;
    if (typeof at === 'string' || typeof at === 'number') {
      const date = new Date(at);
      if (Number.isFinite(date.getTime())) {
        const local = clock(date);
        month = local.month;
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

    tone.add(text, { month, tool: source });
  }

  function finish(facts) {
    const avgWords = messages ? Math.round(words * 10 / messages) / 10 : null;
    const busiestMonth = MONTHS[solePeak(months)] ?? null;
    const busiestHour = solePeak(hours);
    const busiestWeekday = WEEKDAYS[solePeak(weekdays)] ?? null;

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

    // The collector has already limited names to short safe labels. Copy fields
    // one by one so nothing else can pass. Warning details may hold local paths.
    const { schemaVersion, year, sources, setup, skills, connectors, subagents, hooks, rules, memory } = facts;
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
      warnings: lostHistory(facts).map(() => 'Some source data could not be read or verified.'),
      habits,
      judgment: tone.finish(messages),
      persona: personaFor({ habits, skills, subagents, connectors, days: dates.size, short, long }),
    };
  }

  return { onMessage, rate: tone.rate, failTone: tone.fail, finish };
}
