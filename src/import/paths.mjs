const homes = { '.claude': 'Claude Code', '.codex': 'Codex', '.cursor': 'Cursor' };

export function classify(path) {
  const parts = path.replaceAll('\\', '/').split('/').filter(Boolean);
  let root = parts.length - 1;
  while (root >= 0 && !Object.hasOwn(homes, parts[root])) root--;
  if (root < 0 || parts.includes('..')) return;
  const source = homes[parts[root]];
  const relative = parts.slice(root + 1).join('/');
  const file = parts.at(-1);

  if (relative === 'history.jsonl' && source !== 'Cursor') {
    return { source, kind: 'history' };
  }
  const transcript = {
    'Claude Code': /^projects\/.*\.jsonl$/,
    Codex: /^(?:sessions|archived_sessions)\/.*\.(?:jsonl(?:\.zst|\.zstd)?|zst|zstd)$/,
    Cursor: /^projects\/[^/]+\/agent-transcripts\/.*\.(?:jsonl|txt)$/,
  }[source];
  if (transcript.test(relative)) {
    // Subagent logs repeat the parent's brief, so they supply tool calls only.
    const delegated = parts.slice(root).includes('subagents') || file.startsWith('agent-');
    if (delegated && file.endsWith('.txt')) return;
    return { source, kind: delegated ? 'delegated' : file.endsWith('.txt') ? 'unsupported' : 'transcript',
      compressed: /\.z(?:st|std)$/.test(file) };
  }
  if (/^skills\/.+\/SKILL\.md$/.test(relative)) return { source, kind: 'skills' };
  if (/^agents\/.+\.md$/.test(relative)) return { source, kind: 'agents' };
  if (/^(?:CLAUDE|AGENTS)\.md$|^rules\/.+\.(?:md|mdc)$/.test(relative)) {
    return { source, kind: 'rules' };
  }
  if (/^(?:memory\/|projects\/.*\/memory\/).+\.md$/.test(relative)) {
    return { source, kind: 'memory' };
  }
  if (/^(?:settings(?:\.local)?\.json|\.?mcp\.json|config\.toml)$/.test(relative)) {
    return { source, kind: 'config', file };
  }
}
