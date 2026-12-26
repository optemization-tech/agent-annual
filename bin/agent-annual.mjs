#!/usr/bin/env node
import { randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import { readFile, realpath } from 'node:fs/promises';
import { createServer } from 'node:http';
import { homedir } from 'node:os';
import { isAbsolute, join } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { collect } from '../src/import/index.mjs';
import { walk } from '../src/import/node.mjs';
import { createScorer } from '../src/score/index.mjs';

const directory = new URL('../dist/', import.meta.url);

const contentTypes = {
  'index.html': 'text/html; charset=utf-8',
  'entry.mjs': 'text/javascript; charset=utf-8',
  'learning/topics.mjs': 'text/javascript; charset=utf-8',
};

const policy = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "connect-src 'none'",
  "frame-src 'self' about:",
  "frame-ancestors 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

export async function serve(payload) {
  const assets = new Map();
  for (const [file, type] of Object.entries(contentTypes)) {
    const asset = file === 'learning/topics.mjs'
      ? new URL('../learning/topics.mjs', import.meta.url)
      : new URL(file, directory);
    assets.set(file, { type, body: await readFile(asset, 'utf8') });
  }
  const index = assets.get('index.html');
  const json = JSON.stringify(payload).replaceAll('<', '\\u003c');
  index.body = index.body.replace('</body>', `<script type="application/json" id="local-annual">${json}</script>\n</body>`);

  const tokenPath = `/${randomBytes(24).toString('hex')}/`;
  let host;
  const server = createServer((request, response) => {
    if (request.method !== 'GET' || request.headers.host !== host ||
        !request.url.startsWith(tokenPath)) {
      response.writeHead(404).end();
      return;
    }
    const filename = request.url.slice(tokenPath.length) || 'index.html';
    const asset = assets.get(filename);
    if (!asset) {
      response.writeHead(404).end();
      return;
    }
    response.writeHead(200, {
      'Content-Type': asset.type,
      'Content-Security-Policy': policy,
      'Cache-Control': 'no-store',
      'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff',
    }).end(asset.body);
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  host = `127.0.0.1:${server.address().port}`;
  return { url: `http://${host}${tokenPath}`, server };
}

async function run() {
  const { values } = parseArgs({
    options: {
      year: { type: 'string' },
      root: { type: 'string', multiple: true },
      demo: { type: 'boolean' },
      yes: { type: 'boolean' },
      'no-open': { type: 'boolean' },
      help: { type: 'boolean', short: 'h' },
    },
  });
  if (values.help) {
    console.log('Usage: agent-annual [--year YYYY] [--root ABSOLUTE_DIRECTORY] [--demo] [--yes] [--no-open]');
    return;
  }
  const currentYear = new Date().getFullYear();
  const year = values.year === undefined ? currentYear : Number(values.year);
  if (!Number.isInteger(year) || year < 2000 || year > currentYear) throw new Error('Choose a valid calendar year.');
  let payload = { demo: true, year };
  if (!values.demo) {
    const roots = values.root ?? ['.claude', '.codex', '.cursor'].map(name => join(homedir(), name));
    if (roots.some(root => !isAbsolute(root))) throw new Error('Use absolute paths for --root.');
    if (!values.yes) {
      if (!process.stdin.isTTY) throw new Error('Use --yes to authorize local history reads, or use --demo.');
      const terminal = createInterface({ input: process.stdin, output: process.stdout });
      try {
        const answer = await terminal.question(
          `Read local Agent Annual history for ${year} and open a private recap? [y/N] `
        );
        if (!/^y(?:es)?$/i.test(answer.trim())) return;
      } finally {
        terminal.close();
      }
    }
    console.log('Reading local history. Message text stays on this device.');
    const scorer = createScorer();
    const facts = await collect(walk(roots), { year, onMessage: scorer.onMessage });
    payload = { report: scorer.finish(facts), diagnostics: facts.warnings };
  }

  const { url } = await serve(payload);
  console.log(`Open the private Annual at ${url}\nPress Ctrl+C to close it.`);
  if (!values['no-open']) {
    const opener = process.platform === 'darwin' ? 'open' : 'xdg-open';
    const child = spawn(opener, [url], { stdio: 'ignore' });
    child.on('error', () => {});
    child.unref();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(await realpath(process.argv[1]).catch(() => '')).href) {
  try {
    await run();
  } catch (error) {
    console.error(error.code === 'ENOENT' ? 'Build the local app with npm run build first.' : error.message);
    process.exitCode = 1;
  }
}
