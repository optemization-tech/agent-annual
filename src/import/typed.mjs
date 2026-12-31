// Commands that control the tool itself. They are not skills, also when an
// installed skill has the same short name.
const controls = new Set(`
  add-dir agents allowed-tools app approvals apps ask background bashes btw bug chrome clear color compact config context
  continue copy cost debug-config desktop diff doctor effort exit experimental export extra-usage fast feedback fork help
  hooks ide init install-github-app install-slack-app keybindings login logout logs mcp memory mention mobile model new
  output-style passes permissions personality plan plugin plugins privacy-settings ps quit rate-limit-options
  release-notes reload-plugins remote-control remote-env rename reset reset-context resume rewind sandbox sandbox-add-read-dir settings
  side skills stats status statusline stickers stop summarize tasks teleport terminal-setup theme think-back title todos upgrade
  usage vim voice
`.trim().split(/\s+/));

// A typed command is one word, so /work/app/main.js is a path.
const plain = /^\s*\/([\w.-]+(?::[\w.-]+)*)(?=\s|$)/;
const tagged = /^\s*<command-(?:name|message)>[^]*?<command-name>\/?([^<]+)<\/command-name>|^\s*<command-name>\/?([^<]+)</;

export const isPlainCommand = text => plain.test(text);

// The name after the slash, or nothing. The name can still be unknown, such as
// a custom command that is not a skill.
export function typedName(text) {
  const match = tagged.exec(text) ?? plain.exec(text);
  const name = (match?.[1] ?? match?.[2])?.trim();
  return name && !controls.has(name.toLowerCase()) ? name : undefined;
}
