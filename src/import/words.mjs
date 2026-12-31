import { typedCommand } from './typed.mjs';

// Hosts start the messages they add with one of these tags. A message can also
// start with a tag that a person pasted, so the shape alone is not enough.
// Typed commands and pasted text arrive in tags too, but a person sent them.
const hostNames = [
  'local-command-[a-z-]+', 'skill', '(?:[a-z]+[_-])+(?:context|instructions|reminder|notification|brief)',
  'turn_aborted', 'user_shell_command', 'user-prompt-submit-hook', 'hook_prompt', 'collaboration_mode', 'personality_spec',
  'model_switch', 'realtime_conversation', 'teammate-message', 'agent-message', 'cross-session-message', 'scheduled-task',
  'fork-boilerplate', 'ide_selection', 'ide_opened_file', 'ide_diagnostics', 'new-diagnostics', 'attached_files',
  'open_and_recently_viewed_files', 'persisted-output', 'tool_use_error', 'realtime_delegation', 'recommended_plugins',
  'send_user_message_question_reply',
].join('|');
const hostStart = new RegExp(`^\\s*(?:<(?:${hostNames}|permissions instructions)[\\s>]|\\[Request interrupted by user|\\[Artifact comments? sent to Claude\\])`, 'i');
// Claude relays a comment on a page with its thread and with text from the page.
// No mark says which words are the user's, so the whole message stays out.
const hostHeading = /^\s*# AGENTS\.md/i;
const hostName = new RegExp(`^(?:${hostNames})$`, 'i');

// Hosts add new tags. One snake_case tag around the whole message, with no word
// outside it, is a block from a host and not a sentence from a person. A tag with
// hyphens can be a web component that a person pasted, so only known ones count.
function isHostBlock(text) {
  const tag = /^\s*<(?!pasted_)([a-z]+(?:_[a-z]+)+)[\s>]/.exec(text)?.[1];
  const end = `</${tag}>`;
  return Boolean(tag) && text.trimEnd().endsWith(end) && text.indexOf(end) === text.lastIndexOf(end);
}

export const isHostText = text => hostStart.test(text) || hostHeading.test(text) || isHostBlock(text);

// The host can add blocks after the words of the user.
export function withoutHostBlocks(text) {
  let words = text.trimEnd();
  for (;;) {
    const tag = /<\/([a-z][\w-]*)>$/i.exec(words.slice(-60))?.[1];
    if (!tag || !hostName.test(tag)) break;
    const start = Math.max(words.lastIndexOf(`<${tag}>`), words.lastIndexOf(`<${tag} `));
    if (start < 0 || !words.slice(0, start).trim()) return text;
    words = words.slice(0, start).trimEnd();
  }
  return words.length < text.trimEnd().length ? words : text;
}

const placeholder = /\[(?:Pasted text|Image|\.\.\.Truncated text) #\d+[^\]\n]*\]/g;
const generated = /<(pasted_content|pasted_text|bash-stdout|bash-stderr)\b[^>]*>[^]*?<\/\1\b[^>]*>/g;

// The part of a message that the person wrote: no command wrapper, no paste
// that the host marked, no output of a shell command. Empty if nothing is left.
export function ownWords(text) {
  const words = (typedCommand(text)?.args ?? text).replace(generated, '\n').replace(placeholder, ' ')
    .replace(/<bash-input>([^]*?)<\/bash-input>/g, '$1').trim();
  return /[\p{L}\p{N}]/u.test(words) ? words : '';
}

const flat = text => text.replace(/\s+/g, ' ').trim();

export const linesOf = text => text.split('\n').map(flat).filter(Boolean);

// One spelling for a prompt, so the raw and the tagged copy of a command match.
export function canonical(text) {
  const command = typedCommand(text);
  return command ? flat(`/${command.name} ${command.args}`)
    : flat(text.replace(/^\s*<bash-input>([^]*?)<\/bash-input>[^]*$/, '!$1'));
}

const LONG = 10 * 60;
// A history row shortens a paste to a placeholder, and a transcript can join
// two prompts. Compare the words that both must hold. Times are in seconds.
export function isCopy(history, turn) {
  if (history.text === turn.text) return true;
  const apart = Math.abs(history.second - turn.second);
  const parts = history.text.split(placeholder).map(flat).filter(Boolean);
  if (!parts.length) return apart <= 60;
  if (apart > LONG) return false;
  if (parts[0] === history.text) {
    // With no paste, only whole lines can match. A longer sentence is another message.
    const lines = turn.lines ?? [];
    return history.text.split(' ').length >= 3 && lines.some((_, first) => {
      let joined = lines[first];
      for (let next = first + 1; joined.length < history.text.length && next < lines.length; next++) joined += ` ${lines[next]}`;
      return joined === history.text;
    });
  }
  let from = 0;
  return parts.every(part => {
    const at = turn.text.indexOf(part, from);
    from = at + part.length;
    return at >= 0;
  });
}
