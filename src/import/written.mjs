// Agents start other agents with a prompt that they wrote. The new session
// shows that prompt as a user message, and often nothing marks it. So compare
// long messages with the text that agents put in earlier tool calls.
const RUN = 8; // Words in one sample.
const KEEP = 8; // Keep one sample in eight, chosen by its hash.
const MIN_WORDS = 40;
const MIN_SAMPLES = 3;
const MIN_SHARE = 0.6;

function* samples(text) {
  const words = [];
  for (const [word] of text.matchAll(/[\p{L}\p{N}]+/gu)) {
    let value = 2166136261;
    for (let index = 0; index < word.length; index++) value = Math.imul(value ^ word.charCodeAt(index) , 16777619);
    words.push(value);
    if (words.length < RUN) continue;
    if (words.length > RUN) words.shift();
    let first = 2166136261;
    let second = 5381;
    for (const part of words) {
      first = Math.imul(first ^ part, 16777619);
      second = Math.imul(second, 33) ^ (part >>> 7);
    }
    first ^= first >>> 15;
    if ((first >>> 0) % KEEP === 0) yield (first >>> 0) * 0x100000 + ((second >>> 0) & 0xfffff);
  }
}

function* strings(value) {
  if (typeof value === 'string') yield value;
  else if (value && typeof value === 'object') for (const part of Object.values(value)) yield* strings(part);
}

// Codex holds the input of a call as JSON text.
function inputs(row) {
  if (['function_call', 'custom_tool_call'].includes(row.payload?.type)) {
    const { arguments: args, input } = row.payload;
    try { return [JSON.parse(args ?? input)]; } catch { return [args, input]; }
  }
  const message = row.message ?? row;
  return (message.role ?? row.role ?? row.type) === 'assistant' && Array.isArray(message.content)
    ? message.content.filter(part => part?.type === 'tool_use').map(({ input }) => input) : [];
}

export function createWritten() {
  const earliest = new Map(); // Hash to time. No text stays here.
  return {
    add(row, time) {
      for (const input of inputs(row)) for (const text of strings(input)) {
        if (text.length < MIN_WORDS * 3) continue;
        for (const sample of samples(text)) {
          if (!(earliest.get(sample) <= time)) earliest.set(sample, time);
        }
      }
    },
    isLong: text => text.length >= MIN_WORDS * 3 && (text.match(/[\p{L}\p{N}]+/gu)?.length ?? 0) >= MIN_WORDS,
    // Only an earlier call counts. An agent can also copy what the user wrote.
    before(text, time) {
      const all = [...new Set(samples(text))];
      return all.length >= MIN_SAMPLES &&
        all.filter(sample => earliest.get(sample) < time).length >= all.length * MIN_SHARE;
    },
  };
}
