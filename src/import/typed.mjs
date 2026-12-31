const list = text => new Set(text.trim().split(/\s+/));

// Commands that control the tool itself. They are not skills, also when an
// installed skill has the same name. Each tool has its own list.
const controls = {
  // code.claude.com/docs/en/commands, without the bundled skills listed there.
  'Claude Code': list(`
    add-dir advisor agents allowed-tools app artifacts autocompact autofix-pr background bashes branch btw buddy bug cd
    changelog checkpoint chrome clear color compact config context continue copy cost desktop diff effort exit export
    extra-usage fast feedback focus fork goal heapdump help hooks ide import init insights install-github-app
    install-slack-app ios android keybindings list-agents login logout mcp memory mobile model new notifications output-style passes
    permissions plan plugin plugins powerup pr-comments privacy-settings project quit radio rate-limit-options recap
    release-notes reload-plugins reload-skills remote-control remote-env rename reset restart resume review rewind rc
    sandbox schedule scroll-speed security-review settings setup-bedrock setup-vertex skills stats status statusline stickers
    stop subtask tags tasks team-onboarding teleport terminal-setup theme think-back todos tui ultraplan ultrareview undo upgrade
    usage usage-credits vim voice web-setup workflows`),
  Codex: list(`
    agent agents app approvals approve apps archive clear cloud compact copy debug-config diff exit experimental fast feedback
    fork goal help hooks ide import init keymap local logout mcp memories mention model new permissions personality pets plan
    plugins ps quit raw realtime rename resume review rollout sandbox-add-read-dir settings side skills status statusline
    stop subagents test-approval theme title usage vim`),
  Cursor: list(`
    about ask auto-run best-of-n btw clear commands compress copy-conversation-id copy-request-id debug exit feedback fork
    help logout max-mode mcp model models multitask new-chat plan quit reset-context resume rewind rules sandbox
    setup-terminal shell statusline summarize usage vim worktree`),
};

export const isControl = (name, source) => Boolean(controls[source]?.has(name.toLowerCase()));

// A typed command is one word, so /work/app/main.js is a path.
const plain = /^\s*\/([\w.-]+(?::[\w.-]+)*)(?=\s|$)/;

// Claude Code wraps a typed command in tags. Every part of the message must be
// one of them, so a sentence about such a tag is not a command.
function wrapped(text) {
  const parts = {};
  let rest = text.trim();
  while (rest) {
    const tag = /^<((?:command-(?:message|name|args|contents))|skill-format)>/.exec(rest)?.[1];
    const end = tag ? rest.indexOf(`</${tag}>`) : -1;
    if (end < 0) return;
    parts[tag] ??= rest.slice(tag.length + 2, end).trim();
    rest = rest.slice(end + tag.length + 3).trimStart();
  }
  const name = parts['command-name']?.replace(/^\//, '');
  return name ? { name, args: parts['command-args'] ?? '' } : undefined;
}

// The name after the slash and the words after the name. The host adds
// everything else. The name can be unknown, such as a custom command.
export function typedCommand(text) {
  const match = plain.exec(text);
  return match ? { name: match[1], args: text.slice(match[0].length).trim() } : wrapped(text);
}
