import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { serve } from '../bin/agent-annual.mjs';
import { collect } from '../src/import/index.mjs';
import { classify } from '../src/import/paths.mjs';
import { coverage } from '../web/entry.mjs';

test('uses the selected agent folder even inside a worktree', () => {
  assert.equal(classify('/example/.claude/worktrees/distribution/.codex/history.jsonl').source, 'Codex');
});

test('uses the elapsed UTC date range across all dated sources', () => {
  const source = (first, last = first) => ({ first, last });
  assert.equal(coverage({ sources: [] }), 'empty');
  assert.equal(coverage({ sources: [source('2026-02-01T00:00:00Z')] }), 'confirm');
  assert.equal(coverage({ sources: [source('2026-11-30T23:59:00Z', '2026-12-01T00:01:00Z')] }), 'confirm');
  assert.equal(coverage({
    sources: [source('2026-12-01T00:01:00Z'), source('2026-11-30T23:59:00Z')],
  }), 'confirm');
  assert.equal(coverage({ sources: [source('2026-11-01', '2026-12-01')] }), 'confirm');
  assert.equal(coverage({ sources: [source('2026-11-01', '2026-12-02')] }), 'ready');
  assert.equal(coverage({ sources: [source('2026-12-01'), source('2026-02-01')] }), 'ready');
});

test('loads a fictional Codex archive with portable Zstandard support', async () => {
  const bytes = Buffer.from(
    'KLUv/SCGnQMAUgcaHVBtdYO29Ww83IJXS0oB9yCfEWsFCyWy84VRVVXV02TCGgTc4xyg5pzWLJgi4RDNA7FWYAarlTd6Ui50kpUTdeNFHtKLVmb8B/z6K/PGfFlfBOvL6gjflAsd08qRhG5ClrJWb5SmKwECAC1SC6QIUQ==',
    'base64',
  );
  const messages = [];
  const facts = await collect([{
    path: '.codex/archived_sessions/example.jsonl.zst',
    stream: () => new Blob([bytes]).stream(),
  }], { year: 2026, onMessage: message => messages.push(message) });
  assert.equal(facts.sources[0].messages, 1);
  assert.equal(messages[0].text, 'FICTIONAL_PRIVATE_TOKEN_4829');
  assert.ok(!JSON.stringify(facts).includes(messages[0].text));
});

test('serves only allowlisted assets behind the loopback token', async () => {
  const { url, server } = await serve({ demo: true, marker: '</script>' });
  try {
    const response = await fetch(url);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.match(response.headers.get('content-security-policy'), /connect-src 'none'/);
    assert.match(await response.text(), /"marker":"\\u003c\/script>"/);
    assert.equal((await fetch(new URL('/entry.mjs', url))).status, 404);
    assert.equal((await fetch(new URL('entry.mjs', url))).status, 200);
    assert.equal((await fetch(new URL('learning/topics.mjs', url))).status, 200);
    assert.equal((await fetch(new URL('entry.mjs', url), { method: 'POST' })).status, 404);
  } finally {
    server.closeAllConnections?.();
    await new Promise(resolve => server.close(resolve));
  }
});

test('the README installs this version, and the release notes describe it', async () => {
  const read = path => readFile(new URL(`../${path}`, import.meta.url), 'utf8');
  const { version } = JSON.parse(await read('package.json'));
  const lock = JSON.parse(await read('package-lock.json'));
  assert.deepEqual([lock.version, lock.packages[''].version], [version, version]);
  const readme = await read('README.md');
  const links = [...readme.matchAll(/releases\/(?:download|tag)\/(\S+?)(?=[\s)])/g)].map(match => match[1]);
  assert.deepEqual(new Set(links), new Set([`v${version}/agent-annual-${version}.tgz`, `v${version}`]));
  assert.equal(links.length, 5);
  const command = readme.match(/^npx .*--tone.*$/m)?.[0] ?? '';
  assert.match(command, new RegExp(`v${version.replaceAll('.', '\\.')}/`));
  const notes = await read('docs/release-notes.md');
  assert.equal(notes.match(/^## (\S+)/m)?.[1], version);
  assert.match(notes, /`--tone`/);
});
