import assert from 'node:assert/strict';
import test from 'node:test';
import { collect } from '../src/import/index.mjs';
import { connectorName, safeName, skillName } from '../src/import/names.mjs';

const file = (path, rows = []) => ({
  path,
  stream: () => new Blob([rows.map(row => typeof row === 'string' ? row : JSON.stringify(row)).join('\n')]).stream(),
});
const options = { year: 2026, timeZone: 'America/New_York' };
let serial = 0;
const claude = (at, name, input, extra = {}) => ({
  type: 'assistant', timestamp: at, sessionId: 'one',
  message: { role: 'assistant', content: [{ type: 'tool_use', id: `call-${serial++}`, name, input }] }, ...extra,
});
const codex = (at, item) => ({ type: 'event_msg', timestamp: at, payload: { type: 'item_completed', item } });
const cursorTurn = text => ({ role: 'user', message: { content: [{ type: 'text', text }] } });
const cursorCall = (name, input) => ({ role: 'assistant', message: { content: [{ type: 'tool_use', name, input }] } });
const february = '2026-02-10T12:00:00Z';
const june = '2026-06-10T12:00:00Z';
const secretText = 'FICTIONAL_PRIVATE_TEXT';

test('skills count calls and file reads from every tool, with first and last month', async () => {
  const repeated = claude(february, 'Skill', { skill: 'pack:tidy-notes', args: secretText });
  const read = id => codex(june, { type: 'CommandExecution', id,
    command: ['zsh', '-lc', `cat /home/${secretText}/.agents/skills/map-maker/SKILL.md`] });
  const facts = await collect([
    file('.claude/projects/demo/one.jsonl', [repeated, repeated,
      claude(june, 'Skill', { skill: 'pack:tidy-notes' }),
      claude('2025-06-10T12:00:00Z', 'Skill', { skill: 'last-year' }),
      claude(june, 'Skill', { skill: 'packages/private-folder:ship-it' }),
      { type: 'user', timestamp: june, message: { role: 'user', content: '<command-name>/typed-only</command-name>' } }]),
    file('.claude/projects/demo/one/subagents/agent-1.jsonl', [claude(june, 'Skill', { skill: 'tidy-notes' })]),
    file('.codex/sessions/two.jsonl', [read('a'), read('b')]),
    file('.cursor/projects/demo/agent-transcripts/three/three.jsonl', [
      cursorCall('Read', { path: '/x/.cursor/skills/undated/SKILL.md' }),
      cursorTurn('<timestamp>Wednesday, Jun 10, 2026, 4:28 PM (UTC-4)</timestamp>\nGo'),
      cursorCall('Read', { path: '/x/.cursor/skills/map-maker/SKILL.md' })]),
    ...['tidy-notes', 'typed-only', 'dusty'].map(name => file(`.claude/skills/${name}/SKILL.md`)),
    file('.cursor/skills/dusty/SKILL.md'),
  ], options);
  assert.deepEqual(facts.skills, {
    top: [
      { name: 'pack:tidy-notes', count: 3, inferred: 0, first: '2026-02', last: '2026-06' },
      { name: 'ship-it', count: 1, inferred: 0, first: '2026-06', last: '2026-06' },
      { name: 'typed-only', count: 1, inferred: 0, first: '2026-06', last: '2026-06' },
      { name: 'map-maker', count: 2, inferred: 2, first: '2026-06', last: '2026-06' },
    ],
    used: 4, installed: 3, neverUsed: 1,
  });
  assert.doesNotMatch(JSON.stringify(facts), /FICTIONAL_PRIVATE|private-folder/);
});

test('calls set the rank and the dates of a skill, and reads never do', async () => {
  const read = (at, id) => codex(at, { type: 'CommandExecution', id, command: 'cat /h/.codex/skills/map-maker/SKILL.md' });
  const facts = await collect([
    ...['a', 'b', 'c'].map(id => file(`.codex/sessions/${id}.jsonl`, [read(february, id)])),
    file('.claude/projects/demo/one.jsonl', [claude(june, 'Skill', { skill: 'map-maker' }),
      claude(june, 'Skill', { skill: 'tidy-notes' }), claude(june, 'Skill', { skill: 'tidy-notes' })]),
  ], options);
  assert.deepEqual(facts.skills.top, [
    { name: 'tidy-notes', count: 2, inferred: 0, first: '2026-06', last: '2026-06' },
    { name: 'map-maker', count: 4, inferred: 3, first: '2026-06', last: '2026-06' },
  ]);
});

test('subagent types that differ by case, punctuation or pack are one type', async () => {
  const facts = await collect([file('.claude/projects/demo/one.jsonl',
    ['general-purpose', 'general-purpose', 'generalPurpose', 'pack:General_Purpose', 'Explore']
      .map(type => claude(june, 'Agent', { subagent_type: type })))], options);
  assert.deepEqual(facts.subagents.top, [{ name: 'general-purpose', runs: 4 }, { name: 'Explore', runs: 1 }]);
  assert.equal(facts.subagents.used, 2);
});

test('Explore and explore are one type, and explorer is another', async () => {
  const facts = await collect([file('.claude/projects/demo/one.jsonl',
    ['Explore', 'Explore', 'explore', 'explorer'].map(type => claude(june, 'Agent', { subagent_type: type })))], options);
  assert.deepEqual(facts.subagents.top, [{ name: 'Explore', runs: 3 }, { name: 'explorer', runs: 1 }]);
});

test('connectors merge spellings with settings and keep unknown ids unnamed', async () => {
  const known = '0a1b2c3d-1111-4222-8333-444455556666';
  const unknown = '9f8e7d6c-1111-4222-8333-444455556666';
  const facts = await collect([
    file('.claude/settings.json', [{ mcpServers: { weather: {}, attic: {} } }]),
    file('.claude/projects/demo/one.jsonl', [
      ...['read', 'list', 'find'].map(tool => claude(june, `mcp__claude_ai_Weather__${tool}`, { q: secretText })),
      ...['read', 'list', 'find'].map(tool => claude(june, `mcp__${known}__${tool}`, {})),
      claude(june, `mcp__${unknown}__read`, {})]),
    file('.codex/sessions/two.jsonl', [
      codex(june, { type: 'McpToolCall', id: 'm1', server: 'codex_apps', appName: 'Calendar' }),
      codex(june, { type: 'McpToolCall', id: 'm2', server: 'codex_apps' })]),
    file('.cursor/projects/demo/agent-transcripts/three/three.jsonl', [
      cursorTurn('<timestamp>Wednesday, Jun 10, 2026, 4:28 PM (UTC-4)</timestamp>'),
      cursorCall('CallMcpTool', { server: 'plugin-weather-weather', toolName: 'read' }),
      cursorCall('CallMcpTool', { server: `project-0-${secretText}-calendar`, toolName: 'read' }),
      cursorCall('CallMcpTool', { server: `project-0-${secretText}-other`, toolName: 'read' })]),
  ], options);
  assert.deepEqual(facts.connectors, {
    top: [{ name: 'Weather', calls: 7, configured: true }, { name: 'Calendar', calls: 2, configured: false }],
    used: 2, configured: 2, neverCalled: 1, unnamedCalls: 3, unnamedServers: 1,
  });
  assert.doesNotMatch(JSON.stringify(facts), /FICTIONAL_PRIVATE|1111-4222/);
});

test('subagents count runs by type and the most in one session', async () => {
  const spawn = id => ({ type: 'session_meta', timestamp: june, payload: { id,
    source: { subagent: { thread_spawn: { parent_thread_id: 'parent', agent_role: 'scout' } } } } });
  const parent = { type: 'session_meta', timestamp: june, payload: { id: 'parent', source: 'vscode' } };
  const facts = await collect([
    file('.claude/projects/demo/one.jsonl', [
      claude(june, 'Agent', { subagent_type: 'Explore', prompt: secretText }),
      claude(june, 'Task', { subagent_type: 'Explore' }), claude(june, 'Agent', {}),
      claude(june, 'Agent', { subagent_type: 'Explore' }, { sessionId: 'other' })]),
    file('.codex/sessions/a.jsonl', [spawn('a'), parent]), file('.codex/sessions/b.jsonl', [spawn('b')]),
  ], options);
  assert.deepEqual(facts.subagents, {
    top: [{ name: 'Explore', runs: 3 }, { name: 'scout', runs: 2 }, { name: 'general-purpose', runs: 1 }],
    used: 3, mostInOneSession: 3,
  });
  assert.doesNotMatch(JSON.stringify(facts), /FICTIONAL_PRIVATE/);
});

test('hooks, rules and memory each give a finding or a reason to drop', async () => {
  const hook = command => ({ hooks: [{ type: 'command', command }] });
  const note = (at, name) => claude(at, 'Write', { file_path: `/h/.claude/projects/demo/memory/${name}.md` });
  const facts = await collect([
    file('.claude/settings.json', [{ hooks: { Stop: [hook(secretText)], PreToolUse: [hook('a'), hook('b')] } }]),
    file('.claude/projects/demo/one.jsonl', [
      note(february, 'a'), note(june, 'a'), note(june, 'b'), note(june, 'c'), note(june, 'MEMORY'),
      claude(february, 'Edit', { file_path: '/work/AGENTS.md' }), claude(february, 'Edit', { file_path: '/work/app.md' })]),
    file('.codex/sessions/two.jsonl', [
      codex(february, { type: 'FileChange', id: 'f', changes: { '/work/CLAUDE.md': { type: 'update' } } })]),
  ], options);
  assert.deepEqual(facts.hooks, { count: 3, events: ['PreToolUse', 'Stop'],
    topEvent: { name: 'PreToolUse', count: 2 }, drop: false });
  assert.deepEqual(facts.rules, { count: null, busiestMonth: { month: '2026-02', count: 2 }, drop: false });
  assert.deepEqual(facts.memory, { count: null, busiestMonth: { month: '2026-06', count: 2 }, drop: false });
  const empty = await collect([], options);
  for (const key of ['hooks', 'rules', 'memory']) {
    assert.equal(empty[key].drop, true);
    assert.ok(empty[key].reason);
  }
  assert.equal(empty.skills.neverUsed, null);
  assert.equal(empty.connectors.neverCalled, null);
});

test('dates, months and the edition year follow the local calendar', async () => {
  const say = (timestamp, text) => ({ type: 'user', timestamp, message: { role: 'user', content: text } });
  const facts = await collect([file('.claude/projects/demo/one.jsonl', [
    say('2026-01-01T02:00:00Z', 'Still 2025 in New York'), say('2026-03-01T02:00:00Z', 'Late February'),
    say('2027-01-01T02:00:00Z', 'Still 2026 in New York')])], options);
  assert.equal(facts.sources[0].messages, 2);
  assert.deepEqual([facts.sources[0].first, facts.sources[0].last], ['2026-02-28', '2026-12-31']);
});

test('machine-sent turns are not credited to the person', async () => {
  const authors = [];
  const say = (text, extra) => ({ type: 'user', timestamp: june, message: { role: 'user', content: text }, ...extra });
  const codexSay = text => ({ type: 'response_item', timestamp: june,
    payload: { type: 'message', role: 'user', content: [{ type: 'input_text', text }] } });
  await collect([
    file('.claude/projects/demo/one.jsonl', [
      say('typed', { origin: { kind: 'human' }, entrypoint: 'claude-desktop' }), say('plain'),
      say('summary', { isCompactSummary: true }), say('notice', { origin: { kind: 'task-notification' } }),
      say('script', { entrypoint: 'sdk-ts', origin: { kind: 'human' } }), say('host', { turnOrigin: 'host_synthetic' }),
      say('<system-reminder>context</system-reminder>\nreal words', { origin: { kind: 'human' } }),
      say('<pasted_content>notes</pasted_content>'), say('Reply with orca orchestration send')]),
    file('.codex/sessions/exec.jsonl', [{ type: 'session_meta', payload: { id: 'x', source: 'exec' } }, codexSay('batch')]),
    file('.codex/sessions/app.jsonl', [codexSay('<environment_context>x</environment_context>'), codexSay('hello')]),
  ], { ...options, onMessage: ({ author }) => authors.push(author) });
  assert.deepEqual(authors, ['human', 'human', 'unknown', 'unknown', 'unknown', 'unknown',
    'human', 'unknown', 'unknown', 'unknown', 'unknown', 'human']);
});

test('names reject paths, prose, identifiers and credential shapes', () => {
  assert.equal(skillName('apps/web:deploy'), 'deploy');
  assert.equal(connectorName('claude_ai_Google_Drive'), 'Google Drive');
  assert.equal(connectorName('plugin_notes_notes'), 'notes');
  for (const value of ['/etc/passwd', 'a@b.example', 'sk-abcdef1234567890', 'x'.repeat(65), 'q1w2e3r4t5y6u7i8o9p0a1',
    'please run this one for me right now', 42, null, '<b>']) assert.equal(safeName(value), undefined);
});
