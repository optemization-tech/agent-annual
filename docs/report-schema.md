# Report schema, version 2

The local reader builds one report object. Nothing in it leaves the device
unless the user exports or publishes it. Months, dates, hours and weekdays use
the time zone of the device. All values cover the selected year only.

| Field | Meaning | Example |
| --- | --- | --- |
| `schemaVersion` | Version of this shape | `2` |
| `namesHidden` | The UI sets this to hide names | `false` |
| `skills.top[]` | Every skill used. Skills that were called or typed come first, by calls. Skills that were only read come after, by reads. `pdf` and `pack:pdf` count as one skill. `inferred` is the part of `count` that comes from file reads. `first` and `last` are the months of the calls, or of the reads if there was no call | `{ name: 'pdf', count: 12, inferred: 2, first: '2026-08', last: '2026-10' }` |
| `skills.used` | Number of skills in `top` | `3` |
| `skills.installed` | Installed skills. One name in two tools counts once | `38` |
| `skills.neverUsed` | Installed skills with no call, file read or typed command | `35` |
| `connectors.top[]` | Servers seen in tool calls. `configured` means the server is also in the settings read | `{ name: 'github', calls: 1840, configured: true }` |
| `connectors.used` | Number of servers in `top` | `3` |
| `connectors.configured` | Servers in the settings read | `8` |
| `connectors.neverCalled` | Configured servers with no call | `6` |
| `connectors.unnamedCalls` | Calls to servers that the history shows only by an ID | `0` |
| `connectors.unnamedServers` | Servers with only an ID. The largest could outrank `top` | `0` |
| `subagents.top[]` | Subagent types, by runs. Spellings that differ only in case or punctuation count as one type, such as `general-purpose` and `generalPurpose` | `{ name: 'Explore', runs: 214 }` |
| `subagents.used` | Number of types in `top` | `2` |
| `subagents.mostInOneSession` | Largest number of runs in one session | `17` |
| `hooks.events` | Hook events covered | `['SessionStart', 'Stop']` |
| `hooks.topEvent` | Event with the most hooks. `null` on a tie | `{ name: 'Stop', count: 3 }` |
| `rules.busiestMonth` | Month with the most edits to rule files, in any project | `{ month: '2026-09', count: 21 }` |
| `memory.busiestMonth` | Month with the most new memory notes | `{ month: '2026-11', count: 9 }` |
| `hooks`, `rules`, `memory`: `count` | Items in the setup, or `null` if not read | `16` |
| `hooks`, `rules`, `memory`: `drop`, `reason` | `drop: true` tells the UI to leave the metric out | `true`, `'No hooks are set up.'` |
| `habits.hours` | Messages by local hour, 0 to 23 | `[221, 135, …]` |
| `habits.weekdays` | Messages by local weekday, Sunday first | `[702, 2388, …]` |
| `habits.busiestHour`, `busiestWeekday` | The peak, or `null` on a tie | `14`, `'Tuesday'` |
| `habits.longestStreak` | Most days in a row with a message from the user | `{ days: 19, first: '2026-11-02', last: '2026-11-20' }` |
| `habits.longestSession` | Longest stretch in one session with no gap over 60 minutes between the user's messages | `{ minutes: 262, messages: 74, date: '2026-10-14' }` |
| `habits.longestMessageWords` | Words of the user in the longest message. A paste that the tool did not mark still counts | `2140` |
| `habits.messageLength[]` | Average message length by month | `{ month: '2026-05', messages: 912, avgWords: 21.1 }` |
| `judgment.score`, `verdict` | Score from 0 to 100 and the name of its tier. Both are `null`, because the score is not released yet. See [the score rules](tone.md) | `85`, `'Spared, With Honors'` |
| `judgment.ladder[]`, `tier` | All tiers from `src/score/ladder.mjs`, lowest first, and the index of the user's tier or `null` | `{ name: 'On the List', min: 0, max: 19, line: '…' }`, `5` |
| `judgment.messageTones` | Messages for each label, or `null` without the tone model. The screen shows `kind`, `neutral`, `curt` and `frustrated` | `{ kind: 3318, neutral: 6712, curt: 822, frustrated: 163, … }` |
| `judgment.messageTones.months[]` | Rated, kind and frustrated messages for each month | `{ month: '2026-08', rated: 1204, kind: 458, frustrated: 11 }` |
| `judgment.messageTones.tools[]` | The same for each tool | `{ name: 'Codex', rated: 2931, kind: 762, frustrated: 50 }` |
| `judgment.coverage` | Where the score comes from, why there is none, or how to get one | `'Your personal score comes in a later version.'` |
| `persona` | A name from the clearest finding of the year, or `null` with fewer than 12 messages. The description never holds a name from the setup | `{ name: 'The Toolsmith', description: 'You used 12 different skills this year.' }` |

Version 2 removes `topSkills` and `agentMessages`. `sources[].first` and
`sources[].last` are now local dates, such as `'2026-02-21'`.

## How each tool is counted

- **Claude Code:** tool calls in session and subagent logs. A call that a
  resumed session repeats counts once.
- **Codex:** completed items. Codex has no skill call, so one read of a
  `SKILL.md` file counts as one read for each session. Subagent runs come from
  session headers.
- **Cursor:** tool calls have no date. They use the time stamp of the user turn
  before them. Calls with no earlier stamp are left out. Skills count as in Codex.
  A user turn with a stamp counts as a message. A turn with no date does not.
- **Typed commands:** a command such as `/pdf` that the user typed counts as one
  call. If the agent then calls the same skill in that turn, it is still one use.
  The history must prove that the name is a skill: the tool loads the skill of that
  name after the command, the agent calls it in that turn, or the same tool has it
  installed or calls it at another time. Commands of the tool itself, such as
  `/clear`, count only if the tool loads or calls a skill with that name in that turn. A command that a script
  sent counts only for `neverUsed`.
- **Words of the user:** message length counts the words after a command and not the
  wrapper or the text of the skill. Shell output, pastes that the tool marked and
  blocks that the tool added do not count. A message with no other words does not
  count as a message. Pasted text without a mark still counts as the user's words.
- **Prompts that an agent wrote:** a prompt of 40 words or more does not count when
  at least 60% of its samples match text that an agent wrote earlier in a tool call.
  The reader keeps hashes of that text and not the text.
- **Copies:** a message counts once. A history file adds a prompt only when no
  transcript turn matches it. The match compares the session, the time and the
  words, one row to one turn. Rows that a resumed or forked session repeats with the
  same time and text count once. Two equal messages in one file are two messages.
- Some hosts log a server ID in place of a name. An ID gets a name only when it
  shares at least three tools, and 60% of its tools, with exactly one named server.
- Rule and memory months come from file edits by an agent. Edits made by hand or
  through a shell command do not appear.
- The reader opens only `.claude`, `.codex` and `.cursor`. Claude Code keeps most
  servers in `~/.claude.json`, so `configured` and `neverCalled` leave those out.
  `installed` leaves out plugins, linked folders and `~/.agents`.
- Turns that a script, a host or another agent sent do not count as the user's.
  This includes `codex exec` and `claude -p`, also when a person ran them by hand.
  The reader finds a host turn by the tag or heading at its start, or by one
  snake_case tag around all of it. It finds an Orca brief on any line. A comment on
  a page that Claude relays counts as a host turn, because no mark shows which words
  are the user's.

## How skills are ranked

A call or a typed command is a choice. A file read only loads a skill, and the
history does not show who asked for it. The screens rank skills by calls, `count`
minus `inferred`. A skill with only reads never gets a card, a tile or a place in
the ranking. One line in the pack says how many reads were left out. If a history
has no calls at all, the screens rank by reads and say that agents loaded the skills.

## Names

Names of skills, connectors and subagents are real by default. They can include
the name of a client or product. A name that looks like a path, a file, a web or
email address, a phone number, an ID, a hash or a credential never enters the
report. It becomes `Skill 1`, `Connector 1` or `Subagent 1`, with the number of its
rank. This check can miss an unusual token. The shape of a name cannot show that it belongs to a person or a company, so
those names stay until the user hides them. The screens show one notice before the
first image in a run, and it offers to hide all names.

The report keeps each name as written. The screens drop the plugin prefix and
turn hyphens into spaces, so `pack:release-notes` shows as `Release notes`.

A short code that is the initials of the plugin stays, in capitals, so
`garden-tools:gt-plan` shows as `GT plan`. A first token of two or three letters
that is not a common word shows in capitals too, so `gt-plan` reads the same.

Pass the report through `displayReport` from `src/score/names.mjs` before each
render or export. With `namesHidden: true` it returns `Skill 1`, `Connector 1`
and `Subagent 1`, in rank order.
