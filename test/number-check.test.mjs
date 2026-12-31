import assert from 'node:assert/strict';
import test from 'node:test';
import { collect } from '../src/import/index.mjs';
import { createWritten } from '../src/import/written.mjs';
import { createScorer } from '../src/score/index.mjs';
import { displayReport } from '../src/score/names.mjs';

const start = Date.parse('2026-05-04T15:00:00Z');
const iso = time => new Date(time).toISOString();
const file = (path, rows = []) => ({ path, stream: () => new Blob([rows.map(row => JSON.stringify(row)).join('\n')]).stream() });
let serial = 0;
const user = (time, content, extra) => ({ type: 'user', timestamp: iso(time), sessionId: 'one', uuid: `row-${serial++}`, message: { role: 'user', content }, ...extra });
const command = (time, name, args = '', extra) => user(time,
  `<command-message>${name}</command-message>\n<command-name>/${name}</command-name>\n<command-args>${args}</command-args>`, extra);
const loads = (time, folder) => user(time, [{ type: 'text', text: `Base directory for this skill: /h/${folder}\n\n# Steps\n${'Rake the fictional leaves. '.repeat(300)}` }], { isMeta: true });
const tool = (time, name, input, extra) => ({ type: 'assistant', timestamp: iso(time), sessionId: 'one', uuid: `row-${serial++}`,
  message: { role: 'assistant', content: [{ type: 'tool_use', id: `call-${serial++}`, name, input }] }, ...extra });
const skill = (time, name, extra) => tool(time, 'Skill', { skill: name }, extra);
const claude = (rows, name = 'one') => file(`.claude/projects/demo/${name}.jsonl`, rows);
const codex = (rows, name = 'two') => file(`.codex/sessions/${name}.jsonl`, rows);
const codexUser = (time, text, extra) => ({ type: 'response_item', timestamp: iso(time), payload: { type: 'message', role: 'user', content: [{ type: 'input_text', text }], ...extra } });
const cursorTurn = text => ({ role: 'user', message: { content: [{ type: 'text',
  text: `<timestamp>Monday, May 4, 2026, 3:10 PM (UTC+0)</timestamp>\n<user_query>\n${text}\n</user_query>` }] } });
const cursor = rows => file('.cursor/projects/demo/agent-transcripts/three/three.jsonl', rows);
const installed = (name, home = '.claude') => file(`${home}/skills/${name}/SKILL.md`);
const typed = (time, text, sessionId = 'one') => ({ display: text, timestamp: time, sessionId });

async function read(files) {
  const sent = [];
  const scorer = createScorer({ timeZone: 'UTC' });
  const facts = await collect(files, { year: 2026, timeZone: 'UTC', onMessage: message => { sent.push(message); scorer.onMessage(message); } });
  return { facts, report: scorer.finish(facts), human: sent.filter(({ author }) => author === 'human').map(({ text }) => text),
    calls: Object.fromEntries(facts.skills.top.map(({ name, count, inferred }) => [name, count - inferred])) };
}
const human = async (...rows) => (await read([claude(rows)])).human;

// Built from parts, so no scanner takes these fictional values for real ones.
const secret = ['v9Qm2Lc8Dt4Fk6Ns', 'W7p1Hr5Jx3Za0Be', 'Y8q2Lm4'].join('+');
const unsafe = ['https://vault.example.invalid/app', '/Users/mira/private/client-ledger.json', 'C:client-ledger.json', 'evidence.json',
  'mira-at-acme-example', 'vault_example', 'vault-example-invalid', 'vault_example_dev', '127.1', '0x7f000001',
  ['vaultsk', 'proj', 'demo-9567-zzzz-demo-window'].join('-'), 'k8s-Ab3d-Ef5g-Hi7j-Kl9m', 'sid_a1b2_c3d4_e5f6_g7h8',
  'mcp__Acme-Orchard__invoice', 'ops:12345v', secret, 'a1b2c3d', 'deadbeef00112233', 'C:\\garden\\plan', '../garden/plan:x',
  ['vault', 'x7Kq9mP2wL4'].join('-'), 'vault-acme-io'];

test('1, 3, 4: a name shaped like a secret, path or host becomes a neutral label in the report', async () => {
  for (const name of unsafe) {
    const { facts, report } = await read([claude([user(start, 'Go.'), skill(start + 1, name), tool(start + 2, 'Agent', { subagent_type: name })]),
      codex([{ type: 'event_msg', timestamp: iso(start), payload: { type: 'item_completed', item: { type: 'McpToolCall', id: 'x', server: name } } }])]);
    for (const [key, label] of [['skills', 'Skill 1'], ['connectors', 'Connector 1'], ['subagents', 'Subagent 1']]) {
      assert.deepEqual(facts[key].top.map(entry => entry.name), [label], `${key}: ${name}`);
      assert.deepEqual(report[key].top.map(entry => entry.name), [label], `${key}: ${name}`);
    }
    assert.ok(!JSON.stringify([facts, report]).includes('\\u0000'), name);
  }
});

test('1: a neutral label keeps its count, its rank and its own identity', async () => {
  const { facts } = await read([claude([user(start, 'Go.'), ...[1, 2, 3].map(at => skill(start + at, 'evidence.json')), skill(start + 9, 'tidy'), skill(start + 10, 'tidy'), skill(start + 11, 'ledger.csv')])]);
  assert.deepEqual(facts.skills.top.map(({ name, count }) => [name, count]), [['Skill 1', 3], ['tidy', 2], ['Skill 3', 1]]);
});

test('names of people and companies cannot be told apart by shape, so they show until names are hidden', async () => {
  for (const name of ['Mira Vale', 'connector-Mira-Vale', 'MiraVale-review', 'acme-orchard:invoice-sync', 'finance:Northwind-Orchard']) {
    const { report } = await read([claude([user(start, 'Go.'), skill(start + 1, name)])]);
    assert.equal(report.skills.top[0].name, name);
    assert.equal(displayReport({ ...report, namesHidden: true }).skills.top[0].name, 'Skill 1');
  }
});

test('5: machine briefs and blocks that the host adds are not the words of the user', async () => {
  assert.deepEqual(await human(user(start, '<worker-brief>Run the fictional daily report.</worker-brief>'),
    user(start + 1000, 'Please act.\n<environment_context>generated by host.</environment_context>'),
    user(start + 2000, [{ type: 'text', text: '<ide_opened_file>garden.txt</ide_opened_file>' }, { type: 'text', text: 'Water it.' }]),
    user(start + 3000, '[Request interrupted by user for tool use]')), ['Please act.', 'Water it.']);
  assert.deepEqual((await read([codex([codexUser(start, 'Please act.\n<environment_context>generated.</environment_context>')])])).human, ['Please act.']);
});

test('a comment that Claude relays from a page is a host message, because its instructions hide the words of the user', async () => {
  const relay = `[Artifact comment sent to Claude]\n\n${'Answer the comment under its thread. '.repeat(80)}\nMake the shed bigger.`;
  assert.deepEqual(await human(user(start, relay), user(start + 1000, 'Water the beds.'),
    user(start + 1500, relay.replace('comment sent', 'comments sent')),
    user(start + 2000, 'What does [Artifact comment sent to Claude] mean?')), ['Water the beds.', 'What does [Artifact comment sent to Claude] mean?']);
});

test('6: a sender named inside the payload or by the turn origin is a machine', async () => {
  assert.deepEqual((await read([codex([codexUser(start, 'agent text', { origin: { kind: 'agent' } }), codexUser(start + 1000, 'mine')])])).human, ['mine']);
  assert.deepEqual(await human(user(start, 'script', { turnOrigin: 'sdk', entrypoint: 'cli' }), user(start + 1000, 'peer', { turnOrigin: 'peer', entrypoint: 'claude-desktop' }),
    user(start + 2000, 'a prompt typed in Orca', { turnOrigin: 'sdk', entrypoint: 'orca' })), ['a prompt typed in Orca']);
});

test('7: only the words after a command count, never the wrapper, the skill text, shell output or a marked paste', async () => {
  const { human: words, report } = await read([claude([command(start, 'tidy', 'the old shed'), loads(start + 1, 'tidy'), command(start + 60_000, 'tidy'), loads(start + 60_001, 'tidy'),
    user(start + 120_000, '<bash-stdout>Generated shell output.</bash-stdout>'), user(start + 121_000, '<bash-input>ls</bash-input><bash-stdout>a b c d e f g</bash-stdout>'),
    user(start + 122_000, '<pasted_content>ERROR Generated log.</pasted_content>'),
    user(start + 123_000, 'Why this?\n<pasted_content id="x1">ERROR Generated log.</pasted_content id="x1">')])]);
  assert.deepEqual(words, ['the old shed', 'ls', 'Why this?']);
  assert.equal(report.habits.longestMessageWords, 3);
  assert.deepEqual(report.habits.messageLength, [{ month: '2026-05', messages: 3, avgWords: 2 }]);
  assert.deepEqual(report.skills.top.map(({ name, count }) => [name, count]), [['tidy', 2]]);
});

test('7: the tone model reads the words after a command and no skill text', async () => {
  const seen = [];
  const scorer = createScorer({ timeZone: 'UTC', keepText: true });
  await collect([claude([command(start, 'tidy', 'please rake the leaves'), loads(start + 1, 'tidy')])], { year: 2026, timeZone: 'UTC', onMessage: scorer.onMessage });
  await scorer.rate({ classify: async list => { seen.push(...list); return list.map(() => [1, 0, 0, 0, 0]); } });
  assert.deepEqual(seen, ['please rake the leaves']);
});

const brief = 'Read the fictional garden plan first and then repair the north fence before noon. Replace each broken board, count the spare nails, '
  + 'and write the total in the shed ledger. Do not paint the gate, because the owner has not picked a color. When the work is done, report the number of boards '
  + 'that you replaced, the number of nails that remain, and any part of the fence that still leans toward the pond or the old apple tree.';

test('a long prompt that an agent wrote first is not the words of the user', async () => {
  const writes = [user(start, 'Plan the fence work.'), tool(start + 1000, 'Write', { file_path: '/tmp/brief.txt', content: brief })];
  assert.deepEqual((await read([cursor([cursorTurn(brief)]), claude(writes)])).human, ['Plan the fence work.']);
  assert.deepEqual((await read([claude(writes), claude([user(start + 60_000, brief, { sessionId: 'x' })], 'x')])).human, ['Plan the fence work.']);
  const call = { type: 'response_item', timestamp: iso(start), payload: { type: 'function_call', name: 'send', arguments: JSON.stringify({ text: brief.replaceAll('. ', '.\n') }) } };
  assert.deepEqual((await read([codex([call]), claude([user(start + 60_000, brief)])])).human, []);
});

test('a long prompt stays with the user when the agent copied it later, or wrote something else', async () => {
  assert.deepEqual(await human(user(start, brief), tool(start + 1000, 'Write', { content: brief })), [brief]);
  assert.deepEqual(await human(tool(start, 'Write', { content: brief.split(' ').reverse().join(' ') }), user(start + 1000, brief)), [brief]);
  const quoted = `${brief.split('. ')[0]}. ${'I walked around the pond today and saw that every single lamp near the bridge was broken again by wind. '.repeat(3)}`;
  assert.equal((await human(tool(start, 'Write', { content: brief }), user(start + 1000, quoted))).length, 1);
});

test('8: history adds a prompt that a partial transcript does not hold', async () => {
  const transcript = claude([user(start, 'Recorded transcript turn')]);
  assert.deepEqual((await read([file('.claude/history.jsonl', [typed(start + 1000, 'Unique history-only prompt')]), transcript])).human.sort(),
    ['Recorded transcript turn', 'Unique history-only prompt']);
  assert.deepEqual((await read([file('.claude/history.jsonl', [typed(start + 1000, 'Other words here', null), typed(start, 'Recorded transcript turn', null)]), transcript])).human.sort(),
    ['Other words here', 'Recorded transcript turn']);
  // One recorded "continue" stands for one row, and a command matches its tagged copy.
  assert.equal((await read([file('.claude/history.jsonl', [typed(start, 'continue'), typed(start + 60_000, 'continue')]), claude([user(start, 'continue')])])).human.length, 2);
  assert.deepEqual((await read([file('.claude/history.jsonl', [typed(start, '/tidy the shed')]), claude([command(start + 9000, 'tidy', 'the shed')])])).human, ['the shed']);
});

test('9: two short replies in one second are two messages, and their copies are not', async () => {
  const rows = [user(start, 'yes'), user(start + 200, 'yes')];
  const copy = rows.map(row => ({ ...row, uuid: `${row.uuid}-copy`, sessionId: 'copy' }));
  assert.equal((await read([claude(rows)])).human.length, 2);
  assert.equal((await read([claude(rows), claude(copy, 'copy')])).human.length, 2);
  assert.equal((await read([claude(copy.slice(1), 'copy'), claude(rows)])).human.length, 2);
});

test('10: a command of the tool itself is not a skill with the same name, unless the host loads that skill', async () => {
  assert.deepEqual((await read([installed('review', '.codex'), codex([codexUser(start, '/review')])])).calls, {});
  for (const name of ['branch', 'review', 'plan', 'clear']) {
    assert.deepEqual((await read([installed(name), claude([command(start, name)])])).calls, {}, name);
  }
  assert.deepEqual((await read([installed('review'), claude([command(start, 'review'), loads(start + 1, 'review')])])).calls, { review: 1 });
  // The host printed an answer, so an unknown command was built in.
  assert.deepEqual((await read([installed('new-host-command'), claude([command(start, 'new-host-command'), user(start + 1, '<local-command-stdout>Done</local-command-stdout>')])])).calls, {});
});

test('10: each tool has its own documented commands', async () => {
  for (const [name, source] of [['recap', codex], ['worktree', codex], ['deep-research', cursor], ['remember', cursor]]) {
    const home = source === codex ? '.codex' : '.cursor';
    const row = source === codex ? codexUser(start, `/${name} now`) : cursorTurn(`/${name} now`);
    assert.deepEqual((await read([installed(name, home), source([row])])).calls, {}, name);
    assert.deepEqual((await read([installed(`my-${name}`, home), source([source === codex ? codexUser(start, `/my-${name} now`) : cursorTurn(`/my-${name} now`)])])).calls, { [`my-${name}`]: 1 }, name);
  }
});

test('11: one use that two rows or two files hold counts once', async () => {
  assert.deepEqual((await read([installed('tidy'), claude([user(start, '/tidy'), command(start, 'tidy')])])).calls, { tidy: 1 });
  const call = skill(start + 1000, 'tidy');
  const copy = { ...call, uuid: 'copy', sessionId: 'copy', message: { ...call.message, content: [{ ...call.message.content[0], id: 'new-id' }] } };
  const files = [claude([command(start, 'tidy'), loads(start + 1, 'tidy'), call]), claude([copy], 'copy')];
  assert.deepEqual((await read(files)).calls, { tidy: 1 });
  assert.deepEqual((await read(files.reverse())).calls, { tidy: 1 });
});

test('12: a note from the host does not split a command from its call', async () => {
  assert.deepEqual((await read([claude([command(start, 'tidy'), user(start + 1, '<system-reminder>Fictional note.</system-reminder>'), skill(start + 1000, 'tidy')])])).calls, { tidy: 1 });
});

test('13: only evidence for the same skill, in the same tool, proves a command', async () => {
  assert.deepEqual((await read([claude([command(start, 'made-up'), loads(start + 1, 'different/tidy')])])).calls, {});
  assert.deepEqual((await read([installed('tidy'), cursor([cursorTurn('/tidy the shed')])])).calls, {});
  assert.deepEqual((await read([claude([command(start, 'one:tidy'), loads(start + 1, 'tidy'), skill(start + 1000, 'two:tidy')])])).facts.skills.top.map(({ count }) => count), [2]);
  assert.deepEqual((await read([claude([user(start, 'Go.'), skill(start + 1, 'two:tidy'), command(start + 60_000, 'one:tidy')])])).calls, { 'two:tidy': 1 });
});

test('14: a sentence about a command tag is a message, not a use', async () => {
  const text = '<command-name>/tidy</command-name> is a tag that I want to discuss.';
  const { calls, human: words } = await read([installed('tidy'), claude([user(start, text)])]);
  assert.deepEqual([calls, words], [{}, [text]]);
});

test('review: a prompt that the user wrote first stays with the user when they send it again', async () => {
  const brief = Array.from({ length: 60 }, (_, index) => `fictional${index} shed${index * 7}`).join(' ');
  assert.deepEqual(await human(user(start, brief), tool(start + 60_000, 'Write', { content: brief }), user(start + 3_600_000, brief)), [brief, brief]);
});

test('review: a history row that only starts like a transcript turn is its own message', async () => {
  const history = file('.claude/history.jsonl', [typed(start + 60_000, 'please run the tests'), typed(start + 90_000, 'water the beds'), typed(start + 91_000, 'rake the leaves')]);
  const { human: texts } = await read([claude([user(start, 'please run the tests again with coverage'), user(start + 95_000, 'water the beds\nrake the leaves')]), history]);
  assert.deepEqual(texts.sort(), ['please run the tests', 'please run the tests again with coverage', 'water the beds\nrake the leaves']);
});

test('review: a later copy of a Codex prompt can show that an agent sent it', async () => {
  const event = { type: 'event_msg', timestamp: iso(start), payload: { type: 'user_message', message: 'Water the beds.' } };
  assert.deepEqual((await read([codex([event, codexUser(start + 10, 'Water the beds.', { origin: { kind: 'agent' } })])])).human, []);
  assert.deepEqual((await read([codex([event, codexUser(start + 10, 'Water the beds.')])])).human, ['Water the beds.']);
});

test('review: the store of agent text has a limit', () => {
  const row = index => ({ type: 'assistant', message: { role: 'assistant', content: [{ type: 'tool_use', input: { content: Array.from({ length: 200 }, (_, at) => `word${index}x${at}`).join(' ') } }] } });
  const written = createWritten({ limit: 50 });
  for (let index = 0; index < 20; index++) written.add(row(index), index);
  assert.ok(written.size > 0 && written.size <= 50);
});
