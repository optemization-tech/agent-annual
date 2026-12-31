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

// Long names get cut here between words, because exported images ignore CSS
// ellipsis.
export function shorten(name, limit = 26) {
  if (name.length <= limit) return name;
  const cut = name.slice(0, limit);
  const space = cut.lastIndexOf(' ');
  return `${(space > limit / 3 ? cut.slice(0, space) : cut.slice(0, -1)).trimEnd()}…`;
}

const acronyms = new Set(['ai', 'api', 'cli', 'cro', 'css', 'csv', 'docx', 'html', 'mcp', 'pdf', 'pptx', 'pr', 'qa', 'seo',
  'sql', 'tdd', 'ui', 'ux', 'xlsx']);

// A leading token of two or three letters is a short code, unless it is one of
// these words or common short forms.
const shortWords = new Set(`
  ace act ad add ads age aid aim air all am an and any app apt arc are arm art as ask at ate awe axe bad bag ban bar bat be
  bed bee beg bet bib bid big bin bit bot bow box boy bud bug bus but buy by bye cab can cap car cat cop cow cry cub cue cup
  cut dad dam day den dev dew did die dig dim dip do doc doe dog dot dry due dug duo dye ear eat ebb egg ego elf end env era
  eve eye fan far fat fax fed fee few fig fin fir fit fix fly fog for fox fry fun fur gap gas gel gem get gig git go god got
  gum gut guy gym had ham has hat hay he hen her hex hey hi hid him hip his hit hop hot how hub hue hug hum hut ice icy if
  ill in ink inn ion is it its ivy jab jam jar jaw jet job jog joy jug key kid kin kit lab lad lap law lay led leg let lid
  lie lip lit log lot low mac mad man map mat max may me men met mid min mix mob mod mom mop mud mug my nap net new nil no
  nod nor not now nut oak odd of off oh oil ok old on one op opt or orb ore our out owe owl own pad pal pan pay pea peg pen
  pet pie pig pin pit pod pop pot pro pub pun put ram ran rat raw ray red rep rib rid rig rim rip rob rod rot row rub rug
  run rye sad saw say sea see set sew she shy sip sir sit six ski sky sly so sob sol son sow soy spa spy sub sum sun tab tag tan
  tap tar tax tea tee ten the tie tin tip to toe ton too top toy try tub tug two up us use van vet via vow wag war was wax
  way we web wed wet who why wig win wit won wow yes yet you zap zen zip zoo
`.trim().split(/\s+/));
const split = name => name.split(/[\s_-]+/).filter(Boolean);

// pack-tools:pt-tidy starts with "pt", the initials of its plugin.
function shortCode(name) {
  const [own, ...plugins] = name.split(':').reverse();
  const [code, ...rest] = split(own.toLowerCase());
  return rest.length > 0 && code.length > 1 &&
    plugins.some(plugin => split(plugin.toLowerCase()).map(word => word[0]).join('') === code);
}

// Shows "Grill me" for pack:grill-me, and "Tidy" or "PT tidy" for
// pack-tools:pt-tidy.
export function readable(name, keepCode = false) {
  const own = name.split(':').at(-1) || name;
  const coded = shortCode(name);
  const [first, ...rest] = split(own);
  if (!first) return own;
  const lead = coded ? keepCode && first.toUpperCase()
    : !name.includes(':') && /^[a-z]{2,3}$/i.test(first) && !shortWords.has(first.toLowerCase()) ? first.toUpperCase() : first;
  const words = [lead, ...rest].filter(Boolean).map(word => acronyms.has(word) ? word.toUpperCase() : word).join(' ');
  return words[0].toUpperCase() + words.slice(1);
}

const isUnnamed = name => name.toLowerCase() === 'default';

export function helperName(name, keepCode = false) {
  if (isUnnamed(name)) return 'Unnamed helper';
  return readable(/^[a-z]/.test(name) ? name.replace(/([a-z])([A-Z][a-z])/g, (_, before, after) => `${before} ${after.toLowerCase()}`) : name, keepCode);
}

// Adds a label to each entry. Dropping a short code can make two names equal,
// so those keep the code. Pass the whole list of the report.
function labeled(top, label) {
  const seen = new Map();
  for (const { name } of top) {
    const key = label(name).toLowerCase();
    seen.set(key, (seen.get(key) ?? 0) + 1);
  }
  return top.map(entry => ({ ...entry, label: label(entry.name, seen.get(label(entry.name).toLowerCase()) > 1) }));
}

export function percent(part, whole) {
  const share = Math.round(100 * part / whole);
  return part === whole ? 'all' : share > 99 ? 'over 99%' : share < 1 ? 'under 1%' : `${share}%`;
}

// The list is sorted, but equal counts have no real leader.
export const leads = (list, key) => list.length === 1 || list[0]?.[key] > list[1]?.[key];

// The skills to show. A call is a choice. A file read loads the skill, so reads
// rank only when the history has no call at all.
export function skillUse({ top = [] } = {}) {
  const named = labeled(top, readable);
  const chosen = named.filter(({ count, inferred = 0 }) => count > inferred);
  const loaded = !chosen.length && top.length > 0;
  return {
    loaded,
    list: (loaded ? named : chosen).map(({ name, label, count, inferred = 0, first, last }) =>
      ({ name, label, uses: loaded ? count : count - inferred, first, last })),
    reads: loaded ? 0 : top.reduce((sum, { inferred = 0 }) => sum + inferred, 0),
  };
}

export function skillFindings(skills = {}) {
  const { neverUsed, installed } = skills;
  const { list, loaded } = skillUse(skills);
  const first = list.length && shorten(list[0].label);
  return {
    list, loaded,
    headline: !list.length ? 'No skill use found in this history.'
      : !leads(list, 'uses') ? loaded ? 'Your top skills tied, all loaded by your agents.' : 'Your top skills tied for first.'
        : loaded ? `${first} was loaded by your agents the most.` : `${first} was your go-to.`,
    note: !installed || !Number.isFinite(neverUsed) || (!list.length && !neverUsed) ? null
      : neverUsed ? [number(neverUsed), 'installed, not used in this year’s history'] : ['All', 'installed skills got used'],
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
    note: configured && neverCalled ? [number(neverCalled), 'in your settings, no calls in this year’s history'] : null,
    // An unnamed server could have more calls than the first name on the list.
    caveat: unnamedCalls
      ? `${count(unnamedCalls, top.length ? 'more call' : 'call')} went to ${unnamedServers === 1 ? 'a server' : 'servers'} with no name.` : null,
  };
}

export function subagentFindings({ top = [], mostInOneSession } = {}) {
  const named = labeled(top, helperName);
  const [first, ...others] = named;
  const rest = others.reduce((sum, { runs }) => sum + runs, 0);
  const name = first && shorten(first.label);
  const unnamed = first && isUnnamed(first.name);
  return {
    top: named,
    record: mostInOneSession || null,
    usual: first && !unnamed && leads(top, 'runs') ? `${name} was your usual pick.` : null,
    lead: !first ? mostInOneSession > 0 ? 'Your subagents ran without a name to show.' : null
      : !leads(top, 'runs') ? 'Your top subagents tied for the lead.'
        : unnamed ? 'Your busiest helpers had no name.'
          : !others.length ? `${name} did it all: ${count(first.runs, 'run')}.`
            : first.runs > rest ? `${name} ran more than all the others combined.` : `${name} did the most legwork.`,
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
          : `You set the most hooks for one moment: ${moment ?? top}.`,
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
  const firstMonth = monthName(first.month);
  const lastMonth = monthName(last.month);
  const similar = from === to || (change > 0.8 && change < 1.2);
  const headline = similar ? `Your messages were about as long in ${lastMonth} as in ${firstMonth}.`
    : change >= 2 ? `Your messages at least doubled in length from ${firstMonth} to ${lastMonth}.`
      : change >= 1.2 ? `Your messages were longer in ${lastMonth} than in ${firstMonth}.`
        : change <= 0.5 ? `Your messages shrank by half or more from ${firstMonth} to ${lastMonth}.`
          : `Your messages were shorter in ${lastMonth} than in ${firstMonth}.`;
  return {
    from, to, change, similar, headline,
    detail: from === to ? `About ${count(from, 'word')} on average in both ${firstMonth} and ${lastMonth}.`
      : `${count(from, 'word')} on average in ${firstMonth}, ${number(to)} in ${lastMonth}.`,
    range: `${firstMonth} to ${lastMonth}`,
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

// Label counts exist only when the tone model read the messages.
export function toneFindings(tones) {
  if (!tones?.rated) return null;
  const { kind, neutral, curt, frustrated, rated } = tones;
  return {
    headline: kind ? `You were kind ${percent(kind, rated)} of the time.` : 'None of your messages came across as kind.',
    labels: [
      { name: 'Kind', count: kind }, { name: 'Neutral', count: neutral },
      { name: 'Curt', count: curt }, { name: 'Frustrated', count: frustrated },
    ].sort((a, b) => b.count - a.count),
  };
}

const kindShare = ({ kind, rated }) => Math.round(100 * kind / rated);
// A share of a handful of messages says little.
const enoughRated = ({ rated }) => rated >= 20;

export function kindByMonth({ months: list = [] } = {}) {
  const shares = list.filter(enoughRated).map(entry => ({ month: entry.month, share: kindShare(entry) }));
  const best = Math.max(0, ...shares.map(({ share }) => share));
  if (shares.length < 2 || !best) return null;
  const top = shares.filter(({ share }) => share === best);
  const values = Array(12).fill(null);
  for (const { month, share } of shares) values[Number(month.slice(5, 7)) - 1] = share;
  const first = shares[0];
  const last = shares.at(-1);
  return {
    values,
    headline: top.length === 1 ? `${monthName(top[0].month)} was your kindest month.` : 'No single month was the kindest.',
    detail: first.share === last.share ? `${first.share}% kind in both ${monthName(first.month)} and ${monthName(last.month)}.`
      : `${first.share}% kind in ${monthName(first.month)}, ${last.share}% in ${monthName(last.month)}.`,
  };
}

export function kindByTool({ tools: list = [] } = {}) {
  const shares = list.filter(enoughRated).map(entry => ({ name: entry.name, share: kindShare(entry) }))
    .sort((a, b) => b.share - a.share);
  if (shares.length < 2 || !shares[0].share) return null;
  return {
    shares,
    headline: leads(shares, 'share') ? `You were kindest to ${shares[0].name}.` : 'Your kindest tools tied.',
  };
}

export function crewNotes(skills) {
  const { list, loaded } = skillUse(skills);
  if (list.length < 2) return [];
  const oldest = list.reduce((best, skill) => skill.first < best.first ? skill : best);
  const newest = list.reduce((best, skill) => skill.first > best.first ? skill : best);
  if (oldest.first === newest.first) return [];
  const unit = loaded ? 'load' : 'use';
  return [
    { label: 'Earliest this year', name: oldest.label, text: `First seen in ${monthName(oldest.first)}, ${count(oldest.uses, unit)}.` },
    { label: 'Latest this year', name: newest.label, text: `First seen in ${monthName(newest.first)}, ${count(newest.uses, unit)}.` },
  ];
}

export function season({ first, last }) {
  return first === last ? monthName(first) : `${monthName(first).slice(0, 3)} – ${monthName(last).slice(0, 3)}`;
}

// The strongest findings of the year, best first. `chapter` picks the color and art.
export function highlights(report, limit = 6) {
  const { habits = {}, judgment = {} } = report;
  const { list, loaded } = skillUse(report.skills);
  const skill = loaded ? null : list[0];
  const connector = connectorFindings(report.connectors);
  const session = habits.longestSession;
  const streak = habits.longestStreak;
  const record = report.subagents?.mostInOneSession;
  const length = lengthTrend(habits.messageLength);
  const unused = report.skills?.neverUsed;
  const { tier } = verdictFindings(judgment);
  return [
    tier && { chapter: 2, value: tier.name, text: `${judgment.score} out of 100 on Judgment Day. ${tier.line}` },
    skill?.uses >= 3 && { chapter: 3, value: shorten(skill.label), text: leads(list, 'uses') ? `Your go-to skill, used ${number(skill.uses)} times.` : `Tied for your top skill, at ${number(skill.uses)} uses.` },
    streak?.days >= 3 && { chapter: 1, value: `${number(streak.days)} days`, text: `Your longest streak, ${day(streak.first)} to ${day(streak.last)}.` },
    record >= 3 && { chapter: 3, value: `${number(record)} subagents`, text: 'Your record in one session.' },
    length && !length.similar &&
      { chapter: 1, value: `${number(length.from)} → ${number(length.to)}`, text: `Words in your average message, ${length.range}.` },
    connector.share && !connector.caveat && leads(connector.top, 'calls') && connector.top[0].calls >= 20 &&
      { chapter: 0, value: shorten(connector.top[0].name), text: `Your top connector, with ${connector.share} of the calls.` },
    session?.minutes >= 60 && { chapter: 1, value: duration(session.minutes), text: `Your longest session, on ${day(session.date)}.` },
    unused >= 5 && { chapter: 0, value: `${number(unused)} skills`, text: 'Installed, but not used in this year’s history.' },
    habits.busiestWeekday && { chapter: 1, value: habits.busiestWeekday, text: 'Your busiest day of the week.' },
  ].filter(Boolean).slice(0, limit);
}
