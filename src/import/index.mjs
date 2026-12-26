import { classify } from './paths.mjs';
import { decompress } from './zstd.mjs';

export const cursorMissingDates = 'Cursor: some messages lack reliable dates and were excluded.';

const maxLine = 4 * 1024 * 1024;
const publicSkills = new Set([
  'imagegen', 'openai-docs', 'skill-creator', 'skill-installer', 'pdf',
  'spreadsheet', 'doc', 'playwright',
]);

async function* lines(stream, oversized) {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let pending = '';
  let dropping = false;
  let done = false;
  try {
    while (!done) {
      const next = await reader.read();
      done = next.done;
      const chunk = done ? decoder.decode() : decoder.decode(next.value, { stream: true });
      let start = 0;
      for (;;) {
        const end = chunk.indexOf('\n', start);
        const fragment = chunk.slice(start, end < 0 ? undefined : end);
        if (!dropping && pending.length + fragment.length > maxLine) {
          oversized();
          pending = '';
          dropping = true;
        }
        if (!dropping) pending += fragment;
        if (end < 0) break;
        if (!dropping && pending.trim()) yield pending;
        pending = '';
        dropping = false;
        start = end + 1;
      }
    }
    if (!dropping && pending.trim()) yield pending;
  } finally {
    if (!done) await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

function textOf(content) {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return '';
  return content.filter(part => ['text', 'input_text', 'output_text'].includes(part?.type))
    .map(part => typeof part.text === 'string' ? part.text : '').join('\n');
}

function dateOf(value) {
  if (typeof value === 'number') return new Date(Math.abs(value) < 1e11 ? value * 1000 : value);
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(value)) return new Date(value);
}

function hash(text) {
  let first = 2166136261;
  let second = 5381;
  for (let index = 0; index < text.length; index++) {
    const code = text.charCodeAt(index);
    first = Math.imul(first ^ code, 16777619);
    second = Math.imul(second, 33) ^ code;
  }
  return `${text.length}:${first}:${second}`;
}

function normalize(row, source, kind) {
  if (kind === 'history') {
    return { role: 'user', text: row.display ?? row.text, at: row.timestamp ?? row.ts,
      session: row.sessionId ?? row.session_id, evidence: row };
  }
  const payload = row.payload;
  if (source === 'Codex') {
    if (row.type === 'event_msg' && payload?.type === 'user_message') {
      return { role: 'user', text: payload.message, at: row.timestamp, evidence: payload,
        variant: 'event' };
    }
    if (row.type !== 'response_item' || payload?.type !== 'message') return;
  }
  const item = source === 'Codex' ? payload : row.message ?? row;
  const role = item.role ?? row.role ?? row.type;
  if (role !== 'user' && role !== 'assistant') return;
  if (row.isMeta || row.isSidechain) return;
  return { role, text: textOf(item.content), at: row.timestamp ?? item.timestamp ?? row.createdAt,
    session: row.sessionId ?? row.session_id, id: item.id ?? row.uuid ?? row.id,
    evidence: item, blocks: item.content, variant: source === 'Codex' && role === 'user' ? 'response' : undefined };
}

function authorOf(message, row, delegated) {
  if (message.role === 'assistant') return 'agent';
  const evidence = message.evidence.author ?? row.author;
  if (delegated || evidence === 'agent') return 'agent';
  if (evidence === 'unknown' || row.isSynthetic ||
      /^(?:\s*<(?:user_instructions|environment_context|system-reminder|local-command-|task-notification)|\s*# AGENTS\.md|\s*(?:You are working inside Orca|=== (?:TASK|CLI COMMANDS) ===)|\s*\/)/im.test(message.text)) {
    return 'unknown';
  }
  return 'human';
}

function applyConfig(input, file, setup, source) {
  if (file === 'config.toml') {
    const names = new Set();
    for (const match of input.matchAll(/^\s*\[mcp_servers\.(?:"([^"]+)"|'([^']+)'|([\w-]+))\s*\]/gm)) {
      names.add(match[1] ?? match[2] ?? match[3]);
    }
    for (const name of names) setup.connectors.add(hash(source + name));
    return;
  }
  const config = JSON.parse(input || '{}');
  if (!config || typeof config !== 'object') return;
  for (const name of Object.keys(config.mcpServers ?? {})) setup.connectors.add(hash(source + name));
  for (const [event, matchers] of Object.entries(config.hooks ?? {})) {
    if (!Array.isArray(matchers)) continue;
    for (const matcher of matchers) {
      if (!Array.isArray(matcher?.hooks)) continue;
      for (const hook of matcher.hooks) {
        setup.hooks.add(hash(JSON.stringify([source, event, matcher.matcher, hook])));
      }
    }
  }
}

export async function collect(files, { year, onMessage = () => {} }) {
  const stats = new Map();
  const warnings = new Set();
  const setup = Object.fromEntries(
    ['skills', 'agents', 'connectors', 'hooks', 'rules', 'memory'].map(name => [name, new Set()])
  );
  const measured = new Set();
  const skills = new Map();
  const seen = new Set();
  const skillCalls = new Set();
  let agentMessages = 0;

  for await (const file of files) {
    const type = classify(file.path);
    if (!type) continue;
    const { source, kind } = type;
    if (kind === 'unsupported') {
      warnings.add(`${source}: unsupported transcript format.`);
      continue;
    }
    if (Object.hasOwn(setup, kind)) {
      setup[kind].add(hash(file.path));
      measured.add(kind);
      continue;
    }

    let session = file.path.split(/[\\/]/).at(-1).replace(/\.z(?:st|std)$/, '');
    let delegated = false;
    let previous;
    let config = '';
    let oversized = false;
    let readFailed = false;
    let stream;
    try {
      stream = file.stream();
      if (type.compressed) stream = await decompress(stream);
    } catch {
      if (stream && !stream.locked) await stream.cancel().catch(() => {});
      warnings.add(`${source}: could not open an input file.`);
      continue;
    }

    const records = lines(stream, () => {
      oversized = true;
      warnings.add(`${source}: an input record exceeded the size limit.`);
    });
    try {
      for (;;) {
        let next;
        try {
          next = await records.next();
        } catch {
          readFailed = true;
          warnings.add(`${source}: could not read an input file.`);
          break;
        }
        if (next.done) break;
        if (kind === 'config') {
          if (config.length + next.value.length >= maxLine) oversized = true;
          if (!oversized) config += next.value + '\n';
          continue;
        }
        let row;
        try {
          row = JSON.parse(next.value);
        } catch {
          warnings.add(`${source}: skipped malformed history records.`);
          continue;
        }
        if (!row || typeof row !== 'object') continue;
        if (row.type === 'session_meta') {
          session = row.payload?.id ?? session;
          const origin = row.payload?.source;
          delegated = Boolean(origin?.subagent || origin === 'subagent');
          continue;
        }

        const message = normalize(row, source, kind);
        if (!message) continue;
        const hasText = typeof message.text === 'string' && message.text.trim();
        const blocks = message.role === 'assistant' && Array.isArray(message.blocks)
          ? message.blocks.filter(block => block?.type === 'tool_use' && block.name === 'Skill')
          : [];
        if (!hasText && !blocks.length) continue;
        const time = dateOf(message.at);
        const ambiguousCursorDate = source === 'Cursor' && typeof message.at === 'string' &&
          !/(?:Z|[+-]\d{2}:?\d{2})$/i.test(message.at);
        if (!time || !Number.isFinite(time.getTime()) || ambiguousCursorDate) {
          warnings.add(source === 'Cursor'
            ? cursorMissingDates
            : `${source}: skipped messages without valid dates.`);
          continue;
        }
        if (time.getUTCFullYear() !== year) continue;
        for (const block of blocks) {
          const skill = block.input?.skill;
          if (!publicSkills.has(skill) || typeof block.id !== 'string') continue;
          const key = `${source}:${hash(block.id)}`;
          if (skillCalls.has(key)) continue;
          skillCalls.add(key);
          skills.set(skill, (skills.get(skill) ?? 0) + 1);
        }
        if (!hasText) continue;
        const at = time.toISOString();
        const author = authorOf(message, row, delegated);
        const fingerprint = hash(message.text.trim());
        if (message.variant && previous && message.variant !== previous.variant &&
            fingerprint === previous.fingerprint && Math.abs(time - previous.time) <= 5000) {
          previous = undefined;
          continue;
        }
        if (message.variant) previous = { variant: message.variant, fingerprint, time };
        const sessionId = message.session ?? (kind === 'history' ? undefined : session);
        const contentKey = `${source}:${message.role}:${Math.floor(time / 1000)}:${fingerprint}`;
        const idKey = message.id && `${source}:id:${hash(String(message.id))}`;
        const copies = seenContent(stats, source);
        const matching = copies.get(contentKey) ?? new Map();
        const sessionKey = hash(String(sessionId));
        const duplicate = (idKey && seen.has(idKey)) ||
          (matching.size > 0 && !matching.has(kind)) ||
          (!idKey && matching.get(kind)?.has(sessionKey));
        if (idKey) seen.add(idKey);
        if (duplicate) continue;
        if (!matching.has(kind)) matching.set(kind, new Set());
        matching.get(kind).add(sessionKey);
        copies.set(contentKey, matching);

        const entry = stats.get(source);
        if (!entry.first || at < entry.first) entry.first = at;
        if (!entry.last || at > entry.last) entry.last = at;
        entry.messages++;
        entry.days.add(at.slice(0, 10));
        entry.months.add(time.getUTCMonth());
        if (sessionId) entry.sessions.add(hash(String(sessionId)));
        if (author === 'agent') agentMessages++;
        if (source !== 'Claude Code' && message.role === 'user' && author !== 'agent') {
          const skill = /^\/([\w-]+)(?:\s|$)/.exec(message.text.trim())?.[1];
          if (publicSkills.has(skill)) skills.set(skill, (skills.get(skill) ?? 0) + 1);
        }
        onMessage({ text: message.text, at, source, author });
      }
    } finally {
      await records.return();
    }
    if (kind === 'config' && !oversized && !readFailed && config.trim()) {
      try {
        applyConfig(config, type.file, setup, source);
        measured.add('connectors');
        if (type.file.startsWith('settings')) measured.add('hooks');
      } catch {
        warnings.add(`${source}: skipped invalid setup settings.`);
      }
    }
  }

  for (const [source, entry] of stats) {
    if (entry.first.slice(5, 10) !== '01-01' || entry.last.slice(5, 10) !== '12-31') {
      warnings.add(`${source}: activity covers part of the year.`);
    }
    const firstMonth = Number(entry.first.slice(5, 7)) - 1;
    const lastMonth = Number(entry.last.slice(5, 7)) - 1;
    if (entry.months.size < lastMonth - firstMonth + 1) {
      warnings.add(`${source}: no activity records for one or more months within the observed dates.`);
    }
  }

  return {
    year,
    sources: [...stats].sort(([a], [b]) => a.localeCompare(b)).map(([name, entry]) => ({
      name, first: entry.first, last: entry.last, sessions: entry.sessions.size,
      messages: entry.messages, days: entry.days.size,
    })),
    setup: Object.fromEntries(Object.entries(setup).map(([name, values]) => [
      name, measured.has(name) ? values.size : null,
    ])),
    topSkills: [...skills].sort(([a, x], [b, y]) => y - x || a.localeCompare(b))
      .map(([name, count]) => ({ name, count })),
    agentMessages,
    warnings: [...warnings].sort(),
  };
}

function seenContent(stats, source) {
  if (!stats.has(source)) {
    stats.set(source, { messages: 0, sessions: new Set(), days: new Set(), months: new Set(), copies: new Map() });
  }
  return stats.get(source).copies;
}
