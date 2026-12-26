export async function decompress(stream) {
  let native;
  try {
    native = new DecompressionStream('zstd');
  } catch {
    // The browser may lack native Zstandard support.
  }
  if (native) return stream.pipeThrough(native);

  if (typeof process !== 'undefined' && process.versions?.node) {
    const moduleName = 'node:zlib';
    const { createZstdDecompress } = await import(moduleName);
    if (createZstdDecompress) {
      const streamModule = 'node:stream';
      const { Duplex } = await import(streamModule);
      const transform = Duplex.toWeb(createZstdDecompress());
      return stream.pipeThrough(transform);
    }
  }

  const { Decompress } = await import('fzstd');
  let decoder;
  return stream.pipeThrough(new TransformStream({
    start(controller) {
      decoder = new Decompress(chunk => controller.enqueue(chunk));
    },
    transform(chunk) {
      decoder.push(chunk);
    },
    flush() {
      decoder.push(new Uint8Array(), true);
    },
  }));
}
