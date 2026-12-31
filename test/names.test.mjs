import assert from 'node:assert/strict';
import test from 'node:test';
import { collect } from '../src/import/index.mjs';
import { connectorName, safeName, skillName } from '../src/import/names.mjs';

// Built from parts, so no scanner takes these fictional values for real ones.
const token = (...parts) => parts.join('');
const letters = 'ABCDEFGHIJKLMNOPQRST';

const addresses = [
  '10.20.30.40', '10-20-30-40', 'ip-10-20-30-40', '10_20_30_40', 'my 10.20.30.40 box', '10.20.30.40:8080',
  'fe80::1', 'fd12:3456:789a:1:2:3:4:5', '00:1a:2b:3c:4d:5e', '00-1a-2b-3c-4d-5e',
  'localhost', 'localhost:3000', 'localhost_3000', 'my localhost', 'cache:6379', 'the cache:6379 one',
  'db.internal.acme.example', 'mcp.acme.example', 'acme.example', 'build01.corp', 'box.local', 'docs at acme.example', 'acme.example:443',
  'api.acme.js.example', 'acme.example.',
];
const phones = ['555 010 0199', '555-0199', '1 (555) 010-0199', '555.010.0199', 'Call 555 010 0199', '15550100199'];
const tokens = [
  token('glpat', '-', letters), token('github', '_pat_', 'ABCDEFGHIJ'), token('github', '-pat-', 'ABCDEFGHIJ'),
  token('ghp', '_', 'abcdef123'), token('gho', '_', 'abcdefghi'), token('ghs', '_', 'abcdefghi'),
  token('xoxb', '-', '12345-abcdef'), token('xapp', '-', '1-A0123-abc'), token('ntn', '_', 'abcdefghi'),
  token('npm', '_', 'abcdefghi1'), token('npm', '_', 'abcdefghijklmnopqrst', 'uvwxyzabcdefghij'), token('ntn', '-', '123456abcdefGH'), token('hf', '_', 'abcdefghi1'), token('pypi', '-', 'AgEIcHlwaS'), token('shpat', '_', 'abcdef0123'),
  token('dop', '_v1_', 'abcdef0123'), token('whsec', '_', 'abcdefghi'), token('lin', '_api_', 'abcdefghi'), token('figd', '_', 'abcdefghi'),
  token('sk', '_live_', 'abcdefghi'), token('rk', '_live_', 'abcdefghi'), token('pk', '_test_', 'abcdefghi'),
  token('sk', '-ant-', 'abcdefg'), token('sk', '-proj-', 'abcdefg'), token('sk', '-', 'abcdef1234567890'),
  token('AK', 'IA', 'ABCDEFGHIJ234567'), token('AI', 'za', 'SyA1234567890abcdefghij'), token('ey', 'J', 'hbGciOiJIUzI1NiJ9'),
  token('ya', '29.', 'a0AfB_by'), 'q1w2e3r4t5y6u7i8o9p0a1', 'ABCD1234EFGH5678',
];

test('names that look like an address, a phone number or a credential are left out', () => {
  for (const value of [...addresses, ...phones, ...tokens]) assert.equal(safeName(value), undefined, value);
  for (const value of tokens) assert.equal(safeName(`my ${value} key`), undefined, value);
  for (const value of ['10.20.30.40', 'mcp.acme.example', '555 010 0199', tokens[0], `pack:${tokens[1]}`]) {
    assert.equal(skillName(value), undefined, value);
    assert.equal(connectorName(value), undefined, value);
  }
});

test('hosts that a tool rewrote with underscores are left out of connectors', () => {
  for (const value of ['mcp_acme_example', 'db_internal_acme_example', 'plugin_mcp_acme_com', 'claude_ai_mcp_acme_io']) {
    assert.equal(connectorName(value), undefined, value);
  }
});

test('ordinary names stay as written', () => {
  for (const value of ['pack:tidy-notes', 'pack:sub:skill', 'Google Drive', 'general-purpose', 'generalPurpose', 'Skill 1', 'team-wiki',
    'Next.js', 'node.js', 'v1.2', 'v1.2.3', 'Notes 2.0', 'review-2026-12-30', 'claude-haiku-4-5-20251001', 'ce_code_review', 'pdf',
    'my_cool_app', 'sk-learn', 'key-results', 'token-saver', 'npm-check', 'hf-search', 'ntn-deploy', 'ntn-workers-deploy', 'Local notes', 'C++', '日本語メモ', 'año-nuevo', 'Q&A',
    '3d-print', '2026 plan', 'top-100', 'pack:2fa', 'EYJAFJALLA']) assert.equal(safeName(value), value);
  assert.equal(connectorName('claude_ai_Google_Drive'), 'Google Drive');
  assert.equal(connectorName('google_drive'), 'google_drive');
  assert.equal(connectorName('my_cool_app'), 'my_cool_app');
});

test('a long name is checked quickly', () => {
  const started = performance.now();
  for (const part of ['1-', 'a.', 'a:', '1 ', 'a_', ' ']) for (const check of [safeName, skillName, connectorName]) check(part.repeat(20_000));
  assert.ok(performance.now() - started < 1000);
});

test('a server named after a host gets a neutral label, and its calls stay counted', async () => {
  const file = (path, ...rows) => ({ path, stream: () => new Blob([rows.map(row => JSON.stringify(row)).join('\n')]).stream() });
  const facts = await collect([
    file('.claude/settings.json', { mcpServers: { '10.20.30.40': {} } }),
    file('.claude/projects/demo/one.jsonl', { type: 'assistant', timestamp: '2026-05-04T15:00:00Z', sessionId: 'one', message: { role: 'assistant',
      content: [{ type: 'tool_use', id: 'a', name: 'mcp__db_internal_acme_example__read', input: {} }] } }),
  ], { year: 2026, timeZone: 'UTC' });
  assert.doesNotMatch(JSON.stringify(facts), /acme|10\.20/);
  assert.equal(facts.connectors.unnamedCalls, 0);
  assert.deepEqual(facts.connectors.top, [{ name: 'Connector 1', calls: 1, configured: false }]);
  assert.equal(facts.connectors.configured, 1);
});
