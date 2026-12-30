import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { prepareTone } from '../bin/agent-annual.mjs';
import { createScorer } from '../src/score/index.mjs';
import { ladder } from '../src/score/ladder.mjs';
import { MODEL_SIZE, combine, createTone, toneScore } from '../src/score/tone.mjs';
import { labels } from '../src/tone/head.mjs';
import { MODEL, downloadModel, hasModel, loadClassifier, threadCount } from '../src/tone/model.mjs';
import { ownWords, pieces } from '../src/tone/text.mjs';
import { sparse } from '../web/demo-data.mjs';
import { trainingSet } from '../training/tone-examples.mjs';
import { criticism, existing, final, heldOut, independent, reviewed } from './fixtures/tone.mjs';

const { schemaVersion, year, sources, setup, skills, connectors, subagents, hooks, rules, memory, warnings } = sparse;
const facts = { schemaVersion, year, sources, setup, skills, connectors, subagents, hooks, rules, memory, warnings };
const sure = (label, confidence = 0.96) =>
  labels.map((name) => name === label ? confidence : (1 - confidence) / (labels.length - 1));
// A stand-in for the model. Each text names its own label.
const fake = { classify: async (texts) => texts.map((text) => sure(text.split(' ')[0], text.includes('maybe') ? 0.4 : 0.96)) };

async function rate(counts) {
  const tone = createTone({ keepText: true });
  let total = 0;
  for (const [text, count] of Object.entries(counts)) for (let i = 0; i < count; i++, total++) tone.add(text);
  await tone.rate(fake);
  return tone.finish(total);
}

test('own words exclude code, quotes, logs, letters, chats and mail', () => {
  for (const { text, label } of existing) if (label !== 'aside') assert.ok(ownWords(text), text);
  for (const text of [
    '"Please help."', '> Stop!', '```\nPlease fix this.\n```', '<log>\nthanks\n</log>', '!!!',
    'Ash: did you see the new menu\nWren: yes, thank you!',
    'commit 9f2c1ab\nAuthor: Wren Ash\n\n    fix the damn test',
    'Traceback (most recent call last):\n  File "a.py", line 2, in <module>\n    main()\nKeyError: \'id\'',
  ]) assert.equal(ownWords(text), '', text);
  assert.equal(ownWords('Can you answer this?\n\nHi Kit,\n\nThank you for the keys.\n\nBest,\nRowan'), 'Can you answer this?');
  assert.equal(ownWords('Why is this failing?\n\n```\nError: no file\n```'), 'Why is this failing?');
  assert.equal(ownWords('Reply to this.\nFrom: Kit <kit@example.com>\nSubject: Keys\n\nI am furious.'), 'Reply to this.');
});

test('long messages split at sentences and keep both ends', () => {
  const dictated = Array.from({ length: 200 }, (_, i) => `word${i}`).join(' ');
  const cut = pieces(dictated);
  assert.equal(cut.skipped, 0);
  assert.equal(cut.list.join(' ').split(/\s+/u).length, 200);
  assert.ok(cut.list.every((piece) => piece.split(/\s+/u).length <= 60 && piece.length <= 400));
  const long = pieces(Array.from({ length: 900 }, (_, i) => `word${i}`).join(' '));
  assert.equal(long.list.length, 6);
  assert.ok(long.skipped > 0);
  assert.ok(long.list[0].startsWith('word0 ') && long.list.at(-1).endsWith('word899'));
  assert.ok(pieces('文'.repeat(1000)).list.every((piece) => piece.length <= 400));
  assert.deepEqual(pieces(''), { list: [], skipped: 0 });
});

test('a message takes the label of its clearest piece and abstains when unsure', () => {
  assert.equal(combine([]), 'aside');
  assert.equal(combine([sure('aside')]), 'aside');
  assert.equal(combine([sure('aside'), sure('curt')]), 'curt');
  assert.equal(combine([sure('neutral'), sure('neutral'), sure('frustrated')]), 'frustrated');
  assert.equal(combine([sure('neutral'), sure('frustrated', 0.75), sure('neutral')]), 'neutral');
  assert.equal(combine([sure('warm', 0.72), sure('frustrated', 0.78)]), 'warm');
  assert.equal(combine([sure('warm', 0.4)]), 'unsure');
  assert.equal(combine([sure('frustrated', 0.75)]), 'unsure');
  assert.equal(combine([sure('warm', 0.6)]), 'warm');
});

test('verdict tiers cover every score once and the score follows its stated rule', () => {
  assert.ok(ladder.length >= 5 && ladder.length <= 7);
  for (let score = 0; score <= 100; score++) {
    assert.equal(ladder.filter(({ min, max }) => score >= min && score <= max).length, 1);
  }
  assert.equal(toneScore({ warm: 0, curt: 0, frustrated: 0 }, 100), 60);
  assert.equal(toneScore({ warm: 30, curt: 0, frustrated: 5 }, 100), 80);
  assert.equal(toneScore({ warm: 0, curt: 100, frustrated: 0 }, 100), 35);
  assert.equal(toneScore({ warm: 100, curt: 0, frustrated: 0 }, 100), 100);
  assert.equal(toneScore({ warm: 0, curt: 0, frustrated: 100 }, 100), 0);
});

test('a score needs fifty rated messages and both coverage gates', async () => {
  const cases = [
    [{ 'neutral a': 49 }, null],
    [{ 'neutral a': 50 }, 60],
    [{ 'neutral a': 60, 'neutral maybe': 40 }, 60],
    [{ 'neutral a': 59, 'neutral maybe': 41 }, null],
    [{ 'neutral a': 50, 'aside a': 450 }, 60],
    [{ 'neutral a': 50, 'aside a': 451 }, null],
  ];
  for (const [counts, expected] of cases) {
    const result = await rate(counts);
    assert.equal(result.score, expected, JSON.stringify(counts));
    assert.equal(result.verdict, expected === null ? null : 'Mostly Harmless');
    assert.equal(result.tier, expected === null ? null : 3);
    assert.equal(result.ladder.length, ladder.length);
  }
});

test('without the model the ladder shows, no text is kept and no score appears', async () => {
  const scorer = createScorer();
  for (let i = 0; i < 80; i++) scorer.onMessage({ text: 'warm fixture-private-x019', author: 'human' });
  const { judgment } = scorer.finish(facts);
  assert.equal(judgment.score, null);
  assert.equal(judgment.messageTones, null);
  assert.equal(judgment.ladder.length, ladder.length);
  let received;
  await scorer.rate({ classify: async (texts) => { received = texts; return []; } });
  assert.deepEqual(received, []);
});

test('rated reports carry counts only and never use the word cue', async () => {
  const scorer = createScorer({ keepText: true });
  for (let i = 0; i < 80; i++) scorer.onMessage({ text: `warm fixture-private-x019 ${i}`, author: 'human', source: 'Codex', at: '2026-05-10T12:00:00Z' });
  scorer.onMessage({ text: 'warm from an agent', author: 'agent' });
  await scorer.rate(fake);
  const report = scorer.finish(facts);
  assert.equal(report.judgment.score, 100);
  assert.equal(report.judgment.messageTones.kind, 80);
  assert.deepEqual(report.judgment.messageTones.months, [{ month: '2026-05', rated: 80, kind: 80, frustrated: 0 }]);
  assert.deepEqual(report.judgment.messageTones.tools, [{ name: 'Codex', rated: 80, kind: 80, frustrated: 0 }]);
  assert.doesNotMatch(JSON.stringify(report), /fixture-private|\bcues?\b/iu);
});

test('the model download needs its own approval', async () => {
  const run = async (options) => {
    const lines = [];
    let downloads = 0;
    const ready = await prepareTone({ installed: async () => false, log: (line) => lines.push(line),
      download: async () => { downloads++; }, ask: assert.fail, ...options });
    return { ready, downloads, text: lines.join('\n') };
  };
  const refused = await run({ interactive: true, ask: async () => false });
  assert.deepEqual([refused.ready, refused.downloads], [false, 0]);
  for (const detail of [MODEL.name, MODEL.source, '135 MB', MODEL.license]) assert.ok(refused.text.includes(detail));
  const unattended = await run({ interactive: false });
  assert.deepEqual([unattended.ready, unattended.downloads], [false, 0]);
  assert.deepEqual((await run({ interactive: true, ask: async () => true })).downloads, 1);
  assert.deepEqual((await run({ interactive: false, choice: true })).downloads, 1);
  assert.deepEqual(await run({ choice: false }), { ready: false, downloads: 0, text: '' });
  const failed = await run({ choice: true, download: async () => { throw new Error('Offline.'); } });
  assert.equal(failed.ready, false);
});

test('a download installs only files that match their size and checksum', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'annual-tone-'));
  try {
    const body = Buffer.from('fictional model');
    const model = { source: 'example.com/model', revision: 'abc', bytes: body.length, files: [
      { name: 'model.onnx', path: 'onnx/model.onnx', bytes: body.length, sha256: createHash('sha256').update(body).digest('hex') },
    ] };
    const requests = [];
    const serve = (bytes, status = 200) => async (url) => { requests.push(url); return new Response(bytes, { status }); };
    for (const request of [serve('fictional modem'), serve('short'), serve(`${body} and more`), serve('gone', 404)]) {
      await assert.rejects(downloadModel({ directory, model, request }));
      assert.deepEqual(await readdir(directory), []);
      assert.equal(await hasModel(directory, model), false);
    }
    await downloadModel({ directory, model, request: serve(body) });
    assert.equal(await hasModel(directory, model), true);
    assert.equal(requests.at(-1), 'https://example.com/model/resolve/abc/onnx/model.onnx');
  } finally {
    await rm(directory, { recursive: true });
  }
  assert.equal(`${Math.round(MODEL.bytes / 1e6)} MB`, MODEL_SIZE);
  assert.equal(MODEL.files.reduce((sum, { bytes }) => sum + bytes, 0), MODEL.bytes);
  assert.deepEqual([threadCount(1), threadCount(8), threadCount(64)], [1, 4, 8]);
});

test('the browser bundle leaves out the model runtime', async () => {
  const bundle = await readFile(new URL('../dist/entry.mjs', import.meta.url), 'utf8');
  assert.doesNotMatch(bundle, /InferenceSession|huggingface\.co/u);
});

test('training text stays apart from the longer test messages', () => {
  const plain = (text) => text.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, '').trim();
  const trained = new Set(trainingSet().map(({ text }) => plain(text)));
  for (const { text } of [...existing, ...heldOut, ...reviewed, ...independent, ...criticism, ...final]) {
    if (text.split(/\s+/u).length > 3) assert.ok(!trained.has(plain(text)), text);
  }
});

const ready = await hasModel();
test('the local model agrees with fictional labels', { skip: ready ? false : 'The tone model is not on this computer.' }, async () => {
  const classifier = await loadClassifier();
  try {
    // Lowest share that must agree, and most messages wrongly called frustrated.
    for (const [rows, floor, limit] of [[existing, 0.75, 1], [heldOut, 0.85, 1], [final, 0.8, 4], [criticism, 0.6, 8]]) {
      const parts = rows.map(({ text }) => pieces(ownWords(text)).list);
      const rated = await classifier.classify(parts.flat());
      let next = 0;
      const seen = parts.map((list) => combine(list.map(() => rated[next++])));
      const agree = rows.filter(({ label }, i) => label === seen[i]).length;
      assert.ok(agree / rows.length >= floor, `${agree} of ${rows.length}`);
      const harsh = rows.filter(({ label }, i) => label !== 'frustrated' && seen[i] === 'frustrated').length;
      assert.ok(harsh <= limit, `${harsh} messages wrongly called frustrated`);
    }
  } finally {
    await classifier.close();
  }
});
