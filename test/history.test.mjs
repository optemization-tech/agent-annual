import assert from 'node:assert/strict';
import test from 'node:test';
import { collect } from '../src/import/index.mjs';

const file = (path, rows = []) => ({
  path,
  stream: () => new Blob([rows.map(row => JSON.stringify(row)).join('\n')]).stream(),
});
const start = Date.parse('2026-05-04T15:00:00Z');
const iso = time => new Date(time).toISOString();
const prompt = (time, text, extra) => ({
  type: 'user', timestamp: iso(time), sessionId: 'one', uuid: `row-${time}-${text}`, message: { role: 'user', content: text }, ...extra,
});
const typed = (time, text, sessionId = 'one') => ({ display: text, timestamp: time, sessionId });
const header = (id, extra) => ({ type: 'session_meta', timestamp: iso(start), payload: { id, source: 'vscode', ...extra } });
const codexPrompt = (time, text) => ({
  type: 'response_item', timestamp: iso(time), payload: { type: 'message', role: 'user', content: [{ type: 'input_text', text }] },
});
const codexEvent = (time, text) => ({ type: 'event_msg', timestamp: iso(time), payload: { type: 'user_message', message: text } });
const codexRead = (time, id) => ({
  type: 'event_msg', timestamp: iso(time),
  payload: { type: 'item_completed', item: { type: 'CommandExecution', id, command: 'cat /h/.codex/skills/map-maker/SKILL.md' } },
});

async function read(files) {
  const texts = [];
  const facts = await collect(files, { year: 2026, timeZone: 'UTC', onMessage: ({ text }) => texts.push(text) });
  assert.equal(facts.sources.reduce((sum, { messages }) => sum + messages, 0), texts.length);
  return { facts, texts };
}

test('a prompt in both the history file and the transcript counts once', async () => {
  // The two rows are 300 ms apart, so about 30 of the 100 pairs cross a second.
  const times = Array.from({ length: 100 }, (_, index) => start + index * 60_010 + 300);
  const claude = [
    file('.claude/history.jsonl', times.map((time, index) => typed(time - 300, `prompt ${index}`))),
    file('.claude/projects/demo/one.jsonl', times.map((time, index) => prompt(time, `prompt ${index}`))),
  ];
  const codex = [
    file('.codex/history.jsonl', times.map((time, index) => ({ session_id: 'two', ts: Math.floor((time - 300) / 1000), text: `prompt ${index}` }))),
    file('.codex/sessions/two.jsonl', [header('two'), ...times.map((time, index) => codexPrompt(time, `prompt ${index}`))]),
  ];
  for (const files of [claude, codex]) {
    assert.equal((await read(files)).texts.length, 100);
    assert.equal((await read([...files].reverse())).texts.length, 100, 'the file order must not matter');
  }
});

test('a pasted prompt counts once, with its full text', async () => {
  const { texts } = await read([
    file('.claude/history.jsonl', [typed(start, 'Check this [Pasted text #1 +20 lines]')]),
    file('.claude/projects/demo/one.jsonl', [prompt(start + 40, 'Check this fictional list of twenty garden tools')]),
  ]);
  assert.deepEqual(texts, ['Check this fictional list of twenty garden tools']);
});

test('history still supplies a session that has no transcript', async () => {
  const { facts, texts } = await read([
    file('.claude/history.jsonl', [typed(start, 'kept', 'gone'), typed(start + 9000, 'copied')]),
    file('.claude/projects/demo/one.jsonl', [prompt(start + 9100, 'copied')]),
    // This transcript holds no prompt, so it does not replace the history row.
    file('.claude/projects/demo/three.jsonl', [{ type: 'summary', summary: 'x', sessionId: 'three' }]),
    file('.claude/history.jsonl', [typed(start + 20_000, 'only here', 'three')]),
  ]);
  assert.deepEqual(texts.sort(), ['copied', 'kept', 'only here']);
  assert.equal(facts.sources[0].sessions, 3);
});

test('a history row with no session matches a transcript turn by time', async () => {
  const { texts } = await read([
    file('.claude/history.jsonl', [typed(start, '[Pasted text #1 +3 lines]', null), typed(start + 60_000, 'later', null)]),
    file('.claude/projects/demo/one.jsonl', [prompt(start + 2500, 'three fictional lines')]),
  ]);
  assert.deepEqual(texts, ['three fictional lines', 'later']);
});

test('a copied session adds only its new messages', async () => {
  const times = [0, 1, 2, 3, 4].map(index => start + index * 60_000);
  const parent = times.map((time, index) => codexPrompt(time, `step ${index}`));
  const fork = [
    file('.codex/sessions/parent.jsonl', [header('parent'), ...parent]),
    file('.codex/sessions/fork.jsonl', [header('fork'), header('parent'), ...parent, codexPrompt(start + 600_000, 'new step')]),
  ];
  assert.equal((await read(fork)).texts.length, 6);
  assert.equal((await read(fork.reverse())).texts.length, 6);

  // Codex can write one prompt as an event and as a response.
  const pairs = times.flatMap((time, index) => [codexEvent(time, `step ${index}`), codexPrompt(time + 1200, `step ${index}`)]);
  assert.equal((await read([
    file('.codex/sessions/parent.jsonl', [header('parent'), ...pairs]),
    file('.codex/sessions/fork.jsonl', [header('fork'), header('parent'), ...pairs]),
  ])).texts.length, 5);

  assert.equal((await read([
    file('.claude/projects/demo/one.jsonl', times.map((time, index) => prompt(time, `step ${index}`))),
    file('.claude/projects/demo/copy.jsonl', times.map((time, index) => prompt(time, `step ${index}`, { uuid: `copy-${index}`, sessionId: 'copy' }))),
  ])).texts.length, 5);
});

test('the same words at two times are two messages', async () => {
  const rows = [prompt(start, 'continue'), prompt(start + 5000, 'continue')];
  assert.equal((await read([file('.claude/projects/demo/one.jsonl', rows)])).texts.length, 2);
});

test('a copied skill read counts once, and separate reads stay separate', async () => {
  const sessions = (...ids) => ids.map((id, index) => file(`.codex/sessions/${index}.jsonl`, [header(`s${index}`), codexRead(start, id)]));
  const count = async files => (await read(files)).facts.skills.top[0].count;
  assert.equal(await count(sessions('same', 'same')), 1);
  assert.equal(await count(sessions('a', 'b')), 2);
});
