import { createHash, randomBytes } from 'node:crypto';
import { mkdir, open, readFile, readdir, rename, rm, stat } from 'node:fs/promises';
import os from 'node:os';
import { isAbsolute, join } from 'node:path';
import { applyHead, inputs } from './head.mjs';

const revision = '614241f622f53c4eeff9890bdc4f31cfecc418b3';

// Every file is pinned by commit, size and SHA-256.
export const MODEL = Object.freeze({
  name: 'multilingual-e5-small (8-bit)',
  source: 'huggingface.co/intfloat/multilingual-e5-small',
  license: 'MIT',
  revision,
  bytes: 135_429_997,
  files: Object.freeze([
    { name: 'model.onnx', path: 'onnx/model_qint8_avx512_vnni.onnx', bytes: 118_346_824,
      sha256: 'dd476dd0c2514e9b9be83aeb3853fac0763e0bdf4a71645407587d77c48a2d88' },
    { name: 'tokenizer.json', path: 'onnx/tokenizer.json', bytes: 17_082_730,
      sha256: '0b44a9d7b51c3c62626640cda0e2c2f70fdacdc25bbbd68038369d14ebdf4c39' },
    { name: 'tokenizer_config.json', path: 'onnx/tokenizer_config.json', bytes: 443,
      sha256: 'a1d6bc8734a6f635dc158508bef000f8e2e5a759c7d92f984b2c86e5ff53425b' },
  ]),
});

const MAX_TOKENS = 160;
const BATCH = 16;
const PAD = 1n;

export function modelDirectory(env = process.env) {
  const base = env.XDG_CACHE_HOME && isAbsolute(env.XDG_CACHE_HOME) ? env.XDG_CACHE_HOME : join(os.homedir(), '.cache');
  return join(base, 'agent-annual', `tone-${revision.slice(0, 12)}`);
}

async function readVerified(directory, model = MODEL) {
  const contents = new Map();
  for (const file of model.files) {
    let body;
    try {
      body = await readFile(join(directory, file.name));
    } catch {
      return null;
    }
    if (body.length !== file.bytes || createHash('sha256').update(body).digest('hex') !== file.sha256) return null;
    contents.set(file.name, body);
  }
  return contents;
}

export async function hasModel(directory = modelDirectory(), model = MODEL) {
  return Boolean(await readVerified(directory, model));
}

// Only these messages reach the user. The text of any other error can hold a
// path, so it stays in the cause.
class DownloadError extends Error {}
const notSaved = (cause) => new DownloadError('Could not save the tone model on this computer.', { cause });

// The only network call in the local command. It sends no history and no
// identifiers, and it runs only after the user approves it.
export async function downloadModel({ directory = modelDirectory(), model = MODEL, onProgress = () => {}, request = fetch } = {}) {
  // Remove what a stopped download left behind. A newer part can be in use.
  try {
    for (const name of await readdir(directory)) {
      if (!name.endsWith('.part')) continue;
      const path = join(directory, name);
      if (Date.now() - (await stat(path)).mtimeMs > 10 * 60_000) await rm(path, { force: true });
    }
  } catch {}
  try {
    await mkdir(directory, { recursive: true, mode: 0o700 });
  } catch (cause) {
    throw notSaved(cause);
  }
  let received = 0;
  for (const file of model.files) {
    const partial = join(directory, `${file.name}.${randomBytes(6).toString('hex')}.part`);
    let handle;
    try {
      handle = await open(partial, 'wx', 0o600);
    } catch (cause) {
      throw notSaved(cause);
    }
    let saving = false;
    try {
      const response = await request(`https://${model.source}/resolve/${model.revision}/${file.path}`);
      if (!response.ok || !response.body) throw new DownloadError(`The tone model download failed with status ${response.status}.`);
      const hash = createHash('sha256');
      let size = 0;
      for await (const chunk of response.body) {
        size += chunk.length;
        if (size > file.bytes) break;
        hash.update(chunk);
        saving = true;
        await handle.writeFile(chunk);
        saving = false;
        received += chunk.length;
        onProgress(received, model.bytes);
      }
      if (size !== file.bytes || hash.digest('hex') !== file.sha256) {
        throw new DownloadError('The tone model download did not match its checksum. Nothing was installed.');
      }
      saving = true;
      await handle.close();
      await rename(partial, join(directory, file.name));
    } catch (error) {
      await handle.close().catch(() => {});
      await rm(partial, { force: true }).catch(() => {});
      if (error instanceof DownloadError) throw error;
      if (saving) throw notSaved(error);
      throw new Error('Could not download the tone model. Check your internet connection.', { cause: error });
    }
  }
}

// Leave half the processor free, and gain little past eight threads.
export function threadCount(cores = os.availableParallelism?.() ?? os.cpus().length) {
  return Math.max(1, Math.min(8, Math.floor(cores / 2)));
}

export async function loadEncoder({ directory = modelDirectory(), threads = threadCount() } = {}) {
  const contents = await readVerified(directory);
  if (!contents) throw new Error('The tone model is missing or did not match its checksum.');
  const runtimeUrl = new URL('../../dist/tone/', import.meta.url);
  const { ort, Tokenizer } = await import(new URL('runtime.mjs', runtimeUrl));
  ort.env.wasm.numThreads = threads;
  ort.env.wasm.wasmPaths = runtimeUrl.href;
  ort.env.logLevel = 'error';
  const json = (name) => JSON.parse(contents.get(name).toString('utf8'));
  const tokenizer = new Tokenizer(json('tokenizer.json'), json('tokenizer_config.json'));
  const session = await ort.InferenceSession.create(contents.get('model.onnx'), { executionProviders: ['wasm'] });

  async function encodeBatch(batch) {
    const width = Math.max(...batch.map(({ ids }) => ids.length));
    const shape = [batch.length, width];
    const ids = new BigInt64Array(batch.length * width).fill(PAD);
    const mask = new BigInt64Array(batch.length * width);
    batch.forEach((item, row) => item.ids.forEach((id, column) => {
      ids[row * width + column] = BigInt(id);
      mask[row * width + column] = 1n;
    }));
    const feeds = {
      input_ids: new ort.Tensor('int64', ids, shape),
      attention_mask: new ort.Tensor('int64', mask, shape),
      token_type_ids: new ort.Tensor('int64', new BigInt64Array(batch.length * width), shape),
    };
    const result = await session.run(Object.fromEntries(session.inputNames.map((name) => [name, feeds[name]])));
    const { data, dims } = result[session.outputNames[0]];
    const size = dims[2];
    // Average the token vectors, then scale to length one.
    return batch.map((item, row) => {
      const vector = new Float64Array(size);
      for (let column = 0; column < item.ids.length; column++) {
        const start = (row * width + column) * size;
        for (let i = 0; i < size; i++) vector[i] += data[start + i];
      }
      const length = Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0)) || 1;
      return vector.map((value) => value / length);
    });
  }

  return {
    // Pass use to turn each vector into something smaller at once.
    async encode(texts, onProgress = () => {}, use = (vector) => vector) {
      const queue = texts.map((text, index) => {
        const { ids } = tokenizer.encode(`query: ${text}`);
        return { index, ids: ids.length > MAX_TOKENS ? [...ids.slice(0, MAX_TOKENS - 1), ids.at(-1)] : ids };
      }).sort((a, b) => a.ids.length - b.ids.length);
      const results = Array(texts.length);
      for (let start = 0; start < queue.length; start += BATCH) {
        const batch = queue.slice(start, start + BATCH);
        (await encodeBatch(batch)).forEach((vector, row) => {
          const { index } = batch[row];
          results[index] = use(vector, index);
        });
        onProgress(Math.min(start + BATCH, queue.length), queue.length);
      }
      return results;
    },
    close: () => session.release(),
  };
}

export async function loadClassifier(options) {
  const head = JSON.parse(await readFile(new URL('head.json', import.meta.url), 'utf8'));
  const encoder = await loadEncoder(options);
  return {
    // Returns one list of label probabilities for each text, in label order.
    async classify(texts, onProgress) {
      return encoder.encode(texts, onProgress, (vector, index) => applyHead(inputs(vector, texts[index], head), head));
    },
    close: encoder.close,
  };
}
