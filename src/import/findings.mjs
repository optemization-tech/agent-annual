import { connectorKey, isHidden, sameSkill, skillKey, subagentKey } from './names.mjs';

const byCount = (count) => (a, b) => b[count] - a[count] || (a.name < b.name ? -1 : 1);
const add = (map, key, amount = 1) => map.set(key, (map.get(key) ?? 0) + amount);

function peak(counts) {
  const top = Math.max(0, ...counts.values());
  const leaders = [...counts].filter(([, count]) => count === top);
  return leaders.length === 1 ? { name: leaders[0][0], count: top } : null;
}

const finding = (metric, reason) => reason ? { ...metric, drop: true, reason } : { ...metric, drop: false };

export function createFindings() {
  const seen = new Set();
  const skills = new Map();
  const connectors = new Map();
  const scoped = new Map();
  const identified = new Map();
  const typed = [];
  const skillCalls = [];
  const callsById = new Map();
  const confirmed = [];
  const toolsets = new Map();
  const subagents = new Map();
  const sessions = new Map();
  const ruleMonths = new Map();
  const memoryNotes = new Map();
  const installed = new Map();
  const configured = new Map();
  const events = new Map();
  let unnamed = 0;
  let unnamedServers = 0;
  let calls = 0;

  function connector(name, count) {
    const key = connectorKey(name);
    if (!connectors.has(key)) connectors.set(key, new Map());
    add(connectors.get(key), name, count);
  }

  function use(name, month, inferred = false) {
    // One skill can appear as pdf and as pack:pdf. Show its most used spelling.
    const skill = skillKey(name);
    const entry = skills.get(skill) ?? { spellings: new Map(), count: 0, inferred: 0, first: month, last: month };
    entry.count++;
    add(entry.spellings, name);
    entry.inferred += Number(Boolean(inferred));
    // An agent can read a skill file on its own. Once the skill has a real
    // call, only calls set its first and last month.
    const firstCall = !inferred && entry.count === entry.inferred + 1;
    if (firstCall) entry.first = entry.last = month;
    else if (!inferred || entry.count === entry.inferred) {
      if (month < entry.first) entry.first = month;
      if (month > entry.last) entry.last = month;
    }
    skills.set(skill, entry);
  }

  return {
    // A skill that history shows outside the chosen year. A typed name needs this.
    confirm: (name, source) => confirmed.push({ name, source }),
    installed(name, source) {
      const key = skillKey(name);
      if (!installed.has(key)) installed.set(key, new Set());
      installed.get(key).add(source);
    },
    // The same record can still get its proof from a later row.
    typed: (command, { month, chosen }) => typed.push({ command, month, chosen }),
    configured: name => configured.set(connectorKey(name), name),
    hook: event => { if (/^[A-Za-z]{1,40}$/.test(event)) add(events, event); },
    call({ kind, name, path, inferred, server, tool, scoped: project, source, command, file }, { id, copyId, month, session }) {
      if (kind === 'skill') {
        // This call shows that the typed name is a skill. The command counts.
        if (command) command.called = true;
        // A copied session repeats its calls, with the same ids or the same times.
        const copied = callsById.get(copyId);
        const prior = callsById.get(id) ?? (copied?.file !== file ? copied : undefined);
        const entry = prior ?? { name, source, month, inferred, file };
        callsById.set(id, entry);
        if (copyId && !copied) callsById.set(copyId, entry);
        entry.typed ||= Boolean(command);
        // A file read can repeat within a session, so count that skill once there.
        const read = inferred && `read:${session}:${name}`;
        if (prior || seen.has(read)) return;
        if (read) seen.add(read);
        skillCalls.push(entry);
        return;
      }
      // A copied session repeats its calls with the same ids.
      if (seen.has(id)) return;
      seen.add(id);
      calls++;
      if (kind === 'rule') return add(ruleMonths, month);
      if (kind === 'memory') {
        if (!memoryNotes.has(path) || month < memoryNotes.get(path)) memoryNotes.set(path, month);
        return;
      }
      if (project) return add(scoped, project);
      if (server) {
        const entry = identified.get(server) ?? { calls: 0, tools: new Set() };
        entry.calls++;
        if (tool) entry.tools.add(tool);
        identified.set(server, entry);
        return;
      }
      if (kind === 'subagent') {
        add(sessions, session);
        if (name) {
          const key = subagentKey(name);
          if (!subagents.has(key)) subagents.set(key, new Map());
          add(subagents.get(key), name);
        }
        return;
      }
      if (kind === 'connector') {
        if (name) {
          connector(name, 1);
          const key = connectorKey(name);
          if (!toolsets.has(key)) toolsets.set(key, new Set());
          if (tool) toolsets.get(key).add(tool);
        } else unnamed++;
      }
    },
    finish({ hooksRead, connectorsRead, counts }) {
      const mostUsed = names => [...names].sort(([a, x], [b, y]) => y - x || (a < b ? -1 : 1))[0][0];
      const spelling = key => mostUsed(connectors.get(key));
      for (const { calls: count, tools } of identified.values()) {
        // Name an id only when it shares most of its tools with one named server.
        const matches = [...toolsets].filter(([, named]) => {
          const shared = [...tools].filter(tool => named.has(tool)).length;
          return shared >= 3 && shared >= tools.size * 0.6;
        });
        if (matches.length === 1) connector(spelling(matches[0][0]), count);
        else {
          unnamed += count;
          unnamedServers++;
        }
      }
      const servers = [...new Set([...connectors.keys(), ...configured.keys()])].sort((a, b) => b.length - a.length);
      for (const [server, count] of scoped) {
        const key = servers.find(name => connectorKey(server).endsWith(`_${name}`));
        if (!key) unnamed += count;
        else connector(configured.get(key) ?? spelling(key), count);
      }
      calls += skillCalls.length;
      const own = skillCalls.filter(entry => entry.name && !entry.typed);
      for (const { name, month, inferred } of own) use(name, month, inferred);
      // The setup or the history of the same tool must show the skill. A command
      // of the tool itself can share its name, so that needs proof from its turn.
      const shown = [...confirmed, ...skillCalls.filter(({ name }) => name)];
      const known = ({ name, source, key, control, loaded, called, builtIn }) => loaded || called || (!control && !builtIn &&
        (installed.get(key)?.has(source) || shown.some(entry => entry.source === source && sameSkill(entry.name, name))));
      const real = typed.filter(({ command }) => known(command));
      for (const { command, month, chosen } of real) {
        if (!chosen) continue;
        use(command.name, month);
        calls++;
      }
      const used = new Set([...skills.keys(), ...real.map(({ command }) => skillKey(command.name))]);
      // A name that could hold a secret never leaves here. Its place stands in.
      const show = (label, top) => top.map((entry, index) => isHidden(entry.name) ? { ...entry, name: `${label} ${index + 1}` } : entry);
      const active = [...connectors].map(([key, spellings]) => ({
        name: spelling(key),
        calls: [...spellings.values()].reduce((sum, count) => sum + count, 0),
        configured: configured.has(key),
      })).sort(byCount('calls'));
      const notes = new Map();
      for (const month of memoryNotes.values()) add(notes, month);
      const busiest = counted => {
        const top = peak(counted);
        return top && { month: top.name, count: top.count };
      };
      const topRules = busiest(ruleMonths);
      const topMemory = busiest(notes);
      return {
        skills: {
          // Calls decide the rank. File reads only break a tie.
          top: show('Skill', [...skills.values()].map(({ spellings, ...entry }) => ({ name: mostUsed(spellings), ...entry }))
            .sort((a, b) => b.count - b.inferred - (a.count - a.inferred) || byCount('inferred')(a, b))),
          used: skills.size,
          installed: counts.skills,
          neverUsed: counts.skills === null || !calls ? null
            : [...installed.keys()].filter(name => !used.has(name)).length,
        },
        connectors: {
          top: show('Connector', active),
          used: active.length,
          configured: connectorsRead ? configured.size : null,
          neverCalled: !connectorsRead || !calls ? null
            : [...configured.keys()].filter(key => !connectors.has(key)).length,
          unnamedCalls: unnamed,
          unnamedServers,
        },
        subagents: {
          top: show('Subagent', [...subagents.values()].map(spellings => ({
            name: mostUsed(spellings), runs: [...spellings.values()].reduce((sum, runs) => sum + runs, 0),
          })).sort(byCount('runs'))),
          used: subagents.size,
          mostInOneSession: sessions.size ? Math.max(...sessions.values()) : null,
        },
        hooks: finding({
          count: counts.hooks, events: [...events.keys()].sort(), topEvent: peak(events),
        }, events.size ? '' : hooksRead ? 'No hooks are set up.' : 'No hook settings were read.'),
        rules: finding({ count: counts.rules, busiestMonth: topRules },
          topRules ? '' : 'No single month stands out for rule edits in the history.'),
        memory: finding({ count: counts.memory, busiestMonth: topMemory },
          topMemory ? '' : 'No single month stands out for new memory notes in the history.'),
      };
    },
    get installedCount() { return installed.size; },
    get configuredCount() { return configured.size; },
  };
}
