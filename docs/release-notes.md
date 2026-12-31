# Release notes

## 0.2.0

**New**

- `--tone` gives you an optional Judgment Day score. A small model on your
  computer reads each message. The command asks before it downloads the model
  (135 MB, one time). `--no-tone` skips the score. See [how the score works](tone.md).
  This score replaces the one in 0.1.0, which counted polite words.
- The recap also shows your longest streak and session, and how the length of your
  messages changed.
- **Anonymize names** hides the names of skills, connectors and subagents on
  every screen and in every image.

**Counts that changed**

- A message counts once, also when a history file, a resumed session or a fork
  holds a second copy. Totals can be lower than in 0.1.0.
- A skill that you type as a command, such as `/pdf`, counts as a use and ranks.
  Commands of the tool itself, such as `/clear`, do not count.
- Cursor messages with a time stamp in the text now count.
- A message that has a file path on a later line now counts as yours. So does one
  that starts with a pasted tag, unless a host uses that tag or one tag is around
  the whole message.

**Privacy**

- Names that look like a web address, an email address, a phone number or a
  token are left out of the recap. A name that ends like a web host, such as
  `example.com`, is left out too.

**Shared comparison**

- The comparison data is now version 2, because the score has a new meaning. The
  service does not accept version 1, and it never mixes the two.

## 0.1.0

The first release.
