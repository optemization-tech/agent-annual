# Agent Annual

A private year recap for Claude Code, Codex, and Cursor. Read your history on
your device and save any chapter as a PNG or desktop wallpaper.

## Quick start

[Open Agent Annual in your browser](https://agent-annual.vercel.app/).
Choose **Add folder** to read your local history, or **Try a sample** to see a
fictional recap. The reader works offline after the page loads.

### Run from your terminal

Use Node.js 18 or later on macOS or Linux. No account or sign-in is required.
The first run downloads the package and its dependencies.

**Make your own recap**

```sh
npx --yes --package=https://github.com/optemization-tech/agent-annual/releases/download/v0.2.0/agent-annual-0.2.0.tgz -- agent-annual --year 2026 --no-open
```

The command asks before reading your local history. When the recap is ready,
open the loopback URL printed in your terminal. Press Ctrl+C to close it.

**Try a fictional demo**

```sh
npx --yes --package=https://github.com/optemization-tech/agent-annual/releases/download/v0.2.0/agent-annual-0.2.0.tgz -- agent-annual --demo --year 2026 --no-open
```

The demo uses sample data. Both commands use the
[Agent Annual v0.2.0 release](https://github.com/optemization-tech/agent-annual/releases/tag/v0.2.0).
The `npx --yes` flag accepts the package download. Agent Annual asks separately
before reading history.

**Get a Judgment Day score (optional)**

The score rates how you talk to your agents. A small model on your computer
reads each message, so the command asks before it downloads the model. Without
the model, the recap shows every verdict and no personal score.

| | |
|---|---|
| Model | [multilingual-e5-small](https://huggingface.co/intfloat/multilingual-e5-small), 8-bit, MIT license |
| Download | 135 MB, one time, pinned by commit and SHA-256 |
| Saved in | `~/.cache/agent-annual` (delete this folder to remove it) |
| Memory | Up to about 1.4 GB while it reads your messages, and about 1 GB until you close the recap |
| Network | The model download only. Your messages never leave your computer. |

Add `--tone` to approve the download in the command, or `--no-tone` to skip the
score:

```sh
npx --yes --package=https://github.com/optemization-tech/agent-annual/releases/download/v0.2.0/agent-annual-0.2.0.tgz -- agent-annual --year 2026 --tone --no-open
```

See [how the score works](docs/tone.md) and
[what changed in this version](docs/release-notes.md).

Use `--year` to select an edition. Repeat `--root /absolute/path/.codex` to limit
the scan. The reader uses history available on this device. Short or missing
history can limit the recap.

For an agent workflow, copy the [local skill](skill/agent-annual/SKILL.md)
into the skills directory for your agent. The skill needs an installed
`agent-annual` command on your PATH. The quick-start commands run it for a
single invocation. To install it for the skill, run:

```sh
npm install --global https://github.com/optemization-tech/agent-annual/releases/download/v0.2.0/agent-annual-0.2.0.tgz
```

## Build from source

```sh
npm ci
npm run build
node bin/agent-annual.mjs --demo
```

## Browser reader

Serve the built `dist/` directory over HTTPS or localhost. Open it and select
each agent folder through **Add folder**. Keep the original folder names
(`.claude`, `.codex`, and `.cursor`). If the browser hides these folders, use
the local command.

The reader works offline after the page and its assets load. The recap uses
the actual dates in the selected calendar year, in your local time zone. If the date range
spans 31 calendar days or less, confirm that it is your complete history since
you started or add another source. Cursor messages without reliable dates
stay out of annual counts and scoring.

The browser reader shows every verdict without a personal score. The score needs
the local command.

History text is processed in memory. The local reader has no uploads,
analytics, or remote assets. Saved images show the visible recap, which uses
aggregate facts and the names of your skills,
connectors, and subagents. See the [report schema](docs/report-schema.md). Image
copy requires browser clipboard support. PNG downloads and wallpaper are
available from the recap.

### Anonymize names

Real names of skills, connectors, and subagents show by default. They can reveal
a tool or a client. Turn on **Anonymize names**, next to the image buttons, to
show `Skill 1`, `Connector 1`, and `Subagent 1` in their place. The setting
applies to every screen and every image, wallpaper, and shared number. Your
browser remembers it when you reload the page. Each run of the terminal command
opens a new local address, so check the switch again after you start a new run.

Run `npm test` to check synthetic histories. Use `npm pack` to build a local
tarball for installation and testing.

By Tem. MIT licensed.
