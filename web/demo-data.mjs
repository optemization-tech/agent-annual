export const demo = {
  schemaVersion: 2,
  namesHidden: false,
  year: 2026,
  sources: [
    { name: 'Claude Code', first: '2026-02-21', last: '2026-12-19', sessions: 311, messages: 6558, days: 132 },
    { name: 'Codex', first: '2026-04-08', last: '2026-12-23', sessions: 182, messages: 4980, days: 91 },
    { name: 'Cursor', first: '2026-09-27', last: '2026-11-30', sessions: 69, messages: 1156, days: 27 },
  ],
  setup: { skills: 38, agents: 12, connectors: 8, hooks: 5, rules: 16, memory: 24 },
  skills: {
    top: [
      { name: 'imagegen', count: 29, inferred: 0, first: '2026-05', last: '2026-12' },
      { name: 'openai-docs', count: 19, inferred: 4, first: '2026-04', last: '2026-11' },
      { name: 'pdf', count: 12, inferred: 0, first: '2026-08', last: '2026-10' },
    ],
    used: 3, installed: 38, neverUsed: 35,
  },
  connectors: {
    top: [
      { name: 'github', calls: 1840, configured: true },
      { name: 'calendar', calls: 312, configured: true },
      { name: 'weather', calls: 9, configured: false },
    ],
    used: 3, configured: 8, neverCalled: 6, unnamedCalls: 0, unnamedServers: 0,
  },
  subagents: {
    top: [{ name: 'Explore', runs: 214 }, { name: 'general-purpose', runs: 96 }],
    used: 2, mostInOneSession: 17,
  },
  hooks: { count: 5, events: ['PostToolUse', 'SessionStart', 'Stop'], topEvent: { name: 'PostToolUse', count: 3 }, drop: false },
  rules: { count: 16, busiestMonth: { month: '2026-09', count: 21 }, drop: false },
  memory: { count: 24, busiestMonth: { month: '2026-11', count: 9 }, drop: false },
  warnings: [],
  habits: {
    messages: 12694, avgWords: 27.3, busiestMonth: 'November',
    hours: [221, 135, 91, 47, 22, 18, 71, 135, 520, 1141, 1502, 1330, 526, 923, 1664, 940, 828, 621, 393, 352, 324, 309, 288, 193],
    weekdays: [702, 2388, 2511, 2467, 2204, 1711, 711], busiestHour: 14, busiestWeekday: 'Tuesday',
    longestStreak: { days: 19, first: '2026-11-02', last: '2026-11-20' },
    longestSession: { minutes: 262, messages: 74, date: '2026-10-14' }, longestMessageWords: 2140,
    messageLength: [
      { month: '2026-02', messages: 188, avgWords: 14.2 }, { month: '2026-03', messages: 604, avgWords: 17.8 },
      { month: '2026-04', messages: 820, avgWords: 19.5 }, { month: '2026-05', messages: 912, avgWords: 21.1 },
      { month: '2026-06', messages: 1044, avgWords: 24.6 }, { month: '2026-07', messages: 1130, avgWords: 25.2 },
      { month: '2026-08', messages: 1215, avgWords: 27 }, { month: '2026-09', messages: 1490, avgWords: 29.3 },
      { month: '2026-10', messages: 1702, avgWords: 30.8 }, { month: '2026-11', messages: 2105, avgWords: 33.1 },
      { month: '2026-12', messages: 1484, avgWords: 31.4 },
    ],
    observations: ['Your busiest hour was 2 PM, local time.', 'Tuesday was your busiest day of the week.', 'Your longest streak was 19 days in a row.'],
  },
  judgment: {
    score: 87, verdict: 'Spared. With honors.', thanks: 401, please: 263, corrections: 102,
    observations: ['Correction cues appeared in 102 messages.'],
    coverage: '2,940 rated and 9,754 unrated messages out of 12,694 labeled human. The cue score reflects only messages with a clear tone cue.',
  },
  persona: { name: 'The Workshop Lead', description: 'You keep a tool for each job and give each job a clear brief.' },
};

export const sparse = {
  year: 2026, sources: [], setup: { skills: 0, connectors: null }, warnings: ['Limited coverage'],
  habits: { messages: 0, avgWords: null, hours: Array(24).fill(0), observations: [] },
  judgment: { score: null, observations: ['No rated messages were available.'] },
};

export const long = {
  ...demo,
  sources: [{ ...demo.sources[0], name: 'FictionalSourceWithAVeryLongUnbrokenDisplayName' }],
  persona: { ...demo.persona, name: 'The Meticulous Keeper of the Workshop Inventory' },
};
export function demoForYear(year) {
  // Every dated field starts with the edition year.
  const dated = JSON.parse(JSON.stringify(demo).replaceAll(`"${demo.year}-`, `"${year}-`));
  return {
    ...dated,
    year,
  };
}

export const unrated = {
  ...demo,
  judgment: {
    score: null, verdict: null, thanks: 6, please: 4, corrections: 1,
    observations: ['Correction cues appeared in 1 messages.'],
    coverage: '10 rated and 18591 unrated messages out of 18601 labeled human. A cue score requires at least 20 rated messages and 10% coverage.',
  },
  habits: { messages: 18601 },
  sources: demo.sources.map((source, index) => ({
    ...source,
    messages: [10000, 6601, 2000][index],
  })),
};
