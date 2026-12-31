import { constants, createReadStream } from 'node:fs';
import { lstat, opendir, realpath } from 'node:fs/promises';
import { isAbsolute, join, resolve } from 'node:path';
import { Readable } from 'node:stream';
import { classify } from './paths.mjs';

const denied = ({ code }) => code === 'EACCES' || code === 'EPERM';

async function* visit(directory, onSkip) {
  try {
    for await (const entry of await opendir(directory)) {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) {
        if (!['.git', 'node_modules', 'plugins'].includes(entry.name)) yield* visit(path, onSkip);
      } else if (entry.isFile() && classify(path)) {
        yield { path, stream: () => Readable.toWeb(createReadStream(path, {
          flags: constants.O_RDONLY | constants.O_NOFOLLOW,
        })) };
      }
    }
  } catch (error) {
    // One closed folder must not stop the recap.
    if (!denied(error)) throw error;
    onSkip({ path: directory, reason: 'unreadable' });
  }
}

export async function* walk(roots, { onSkip = () => {} } = {}) {
  for (const root of roots) {
    if (!isAbsolute(root)) throw new TypeError('Import roots must be absolute directories.');
    const path = resolve(root);
    try {
      const info = await lstat(path);
      const linked = info.isSymbolicLink();
      if (!linked && !info.isDirectory()) continue;
      if (linked || await realpath(path) !== path) {
        onSkip({ path, reason: 'link' });
        continue;
      }
      yield* visit(path, onSkip);
    } catch (error) {
      if (denied(error)) onSkip({ path, reason: 'unreadable' });
      else if (error.code !== 'ENOENT') throw error;
    }
  }
}
