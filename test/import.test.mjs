import assert from 'node:assert/strict';
import test from 'node:test';
import { pathToFileURL } from 'node:url';
import * as zlib from 'node:zlib';
import { collect, cursorMissingDates } from '../src/import/index.mjs';
import { walk } from '../src/import/node.mjs';

const encoder = new TextEncoder();
const at = '2026-02-01T01:00:00.000Z';
const year = 2026;
const privateValue = 'FICTIONAL_PRIVATE_NAME_AND_TOKEN';
const file = (path, records) => ({
  path,
  stream() {
    const bytes = records instanceof Uint8Array ? records : encoder.encode(
      records.map(row => typeof row === 'string' ? row : JSON.stringify(row)).join('\n')
    );
    let offset = 0;
    return new ReadableStream({
      pull(controller) {
        if (offset === bytes.length) return controller.close();
        controller.enqueue(bytes.subarray(offset, offset += Math.min(67, bytes.length - offset)));
      },
    });
  },
});

test('reads all sources and emits only aggregate facts', async () => {
  const history = { display: privateValue, timestamp: Date.parse(at), sessionId: 'claude' };
  const claude = { type: 'user', timestamp: at, sessionId: 'claude',
    uuid: 'message', message: { role: 'user', content: privateValue } };
  const cursor = { role: 'user', timestamp: at, content: [{ type: 'text', text: 'Read the sample' }] };
  const server = 'fictional-server';
  const codex = { timestamp: at, type: 'response_item',
    payload: { type: 'message', role: 'assistant', content: [{ type: 'output_text', text: 'Hello 🙂' }] } };
  const archive = file('.codex/archived_sessions/sample.jsonl', [codex]);
  const messages = [];
  const facts = await collect([
    file('.claude/history.jsonl', [history]),
    file('.claude/projects/demo/chat.jsonl', [claude, claude,
      { ...claude, uuid: 'invalid', timestamp: undefined }, '{']),
    file('.claude/projects/demo/subagents/agent-123.jsonl', [claude]),
    file('.cursor/projects/demo/agent-transcripts/chat.jsonl', [cursor]),
    archive, archive,
    file('.cursor/skills/pdf/SKILL.md', [privateValue]),
    file('.claude/settings.json', [{ mcpServers: { [server]: { env: { KEY: privateValue }, command: privateValue } }, hooks: {} }]),
    file('.codex/config.toml', [`[mcp_servers."${server}"]`, `token = "${privateValue}"`]),
  ], { year, onMessage: message => messages.push(message) });
  assert.equal(messages.length, 3);
  assert.equal(messages[2].text, 'Hello 🙂');
  assert.deepEqual(facts.sources.map(source => [source.name, source.sessions, source.messages]), [
    ['Claude Code', 1, 1], ['Codex', 1, 1], ['Cursor', 1, 1],
  ]);
  assert.deepEqual(facts.skills, { top: [], used: 0, installed: 1, neverUsed: null });
  assert.equal(facts.setup.skills, 1);
  assert.equal(facts.setup.connectors, 1);
  assert.equal(facts.schemaVersion, 2);
  assert.ok(facts.warnings.some(warning => warning.includes('malformed')));
  assert.ok(facts.warnings.some(warning => warning.includes('valid dates')));
  assert.ok(!JSON.stringify(facts).includes(privateValue));
  assert.ok(!JSON.stringify(facts).includes('Hello'));
});

test('reads a compressed Codex archive and recognizes paired and delegated turns',
  { skip: !zlib.zstdCompressSync }, async () => {
    const rows = [
      { type: 'session_meta', payload: { id: 'generated', source: { subagent: 'review' } } },
      { timestamp: at, type: 'event_msg', payload: { type: 'user_message', message: 'Brief' } },
      { timestamp: '2026-02-01T01:00:01.000Z', type: 'response_item',
        payload: { type: 'message', role: 'user', content: [{ type: 'input_text', text: 'Brief' }] } },
    ];
    const compressed = zlib.zstdCompressSync(rows.map(row => JSON.stringify(row)).join('\n'));
    const messages = [];
    const facts = await collect([file('.codex/archived_sessions/chat.jsonl.zst', compressed),
      file('.codex/archived_sessions/broken.jsonl.zst', encoder.encode(privateValue))],
    { year, onMessage: message => messages.push(message) });
    assert.deepEqual(messages.map(({ session, ...message }) => message),
      [{ text: 'Brief', at, source: 'Codex', author: 'agent' }]);
    assert.ok(facts.warnings.includes('Codex: could not read an input file.'));
  });

test('streams a large history, skips an oversized line, and filters the selected year', async () => {
  const row = (text, timestamp = at) => JSON.stringify({ display: text, timestamp }) + '\n';
  let emitted = 0;
  let finished = false;
  const total = 12000;
  const input = {
    path: '.claude/history.jsonl',
    stream: () => new ReadableStream({
      pull(controller) {
        if (emitted === total) {
          finished = true;
          return controller.close();
        }
        if (emitted === 0) controller.enqueue(encoder.encode('x'.repeat(5 * 1024 * 1024) + '\n'));
        controller.enqueue(encoder.encode(row(`prompt ${emitted++}`)));
        if (emitted === total) {
          controller.enqueue(encoder.encode(row('You are working inside Orca.')));
          controller.enqueue(encoder.encode(row('Outside year', '2025-12-01T00:00:00Z')));
        }
      },
    }),
  };
  let count = 0;
  const facts = await collect([input], { year, onMessage(message) {
    if (count++ === 0) assert.equal(finished, false);
    if (message.text.includes('Orca')) assert.equal(message.author, 'unknown');
  } });
  assert.equal(count, total + 1);
  assert.equal(facts.sources[0].messages, count);
  assert.ok(facts.warnings.some(warning => warning.includes('size limit')));
});

test('walk accepts absolute directories and ignores unrelated worktree files', async () => {
  const path = new URL('./', pathToFileURL(process.cwd() + '/')).pathname;
  const found = [];
  for await (const file of walk([path])) found.push(file.path);
  assert.deepEqual(found, []);
  await assert.rejects(async () => {
    for await (const file of walk(['relative'])) assert.fail(file.path);
  }, /absolute/);
});

test('Cursor nested messages need trustworthy per-message dates', async () => {
  const transcript = '.cursor/projects/demo/agent-transcripts/chat.jsonl';
  const message = { role: 'user', message: { content: [{ type: 'text', text: privateValue }] } };
  const dated = { ...message, message: { ...message.message, timestamp: at } };
  const uncertain = { ...message, timestamp: '2026-02-02T01:00:00' };
  const archive = file(transcript, [message, uncertain, dated]);
  const callbacks = [];
  const mixed = await collect([archive], { year, onMessage: item => callbacks.push(item) });
  assert.equal(mixed.sources[0].messages, 1);
  assert.match(mixed.sources[0].first, /^2026-0[12]-\d\d$/);
  assert.equal(callbacks.length, 1);
  assert.equal(callbacks[0].author, 'human');
  assert.ok(mixed.warnings.includes(cursorMissingDates));
  assert.ok(!JSON.stringify(mixed).includes(privateValue));

  const undated = await collect([
    file(transcript, [message]), file('.cursor/skills/pdf/SKILL.md', []),
  ], { year, onMessage: () => assert.fail('Undated message reached scoring.') });
  assert.deepEqual(undated.sources, []);
  assert.equal(undated.setup.skills, 1);
  assert.deepEqual(undated.warnings, [cursorMissingDates]);

  const empty = await collect([file(transcript, [])], { year });
  assert.deepEqual(empty.sources, []);
  assert.equal(empty.setup.skills, null);
  assert.deepEqual(empty.warnings, []);
});

test('unmarked user turns use inferred attribution while known automation is excluded', async () => {
  const callbacks = [];
  const rows = [
    { role: 'user', timestamp: at, content: 'Please process the batch.' },
    { role: 'user', timestamp: at, content: 'Please process job two.', author: 'agent' },
    { role: 'user', timestamp: at, content: 'Please process job three.', isSynthetic: true },
    { role: 'user', timestamp: at, content: 'You are working inside Orca. Please process job four.' },
  ];
  await collect([file('.cursor/projects/demo/agent-transcripts/chat.jsonl', rows)],
    { year, onMessage: ({ author }) => callbacks.push(author) });
  assert.deepEqual(callbacks, ['human', 'agent', 'unknown', 'unknown']);
});
