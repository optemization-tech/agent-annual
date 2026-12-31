import { connectorKey, skillKey, subagentKey } from './names.mjs';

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
  const confirmed = new Set();
  const toolsets = new Map();
  const subagents = new Map();
  const sessions = new Map();
  const ruleMonths = new Map();
  const memoryNotes = new Map();
  const installed = new Set();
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
    // A skill that the setup or the history shows. A typed name needs this.
    confirm: name => confirmed.add(skillKey(name)),
    installed: name => installed.add(skillKey(name)),
    configured: name => configured.set(connectorKey(name), name),
    hook: event => { if (/^[A-Za-z]{1,40}$/.test(event)) add(events, event); },
    call({ kind, name, path, inferred, server, tool, scoped: project, chosen, repeats }, { id, month, session }) {
      // A copied session repeats its calls with the same ids. A file read can
      // also repeat within a session, so count that skill once there.
      const keys = kind === 'skill' && inferred ? [id, `read:${session}:${name}`] : [id];
      const repeated = keys.some(key => seen.has(key));
      for (const key of keys) seen.add(key);
      if (repeated) return;
      if (kind === 'typed') {
        typed.push({ name, month, chosen });
        return;
      }
      if (repeats) {
        // The typed command counts. This call shows that its name is a skill.
        confirmed.add(skillKey(name));
        return;
      }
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
        return;
      }
      if (name) use(name, month, inferred);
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
      const known = [...new Set([...connectors.keys(), ...configured.keys()])].sort((a, b) => b.length - a.length);
      for (const [server, count] of scoped) {
        const key = known.find(name => connectorKey(server).endsWith(`_${name}`));
        if (!key) unnamed += count;
        else connector(configured.get(key) ?? spelling(key), count);
      }
      const isSkill = new Set([...installed, ...confirmed, ...skills.keys()]);
      for (const { name, month, chosen } of typed) {
        if (!chosen || !isSkill.has(skillKey(name))) continue;
        use(name, month);
        calls++;
      }
      const used = new Set([...skills.keys(), ...typed.map(({ name }) => skillKey(name))]);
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
          top: [...skills.values()].map(({ spellings, ...entry }) => ({ name: mostUsed(spellings), ...entry }))
            // Calls decide the rank. File reads only break a tie.
            .sort((a, b) => b.count - b.inferred - (a.count - a.inferred) || byCount('inferred')(a, b)),
          used: skills.size,
          installed: counts.skills,
          neverUsed: counts.skills === null || !calls ? null
            : [...installed].filter(name => !used.has(name)).length,
        },
        connectors: {
          top: active,
          used: active.length,
          configured: connectorsRead ? configured.size : null,
          neverCalled: !connectorsRead || !calls ? null
            : [...configured.keys()].filter(key => !connectors.has(key)).length,
          unnamedCalls: unnamed,
          unnamedServers,
        },
        subagents: {
          top: [...subagents.values()].map(spellings => ({
            name: mostUsed(spellings), runs: [...spellings.values()].reduce((sum, runs) => sum + runs, 0),
          })).sort(byCount('runs')),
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
