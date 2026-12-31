import { createClock } from './clock.mjs';
import { createFindings } from './findings.mjs';
import { connectorName, safeName, skillName } from './names.mjs';
import { classify } from './paths.mjs';
import { cursorTime, toolCalls } from './tools.mjs';
import { decompress } from './zstd.mjs';

// These describe the dates found. Nothing was lost.
const partOfYear = 'activity covers part of the year.';
const quietMonths = 'no activity records for one or more months within the observed dates.';
const tools = ['Claude Code', 'Codex', 'Cursor'];

// Keeps the warnings that lower a number on screen: data that was lost, from a
// tool that is shown.
export function lostHistory({ warnings, sources }) {
  const hidden = tools.filter(tool => !sources.some(({ name }) => name === tool));
  return warnings.filter(warning => !warning.endsWith(partOfYear) && !warning.endsWith(quietMonths) &&
    !hidden.some(tool => warning.includes(tool)));
}

export const cursorMissingDates = 'Some Cursor messages have no date, so they are not counted.';

const maxLine = 4 * 1024 * 1024;
export const schemaVersion = 2;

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

// Hosts wrap the context they add in tags such as <environment_context>.
// Typed commands and pasted text also arrive in tags, but a person sent them.
const injected = /orca_session_id:|\borca orchestration (?:ask|check|reply|send)\b|^\s*<(?!command-|bash-|pasted_)(?:skill|[a-z]+(?:[_-][a-z]+)+)[\s>]/;

// Newer Claude Code rows say who sent a turn. Trust that over the text.
function sentByMachine(row) {
  if (row.isSynthetic || row.isCompactSummary || row.hostSaysNotTyped || row.promptSource === 'system') return true;
  // Scripts that use the SDK can label their own prompts as human.
  if (typeof row.entrypoint === 'string' && row.entrypoint.startsWith('sdk-')) return true;
  if (row.origin?.kind) return row.origin.kind !== 'human';
  if (['host_synthetic', 'auto_continuation'].includes(row.turnOrigin)) return true;
  return row.turnOrigin === 'sdk' && row.entrypoint === 'claude-desktop';
}

function authorOf(message, row, source, delegated, automated) {
  if (message.role === 'assistant') return 'agent';
  const evidence = message.evidence.author ?? row.author;
  if (delegated || evidence === 'agent') return 'agent';
  if (automated || evidence === 'unknown' || sentByMachine(row) || (source !== 'Cursor' && injected.test(message.text)) ||
      /^(?:\s*<(?:user_instructions|environment_context|system-reminder|local-command-|task-notification)|\s*# AGENTS\.md|\s*(?:You are working inside Orca|You are a dispatched worker|=== (?:TASK|CLI COMMANDS) ===)|\s*\/)/im.test(message.text)) {
    return 'unknown';
  }
  return 'human';
}

function applyConfig(input, file, setup, source, findings) {
  const connector = value => {
    const name = connectorName(value);
    if (name) findings.configured(name);
  };
  if (file === 'config.toml') {
    const names = new Set();
    for (const match of input.matchAll(/^\s*\[mcp_servers\.(?:"([^"]+)"|'([^']+)'|([\w-]+))\s*\]/gm)) {
      names.add(match[1] ?? match[2] ?? match[3]);
    }
    for (const name of names) connector(name);
    return;
  }
  const config = JSON.parse(input || '{}');
  if (!config || typeof config !== 'object') return;
  for (const name of Object.keys(config.mcpServers ?? {})) connector(name);
  for (const [event, matchers] of Object.entries(config.hooks ?? {})) {
    if (!Array.isArray(matchers)) continue;
    for (const matcher of matchers) {
      if (!Array.isArray(matcher?.hooks)) continue;
      for (const hook of matcher.hooks) {
        const key = hash(JSON.stringify([source, event, matcher.matcher, hook]));
        if (setup.hooks.has(key)) continue;
        setup.hooks.add(key);
        findings.hook(event);
      }
    }
  }
}

// A history file repeats prompts that transcripts also hold. Read it last, when
// the sessions with a transcript are known.
async function* historyLast(files) {
  const held = [];
  for await (const file of files) {
    if (classify(file.path)?.kind === 'history') held.push(file);
    else yield file;
  }
  yield* held;
}

const nearby = [-5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5];

export async function collect(files, { year, timeZone, onMessage = () => {} }) {
  const clock = createClock(timeZone);
  const findings = createFindings();
  const stats = new Map();
  const warnings = new Set();
  const setup = Object.fromEntries(
    ['skills', 'agents', 'hooks', 'rules', 'memory'].map(name => [name, new Set()])
  );
  const measured = new Set();
  const seen = new Set();
  const transcribed = new Set();
  const typedAt = new Set();

  function record({ id, ...call }, at, session, fallback) {
    const time = at instanceof Date ? at : dateOf(at);
    if (!time || !Number.isFinite(time.getTime())) return;
    const { year: calledIn, month } = clock(time);
    if (calledIn === year) findings.call(call, { id: hash(id ?? fallback), month, session: hash(String(session)) });
  }

  for await (const file of historyLast(files)) {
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
      if (kind === 'skills') {
        const name = skillName(file.path.split(/[\\/]/).at(-2));
        if (name) findings.installed(name);
      }
      continue;
    }

    let session = file.path.split(/[\\/]/).at(-1).replace(/\.z(?:st|std)$/, '');
    const thread = /[\\/]agent-transcripts[\\/]([^\\/]+)/.exec(file.path)?.[1].replace(/\.jsonl$/, '');
    let delegated = false;
    let automated = false;
    let identified = false;
    let cursorClock;
    let position = 0;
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
        position++;
        // Skip parsing for subagent rows that cannot hold a tool call or a date.
        if (kind === 'delegated' && !/"tool_use"|<timestamp>/.test(next.value)) continue;
        let row;
        try {
          row = JSON.parse(next.value);
        } catch {
          warnings.add(`${source}: skipped malformed history records.`);
          continue;
        }
        if (!row || typeof row !== 'object') continue;
        if (row.type === 'session_meta') {
          const origin = row.payload?.source;
          const spawn = origin?.subagent?.thread_spawn;
          if (spawn) record({ kind: 'subagent', name: safeName(spawn.agent_role || 'default'), id: row.payload.id },
            row.timestamp ?? row.payload.timestamp, spawn.parent_thread_id);
          // A forked session repeats its parent's header after its own.
          if (identified) continue;
          identified = true;
          session = row.payload?.id ?? session;
          delegated = Boolean(origin?.subagent || origin === 'subagent');
          const thread = row.payload?.thread_source;
          automated = origin === 'exec' || row.payload?.originator === 'acpx' || (typeof thread === 'string' && thread !== 'user');
          continue;
        }

        if (source === 'Cursor') cursorClock = cursorTime(row) ?? cursorClock;
        if (kind !== 'history') {
          for (const call of toolCalls(row, source)) {
            record(call, source === 'Cursor' ? cursorClock : row.timestamp ?? row.message?.timestamp,
              thread ?? row.sessionId ?? row.session_id ?? session, `${file.path}:${position}:${call.position}`);
          }
        }
        if (kind === 'delegated') continue;

        const message = normalize(row, source, kind);
        if (!message) continue;
        if (row.origin?.kind === 'human' && typeof message.text === 'string') {
          // The host can put a reminder in front of a message a person typed.
          const typed = message.text.replace(/^(?:\s*<system-reminder>[^]*?<\/system-reminder>)+/, '');
          if (typed.trim()) message.text = typed;
        }
        const command = message.role === 'user' &&
          /^\s*<command-(?:name|message)>[^]*?<command-name>\/?([^<]+)<\/command-name>|^\s*<command-name>\/?([^<]+)</.exec(message.text);
        if (command) record({ kind: 'typed', name: skillName(command[1] ?? command[2]) }, message.at, session, `${file.path}:${position}`);
        const hasText = typeof message.text === 'string' && message.text.trim();
        if (!hasText) continue;
        const time = dateOf(message.at);
        const ambiguousCursorDate = source === 'Cursor' && typeof message.at === 'string' &&
          !/(?:Z|[+-]\d{2}:?\d{2})$/i.test(message.at);
        if (!time || !Number.isFinite(time.getTime()) || ambiguousCursorDate) {
          warnings.add(source === 'Cursor'
            ? cursorMissingDates
            : `${source}: skipped messages without valid dates.`);
          continue;
        }
        const sessionId = message.session ?? (kind === 'history' ? undefined : session);
        const sessionKey = hash(String(sessionId));
        const second = Math.floor(time / 1000);
        const author = authorOf(message, row, source, delegated, automated);
        if (kind === 'history') {
          // The two copies can differ in time and in text, such as a paste, so
          // match them by session. Old rows have no session, only a time.
          if (sessionId ? transcribed.has(`${source}:${sessionKey}`)
            : nearby.some(offset => typedAt.has(`${source}:${second + offset}`))) continue;
        } else if (message.role === 'user') {
          transcribed.add(`${source}:${sessionKey}`);
          if (author === 'human') typedAt.add(`${source}:${second}`);
        }
        const local = clock(time);
        if (local.year !== year) continue;
        const at = time.toISOString();
        const fingerprint = hash(message.text.trim());
        if (message.variant && previous && message.variant !== previous.variant &&
            fingerprint === previous.fingerprint && Math.abs(time - previous.time) <= 5000) {
          previous = undefined;
          continue;
        }
        if (message.variant) previous = { variant: message.variant, fingerprint, time };
        const contentKey = `${source}:${message.role}:${second}:${fingerprint}`;
        const idKey = message.id && `${source}:id:${hash(String(message.id))}`;
        const copies = seenContent(stats, source);
        const matching = copies.get(contentKey) ?? new Map();
        const duplicate = (idKey && seen.has(idKey)) ||
          (matching.size > 0 && !matching.has(kind)) ||
          (!idKey && matching.get(kind)?.has(sessionKey));
        if (idKey) seen.add(idKey);
        if (duplicate) continue;
        if (!matching.has(kind)) matching.set(kind, new Set());
        matching.get(kind).add(sessionKey);
        copies.set(contentKey, matching);

        const entry = stats.get(source);
        if (!entry.first || local.date < entry.first) entry.first = local.date;
        if (!entry.last || local.date > entry.last) entry.last = local.date;
        entry.messages++;
        entry.days.add(local.date);
        entry.months.add(local.month);
        if (sessionId) entry.sessions.add(sessionKey);
        onMessage({ text: message.text, at, source, author,
          ...(sessionId ? { session: `${source}:${sessionKey}` } : {}) });
      }
    } finally {
      await records.return();
    }
    if (kind === 'config' && !oversized && !readFailed && config.trim()) {
      try {
        applyConfig(config, type.file, setup, source, findings);
        measured.add('connectors');
        if (type.file.startsWith('settings')) measured.add('hooks');
      } catch {
        warnings.add(`${source}: skipped invalid setup settings.`);
      }
    }
  }

  for (const [source, entry] of stats) {
    if (entry.first.slice(5, 10) !== '01-01' || entry.last.slice(5, 10) !== '12-31') {
      warnings.add(`${source}: ${partOfYear}`);
    }
    const firstMonth = Number(entry.first.slice(5, 7)) - 1;
    const lastMonth = Number(entry.last.slice(5, 7)) - 1;
    if (entry.months.size < lastMonth - firstMonth + 1) {
      warnings.add(`${source}: ${quietMonths}`);
    }
  }

  const counts = Object.fromEntries(Object.entries(setup).map(([name, values]) => [
    name, measured.has(name) ? values.size : null,
  ]));
  // Name-level counts, so a skill or server shared by two tools counts once.
  if (counts.skills !== null) counts.skills = findings.installedCount;
  counts.connectors = measured.has('connectors') ? findings.configuredCount : null;

  return {
    schemaVersion,
    year,
    sources: [...stats].sort(([a], [b]) => a.localeCompare(b)).map(([name, entry]) => ({
      name, first: entry.first, last: entry.last, sessions: entry.sessions.size,
      messages: entry.messages, days: entry.days.size,
    })),
    setup: counts,
    ...findings.finish({ hooksRead: measured.has('hooks'), connectorsRead: measured.has('connectors'), counts }),
    warnings: [...warnings].sort(),
  };
}

function seenContent(stats, source) {
  if (!stats.has(source)) {
    stats.set(source, { messages: 0, sessions: new Set(), days: new Set(), months: new Set(), copies: new Map() });
  }
  return stats.get(source).copies;
}
