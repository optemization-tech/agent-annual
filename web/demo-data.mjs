import { ladder } from '../src/score/ladder.mjs';
import { personaFor } from '../src/score/persona.mjs';
import { createTone } from '../src/score/tone.mjs';

export const demo = {
  schemaVersion: 2,
  namesHidden: false,
  year: 2026,
  sources: [
    { name: 'Claude Code', first: '2026-02-21', last: '2026-12-19', sessions: 311, messages: 6558, days: 132 },
    { name: 'Codex', first: '2026-04-08', last: '2026-12-23', sessions: 182, messages: 4980, days: 91 },
    { name: 'Cursor', first: '2026-09-27', last: '2026-11-30', sessions: 69, messages: 1156, days: 27 },
  ],
  setup: { skills: 41, agents: 12, connectors: 9, hooks: 5, rules: 16, memory: 24 },
  skills: {
    top: [
      { name: 'release-notes', count: 64, inferred: 0, first: '2026-04', last: '2026-12' },
      { name: 'bug-hunt', count: 51, inferred: 6, first: '2026-03', last: '2026-12' },
      { name: 'weekly-digest', count: 38, inferred: 0, first: '2026-05', last: '2026-12' },
      { name: 'imagegen', count: 29, inferred: 0, first: '2026-05', last: '2026-12' },
      { name: 'slide-polish', count: 22, inferred: 0, first: '2026-08', last: '2026-11' },
      { name: 'spreadsheet', count: 17, inferred: 1, first: '2026-06', last: '2026-12' },
      { name: 'interview-prep', count: 14, inferred: 0, first: '2026-09', last: '2026-10' },
      { name: 'pdf', count: 12, inferred: 0, first: '2026-08', last: '2026-10' },
      { name: 'trip-planner', count: 9, inferred: 0, first: '2026-07', last: '2026-07' },
      { name: 'inbox-sweep', count: 8, inferred: 0, first: '2026-11', last: '2026-12' },
      { name: 'recipe-box', count: 5, inferred: 0, first: '2026-10', last: '2026-11' },
      { name: 'garden-log', count: 2, inferred: 0, first: '2026-06', last: '2026-06' },
      // Agents read this one by themselves, so it never ranks.
      { name: 'style-guide', count: 90, inferred: 90, first: '2026-04', last: '2026-12' },
    ],
    used: 13, installed: 41, neverUsed: 28,
  },
  connectors: {
    top: [
      { name: 'github', calls: 1840, configured: true },
      { name: 'calendar', calls: 312, configured: true },
      { name: 'team-wiki', calls: 188, configured: true },
      { name: 'weather', calls: 9, configured: false },
    ],
    used: 4, configured: 9, neverCalled: 6, unnamedCalls: 0, unnamedServers: 0,
  },
  subagents: {
    top: [
      { name: 'Explore', runs: 214 }, { name: 'general-purpose', runs: 96 },
      { name: 'code-reviewer', runs: 71 }, { name: 'test-runner', runs: 38 },
    ],
    used: 4, mostInOneSession: 17,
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
  judgment: createTone().finish(12694),
};
demo.persona = personaFor({ ...demo, days: 201 });

// The score is not released. Only tests and the design page use this sample.
export const scored = {
  ...demo,
  judgment: {
    score: 85, verdict: ladder[5].name, tier: 5, ladder,
    messageTones: {
      kind: 3318, neutral: 6712, curt: 822, frustrated: 163, pasted: 1204, unsure: 475,
      rated: 11015, ratedPercent: 95.9, shortened: 88,
      months: [
        { month: '2026-02', rated: 163, kind: 36, frustrated: 2 },
        { month: '2026-03', rated: 524, kind: 125, frustrated: 8 },
        { month: '2026-04', rated: 712, kind: 191, frustrated: 11 },
        { month: '2026-05', rated: 791, kind: 228, frustrated: 12 },
        { month: '2026-06', rated: 906, kind: 253, frustrated: 13 },
        { month: '2026-07', rated: 980, kind: 293, frustrated: 14 },
        { month: '2026-08', rated: 1054, kind: 399, frustrated: 16 },
        { month: '2026-09', rated: 1293, kind: 399, frustrated: 19 },
        { month: '2026-10', rated: 1477, kind: 427, frustrated: 22 },
        { month: '2026-11', rated: 1827, kind: 582, frustrated: 27 },
        { month: '2026-12', rated: 1288, kind: 385, frustrated: 19 },
      ],
      tools: [
        { name: 'Claude Code', rated: 5702, kind: 1939, frustrated: 63 },
        { name: 'Codex', rated: 4310, kind: 1121, frustrated: 82 },
        { name: 'Cursor', rated: 1003, kind: 258, frustrated: 18 },
      ],
    },
    coverage: 'The tone model rated 11,015 of the 11,490 messages you wrote to your agents. It set aside 1,204 with only pasted text.',
  },
};

const drop = reason => ({ count: null, busiestMonth: null, drop: true, reason });

export const sparse = {
  schemaVersion: 2, namesHidden: false, year: 2026, sources: [],
  setup: { skills: 0, agents: null, connectors: null, hooks: null, rules: null, memory: null },
  skills: { top: [], used: 0, installed: 0, neverUsed: null },
  connectors: { top: [], used: 0, configured: null, neverCalled: null, unnamedCalls: 0, unnamedServers: 0 },
  subagents: { top: [], used: 0, mostInOneSession: null },
  hooks: { count: null, events: [], topEvent: null, drop: true, reason: 'No hook settings were read.' },
  rules: drop('No single month stands out for rule edits in the history.'),
  memory: drop('No single month stands out for new memory notes in the history.'),
  warnings: ['Limited coverage'],
  habits: {
    messages: 0, avgWords: null, busiestMonth: null, hours: Array(24).fill(0), weekdays: Array(7).fill(0),
    busiestHour: null, busiestWeekday: null, longestStreak: null, longestSession: null,
    longestMessageWords: null, messageLength: [], observations: [],
  },
  judgment: createTone().finish(0),
  persona: null,
};

export const long = {
  ...demo,
  sources: [{ ...demo.sources[0], name: 'FictionalSourceWithAVeryLongUnbrokenDisplayName' }],
  skills: {
    ...demo.skills,
    top: demo.skills.top.map((skill, index) => ({
      ...skill, count: skill.count * 100,
      name: ['fictional-toolkit:quarterly-inventory-reconciliation', 'AnUnbrokenFictionalSkillNameForTheWorkshop'][index % 2],
    })),
  },
  connectors: {
    ...demo.connectors, unnamedCalls: 5210, unnamedServers: 2,
    top: demo.connectors.top.map(entry => ({ ...entry, name: `fictional-warehouse-inventory-${entry.name}` })),
  },
  subagents: {
    ...demo.subagents,
    top: demo.subagents.top.map(entry => ({ ...entry, name: `fictional-toolkit:workshop:${entry.name}` })),
  },
  rules: { ...drop('No single month stands out for rule edits in the history.'), count: 16 },
  persona: { name: 'The Weekend Builder', description: '100% of your messages went out on a weekend.' },
};

// Every part of The Setup at its longest, so the screen has the least room.
export const full = {
  ...demo,
  sources: demo.sources.map((source, index) => (
    { ...source, first: `2026-0${index + 1}-11`, last: '2026-12-29', days: 171 })),
  hooks: { ...demo.hooks, topEvent: { name: 'PermissionRequest', count: 3 } },
  connectors: { ...demo.connectors, unnamedCalls: 5210, unnamedServers: 2 },
  warnings: ['Limited coverage'],
};

export function demoForYear(year) {
  // Every dated field starts with the edition year.
  const dated = JSON.parse(JSON.stringify(demo).replaceAll(`"${demo.year}-`, `"${year}-`));
  return {
    ...dated,
    year,
  };
}

// A history with file reads and no skill calls, as Codex writes it.
export const loaded = {
  ...demo,
  skills: { ...demo.skills, top: demo.skills.top.slice(0, 6).map(skill => ({ ...skill, inferred: skill.count })) },
};
loaded.persona = personaFor({ ...loaded, days: 201 });
