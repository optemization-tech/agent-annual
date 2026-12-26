import { render } from './story.mjs';

const demo = {
  year: 2026,
  sources: [
    { name: 'Claude Code', first: '2026-02-21', last: '2026-12-19', sessions: 311, messages: 6558, days: 132 },
    { name: 'Codex', first: '2026-04-08', last: '2026-12-23', sessions: 182, messages: 4980, days: 91 },
    { name: 'Cursor', first: '2026-09-27', last: '2026-11-30', sessions: 69, messages: 1156, days: 27 },
  ],
  setup: { skills: 38, agents: 12, connectors: 8, hooks: 5, rules: 16, memory: 24 },
  topSkills: [{ name: 'imagegen', count: 29 }, { name: 'openai-docs', count: 19 }],
  agentMessages: 14872,
  warnings: [],
  habits: {
    messages: 12694, avgWords: 27.3, busiestMonth: 'November',
    hours: [221, 135, 91, 47, 22, 18, 71, 135, 520, 1141, 1502, 1330, 526, 923, 1664, 940, 828, 621, 393, 352, 324, 309, 288, 193],
    observations: ['Your busiest hour was 2 PM. You sent 1,664 messages in that hour across the year.'],
  },
  judgment: {
    score: 87, verdict: 'Spared. With honors.', thanks: 401, please: 263, corrections: 102,
    observations: ['You thanked your agents 401 times. They may remember that.'],
  },
  persona: { name: 'The Workshop Lead', description: 'You keep a tool for each job and give each job a clear brief.' },
};

const sparse = {
  year: 2026, sources: [], setup: { skills: 0, connectors: null }, topSkills: [],
  agentMessages: null, warnings: ['Limited coverage'],
  habits: { messages: 0, avgWords: null, hours: Array(24).fill(0), observations: [] },
  judgment: { score: null, observations: [] },
};

const long = {
  ...demo,
  sources: [{ ...demo.sources[0], name: 'FictionalSourceWithAVeryLongUnbrokenDisplayName' }],
  persona: { ...demo.persona, name: 'The Meticulous Keeper of the Workshop Inventory' },
};
const mode = new URLSearchParams(location.search).get('fixture');
render(document.querySelector('#app'), mode === 'sparse' ? sparse : mode === 'long' ? long : demo);
