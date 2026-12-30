import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { displayReport } from '../src/score/names.mjs';
import { demo, demoForYear, long, sparse, unrated } from '../web/demo-data.mjs';
import * as find from '../web/findings.mjs';

const everything = report => JSON.stringify([
  find.skillFindings(report.skills), find.connectorFindings(report.connectors), find.subagentFindings(report.subagents),
  find.setupFindings(report), find.toolYear(report.sources, report.year), find.lengthTrend(report.habits.messageLength),
  find.verdictFindings(report.judgment), find.manners(report.judgment), find.toneFindings(report.judgment.messageTones),
  find.crewNotes(report.skills.top), find.highlights(report),
]);

test('setup leaves out dropped metrics and explains hook events', () => {
  assert.deepEqual(find.setupFindings(demo).map(({ label, value }) => [label, value]),
    [['Hooks', '3 moments'], ['Rules', 'September'], ['Memory', 'November']]);
  assert.match(find.setupFindings(demo)[0].text, /after a tool runs/);
  assert.deepEqual(find.setupFindings(long).map(({ label }) => label), ['Hooks', 'Memory']);
  assert.deepEqual(find.setupFindings(sparse), []);
  const tied = { hooks: { events: ['Stop', 'SessionStart'], topEvent: null, drop: false } };
  assert.equal(find.setupFindings(tied)[0].text, 'Points in a session where your hooks step in.');
});

test('a connector share counts unnamed calls, and unnamed calls block the claim on the Annual', () => {
  const connectors = { top: [{ name: 'github', calls: 60 }, { name: 'notes', calls: 20 }], unnamedCalls: 120, unnamedServers: 1 };
  const found = find.connectorFindings(connectors);
  assert.equal(found.share, '30%');
  assert.equal(found.caveat, '120 more calls went to a server with no name.');
  assert.ok(!find.highlights({ connectors }).some(({ text }) => text.includes('connector')));
  assert.equal(find.percent(1999, 2000), 'over 99%');
  assert.equal(find.percent(5, 5), 'all');
});

test('tool timelines stay inside the year and describe the pace', () => {
  const { rows, headline } = find.toolYear([
    { name: 'Codex', first: '2026-01-01', last: '2026-12-31', days: 365 },
    { name: 'Cursor', first: '2026-12-31', last: '2026-12-31', days: 1 },
  ], 2026);
  assert.deepEqual([rows[0].left, rows[0].width, rows[0].pace], [0, 100, 'every day']);
  assert.ok(rows[1].left + rows[1].width <= 100.001);
  assert.equal(rows[1].dates, 'Dec 31');
  assert.equal(headline, 'Codex was your regular.');
});

test('message length trend ignores thin months and does not force a story', () => {
  const months = (...entries) => entries.map(([month, messages, avgWords]) => ({ month: `2026-${month}`, messages, avgWords }));
  assert.equal(find.lengthTrend(months(['01', 3, 400], ['02', 80, 20], ['03', 90, 21])).headline,
    'Your messages kept a steady length.');
  assert.match(find.lengthTrend(months(['02', 80, 30], ['03', 90, 12])).headline, /shrank/);
  assert.equal(find.lengthTrend(months(['02', 80, 30])), null);
});

test('the ladder has a place only with a score', () => {
  assert.equal(find.verdictFindings(demo.judgment).tier.name, demo.judgment.verdict);
  const none = find.verdictFindings(unrated.judgment);
  assert.equal(none.tier, null);
  assert.match(none.reason, /--tone.*135 MB/);
  assert.equal(find.toneFindings(unrated.judgment.messageTones), null);
  assert.match(find.verdictFindings(sparse.judgment).reason, /no messages to read/);
  assert.equal(none.rungs[0].max, 100);
});

test('tone labels use plain words, largest first', () => {
  const { headline, labels } = find.toneFindings(demo.judgment.messageTones);
  assert.equal(headline, '30% of your rated messages were kind.');
  assert.deepEqual(labels.map(({ name }) => name), ['Neutral', 'Kind', 'Curt', 'Frustrated']);
  const none = { kind: 0, neutral: 50, curt: 0, frustrated: 0, rated: 50 };
  assert.match(find.toneFindings(none).headline, /^None/);
});

test('the Annual picks up to six findings and never pads a thin year', () => {
  assert.equal(find.highlights({ habits: { longestStreak: { days: 4, first: '2026-03-02', last: '2026-03-05' } } }).length, 1);
  for (const report of [demo, unrated, long]) assert.equal(find.highlights(report).length, 6);
  assert.deepEqual(find.highlights(sparse), []);
  assert.deepEqual(find.highlights({}), []);
  assert.equal(find.highlights(demo)[0].value, 'Spared, With Honors');
});

test('hidden names leave no real name in any finding', () => {
  const hidden = everything(displayReport({ ...demo, namesHidden: true }));
  for (const { name } of [...demo.skills.top, ...demo.connectors.top, ...demo.subagents.top]) {
    assert.ok(!hidden.includes(`"${name}"`) && !hidden.includes(`${name} `), name);
  }
  assert.match(hidden, /Skill 1/);
  assert.match(everything(demo), /release-notes/);
});

test('ties, single items and unnamed calls get true sentences', () => {
  const skill = (name, count) => ({ name, count, inferred: 0, first: '2026-03', last: '2026-03' });
  const tied = { top: [skill('a', 4), skill('b', 4)], used: 2, installed: 2, neverUsed: 0 };
  assert.equal(find.skillFindings(tied).headline, 'Your top skills tied for first.');
  assert.match(find.highlights({ skills: tied })[0].text, /^Tied/);
  assert.equal(find.skillFindings({ top: [], installed: 3, neverUsed: 0 }).note, null);
  const runs = ['a', 'b', 'c'].map(name => ({ name, runs: 5 }));
  const crew = find.subagentFindings({ top: runs, mostInOneSession: 5 });
  assert.deepEqual([crew.usual, crew.lead], [null, 'Your top subagents tied for the lead.']);
  const unnamed = find.connectorFindings({ top: [], unnamedCalls: 120, unnamedServers: 2 });
  assert.equal(unnamed.headline, 'Your connector calls had no names.');
  assert.equal(unnamed.caveat, '120 calls went to servers with no name.');
  assert.equal(find.byMonth([{ month: '2026-01', messages: 3, avgWords: 400 }], 'avgWords')[0], 0);
  assert.equal(find.byMonth([{ month: '2026-01', messages: 3, avgWords: 400 }], 'messages')[0], 3);
});

test('every chapter is drawn from the display report and never says cue', async () => {
  const source = await readFile(new URL('../web/story.mjs', import.meta.url), 'utf8');
  assert.match(source, /\[setup, habits, judgment, crew, annual\]\[step\]\(displayReport\(report\),/);
  assert.doesNotMatch(source, /\bcues?\b/i);
});

test('sample reports use schema version 2, plain copy and the selected year', () => {
  for (const report of [demo, sparse, long, unrated]) {
    assert.equal(report.schemaVersion, 2);
    assert.doesNotMatch(everything(report), /\bcues?\b|undefined|NaN|!/i);
  }
  assert.equal(find.toolYear(demoForYear(2025).sources, 2025).rows[0].left, find.toolYear(demo.sources, 2026).rows[0].left);
});
