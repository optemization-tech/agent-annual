import assert from 'node:assert/strict';
import test from 'node:test';
import { topics, skillText, recommendations, selectableFacts } from '../learning/topics.mjs';

test('eight topics include three usable skill packs and five reading lists', () => {
  assert.equal(new Set(topics.map(topic => topic.id)).size, 8);
  const packs = topics.filter(topic => topic.pack);
  assert.equal(packs.length, 3);
  for (const topic of topics) {
    assert.ok(topic.refs.length >= (topic.pack ? 1 : 2));
    for (const [, url] of topic.refs) assert.equal(new URL(url).protocol, 'https:');
  }
  for (const { pack } of packs) {
    assert.match(pack.name, /^[a-z]+(?:-[a-z]+)+$/);
    assert.match(skillText(pack), /^---\nname: [a-z-]+\ndescription: ".+"\n---\n/);
    assert.match(skillText(pack), /## Exit check\n\n.+/);
  }
});

test('private strings, scores and invalid counts stay out of selectable facts', () => {
  const report = {
    year: 2026,
    setup: { skills: 0, agents: null, hooks: 1.5, rules: -3, connectors: 2, memory: 'PRIVATE' },
    sources: [{ name: 'PRIVATE', first: 'PRIVATE' }],
    topSkills: [{ name: 'PRIVATE', count: 5 }],
    warnings: ['PRIVATE'],
    habits: { messages: 12, observations: ['PRIVATE'] },
    judgment: { score: 99, verdict: 'PRIVATE' },
    persona: { name: 'PRIVATE' },
  };
  assert.deepEqual(selectableFacts(report), [
    ['Skills in setup', 0], ['Connectors in setup', 2], ['Your messages', 12], ['Tools with history', 1],
  ]);
  assert.deepEqual(selectableFacts(), []);
});

test('recommendations change with setup and have a sparse fallback', () => {
  assert.equal(recommendations()[0][0], 'skills');
  assert.deepEqual(recommendations({ setup: { connectors: 3, hooks: 2 } }).map(pick => pick[0]), ['security', 'harness']);
  assert.equal(recommendations({ setup: { memory: 2 } })[0][0], 'memory');
});
