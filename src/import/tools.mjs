import { connectorName, isIdentifier, orHidden, safeName, skillName } from './names.mjs';

const skill = value => orHidden(skillName(value), value);
const connector = value => orHidden(connectorName(value), value);
const skillFile = /[\\/]\.(?:claude|codex|cursor|agents)[\\/](?:[^\s"'\\/]+[\\/])*skills[\\/](?:[^\s"'\\/]+[\\/])*([^\s"'\\/]+)[\\/]SKILL\.md/g;
const editTools = new Set(['Write', 'Edit', 'MultiEdit', 'StrReplace']);

function readSkills(text) {
  return typeof text === 'string'
    ? [...new Set([...text.matchAll(skillFile)].map(match => skill(match[1])))]
      .map(name => ({ kind: 'skill', name, inferred: true }))
    : [];
}

function edit(path, created) {
  if (typeof path !== 'string') return [];
  const file = path.replaceAll('\\', '/');
  if (/(?:^|\/)(?:CLAUDE|CLAUDE\.local|AGENTS)\.md$|\/\.(?:claude|codex|cursor)\/rules\/.+\.mdc?$/.test(file)) {
    return [{ kind: 'rule' }];
  }
  if (created && /\/\.(?:claude|codex|cursor)\/(?:.+\/)?memory\/(?:.+\/)?[^/]+\.md$/.test(file) &&
      !file.endsWith('/MEMORY.md')) {
    return [{ kind: 'memory', path: file }];
  }
  return [];
}

function fromBlock({ name, input }, source) {
  if (typeof name !== 'string') return [];
  const values = input && typeof input === 'object' ? input : {};
  if (name.startsWith('mcp__')) {
    const [server, tool] = name.slice(5).split('__');
    // Some hosts log a server id. The findings match it to a named server.
    return isIdentifier(server) ? [{ kind: 'connector', server: server.toLowerCase(), tool }]
      : [{ kind: 'connector', name: connector(server), tool }];
  }
  if (name === 'Skill') return [{ kind: 'skill', name: skill(values.skill) }];
  if (['Agent', 'Task', 'Subagent'].includes(name)) {
    return [{ kind: 'subagent', name: orHidden(safeName(values.subagent_type ?? 'general-purpose'), values.subagent_type) }];
  }
  if (editTools.has(name)) return edit(values.file_path ?? values.path, name === 'Write');
  if (source !== 'Cursor') return [];
  if (['CallMcpTool', 'call_mcp_tool', 'CallDynamicTool'].includes(name)) {
    const server = values.server ?? values.namespace;
    if (typeof server !== 'string') return [];
    // Cursor puts the project folder inside these names, so resolve them later.
    return /^project-\d+-/.test(server) ? [{ kind: 'connector', scoped: server }]
      : [{ kind: 'connector', name: connector(server) }];
  }
  return ['Read', 'ReadFile'].includes(name) ? readSkills(values.path) : [];
}

function fromCodex(payload) {
  if (payload?.type !== 'item_completed') return [];
  const item = payload.item;
  let calls = [];
  if (item?.type === 'McpToolCall') {
    calls = [{ kind: 'connector', name: connector(item.server === 'codex_apps' ? item.appName : item.server) }];
  } else if (item?.type === 'CommandExecution') {
    calls = readSkills(Array.isArray(item.command) ? item.command.join(' ') : item.command);
  } else if (item?.type === 'FileChange' && item.changes && typeof item.changes === 'object') {
    calls = Object.entries(item.changes).flatMap(([path, change]) => edit(path, change?.type === 'add'));
  }
  return calls.map((call, index) => ({ ...call, id: item.id && `${item.id}:${index}` }));
}

// Returns names and event kinds only. Arguments and results never leave here.
export function toolCalls(row, source) {
  if (source === 'Codex') return fromCodex(row.payload);
  const message = row.message ?? row;
  if ((message.role ?? row.role ?? row.type) !== 'assistant' || !Array.isArray(message.content)) return [];
  return message.content.flatMap((block, position) => block?.type === 'tool_use'
    ? fromBlock(block, source).map((call, index) => ({
      ...call, position: `${position}:${index}`,
      id: typeof block.id === 'string' ? `${block.id}:${index}` : undefined,
    }))
    : []);
}

const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// Cursor rows have no date field. It stamps the start of each user turn instead.
export function cursorTime(row) {
  const message = row.message ?? row;
  if ((message.role ?? row.role) !== 'user' || !Array.isArray(message.content)) return;
  const text = message.content.find(part => part?.type === 'text')?.text;
  const match = /^\s*<timestamp>\w+, (\w{3})\w* (\d{1,2}), (\d{4}), (\d{1,2}):(\d{2}) ([AP])M \(UTC(?:([+-])(\d{1,2})(?::(\d{2}))?)?\)<\/timestamp>/.exec(text);
  if (!match) return;
  const [, month, day, year, hour, minute, half, sign, offsetHours = 0, offsetMinutes = 0] = match;
  const index = monthNames.indexOf(month);
  if (index < 0) return;
  const offset = (Number(offsetHours) * 60 + Number(offsetMinutes)) * (sign === '-' ? -1 : 1);
  return new Date(Date.UTC(year, index, day, hour % 12 + (half === 'P' ? 12 : 0), minute - offset));
}
