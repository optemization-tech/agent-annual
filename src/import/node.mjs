import { constants, createReadStream } from 'node:fs';
import { lstat, opendir, realpath } from 'node:fs/promises';
import { isAbsolute, join, resolve } from 'node:path';
import { Readable } from 'node:stream';
import { classify } from './paths.mjs';

async function* visit(directory) {
  for await (const entry of await opendir(directory)) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      if (!['.git', 'node_modules', 'subagents', 'plugins'].includes(entry.name)) {
        yield* visit(path);
      }
    } else if (entry.isFile() && classify(path)) {
      yield { path, stream: () => Readable.toWeb(createReadStream(path, {
        flags: constants.O_RDONLY | constants.O_NOFOLLOW,
      })) };
    }
  }
}

export async function* walk(roots) {
  for (const root of roots) {
    if (!isAbsolute(root)) throw new TypeError('Import roots must be absolute directories.');
    const path = resolve(root);
    try {
      if (!(await lstat(path)).isDirectory() || await realpath(path) !== path) continue;
      yield* visit(path);
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
  }
}
