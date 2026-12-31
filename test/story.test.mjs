import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { displayReport } from '../src/score/names.mjs';
import { demo, demoForYear, full, loaded, long, scored, sparse } from '../web/demo-data.mjs';
import { importNotes } from '../web/entry.mjs';
import { cursorMissingDates } from '../src/import/index.mjs';
import * as find from '../web/findings.mjs';

const everything = report => JSON.stringify([
  { ...find.skillFindings(report.skills), list: find.skillUse(report.skills).list.map(({ label }) => label) },
  find.connectorFindings(report.connectors), find.subagentFindings(report.subagents),
  find.setupFindings(report), find.toolYear(report.sources, report.year), find.lengthTrend(report.habits.messageLength),
  find.verdictFindings(report.judgment), find.toneFindings(report.judgment.messageTones),
  find.kindByMonth(report.judgment.messageTones ?? {}), find.kindByTool(report.judgment.messageTones ?? {}),
  find.crewNotes(report.skills), find.highlights(report), report.persona,
]);

test('setup leaves out dropped metrics and explains hook events', () => {
  assert.deepEqual(find.setupFindings(demo).map(({ label, value }) => [label, value]),
    [['Hooks', '3 moments'], ['Rules', 'September'], ['Memory', 'November']]);
  assert.match(find.setupFindings(demo)[0].text, /after a tool runs/);
  assert.deepEqual(find.setupFindings(long).map(({ label }) => label), ['Hooks', 'Memory']);
  assert.deepEqual(find.setupFindings(sparse), []);
  const tied = { hooks: { events: ['Stop', 'SessionStart'], topEvent: null, drop: false } };
  assert.equal(find.setupFindings(tied)[0].text, 'Points in a session where your hooks step in.');
  const hooks = { hooks: { events: ['PreToolUse', 'SessionEnd'], topEvent: { name: 'PreToolUse' }, drop: false } };
  assert.equal(find.setupFindings(hooks)[0].text, 'You set the most hooks for one moment: before a tool runs.');
  assert.doesNotMatch(find.setupFindings(hooks)[0].text, /busiest/);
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
    'Your messages were about as long in March as in February.');
  assert.equal(find.lengthTrend(months(['02', 80, 100], ['03', 90, 110])).similar, true);
  assert.equal(find.highlights({ habits: { messageLength: months(['02', 80, 100], ['03', 90, 110]) } }).some(({ text }) => /average message/.test(text)), false);
  assert.equal(find.lengthTrend(months(['02', 80, 10], ['03', 90, 20])).headline,
    'Your messages at least doubled in length from February to March.');
  assert.equal(find.lengthTrend(months(['02', 80, 10], ['03', 90, 20])).detail,
    '10 words on average in February, 20 in March.');
  assert.match(find.lengthTrend(months(['02', 80, 30], ['03', 90, 12])).headline, /shrank/);
  // A peak in the middle: only the two months are compared, so nothing is called steady.
  assert.equal(find.lengthTrend(months(['01', 80, 20], ['02', 80, 90], ['03', 80, 20])).headline,
    'Your messages were about as long in March as in January.');
  // 1.0 and 1.3 words both show as 1, so the sentence and the tile must not claim a change.
  const rounded = months(['01', 80, 1], ['02', 80, 1.3]);
  assert.equal(find.lengthTrend(rounded).detail, 'About 1 word on average in both January and February.');
  assert.equal(find.lengthTrend(rounded).headline, 'Your messages were about as long in February as in January.');
  assert.equal(find.highlights({ habits: { messageLength: rounded } }).some(({ text }) => /average message/.test(text)), false);
  assert.equal(find.lengthTrend(months(['02', 80, 30])), null);
});

test('year-scoped findings do not claim missing history proves never or joined', () => {
  const skill = { top: [{ name: 'used', count: 4, inferred: 0, first: '2026-02', last: '2026-03' }], installed: 2, neverUsed: 1 };
  const report = { skills: skill, connectors: { configured: 2, neverCalled: 1 }, habits: {} };
  assert.deepEqual(find.skillFindings(skill).note, ['1', 'installed, not used in this year’s history']);
  assert.deepEqual(find.connectorFindings(report.connectors).note, ['1', 'in your settings, no calls in this year’s history']);
  const crewSkills = { top: [
    { name: 'early', count: 4, inferred: 0, first: '2026-02', last: '2026-03' },
    { name: 'late', count: 2, inferred: 0, first: '2026-05', last: '2026-06' },
  ] };
  assert.deepEqual(find.crewNotes(crewSkills).map(({ label, text }) => [label, text]), [
    ['Earliest this year', 'First seen in February, 4 uses.'],
    ['Latest this year', 'First seen in May, 2 uses.'],
  ]);
  assert.equal(find.highlights({ skills: { top: [], neverUsed: 5 }, habits: {} })[0].text,
    'Installed, but not used in this year’s history.');
  const words = JSON.stringify([
    find.skillFindings(skill), find.connectorFindings(report.connectors), find.crewNotes(crewSkills), find.highlights(report),
  ]);
  assert.doesNotMatch(words, /never|joined|recruit/i);
});

test('the ladder has a place only with a score', () => {
  assert.equal(find.verdictFindings(scored.judgment).tier.name, scored.judgment.verdict);
  assert.equal(find.toneFindings(demo.judgment.messageTones), null);
  for (const { judgment } of [demo, long, loaded, sparse]) {
    assert.equal(find.verdictFindings(judgment).tier, null);
    assert.equal(find.verdictFindings(judgment).reason, 'Your personal score comes in a later version.');
  }
  const none = find.verdictFindings(demo.judgment);
  assert.equal(none.rungs[0].max, 100);
});

test('tone labels use plain words, largest first', () => {
  const { headline, labels } = find.toneFindings(scored.judgment.messageTones);
  assert.equal(headline, 'You were kind 30% of the time.');
  assert.deepEqual(labels.map(({ name }) => name), ['Neutral', 'Kind', 'Curt', 'Frustrated']);
  const none = { kind: 0, neutral: 50, curt: 0, frustrated: 0, rated: 50 };
  assert.match(find.toneFindings(none).headline, /^None/);
});

test('the Annual picks up to six findings and never pads a thin year', () => {
  assert.equal(find.highlights({ habits: { longestStreak: { days: 4, first: '2026-03-02', last: '2026-03-05' } } }).length, 1);
  for (const report of [demo, scored, long]) assert.equal(find.highlights(report).length, 6);
  assert.deepEqual(find.highlights(sparse), []);
  assert.deepEqual(find.highlights({}), []);
  assert.equal(find.highlights(scored)[0].value, 'Spared, With Honors');
  // Without a score, another finding takes that place on the share card.
  assert.equal(find.highlights(demo)[0].value, 'Release notes');
  assert.ok(!find.highlights(demo).some(({ chapter, text }) => chapter === 2 || /score|Judgment/i.test(text)));
});

test('hidden names leave no real name in any finding', () => {
  const hidden = everything(displayReport({ ...demo, namesHidden: true }));
  for (const { name } of [...demo.skills.top, ...demo.connectors.top, ...demo.subagents.top]) {
    for (const text of [name, find.readable(name)]) assert.ok(!hidden.includes(`"${text}"`) && !hidden.includes(`${text} `), text);
  }
  assert.match(hidden, /Skill 1/);
  assert.match(everything(demo), /Release notes/);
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
  assert.equal(find.subagentFindings({ top: [], mostInOneSession: 2 }).lead, 'Your subagents ran without a name to show.');
});

test('hidden names preserve default and rank other subagents', () => {
  const hidden = displayReport({ namesHidden: true, subagents: { top: [
    { name: 'default', runs: 4 }, { name: 'Explore', runs: 2 },
  ] } });
  assert.deepEqual(hidden.subagents.top.map(({ name }) => name), ['default', 'Subagent 2']);
  assert.equal(find.subagentFindings(hidden.subagents).top[0].label, 'Unnamed helper');
  assert.equal(find.subagentFindings(hidden.subagents).lead, 'Your busiest helpers had no name.');
});

test('every chapter is drawn from the display report and never says cue', async () => {
  const source = await readFile(new URL('../web/story.mjs', import.meta.url), 'utf8');
  assert.match(source, /\[setup, habits, judgment, crew, annual\]\[step\]\(displayReport\(report\),/);
  assert.doesNotMatch(source, /\bcues?\b/i);
  assert.doesNotMatch(source, /by themselves/);
  assert.match(source, /No messages\\nto show yet\./);
  assert.match(source, /Your agents also read skill files \$\{count\(reads, 'time'\)\}\./);
});

test('file reads never lead, unless the history has no call at all', () => {
  const read = { name: 'reader', count: 163, inferred: 163, first: '2026-01', last: '2026-12' };
  const mixed = { name: 'pack:grill-me', count: 8, inferred: 5, first: '2026-03', last: '2026-04' };
  const report = { skills: { top: [read, mixed] } };
  assert.deepEqual(find.skillUse(report.skills).list.map(({ label, uses }) => [label, uses]), [['Grill me', 3]]);
  assert.equal(find.skillFindings(report.skills).headline, 'Grill me was your go-to.');
  assert.equal(find.highlights(report)[0].value, 'Grill me');
  assert.doesNotMatch(JSON.stringify([find.crewNotes(report.skills), find.highlights(report)]), /reader/i);

  assert.equal(find.skillFindings({ top: [read] }).headline, 'Reader was loaded by your agents the most.');
  assert.ok(!JSON.stringify(find.highlights(loaded)).includes('Release notes'));
});

test('names read as words, keep their acronyms and never cut inside a word', () => {
  assert.deepEqual(['grill-me', 'pack:ce_code_review', 'tdd', 'orca-cli', 'Skill 1'].map(find.readable),
    ['Grill me', 'CE code review', 'TDD', 'Orca CLI', 'Skill 1']);
  assert.deepEqual(['generalPurpose', 'pack:general-purpose', 'Explore', 'default', 'Subagent 1'].map(find.helperName),
    ['General purpose', 'General purpose', 'Explore', 'Unnamed helper', 'Subagent 1']);
  assert.equal(find.shorten('Quarterly inventory reconciliation', 24), 'Quarterly inventory…');
  assert.equal(find.subagentFindings({ top: [{ name: 'default', runs: 9 }, { name: 'Explore', runs: 2 }] }).lead,
    'Your busiest helpers had no name.');
});

test('a short code from the plugin name stays on every skill, in capitals', () => {
  const labels = (...names) => find.skillUse({ top: names.map(name => ({ name, count: 2, inferred: 0 })) }).list.map(({ label }) => label);
  assert.deepEqual(labels('garden-tools:gt-seed-review', 'garden-tools:GT_plan', 'garden-tools:water', 'garden-tools:gt', 'garden-tools:beds:gt-pdf'),
    ['GT seed review', 'GT plan', 'Water', 'GT', 'GT PDF']);
  assert.deepEqual(labels('pack:pre-commit', 'vue-setup', 'bun-test'), ['Pre commit', 'Vue setup', 'Bun test']);
  assert.deepEqual(labels('compound-engineering:ce-plan', 'ce-doc-review', 'compound-engineering:ce_work', 'all-day:ad-plan'),
    ['CE plan', 'CE doc review', 'CE work', 'AD plan']);
  assert.deepEqual(labels('garden-tools:gt-plan', 'pond-care:pc-plan', 'garden-tools:gt-work'), ['GT plan', 'PC plan', 'GT work']);
  assert.deepEqual(labels('garden-tools:gt-plan', 'plan'), ['GT plan', 'Plan']);
  assert.deepEqual(labels('gt-plan', 'xyz', 'bug-hunt', 'new-bed', 'my-list', 'Skill 1'),
    ['GT plan', 'XYZ', 'Bug hunt', 'New bed', 'My list', 'Skill 1']);

  // A skill that only agents read has no tile, but its name still counts.
  const read = { name: 'plan', count: 9, inferred: 9 };
  const called = { name: 'garden-tools:gt-plan', count: 4, inferred: 0, first: '2026-03', last: '2026-04' };
  assert.equal(find.skillFindings({ top: [called, read] }).headline, 'GT plan was your go-to.');
  assert.equal(find.highlights({ skills: { top: [called, read] } })[0].value, 'GT plan');

  const crew = find.subagentFindings({ top: [{ name: 'garden-tools:gt-scout', runs: 5 }, { name: 'explorer', runs: 2 }] });
  assert.deepEqual(crew.top.map(({ label }) => label), ['GT scout', 'Explorer']);
  assert.equal(crew.usual, 'GT scout was your usual pick.');
  const hidden = displayReport({ namesHidden: true, skills: { top: [called, read] } });
  assert.deepEqual(find.skillUse(hidden.skills).list.map(({ label }) => label), ['Skill 1']);
});

test('kind messages by month and by tool need enough rated messages', () => {
  assert.equal(find.kindByMonth(scored.judgment.messageTones).headline, 'August was your kindest month.');
  assert.equal(find.kindByTool(scored.judgment.messageTones).headline, 'You were kindest to Claude Code.');
  const month = (number, rated, kind) => ({ month: `2026-0${number}`, rated, kind });
  assert.equal(find.kindByMonth({ months: [month(1, 5, 5), month(2, 40, 10)] }), null);
  assert.equal(find.kindByMonth({ months: [month(1, 40, 10), month(2, 40, 10)] }).headline, 'No single month was the kindest.');
  assert.equal(find.kindByTool({ tools: [{ name: 'Codex', rated: 400, kind: 90 }] }), null);
  const { months, tools, rated, kind } = scored.judgment.messageTones;
  for (const list of [months, tools]) {
    assert.deepEqual([list.reduce((sum, entry) => sum + entry.rated, 0), list.reduce((sum, entry) => sum + entry.kind, 0)], [rated, kind]);
  }
});

test('sample reports use schema version 2, plain copy and the selected year', () => {
  for (const report of [demo, scored, sparse, long, loaded, full]) {
    assert.equal(report.schemaVersion, 2);
    assert.doesNotMatch(everything(report), /\bcues?\b|undefined|NaN|!/i);
  }
  assert.equal(find.toolYear(demoForYear(2025).sources, 2025).rows[0].left, find.toolYear(demo.sources, 2026).rows[0].left);
});

test('sample skills are in the order that the reader writes', () => {
  for (const report of [demo, loaded]) {
    const uses = find.skillUse(report.skills).list.map(skill => skill.uses);
    assert.deepEqual(uses, [...uses].sort((a, b) => b - a));
  }
  assert.doesNotMatch(loaded.persona.description, /skills/);
});

test('the note about Cursor dates is a banner only when Cursor is on the Setup screen, and always an import note', () => {
  const cursor = { name: 'Cursor', first: '2026-09-27', last: '2026-11-30', days: 27 };
  const diagnostics = [cursorMissingDates, 'Codex: could not open a folder.'];
  assert.deepEqual(importNotes({ year: 2026, sources: [demo.sources[0]] }, diagnostics), { banner: undefined, notes: diagnostics });
  assert.deepEqual(importNotes({ year: 2026, sources: [demo.sources[0], cursor] }, diagnostics), { banner: cursorMissingDates, notes: diagnostics });
  assert.deepEqual(importNotes({ year: 2026, sources: [{ name: 'Cursor' }] }, diagnostics).banner, undefined);
  assert.deepEqual(importNotes({ year: 2026, sources: [cursor] }, []), { banner: undefined, notes: [] });
});

test('2: the first image needs a notice about real names, unless no real name shows', () => {
  assert.equal(find.showsRealNames(demo), true);
  assert.equal(find.showsRealNames({ ...demo, namesHidden: true }), false);
  assert.equal(find.showsRealNames(sparse), false);
  assert.equal(find.showsRealNames({ skills: { top: [{ name: 'Skill 1', count: 2 }] }, subagents: { top: [{ name: 'default', runs: 1 }] } }), false);
  assert.equal(find.showsRealNames({ skills: { top: [] }, subagents: { top: [{ name: 'Explore', runs: 1 }] } }), true);
});

test('the full sample fills The Setup, so the browser page can check that it fits', () => {
  assert.equal(find.toolYear(full.sources, full.year).rows.length, 3);
  assert.ok(find.toolYear(full.sources, full.year).rows.every(({ pace }) => pace));
  assert.equal(find.setupFindings(full).length, 3);
  assert.ok(find.subagentFindings(full.subagents).usual);
  assert.ok(find.connectorFindings(full.connectors).caveat);
  assert.equal(full.warnings.length, 1);
});
