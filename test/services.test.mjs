import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash, randomBytes, webcrypto } from 'node:crypto';
import test from 'node:test';
import { createHandler } from '../src/services/handler.mjs';
import { comparisonResult, createStorage } from '../src/services/storage.mjs';
import { comparisonPayload, createServices, publicationOptions, validPublication } from '../web/services.mjs';

const endpoint = 'https://annual.example/api/annual';
const origin = 'http://127.0.0.1:4321';
const report = {
  year: 2026, habits: { messages: 42, observations: ['fake-private-token'] },
  setup: { skills: 4 }, judgment: { score: 86, verdict: 'fake-raw-verdict' },
  skills: { top: [{ name: 'imagegen' }, { name: 'fake-client-skill' }] },
};
const template = readFileSync(new URL('../web/public.html', import.meta.url), 'utf8');

function fixture(overrides = {}) {
  const entries = new Map();
  const limits = new Set();
  const store = {
    async add(entry) {
      if (limits.has(entry.rate) || entries.has(entry.digest)) return false;
      limits.add(entry.rate);
      entries.set(entry.digest, entry);
      return true;
    },
    async comparison(payload) {
      const group = [...entries.values()].filter((entry) => entry.action === 'compare'
        && entry.payload.year === payload.year && entry.payload.version === payload.version);
      return comparisonResult(group.length, group.filter((entry) => entry.payload.messages <= payload.messages).length);
    },
    async publication(id) {
      return [...entries.values()].find((entry) => entry.action === 'publish' && entry.id === id)?.payload;
    },
    async remove(hash) {
      entries.delete(hash);
    },
  };
  const config = {
    origin: 'https://annual.example', rateSecret: 'fictional-test-rate-key-not-for-production',
    loopback: true, compare: true, publish: true, ...overrides,
  };
  return { entries, store, handle: createHandler({ store, config, pageTemplate: template }) };
}

function send(handle, action, payload, options = {}) {
  const headers = {
    Origin: origin,
    'Content-Type': 'application/json',
    'x-vercel-forwarded-for': '192.0.2.1',
    'Annual-Removal-Key': randomBytes(24).toString('base64url'),
    ...options.headers,
  };
  return handle(new Request(endpoint + '?action=' + action, {
    method: 'POST', headers, body: options.raw ?? JSON.stringify(payload),
  }));
}

test('private mode has no services and client builds only allowlisted fields', () => {
  assert.deepEqual(createServices(report), {});
  assert.deepEqual(comparisonPayload(report), {
    version: 2, year: 2026, messages: 42, scoreBand: 4, skillIds: ['imagegen'],
  });
  assert.deepEqual(publicationOptions(report), [['messages', 42], ['skills', 4], ['verdict', 86]]);
  assert.equal(validPublication({ version: 1, year: 2026, name: 'Fictional', cards: { messages: 42 } }), true);
});

test('strict comparison validation rejects extra fields, private IDs, bad ranges and large bodies', async () => {
  const { handle, entries } = fixture();
  const payload = comparisonPayload(report);
  for (const invalid of [
    { ...payload, name: 'fake-private-token' }, { ...payload, skillIds: ['fake-client-skill'] },
    { ...payload, messages: -1 }, { ...payload, scoreBand: 5 },
    { ...payload, year: 1999 }, { ...payload, version: 1 },
    { ...payload, skillIds: ['imagegen', 'imagegen'] },
  ]) assert.equal((await send(handle, 'compare', invalid)).status, 400);
  assert.equal((await send(handle, 'compare', payload, { raw: 'x'.repeat(4097) })).status, 413);
  assert.equal((await send(handle, 'compare', payload, { headers: { Origin: 'https://bad.example' } })).status, 403);
  assert.equal((await send(handle, 'compare', payload, { headers: { 'Annual-Removal-Key': 'bad' } })).status, 400);
  assert.equal(entries.size, 0);
});

test('version 1 comparisons are refused and groups never mix versions', async () => {
  const { handle, entries, store } = fixture();
  const payload = comparisonPayload(report);
  const oldPayload = { ...payload, version: 1 };
  assert.equal((await send(handle, 'compare', oldPayload)).status, 400);
  assert.equal(entries.size, 0);

  for (let i = 0; i < 20; i++) entries.set('old-' + i, { action: 'compare', payload: oldPayload });
  entries.set('current', { action: 'compare', payload });
  assert.equal(await store.comparison(payload), null);
});

test('comparison suppression, rate limits, group separation and withdrawal', async () => {
  const { handle, store } = fixture();
  const payload = comparisonPayload(report);
  let removeKey;
  for (let i = 1; i <= 20; i++) {
    const ip = '192.0.2.' + i;
    const response = await send(handle, 'compare', payload, { headers: { 'x-vercel-forwarded-for': ip } });
    assert.equal(response.status, 201);
    const result = await response.json();
    assert.deepEqual(result.comparison, i < 20 ? null : { percentile: 100 });
    removeKey = new URL(result.deleteUrl).hash.slice(1);
  }
  assert.equal((await send(handle, 'compare', payload)).status, 429);
  assert.equal(await store.comparison({ ...payload, year: 2025 }), null);
  const removal = await handle(new Request(endpoint + '?action=remove#' + removeKey));
  assert.equal(removal.status, 200);
  assert.doesNotMatch(await removal.text(), new RegExp(removeKey));
  assert.deepEqual(await store.comparison(payload), { percentile: 100 });
  assert.equal((await send(handle, 'delete', { token: removeKey })).status, 204);
  assert.equal(await store.comparison(payload), null);
  assert.equal((await send(handle, 'delete', { token: removeKey })).status, 204);
});

test('publication displays selected cards and a private token removes only that page', async () => {
  const { handle, entries } = fixture();
  const payload = { version: 1, year: 2026, name: "Fictional O'Name", cards: { messages: 42 } };
  assert.equal((await send(handle, 'publish', { ...payload, version: 2 })).status, 400);
  assert.equal((await send(handle, 'publish', { ...payload, name: '<script>' })).status, 400);
  assert.equal((await send(handle, 'publish', { ...payload, cards: { observations: 'secret' } })).status, 400);
  assert.equal((await send(handle, 'compare', comparisonPayload(report))).status, 201);
  const response = await send(handle, 'publish', payload);
  assert.equal(response.status, 201);
  const { pageUrl, deleteUrl } = await response.json();
  const key = new URL(deleteUrl).hash.slice(1);
  assert.ok(entries.has(createHash('sha256').update(key).digest('hex')));
  assert.ok(!JSON.stringify([...entries]).includes(key));
  const page = await handle(new Request(pageUrl));
  const html = await page.text();
  assert.equal(page.headers.get('X-Robots-Tag'), 'noindex, nofollow, noarchive');
  assert.equal(page.headers.get('Cache-Control'), 'no-store');
  assert.match(html, /Fictional O&#39;Name/u);
  assert.match(html, /Human messages/u);
  assert.doesNotMatch(html, /Judgment Day|fake-raw-verdict/u);
  assert.equal((await send(handle, 'delete', { token: key })).status, 204);
  assert.equal((await handle(new Request(pageUrl))).status, 404);
  assert.equal(entries.size, 1);
});

test('conditional flags and missing storage fail closed', async () => {
  const { handle } = fixture({ compare: false, publish: false });
  assert.equal((await send(handle, 'compare', comparisonPayload(report))).status, 503);
  const disabled = createHandler({ config: {} });
  assert.equal((await disabled(new Request(endpoint))).status, 503);
});

test('storage binds values and rolls back the rate slot when entry creation fails', async () => {
  const steps = [];
  const db = {
    async beginTransaction() { steps.push('begin'); },
    async execute(sql, args) {
      steps.push([sql, args]);
      if (sql.startsWith('INSERT INTO annual_entries')) {
        throw Object.assign(Error('duplicate'), { code: 'ER_DUP_ENTRY' });
      }
    },
    async rollback() { steps.push('rollback'); },
    release() { steps.push('release'); },
  };
  const store = createStorage({ getConnection: async () => db });
  const payload = { version: 1, year: 2026, name: "Fictional O'Name", cards: { messages: 42 } };
  assert.equal(await store.add({
    action: 'publish', payload, id: 'test-id', digest: 'test-digest', rate: 'test-rate', day: '2026-12-25',
  }), false);
  assert.equal(steps[0], 'begin');
  assert.deepEqual(steps[1][1], ['test-rate', '2026-12-25']);
  assert.equal(steps[2][1][6], JSON.stringify(payload));
  assert.ok(!steps[2][0].includes(payload.name));
  assert.deepEqual(steps.slice(3), ['rollback', 'release']);
});

test('opening either consent dialog makes zero requests until explicit form submission', async (t) => {
  class Node {
    children = [];
    listeners = {};
    dataset = {};
    constructor(tag) { this.tag = tag; this.value = ''; this.checked = false; }
    append(...nodes) { this.children.push(...nodes); }
    prepend(node) { this.children.unshift(node); }
    setAttribute() {}
    showModal() {}
    addEventListener(event, handler) { this.listeners[event] = handler; }
    querySelectorAll(tag) {
      return this.children.flatMap((node) => [
        ...(node.tag === tag ? [node] : []), ...node.querySelectorAll(tag),
      ]);
    }
  }
  const meta = { content: endpoint, dataset: { compare: 'on', publish: 'on' } };
  const body = new Node('body');
  const oldDocument = globalThis.document;
  const oldDialog = globalThis.HTMLDialogElement;
  globalThis.document = { querySelector: () => meta, createElement: (tag) => new Node(tag), body };
  globalThis.HTMLDialogElement = Node;
  t.after(() => {
    globalThis.document = oldDocument;
    globalThis.HTMLDialogElement = oldDialog;
  });

  if (!globalThis.crypto) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, 'crypto');
    Object.defineProperty(globalThis, 'crypto', { configurable: true, value: webcrypto });
    t.after(() => {
      if (previous) Object.defineProperty(globalThis, 'crypto', previous);
      else delete globalThis.crypto;
    });
  }

  const fetch = t.mock.method(globalThis, 'fetch', async () =>
    new Response(JSON.stringify({ comparison: null }), { status: 201 }));
  const live = { ...report, namesHidden: false };
  const callbacks = createServices(live);
  // The user can hide names after the report loads.
  live.namesHidden = true;
  callbacks.compare();
  callbacks.publish();
  assert.equal(fetch.mock.callCount(), 0);
  const [compareForm, publishForm] = body.querySelectorAll('form');
  assert.equal(publishForm.querySelectorAll('button')[0].disabled, true);
  assert.equal(publishForm.querySelectorAll('input').slice(2).every((input) => !input.checked), true);
  await compareForm.listeners.submit({ preventDefault() {} });
  assert.equal(fetch.mock.callCount(), 1);
  const [url, options] = fetch.mock.calls[0].arguments;
  assert.equal(url.href, endpoint + '?action=compare');
  assert.deepEqual(JSON.parse(options.body), { ...comparisonPayload(report), skillIds: [] });
  assert.match(options.headers['Annual-Removal-Key'], /^[A-Za-z0-9_-]{32}$/u);
});
