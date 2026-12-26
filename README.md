# Agent Annual

A private year recap for Claude Code, Codex, and Cursor. Read your history on
your device and save any chapter as a PNG or desktop wallpaper.

## Run locally

Use Node.js 18 or later on macOS or Linux. From a checkout, run:

```sh
npm ci
npm run build
node bin/agent-annual.mjs --demo
```

Run without `--demo` to read the three agent folders in your home directory.
Use `--year 2026` to select an edition or repeat `--root /absolute/path/.codex`
to limit the scan. The command asks before reading history. Use `--no-open`
to print the local URL and open it yourself. Press Ctrl+C to close the reader.

For an agent workflow, copy the [local skill](skill/agent-annual/SKILL.md)
into your agent's skills directory. The skill runs the installed
`agent-annual` command.

## Browser reader

Serve the built `dist/` directory over HTTPS or localhost. Open it and select
each agent folder through **Add folder**. Keep the original folder names
(`.claude`, `.codex`, and `.cursor`). If the browser hides these folders, use
the local command.

The reader works offline after the page and its assets load. The recap uses
the actual dates in the selected calendar year, in UTC. If the date range
spans 31 calendar days or less, confirm that it is your complete history since
you started or add another source. Cursor messages without reliable dates
stay out of annual counts and scoring.

History text is processed in memory. The local reader has no uploads,
analytics, or remote assets. Saved images show the visible recap, which uses
aggregate facts and fixed observation text. Image copy requires browser
clipboard support. PNG downloads and wallpaper are available from the recap.

Run `npm test` to check synthetic histories. Use `npm pack` to build a local
tarball for installation and testing.

By Tem. MIT licensed.
