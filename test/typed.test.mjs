import assert from 'node:assert/strict';
import test from 'node:test';
import { collect, cursorMissingDates } from '../src/import/index.mjs';
import { createScorer } from '../src/score/index.mjs';
import * as find from '../web/findings.mjs';

const file = (path, rows = []) => ({
  path,
  stream: () => new Blob([rows.map(row => JSON.stringify(row)).join('\n')]).stream(),
});
const start = Date.parse('2026-05-04T15:00:00Z');
const iso = time => new Date(time).toISOString();
const user = (time, content, extra) => ({ type: 'user', timestamp: iso(time), sessionId: 'one', message: { role: 'user', content }, ...extra });
const command = (time, name, extra) => user(time,
  `<command-message>${name}</command-message>\n<command-name>/${name}</command-name>\n<command-args>fictional words</command-args>`, extra);
const loadedBy = (time, folder = 'any') => user(time, [{ type: 'text', text: `Base directory for this skill: /h/${folder}\n\n# Steps` }], { isMeta: true });
let serial = 0;
const skillCall = (time, skill, extra) => ({
  type: 'assistant', timestamp: iso(time), sessionId: 'one',
  message: { role: 'assistant', content: [{ type: 'tool_use', id: `call-${serial++}`, name: 'Skill', input: { skill } }] }, ...extra,
});
const claude = rows => file('.claude/projects/demo/one.jsonl', rows);
const installed = name => file(`.claude/skills/${name}/SKILL.md`);
const cursorTurn = (text, minute = 10) => ({ role: 'user', message: { content: [{ type: 'text',
  text: `<timestamp>Monday, May 4, 2026, 3:${minute} PM (UTC+0)</timestamp>\n<user_query>\n${text}\n</user_query>` }] } });
const cursorReply = text => ({ role: 'assistant', message: { content: [{ type: 'text', text }] } });
const cursor = (rows, id = 'three') => file(`.cursor/projects/demo/agent-transcripts/${id}/${id}.jsonl`, rows);

async function read(files) {
  const sent = [];
  const scorer = createScorer({ timeZone: 'UTC' });
  const facts = await collect(files, { year: 2026, timeZone: 'UTC', onMessage: message => { sent.push(message); scorer.onMessage(message); } });
  return { facts, sent, report: scorer.finish(facts), calls: facts.skills.top.map(({ name, count, inferred }) => [name, count - inferred]) };
}

test('a typed skill ranks, so it can lead the headline', async () => {
  const typed = Array.from({ length: 50 }, (_, index) => command(start + index * 60_000, 'tidy-notes'));
  const only = await read([installed('tidy-notes'), claude(typed)]);
  assert.deepEqual(only.facts.skills, {
    top: [{ name: 'tidy-notes', count: 50, inferred: 0, first: '2026-05', last: '2026-05' }], used: 1, installed: 1, neverUsed: 0,
  });
  assert.equal(find.skillFindings(only.report.skills).headline, 'Tidy notes was your go-to.');
  assert.equal(only.report.skills.top[0].count, 50);
  const mixed = await read([installed('tidy-notes'), claude([...typed, user(start + 9e6, 'now log it'), skillCall(start + 9e6 + 1, 'kite-log')])]);
  assert.equal(find.skillFindings(mixed.report.skills).headline, 'Tidy notes was your go-to.');
});

test('a typed skill and the tool call it causes are one use', async () => {
  const { calls } = await read([claude([
    command(start, 'tidy-notes'), skillCall(start + 1000, 'pack:tidy-notes'), skillCall(start + 2000, 'pack:tidy-notes'), skillCall(start + 3000, 'kite-log'),
    // A new turn starts here, so this call is a new use.
    user(start + 60_000, 'again please'), skillCall(start + 61_000, 'pack:tidy-notes'),
  ])]);
  assert.deepEqual(calls, [['pack:tidy-notes', 2], ['kite-log', 1]]);
});

test('only known skills count, and commands of the tool itself never do', async () => {
  const names = ['help', 'clear', 'model', 'compact', 'init', 'garden-script'];
  const { facts, calls } = await read([
    // An installed skill may share its name with a command of the tool.
    installed('compact'), installed('init'), claude(names.map((name, index) => command(start + index * 1000, name))),
  ]);
  assert.deepEqual(calls, []);
  assert.equal(facts.skills.used, 0);
  assert.deepEqual((await read([installed('compact'), claude([command(start, 'pack:compact')])])).calls, [['pack:compact', 1]]);
});

test('a skill counts as known when history shows it, also after the typed command', async () => {
  // The host loads a skill in the row right after the command.
  assert.deepEqual((await read([claude([command(start, 'pack:tidy-notes'), loadedBy(start + 1, 'tidy-notes')])])).calls, [['pack:tidy-notes', 1]]);
  // Here the agent loaded another skill later in the turn.
  assert.deepEqual((await read([claude([command(start, 'garden-script'), skillCall(start + 1, 'kite-log'), loadedBy(start + 2)])])).calls, [['kite-log', 1]]);
  assert.deepEqual((await read([claude([command(start, 'tidy-notes'),
    user(start + 1000, 'and'), skillCall(Date.parse('2025-05-04T15:00:00Z'), 'tidy-notes')])])).calls, [['tidy-notes', 1]]);
});

test('typed skills from history, Cursor and copies count once each', async () => {
  const { calls } = await read([
    installed('tidy-notes'),
    file('.claude/history.jsonl', [
      { display: '/tidy-notes the shed', timestamp: start, sessionId: 'gone' },
      { display: '/tidy-notes fictional words', timestamp: start + 60_000 - 200, sessionId: 'one' },
      { display: '/tidy-notes/list.txt is a path', timestamp: start + 90_000, sessionId: 'gone' }]),
    claude([command(start + 60_000, 'tidy-notes')]),
    file('.claude/projects/demo/copy.jsonl', [command(start + 60_000, 'tidy-notes', { sessionId: 'copy', uuid: 'new' })]),
    file('.cursor/skills/tidy-notes/SKILL.md'), cursor([cursorTurn('/tidy-notes the desk')]),
  ]);
  assert.deepEqual(calls, [['tidy-notes', 3]]);
});

test('a skill that a script typed is used, but it is not the choice of the user', async () => {
  const { facts, calls } = await read([installed('tidy-notes'),
    claude([command(start, 'tidy-notes', { entrypoint: 'sdk-ts' }), skillCall(start + 60_000, 'kite-log')])]);
  assert.deepEqual(calls, [['kite-log', 1]]);
  assert.equal(facts.skills.neverUsed, 0);
});

test('stamped Cursor turns count as messages, without the tags around them', async () => {
  const { facts, sent, report } = await read([cursor([
    cursorTurn('water the garden', 10), cursorReply('Done'), cursorTurn('yes', 12), cursorTurn('yes', 12)])]);
  assert.deepEqual(sent.map(({ text, at, author }) => [text, at, author]), [
    ['water the garden', '2026-05-04T15:10:00.000Z', 'human'], ['Done', '2026-05-04T15:10:00.000Z', 'agent'],
    ['yes', '2026-05-04T15:12:00.000Z', 'human'], ['yes', '2026-05-04T15:12:00.000Z', 'human'],
  ]);
  assert.deepEqual(facts.sources.map(({ name, messages }) => [name, messages]), [['Cursor', 4]]);
  assert.ok(!facts.warnings.includes(cursorMissingDates));
  assert.equal(report.habits.messages, 3);
  assert.equal(report.habits.longestMessageWords, 3);

  const bare = { role: 'user', message: { content: [{ type: 'text', text: 'no stamp' }] } };
  const undated = await read([cursor([bare, cursorTurn('dated'), bare])]);
  assert.deepEqual(undated.sent.map(({ text }) => text), ['dated']);
  assert.ok(undated.facts.warnings.includes(cursorMissingDates));
});

test('a copied Cursor thread counts once', async () => {
  const rows = [cursorTurn('water the garden'), cursorReply('Done'), cursorTurn('thanks', 12)];
  assert.equal((await read([cursor(rows), cursor([...rows, cursorTurn('one more', 20)], 'four')])).sent.length, 4);
});

test('only the start of a message can mark it as sent by a machine', async () => {
  const authors = async (...texts) => (await read([claude(texts.map((text, index) => user(start + index * 1000, text)))])).sent.map(({ author }) => author);
  assert.deepEqual(new Set(await authors(
    'Please fix this file:\n/work/app/main.js', '/work/app/main.js is broken', '<my_component>\n  <p>why is this red?</p>', '<error-message> is missing',
    'Explain this tag:\n<environment_context>', 'Look at the first line:\n# AGENTS.md instructions', '/tidy-notes the shed',
    '<bash-input>ls</bash-input>', 'Read this <pasted_content>notes</pasted_content>', '<my_component>x</my_component> is red. Why?',
    'Why is this red?\n<my_component>x</my_component>', '<my_card>A</my_card> sits above <my_card>B</my_card>', '<my-element>\n  <p>x</p>\n</my-element>',
  )), new Set(['human']));
  assert.deepEqual(new Set(await authors(
    '/clear', '<command-name>/tidy-notes</command-name>', '<pasted_content>notes</pasted_content>', '<environment_context>x</environment_context>', '<user_instructions>x', '<system-reminder>x', '<system_reminder>x',
    '<task-notification>\n', '<local-command-stdout>x', '<skill>\n<name>x</name>', '<turn_aborted>\n', '<subagent_notification>x', '<user-prompt-submit-hook>x',
    '<apps_instructions>x', '<teammate-message from="x">hi', '# AGENTS.md instructions for x', 'A note first.\nYou are working inside Orca, a tool.', 'x\n=== TASK ===\ny',
    'Reply with orca orchestration send', '<realtime_delegation>x', '<recommended_plugins>\nx', '<send_user_message_question_reply>x',
    '<some_new_host_block>\nx\n</some_new_host_block>\n', '<some_new_host_block id="1">x</some_new_host_block>',
  )), new Set(['unknown']));
});

test('a reminder that the host adds is not part of the words of the user', async () => {
  const note = '<system-reminder>\nFictional note from the host.\n</system-reminder>';
  const { sent } = await read([claude([
    user(start, `Paint the shed.\n\n${note}\n${note}\n`),
    user(start + 1000, `Explain ${note} to me`),
    user(start + 2000, `${note}`),
  ])]);
  assert.deepEqual(sent.map(({ text, author }) => [text, author]), [
    ['Paint the shed.', 'human'], [`Explain ${note} to me`, 'human'], [note, 'unknown'],
  ]);
});

test('a skill or connector used only last year is unused this year, not never used', async () => {
  const lastYear = Date.parse('2025-06-01T10:00:00Z');
  const connectorCall = time => ({ type: 'assistant', timestamp: iso(time), sessionId: 'one',
    message: { role: 'assistant', content: [{ type: 'tool_use', id: `call-${serial++}`, name: 'mcp__kite_shop__find', input: {} }] } });
  const { facts, report } = await read([
    installed('tidy-notes'), installed('paint-shed'),
    { path: '.claude/settings.json', stream: () => new Blob([JSON.stringify({ mcpServers: { kite_shop: {} } })]).stream() },
    claude([command(lastYear, 'tidy-notes'), skillCall(lastYear + 60_000, 'tidy-notes'), connectorCall(lastYear + 120_000),
      user(start, 'Paint the shed.'), skillCall(start + 1000, 'paint-shed')]),
  ]);
  assert.deepEqual([facts.skills.neverUsed, facts.connectors.neverCalled], [1, 1]);
  assert.deepEqual(find.skillFindings(report.skills).note, ['1', 'installed, not used in this year’s history']);
  assert.deepEqual(find.connectorFindings(report.connectors).note, ['1', 'in your settings, no calls in this year’s history']);
});

test('a skill with an unread folder still counts when its own call follows the typed command', async () => {
  // Plugins, linked folders and ~/.agents are not read, so only the call shows it.
  assert.deepEqual((await read([claude([command(start, 'tidy-notes'), skillCall(start + 1000, 'tidy-notes')])])).calls, [['tidy-notes', 1]]);
  const readFile = { role: 'assistant', message: { content: [{ type: 'tool_use', name: 'Read', input: { path: '/h/.agents/skills/tidy-notes/SKILL.md' } }] } };
  assert.deepEqual((await read([cursor([cursorTurn('/tidy-notes the shed'), readFile])])).calls, [['tidy-notes', 1]]);
});

test('the two Codex copies of one typed command are one use, also across a second', async () => {
  const at = Date.parse('2026-05-04T15:00:00.900Z');
  const text = '/tidy-notes the shed';
  const { calls, sent } = await read([file('.codex/skills/tidy-notes/SKILL.md'), file('.codex/sessions/2026/05/04/rollout-demo.jsonl', [
    { type: 'session_meta', timestamp: iso(at - 1000), payload: { id: 'five', source: 'cli' } },
    { type: 'event_msg', timestamp: iso(at), payload: { type: 'user_message', message: text } },
    { type: 'response_item', timestamp: iso(at + 200), payload: { type: 'message', role: 'user', content: [{ type: 'input_text', text }] } },
  ])]);
  assert.equal(sent.length, 1);
  assert.deepEqual(calls, [['tidy-notes', 1]]);
});
