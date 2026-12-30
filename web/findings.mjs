// Turns the report into short statements. No DOM here, so tests can read them.
// Pass a report that went through displayReport.
import { ladder, tierFor } from '../src/score/ladder.mjs';

const DAY = 86_400_000;
const formatter = new Intl.NumberFormat('en', { maximumFractionDigits: 1 });
const monthNames = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const dayFormat = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const hookMoments = {
  sessionstart: 'when a session starts',
  sessionend: 'when a session ends',
  userpromptsubmit: 'when you send a message',
  beforesubmitprompt: 'when you send a message',
  pretooluse: 'before a tool runs',
  posttooluse: 'after a tool runs',
  beforeshellexecution: 'before a command runs',
  aftershellexecution: 'after a command runs',
  beforemcpexecution: 'before a connector call',
  aftermcpexecution: 'after a connector call',
  beforereadfile: 'before a file is read',
  afterfileedit: 'after a file changes',
  permissionrequest: 'when an agent asks for permission',
  notification: 'when an agent notifies you',
  subagentstart: 'when a subagent starts',
  subagentstop: 'when a subagent finishes',
  precompact: 'before a long session is shortened',
  stop: 'when an agent finishes',
};

export const number = value => Number.isFinite(value) ? formatter.format(value) : '—';
export const count = (value, one, many = `${one}s`) => `${number(value)} ${value === 1 ? one : many}`;
export const monthName = month => monthNames[Number(month?.slice(5, 7)) - 1] ?? null;
export const months = monthNames;
export const day = date => dayFormat.format(new Date(`${date.slice(0, 10)}T00:00:00Z`));
export const hourName = hour => `${hour % 12 || 12} ${hour < 12 ? 'AM' : 'PM'}`;

export function duration(minutes) {
  const hours = Math.floor(minutes / 60);
  const rest = Math.round(minutes % 60);
  return [hours && `${hours} h`, (rest || !hours) && `${rest} min`].filter(Boolean).join(' ');
}

// Shows ce-plan for pack:ce-plan. Long names get cut here, because exported
// images ignore CSS ellipsis.
export function shorten(name, limit = 26) {
  const own = name.split(':').at(-1) || name;
  return own.length > limit ? `${own.slice(0, limit - 1)}…` : own;
}

export function percent(part, whole) {
  const share = Math.round(100 * part / whole);
  return part === whole ? 'all' : share > 99 ? 'over 99%' : share < 1 ? 'under 1%' : `${share}%`;
}

// The list is sorted, but equal counts have no real leader.
export const leads = (list, key) => list.length === 1 || list[0]?.[key] > list[1]?.[key];

export function skillFindings({ top = [], neverUsed, installed } = {}) {
  return {
    top,
    headline: !top.length ? 'No skill use found in this history.'
      : leads(top, 'count') ? `${shorten(top[0].name)} was your go-to.` : 'Your top skills tied for first.',
    // Typed commands count as used, but they are not in the ranking.
    note: !installed || !Number.isFinite(neverUsed) || (!top.length && !neverUsed) ? null
      : neverUsed ? [number(neverUsed), 'installed, never used'] : ['All', 'installed skills got used'],
  };
}

export function connectorFindings({ top = [], unnamedCalls = 0, unnamedServers = 0, configured, neverCalled } = {}) {
  const total = top.reduce((sum, { calls }) => sum + calls, 0) + unnamedCalls;
  return {
    top,
    headline: top.length > 1 || (top.length && unnamedCalls)
      ? `${shorten(top[0].name)} took ${percent(top[0].calls, total)} of your connector calls.`
      : top.length ? `${shorten(top[0].name)} was your only connector.`
        : unnamedCalls ? 'Your connector calls had no names.' : 'No connector calls found in this history.',
    share: top.length > 1 || unnamedCalls ? percent(top[0]?.calls ?? 0, total) : null,
    note: configured && neverCalled ? [number(neverCalled), 'in your settings, never called'] : null,
    // An unnamed server could have more calls than the first name on the list.
    caveat: unnamedCalls
      ? `${count(unnamedCalls, top.length ? 'more call' : 'call')} went to ${unnamedServers === 1 ? 'a server' : 'servers'} with no name.` : null,
  };
}

export function subagentFindings({ top = [], mostInOneSession } = {}) {
  const [first, ...others] = top;
  const rest = others.reduce((sum, { runs }) => sum + runs, 0);
  return {
    top,
    record: mostInOneSession || null,
    usual: first && leads(top, 'runs') ? `${shorten(first.name)} was your usual pick.` : null,
    lead: !first ? null
      : !others.length ? `${shorten(first.name)} did it all: ${count(first.runs, 'run')}.`
        : first.runs > rest ? `${shorten(first.name)} ran more than all the others combined.`
          : first.runs > others[0].runs ? `${shorten(first.name)} did the most legwork.`
            : 'Your top subagents tied for the lead.',
  };
}

export function setupFindings({ hooks, rules, memory } = {}) {
  const list = [];
  if (hooks && !hooks.drop) {
    const top = hooks.topEvent?.name ?? (hooks.events.length === 1 ? hooks.events[0] : null);
    const moment = hookMoments[top?.toLowerCase()];
    list.push({
      label: 'Hooks', value: count(hooks.events.length, 'moment'),
      text: !top ? 'Points in a session where your hooks step in.'
        : hooks.events.length === 1 ? `Your hooks run ${moment ?? `at ${top}`}.`
          : `The busiest one is ${moment ?? `at ${top}`}.`,
    });
  }
  if (rules && !rules.drop && rules.busiestMonth) {
    list.push({
      label: 'Rules', value: monthName(rules.busiestMonth.month),
      text: `Your busiest month for rules: ${count(rules.busiestMonth.count, 'edit')}.`,
    });
  }
  if (memory && !memory.drop && memory.busiestMonth) {
    list.push({
      label: 'Memory', value: monthName(memory.busiestMonth.month),
      text: `Your agents took the most notes: ${number(memory.busiestMonth.count)} new.`,
    });
  }
  return list;
}

export function toolYear(sources = [], year) {
  const start = Date.UTC(year, 0, 1);
  const length = Date.UTC(year + 1, 0, 1) - start;
  const at = date => Date.parse(`${date.slice(0, 10)}T00:00:00Z`);
  const rows = sources.filter(({ first, last }) => first && last).map(source => {
    const from = at(source.first);
    const until = at(source.last) + DAY;
    const span = Math.round((until - from) / DAY);
    const weekly = Math.round(7 * source.days / span);
    return {
      ...source,
      left: Math.max(0, 100 * (from - start) / length),
      width: Math.min(100, 100 * (until - from) / length),
      pace: source.days === span ? (span === 1 ? null : 'every day')
        : span < 14 ? null
          : weekly >= 1 ? `about ${count(weekly, 'day')} a week` : 'less than once a week',
      dates: span === 1 ? day(source.first) : `${day(source.first)} – ${day(source.last)}`,
    };
  });
  const ranked = [...rows].sort((a, b) => b.days - a.days);
  return {
    rows,
    headline: !rows.length ? 'No dated history in this report.'
      : rows.length === 1 ? `${rows[0].name} was with you on ${count(rows[0].days, 'day')}.`
        : ranked[0].days === ranked[1].days ? 'You split your days between tools.'
          : `${ranked[0].name} was your regular.`,
  };
}

// A month with a handful of messages gives a jumpy average.
const steady = ({ messages, avgWords }) => messages >= 20 && Number.isFinite(avgWords);

export function lengthTrend(messageLength = []) {
  const list = messageLength.filter(steady);
  if (list.length < 2) return null;
  const first = list[0];
  const last = list.at(-1);
  const change = last.avgWords / first.avgWords;
  const [from, to] = [first, last].map(({ avgWords }) => Math.round(avgWords));
  const headline = change >= 2 ? 'Your messages more than doubled in length.'
    : change >= 1.2 ? 'Your messages got longer.'
      : change <= 0.5 ? 'Your messages shrank by half or more.'
        : change <= 0.8 ? 'Your messages got shorter.'
          : 'Your messages kept a steady length.';
  return {
    from, to, change, headline,
    detail: `${count(from, 'word')} on average in ${monthName(first.month)}, ${number(to)} in ${monthName(last.month)}.`,
    range: `${monthName(first.month)} to ${monthName(last.month)}`,
  };
}

export function byMonth(messageLength = [], key) {
  const values = Array(12).fill(0);
  for (const entry of messageLength) if (key !== 'avgWords' || steady(entry)) values[Number(entry.month.slice(5, 7)) - 1] = entry[key] ?? 0;
  return values;
}

export function verdictFindings(judgment = {}) {
  const tier = tierFor(judgment.score);
  return {
    tier,
    rungs: [...ladder].reverse(),
    reason: tier ? null : judgment.coverage ?? 'No score this year.',
  };
}

export function manners({ thanks = 0, please = 0 } = {}) {
  return !thanks && !please ? 'No clear please or thank you turned up.'
    : thanks > please ? 'You said thank you more than please.'
      : please > thanks ? 'You said please more than thank you.' : 'Please and thank you came out even.';
}

// Label counts exist only when the tone model read the messages.
export function toneFindings(tones) {
  if (!tones?.rated) return null;
  const { kind, neutral, curt, frustrated, rated } = tones;
  const share = percent(kind, rated);
  return {
    headline: kind ? `${share[0].toUpperCase()}${share.slice(1)} of your rated messages were kind.` : 'None of your rated messages came across as kind.',
    labels: [
      { name: 'Kind', count: kind }, { name: 'Neutral', count: neutral },
      { name: 'Curt', count: curt }, { name: 'Frustrated', count: frustrated },
    ].sort((a, b) => b.count - a.count),
  };
}

export function crewNotes(top = []) {
  if (top.length < 2) return [];
  const oldest = top.reduce((best, skill) => skill.first < best.first ? skill : best);
  const newest = top.reduce((best, skill) => skill.first > best.first ? skill : best);
  if (oldest.first === newest.first) return [];
  return [
    { label: 'Longest on the crew', name: oldest.name, text: `First used in ${monthName(oldest.first)}, ${count(oldest.count, 'time')} so far.` },
    { label: 'Newest recruit', name: newest.name, text: `Joined in ${monthName(newest.first)}, ${count(newest.count, 'use')} already.` },
  ];
}

export function season({ first, last }) {
  return first === last ? monthName(first) : `${monthName(first).slice(0, 3)} – ${monthName(last).slice(0, 3)}`;
}

// The strongest findings of the year, best first. `chapter` picks the color and art.
export function highlights(report, limit = 6) {
  const { habits = {}, judgment = {} } = report;
  const skill = report.skills?.top?.[0];
  const connector = connectorFindings(report.connectors);
  const session = habits.longestSession;
  const streak = habits.longestStreak;
  const record = report.subagents?.mostInOneSession;
  const length = lengthTrend(habits.messageLength);
  const unused = report.skills?.neverUsed;
  const { tier } = verdictFindings(judgment);
  return [
    tier && { chapter: 2, value: tier.name, text: `${judgment.score} out of 100 on Judgment Day. ${tier.line}` },
    skill?.count >= 3 && { chapter: 3, value: shorten(skill.name), text: leads(report.skills.top, 'count') ? `Your go-to skill, used ${number(skill.count)} times.` : `Tied for your top skill, at ${number(skill.count)} uses.` },
    streak?.days >= 3 && { chapter: 1, value: `${number(streak.days)} days`, text: `Your longest streak, ${day(streak.first)} to ${day(streak.last)}.` },
    record >= 3 && { chapter: 3, value: `${number(record)} subagents`, text: 'Your record in one session.' },
    length && (length.change >= 1.2 || length.change <= 0.8) &&
      { chapter: 1, value: `${number(length.from)} → ${number(length.to)}`, text: `Words in your average message, ${length.range}.` },
    connector.share && !connector.caveat && leads(connector.top, 'calls') && connector.top[0].calls >= 20 &&
      { chapter: 0, value: shorten(connector.top[0].name), text: `Your top connector, with ${connector.share} of the calls.` },
    session?.minutes >= 60 && { chapter: 1, value: duration(session.minutes), text: `Your longest session, on ${day(session.date)}.` },
    unused >= 5 && { chapter: 0, value: `${number(unused)} skills`, text: 'Installed and never used.' },
    habits.busiestWeekday && { chapter: 1, value: habits.busiestWeekday, text: 'Your busiest day of the week.' },
  ].filter(Boolean).slice(0, limit);
}
