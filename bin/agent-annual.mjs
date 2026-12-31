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
import { MODEL, downloadModel, hasModel, loadClassifier, modelDirectory } from '../src/tone/model.mjs';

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

const megabytes = (bytes) => `${Math.round(bytes / 1e6)} MB`;

async function confirm(question) {
  const terminal = createInterface({ input: process.stdin, output: process.stdout });
  try {
    return /^y(?:es)?$/i.test((await terminal.question(question)).trim());
  } finally {
    terminal.close();
  }
}

function progress(label) {
  let shown = -1;
  return (done, total) => {
    const percent = Math.floor(100 * done / total);
    if (percent === shown || (!process.stdout.isTTY && percent % 25)) return;
    shown = percent;
    process.stdout.write(process.stdout.isTTY ? `\r${label} ${percent}%${percent === 100 ? '\n' : ''}` : `${label} ${percent}%\n`);
  };
}

// The model can read calm criticism as frustration, so the score is not
// released. Only the undocumented --experimental-tone turns it on.
export function wantsTone(values, log = console.log) {
  if (values['experimental-tone']) return true;
  if (values.tone) log('The Judgment Day score is not released yet. Your recap will show the verdicts without a score.');
  return false;
}

// The score needs a model on this computer, and the user approves that
// download on its own. Approval to read history is not enough.
export async function prepareTone({ choice, interactive, ask = confirm, log = console.log,
  installed = hasModel, download = downloadModel, onFail = () => {} }) {
  if (choice === false) return false;
  if (await installed()) return true;
  log([
    'Judgment Day can score how you talk to your agents. This needs a small model on this computer.',
    `  Model:   ${MODEL.name}, ${MODEL.license} license`,
    `  Source:  https://${MODEL.source}`,
    `  Size:    ${megabytes(MODEL.bytes)}, saved in ${modelDirectory()}`,
    'Your messages stay on this computer. The download sends no history.',
  ].join('\n'));
  if (choice !== true) {
    if (!interactive) {
      log('Skipped. The download needs your approval. Your recap will show the verdicts without a score.');
      return false;
    }
    if (!await ask('Download the model? [y/N] ')) {
      log('Skipped. Your recap will show the verdicts without a score.');
      return false;
    }
  }
  try {
    await download({ onProgress: progress('Downloading the tone model') });
    return true;
  } catch (error) {
    onFail();
    log(`${error.message} Your recap will show the verdicts without a score.`);
    return false;
  }
}

export async function rateTone(scorer, { load = loadClassifier, log = console.log } = {}) {
  let classifier;
  try {
    classifier = await load();
    log('Rating your messages on this computer. A large history can take several minutes.');
    await scorer.rate(classifier, progress('Rating messages'));
  } catch {
    // Error details could quote a message, so never print them.
    scorer.failTone('model');
    log('The tone model could not finish. Your recap will show the verdicts without a score.');
  } finally {
    try { await classifier?.close(); } catch {}
  }
}

export function skipWarning({ path, reason }) {
  const parts = path.replaceAll('\\', '/').split('/');
  const tool = parts.includes('.claude') ? 'Claude Code' : parts.includes('.codex') ? 'Codex' : parts.includes('.cursor') ? 'Cursor' : 'Agent history';
  return reason === 'link' ? `${tool}: the history folder is a link, so it was not read.` : `${tool}: could not open a folder.`;
}

async function run() {
  const { values } = parseArgs({
    options: {
      year: { type: 'string' },
      root: { type: 'string', multiple: true },
      demo: { type: 'boolean' },
      yes: { type: 'boolean' },
      'no-open': { type: 'boolean' },
      tone: { type: 'boolean' },
      'no-tone': { type: 'boolean' },
      'experimental-tone': { type: 'boolean' },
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
  const rated = wantsTone(values);
  let payload = { demo: true, year };
  if (!values.demo) {
    const roots = values.root ?? ['.claude', '.codex', '.cursor'].map(name => join(homedir(), name));
    if (roots.some(root => !isAbsolute(root))) throw new Error('Use absolute paths for --root.');
    if (!values.yes) {
      if (!process.stdin.isTTY) throw new Error('Use --yes to authorize local history reads, or use --demo.');
      if (!await confirm(`Read local Agent Annual history for ${year} and open a private recap? [y/N] `)) return;
    }
    let toneDownloadFailed = false;
    const skipped = [];
    // Without the flag, a model from an earlier run must have no effect.
    const tone = rated && await prepareTone({
      choice: true,
      onFail: () => { toneDownloadFailed = true; },
    });
    console.log('Reading local history. Message text stays on this device.');
    const scorer = createScorer({ keepText: tone });
    if (toneDownloadFailed) scorer.failTone('download');
    const facts = await collect(walk(roots, { onSkip: skip => skipped.push(skip) }), { year, onMessage: scorer.onMessage });
    for (const warning of new Set(skipped.map(skipWarning))) {
      if (!facts.warnings.includes(warning)) facts.warnings.push(warning);
      console.log(warning);
    }
    if (tone) await rateTone(scorer);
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
