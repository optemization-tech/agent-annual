import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chmod, mkdir, mkdtemp, readdir, realpath, symlink, utimes, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { rateTone, prepareTone, skipWarning, wantsTone } from '../bin/agent-annual.mjs';
import { createScorer } from '../src/score/index.mjs';
import { downloadModel } from '../src/tone/model.mjs';
import { verdictFindings } from '../web/findings.mjs';
import { walk } from '../src/import/node.mjs';

const facts = {
  schemaVersion: 2, year: 2026, sources: [],
  setup: { skills: null, agents: null, connectors: null, hooks: null, rules: null, memory: null },
  skills: { top: [], used: 0, installed: null, neverUsed: null },
  connectors: { top: [], used: 0, configured: null, neverCalled: null, unnamedCalls: 0, unnamedServers: 0 },
  subagents: { top: [], used: 0, mostInOneSession: null },
  hooks: { count: 0, events: [], topEvent: null, drop: false },
  rules: { count: 0, busiestMonth: null, drop: false }, memory: { count: 0, busiestMonth: null, drop: false },
  warnings: [],
};

function scorerWithMessages() {
  const scorer = createScorer({ keepText: true });
  for (let index = 0; index < 80; index++) scorer.onMessage({ text: `a fictional message ${index}`, author: 'human' });
  return scorer;
}

test('model load and rate failures replace the download prompt, and close errors are harmless', async () => {
  for (const load of [async () => { throw new Error('private detail'); }, async () => ({
    classify: async () => { throw new Error('private detail'); },
    close: async () => { throw new Error('close detail'); },
  })]) {
    const scorer = scorerWithMessages();
    const lines = [];
    await rateTone(scorer, { load, log: line => lines.push(line) });
    const report = scorer.finish(facts);
    assert.equal(verdictFindings(report.judgment).reason, 'The tone model could not finish, so there is no score.');
    assert.doesNotMatch(verdictFindings(report.judgment).reason, /--tone/u);
    assert.equal(lines.at(-1), 'The tone model could not finish. Your recap will show the verdicts without a score.');
    if (lines.length === 2) assert.equal(lines[0], 'Rating your messages on this computer. A large history can take several minutes.');
  }
});

test('the score needs the experimental flag, and --tone says that it is not released', () => {
  const lines = [];
  const log = line => lines.push(line);
  assert.equal(wantsTone({}, log), false);
  assert.equal(wantsTone({ 'no-tone': true }, log), false);
  assert.equal(wantsTone({ 'experimental-tone': true }, log), true);
  assert.deepEqual(lines, []);
  assert.equal(wantsTone({ tone: true }, log), false);
  assert.deepEqual(lines, ['The Judgment Day score is not released yet. Your recap will show the verdicts without a score.']);
});

test('the command never names the flag, the model or a download to a normal user', async () => {
  const command = fileURLToPath(new URL('../bin/agent-annual.mjs', import.meta.url));
  const root = await realpath(await mkdtemp(join(tmpdir(), 'annual-tone-')));
  const run = (...args) => new Promise((resolve, reject) => {
    // A cache folder with nothing in it, so a model on this computer has no effect.
    const child = spawn(process.execPath, [command, ...args], { env: { ...process.env, HOME: root, XDG_CACHE_HOME: root } });
    let output = '';
    for (const stream of [child.stdout, child.stderr]) stream.on('data', chunk => {
      output += chunk;
      if (/Press Ctrl\+C/.test(output)) child.kill();
    });
    child.on('error', reject);
    child.on('exit', () => resolve(output));
  });
  try {
    await mkdir(join(root, '.claude'));
    const [help, plain, asked] = await Promise.all([run('--help'), run('--yes', '--no-open', '--root', join(root, '.claude')),
      run('--yes', '--no-open', '--tone', '--root', join(root, '.claude'))]);
    assert.match(help, /^Usage:/);
    assert.match(plain, /Open the private Annual/);
    assert.match(asked, /score is not released yet[^]*Open the private Annual/);
    for (const output of [help, plain, asked]) assert.doesNotMatch(output, /tone|model|download/i);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('failed approved downloads notify the scorer path, while refusal does not', async () => {
  let failed = 0;
  const result = await prepareTone({ choice: true, installed: async () => false,
    download: async () => { throw new Error('Could not download the tone model.'); }, onFail: () => failed++,
    log: () => {} });
  assert.equal(result, false);
  assert.equal(failed, 1);
  await prepareTone({ interactive: true, installed: async () => false, ask: async () => false,
    onFail: () => { failed++; }, log: () => {} });
  assert.equal(failed, 1);
  const scorer = scorerWithMessages();
  scorer.failTone('download');
  assert.equal(scorer.finish(facts).judgment.coverage,
    'The tone model could not be downloaded, so there is no score. Run the command again to retry.');
});

test('walk skips unreadable folders and linked or missing roots', async (t) => {
  if (process.getuid?.() === 0) return t.skip('root can read chmod 000 folders');
  const parent = await mkdtemp(join(tmpdir(), 'annual-walk-'));
  const root = join(parent, '.claude');
  const blocked = join(root, 'projects', 'blocked');
  try {
    await mkdir(join(root, 'projects', 'ok'), { recursive: true });
    await mkdir(blocked, { recursive: true });
    await writeFile(join(root, 'history.jsonl'), '');
    await writeFile(join(root, 'projects', 'ok', 'chat.jsonl'), '');
    await chmod(blocked, 0o000);
    const skips = [];
    const files = [];
    const actualRoot = await realpath(root);
    for await (const file of walk([actualRoot], { onSkip: skip => skips.push(skip) })) files.push(file.path);
    assert.equal(files.length, 2);
    assert.deepEqual(skips.map(({ reason }) => reason), ['unreadable']);
  } finally {
    await chmod(blocked, 0o700).catch(() => {});
    await rm(parent, { recursive: true, force: true });
  }
  const linkedParent = await mkdtemp(join(tmpdir(), 'annual-link-'));
  try {
    const target = join(linkedParent, '.claude');
    const link = join(linkedParent, 'linked');
    await mkdir(target);
    await symlink(target, link);
    const skips = [];
    const files = [];
    for await (const file of walk([link, join(linkedParent, 'missing')], { onSkip: skip => skips.push(skip) })) files.push(file);
    assert.deepEqual(files, []);
    assert.deepEqual(skips.map(({ reason }) => reason), ['link']);
  } finally { await rm(linkedParent, { recursive: true, force: true }); }
});

test('skip warnings contain no paths', () => {
  assert.equal(skipWarning({ path: '/tmp/.claude/projects/nope', reason: 'unreadable' }), 'Claude Code: could not open a folder.');
  assert.equal(skipWarning({ path: '/tmp/.codex', reason: 'link' }), 'Codex: the history folder is a link, so it was not read.');
  assert.equal(skipWarning({ path: '/tmp/custom', reason: 'link' }), 'Agent history: the history folder is a link, so it was not read.');
});

function tinyModel() {
  const body = Buffer.from('fictional model');
  return { body, model: { source: 'example.com/model', revision: 'abc', bytes: body.length,
    files: [{ name: 'model.onnx', path: 'onnx/model.onnx', bytes: body.length,
      sha256: createHash('sha256').update(body).digest('hex') }] } };
}

test('download cleanup removes old partials, keeps fresh ones, and reports network failures', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'annual-download-'));
  try {
    const old = join(directory, 'old.part');
    const fresh = join(directory, 'fresh.part');
    await writeFile(old, 'old'); await writeFile(fresh, 'fresh');
    const now = Date.now();
    await utimes(old, new Date(now - 11 * 60_000), new Date(now - 11 * 60_000));
    await utimes(fresh, new Date(now), new Date(now));
    const { model } = tinyModel();
    await assert.rejects(downloadModel({ directory, model, request: async () => { throw new TypeError('offline'); } }),
      error => error.message === 'Could not download the tone model. Check your internet connection.' && Boolean(error.cause));
    assert.equal((await readdir(directory)).includes('old.part'), false);
    assert.equal((await readdir(directory)).includes('fresh.part'), true);
    assert.equal((await readdir(directory)).some(name => name.endsWith('.part') && name !== 'fresh.part'), false);
  } finally { await rm(directory, { recursive: true, force: true }); }
});

test('download body failures are network errors and leave no new partial', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'annual-stream-'));
  try {
    const { body, model } = tinyModel();
    const stream = new ReadableStream({
      start(controller) { controller.enqueue(body.subarray(0, 4)); controller.error(new TypeError('broken body')); },
    });
    await assert.rejects(downloadModel({ directory, model, request: async () => ({ ok: true, body: stream }) }),
      /Could not download the tone model\. Check your internet connection\./u);
    assert.deepEqual(await readdir(directory), []);
  } finally { await rm(directory, { recursive: true, force: true }); }
});

test('a file error with a misleading path never reaches the user', async () => {
  const parent = await mkdtemp(join(tmpdir(), 'annual-status-checksum-'));
  try {
    const { body, model } = tinyModel();
    // A folder stands where the file goes, so the last step fails.
    await mkdir(join(parent, 'model.onnx', 'full'), { recursive: true });
    await assert.rejects(downloadModel({ directory: parent, model, request: async () => new Response(body) }),
      error => error.message === 'Could not save the tone model on this computer.' && error.cause.message.includes('status'));
    assert.deepEqual(await readdir(parent), ['model.onnx']);
    await assert.rejects(downloadModel({ directory: parent, model, request: async () => new Response('gone', { status: 404 }) }),
      /failed with status 404/);
    await assert.rejects(downloadModel({ directory: parent, model, request: async () => new Response('other bytes!!!!') }),
      /did not match its checksum/);
  } finally { await rm(parent, { recursive: true, force: true }); }
});

test('an unreadable history root is reported, not fatal', async (t) => {
  if (process.getuid?.() === 0) return t.skip('root can read chmod 000 folders');
  const root = await realpath(await mkdtemp(join(tmpdir(), 'annual-root-')));
  try {
    await chmod(root, 0o000);
    const skips = [];
    for await (const file of walk([root], { onSkip: skip => skips.push(skip.reason) })) assert.fail(file.path);
    assert.deepEqual(skips, ['unreadable']);
  } finally {
    await chmod(root, 0o700);
    await rm(root, { recursive: true, force: true });
  }
});
