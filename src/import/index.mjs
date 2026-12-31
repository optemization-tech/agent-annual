import { createClock } from './clock.mjs';
import { createFindings } from './findings.mjs';
import { hash } from './hash.mjs';
import { connectorName, orHidden, safeName, sameSkill, skillKey, skillName } from './names.mjs';
import { classify } from './paths.mjs';
import { cursorTime, toolCalls } from './tools.mjs';
import { isControl, typedCommand } from './typed.mjs';
import { canonical, isCopy, isHostText, linesOf, ownWords, withoutHostBlocks } from './words.mjs';
import { createWritten } from './written.mjs';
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

// One message can hold parts from the host next to the words of the user.
function userText(content) {
  if (!Array.isArray(content)) return textOf(content);
  const own = content.filter(part => typeof part?.text !== 'string' || !isHostText(part.text));
  return textOf(own).trim() ? textOf(own) : textOf(content);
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
  return { role, text: role === 'user' ? userText(item.content) : textOf(item.content), at: row.timestamp ?? item.timestamp ?? row.createdAt,
    session: row.sessionId ?? row.session_id, id: item.id ?? row.uuid ?? row.id,
    evidence: item, blocks: item.content, variant: source === 'Codex' && role === 'user' ? 'response' : undefined };
}

// Orca puts its brief anywhere in a message, so check every line for it.
const orcaBrief = /orca_session_id:|\borca orchestration (?:ask|check|reply|send)\b|^\s*(?:You are working inside Orca|You are a dispatched worker|=== (?:TASK|CLI COMMANDS) ===)/im;

// Newer Claude Code rows say who sent a turn. Trust that over the text.
function sentByMachine(row) {
  if (!row || typeof row !== 'object') return false;
  if (row.isSynthetic || row.isCompactSummary || row.hostSaysNotTyped || row.promptSource === 'system') return true;
  // Scripts that use the SDK can label their own prompts as human.
  if (typeof row.entrypoint === 'string' && row.entrypoint.startsWith('sdk-')) return true;
  if (row.origin?.kind) return row.origin.kind !== 'human';
  // Orca sends what a person types through the SDK, so "sdk" says nothing there.
  if (row.turnOrigin === 'sdk') return row.entrypoint !== 'orca';
  return typeof row.turnOrigin === 'string' && row.turnOrigin !== 'human';
}

function senderOf(message, row, delegated, automated) {
  if (message.role === 'assistant') return 'agent';
  const evidence = message.evidence.author ?? row.author;
  if (delegated || evidence === 'agent') return 'agent';
  return automated || evidence === 'unknown' || sentByMachine(row) || sentByMachine(message.evidence) ||
    isHostText(message.text) || orcaBrief.test(message.text) || orcaBrief.test(textOf(message.blocks)) ? 'unknown' : 'human';
}

// Cursor wraps each prompt in a time stamp and a tag.
const cursorText = text => /<user_query>\s*([^]*?)\s*<\/user_query>/.exec(text)?.[1] ??
  text.replace(/^\s*<timestamp>[^<]*<\/timestamp>\s*/, '');

function applyConfig(input, file, setup, source, findings) {
  const connector = value => {
    const name = orHidden(connectorName(value), value);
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
const MINUTE = 60_000;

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
  const copies = new Map();
  const turns = new Map();
  const commands = new Map();
  const written = createWritten();
  const held = [];

  // A copied file repeats messages, so the second "yes" in it matches the second
  // "yes" in the first file. Within one file, only an id tells two apart.
  function isDuplicate(contentKey, idKey, file, isCommand) {
    const known = idKey && seen.has(idKey);
    if (idKey) seen.add(idKey);
    if (known) return true;
    const entry = copies.get(contentKey) ?? { file, count: 0, most: 0 };
    copies.set(contentKey, entry);
    if (entry.file !== file) {
      entry.most = Math.max(entry.most, entry.count);
      entry.count = 0;
      entry.file = file;
    }
    if (entry.count && (!idKey || isCommand)) return true;
    entry.count++;
    return entry.count <= entry.most;
  }

  // Looks for the transcript turn that this history row repeats. One turn stands
  // for one row, so a second "continue" is only a copy of a second turn.
  function isTranscribed(source, sessionKey, row) {
    const near = sessionKey ? turns.get(`${source}:${sessionKey}`) ?? []
      : nearby.flatMap(offset => turns.get(`${source}:at:${row.second + offset}`) ?? []);
    const same = near.filter(turn => turn.text === row.text);
    const free = same.find(turn => !turn.used);
    if (free) free.used = true;
    return Boolean(free) || same.some(turn => Math.abs(turn.second - row.second) <= 5) ||
      near.some(turn => turn.text !== row.text && isCopy(row, turn));
  }

  function record({ id, ...call }, at, session, fallback) {
    const time = at instanceof Date ? at : dateOf(at);
    if (!time || !Number.isFinite(time.getTime())) return;
    const { year: calledIn, month } = clock(time);
    if (calledIn !== year) {
      if (call.kind === 'skill' && call.name) findings.confirm(call.name, call.source);
    } else findings.call(call, { id: hash(id ?? fallback), copyId: call.copyId && hash(call.copyId), month, session: hash(String(session)) });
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
        const folder = file.path.split(/[\\/]/).at(-2);
        findings.installed(orHidden(skillName(folder), folder), source);
      }
      continue;
    }

    let session = file.path.split(/[\\/]/).at(-1).replace(/\.z(?:st|std)$/, '');
    const thread = /[\\/]agent-transcripts[\\/]([^\\/]+)/.exec(file.path)?.[1].replace(/\.jsonl$/, '');
    let delegated = false;
    let automated = false;
    let identified = false;
    let cursorClock;
    let typed; // The command that the current turn started with.
    let latest; // The same, until the agent answers.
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
          if (spawn) record({ kind: 'subagent', name: orHidden(safeName(spawn.agent_role || 'default'), spawn.agent_role), id: row.payload.id },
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
            const at = source === 'Cursor' ? cursorClock : row.timestamp ?? row.message?.timestamp;
            // The user typed this skill in the same turn, so it is one use.
            const command = typed && call.kind === 'skill' && call.name && sameSkill(call.name, typed.name) ? typed : undefined;
            // A copied row can have a new id, but it keeps its time.
            const copyId = source === 'Claude Code' && call.kind === 'skill' && `${call.name}:${at}:${call.position}`;
            record({ ...call, source, command, copyId, file }, at,
              thread ?? row.sessionId ?? row.session_id ?? session, `${file.path}:${position}:${call.position}`);
          }
          // Cursor stamps the minute, so its call can be as late as the end of it.
          const at = source === 'Cursor' ? cursorClock && cursorClock.getTime() + MINUTE : dateOf(row.timestamp)?.getTime();
          if (at) written.add(row, at);
        }
        if (kind === 'delegated') continue;

        // The row after a command shows what it was. The host loads the folder of
        // a skill there, or prints what a command of the tool itself answered.
        if (latest && row.type === 'user') {
          const after = textOf(row.message?.content);
          const folder = row.isMeta && /^\s*Base directory for this skill:\s*(.+)/.exec(after)?.[1].trim().split(/[\\/]/).at(-1);
          if (folder && skillKey(folder) === latest.key) latest.loaded = true;
          if (/^\s*<local-command-std/.test(after)) latest.builtIn = true;
        }
        const message = normalize(row, source, kind);
        if (!message) continue;
        if (row.origin?.kind === 'human' && typeof message.text === 'string') {
          // The host can put a reminder in front of a message a person typed.
          const words = message.text.replace(/^(?:\s*<system-reminder>[^]*?<\/system-reminder>)+/, '');
          if (words.trim()) message.text = words;
        }
        const isUser = message.role === 'user';
        if (isUser && typeof message.text === 'string') {
          message.text = withoutHostBlocks(source === 'Cursor' ? cursorText(message.text) : message.text);
        }
        if (!isUser) latest = undefined;
        const hasText = typeof message.text === 'string' && message.text.trim();
        if (!hasText) continue;
        // A note from the host does not end the turn that the user started.
        const startsTurn = isUser && !isHostText(message.text);
        // Cursor stamps the start of a turn to the minute. Replies share it.
        const dated = source !== 'Cursor' || typeof message.at !== 'string' || /(?:Z|[+-]\d{2}:?\d{2})$/i.test(message.at);
        const ownTime = dated ? dateOf(message.at) : undefined;
        const time = ownTime ?? (source !== 'Cursor' ? undefined : message.role === 'user' ? cursorTime(row) : cursorClock);
        if (!time || !Number.isFinite(time.getTime())) {
          warnings.add(source === 'Cursor'
            ? cursorMissingDates
            : `${source}: skipped messages without valid dates.`);
          continue;
        }
        const sessionId = message.session ?? (kind === 'history' ? undefined : session);
        const sessionKey = hash(String(sessionId));
        const second = Math.floor(time / 1000);
        // Two short replies can share a minute, so a stamp needs the row too.
        const moment = ownTime ? second : `${second}:${position}`;
        const sender = senderOf(message, row, delegated, automated);
        const words = isUser ? ownWords(message.text) : message.text;
        const author = sender === 'human' && !words ? 'unknown' : sender;
        const text = isUser ? canonical(message.text) : message.text.trim();
        const fingerprint = hash(text);
        // Codex can write one prompt as an event and as a response.
        if (message.variant && previous && message.variant !== previous.variant &&
            fingerprint === previous.fingerprint && Math.abs(time - previous.time) <= 5000) {
          // Only one copy can name the sender.
          if (sender !== 'human' && previous.sent?.author === 'human') previous.sent.author = 'unknown';
          previous = undefined;
          continue;
        }
        if (message.variant) previous = { variant: message.variant, fingerprint, time };
        if (startsTurn) {
          typed = latest = undefined;
          const turn = { second, text: text.slice(0, 20_000), ...(kind !== 'history' && message.text.includes('\n') ? { lines: linesOf(message.text.slice(0, 20_000)) } : {}) };
          if (kind === 'history') {
            if (isTranscribed(source, sessionId && sessionKey, turn)) continue;
          } else for (const key of [`${source}:${sessionKey}`, `${source}:at:${second}`]) {
            if (!turns.has(key)) turns.set(key, []);
            turns.get(key).push(turn);
          }
        }
        const contentKey = `${source}:${message.role}:${moment}:${fingerprint}`;
        const command = startsTurn && typedCommand(message.text);
        if (command) {
          const name = orHidden(skillName(command.name), command.name);
          // Copies of one command share one record, and any copy can prove it.
          if (!commands.has(contentKey)) {
            commands.set(contentKey, { name, source, key: skillKey(command.name), control: isControl(command.name, source) });
          }
          latest = commands.get(contentKey);
          if (sender === 'human') typed = latest;
        }
        const local = clock(time);
        if (local.year !== year) continue;
        const at = time.toISOString();
        // A fork or a resumed copy repeats rows with the same time and text, but
        // it can give them new ids and a new session.
        const idKey = message.id && `${source}:id:${hash(String(message.id))}`;
        if (isDuplicate(contentKey, idKey, file, Boolean(command))) continue;
        // One message is one use, so record it once the copies are gone.
        if (command) findings.typed(latest, { month: local.month, chosen: sender === 'human' });

        if (!stats.has(source)) stats.set(source, { messages: 0, sessions: new Set(), days: new Set(), months: new Set() });
        const entry = stats.get(source);
        if (!entry.first || local.date < entry.first) entry.first = local.date;
        if (!entry.last || local.date > entry.last) entry.last = local.date;
        entry.messages++;
        entry.days.add(local.date);
        entry.months.add(local.month);
        if (sessionId) entry.sessions.add(sessionKey);
        const sent = { text: words || message.text, at, source, author,
          ...(sessionId ? { session: `${source}:${sessionKey}` } : {}) };
        // Another agent can have written a long prompt. Decide that at the end.
        // A later Codex copy can still name the sender.
        const isLong = author === 'human' && written.isLong(words);
        if (message.variant && previous) previous.sent = sent;
        if (isLong || message.variant) held.push({ sent, isLong, time: ownTime ? time.getTime() : time.getTime() + MINUTE });
        else onMessage(sent);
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

  for (const { sent, isLong, time } of held.sort((a, b) => a.time - b.time)) {
    onMessage(isLong && sent.author === 'human' && written.before(sent.text, time) ? { ...sent, author: 'unknown' } : sent);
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
