# Release notes

## 0.2.0

**New**

- The recap shows your longest streak and session, and how the length of your
  messages changed.
- **Anonymize names** hides the names of skills, connectors and subagents on
  every screen and in every image. A notice offers this before your first image.
- Judgment Day shows every verdict. The personal score from 0.1.0, which counted
  polite words, is gone. A new one comes in a later version.

**Counts that changed**

- A message counts once, also when a history file, a resumed session or a fork
  holds a second copy. Totals can be lower than in 0.1.0.
- A skill that you type as a command, such as `/pdf`, counts as a use and ranks.
  The history must show that the command is a skill. A command of the tool itself,
  such as `/clear`, does not count, unless the tool loads a skill with that name.
- Message length counts only your words. It leaves out the text of a skill,
  command wrappers, shell output, marked pastes and notes from the tool.
- A long prompt that an agent wrote first, and that you or a tool then sent, does
  not count as your message. The same goes for a page comment that Claude relays.
- Cursor messages with a time stamp in the text now count.
- A message that has a file path on a later line now counts as yours. So does one
  that starts with a pasted tag, unless a host uses that tag or one tag is around
  the whole message.

**Privacy**

- A name that looks like a web address, an email address, a phone number, a file,
  a path, a hash or a token shows as `Skill 1`, `Connector 1` or `Subagent 1`.
  This check reads only the shape of a name, so an unusual token can pass. The
  name of a person or a company has no such shape, so it still shows until you
  turn on **Anonymize names**.

**Shared comparison**

- The comparison data is now version 2. The service does not accept version 1,
  and it never mixes the two.

## 0.1.0

The first release.
