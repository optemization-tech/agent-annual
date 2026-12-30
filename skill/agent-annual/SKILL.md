---
name: agent-annual
description: Open a private local year recap for Claude Code, Codex, and Cursor history.
---

Run the installed Agent Annual command on this computer. Confirm the year with the user if they supplied no year and want an edition other than the current year.

Run `agent-annual --year YYYY --yes --no-open` only after the user approves reading their local history. If they ask for a sample, run `agent-annual --demo --no-open`.

The Judgment Day score is optional. It needs a 135 MB model from huggingface.co that runs on this computer. Tell the user the source and size. Add `--tone` only after the user approves that download. Without it, the recap shows every verdict and no personal score.

Keep the process running and tell the user to open the loopback URL it prints. If the command is absent, ask the user to install it from their approved Agent Annual package or checkout.

Do not read, print, upload, or paste transcript files into this chat. The local program reads them and the browser displays the recap.
