import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { build } from 'esbuild';

await mkdir('dist', { recursive: true });
await build({
  stdin: {
    contents: "import { start } from './web/entry.mjs'; start();",
    resolveDir: process.cwd(),
  },
  bundle: true,
  platform: 'browser',
  format: 'esm',
  outfile: 'dist/entry.mjs',
  minify: true,
  legalComments: 'linked',
});
// The local command runs the tone model with WebAssembly. Ship only the parts
// it needs, so an install stays small and has no native modules.
const runtime = new URL('../node_modules/onnxruntime-web/', import.meta.url);
await mkdir('dist/tone', { recursive: true });
await build({
  stdin: {
    contents: "export * as ort from 'onnxruntime-web'; export { Tokenizer } from '@huggingface/tokenizers';",
    resolveDir: process.cwd(),
  },
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node18',
  outfile: 'dist/tone/runtime.mjs',
  minify: true,
  legalComments: 'none',
});
for (const file of ['ort-wasm-simd-threaded.mjs', 'ort-wasm-simd-threaded.wasm']) {
  await copyFile(new URL(`dist/${file}`, runtime), `dist/tone/${file}`);
}
const [template, storyCss, entryCss] = await Promise.all(
  ['index.html', 'story.css', 'entry.css'].map(file => readFile(`web/${file}`, 'utf8')),
);
await writeFile('dist/index.html', template.replace(
  '<link rel="stylesheet" href="./story.css">',
  () => `<style>\n${storyCss}\n${entryCss}\n</style>`,
));
const bundled = ['fzstd', 'html2canvas', 'css-line-break', 'text-segmentation', 'utrie', 'base64-arraybuffer'];
const notices = await Promise.all(bundled.map(async name => {
  const license = await readFile(new URL(`../node_modules/${name}/LICENSE`, import.meta.url), 'utf8');
  return `${name}\n${license.trim()}`;
}));
const tokenizers = await readFile(new URL('../node_modules/@huggingface/tokenizers/LICENSE', import.meta.url), 'utf8');
notices.push(`@huggingface/tokenizers\n${tokenizers.trim()}`);
// The runtime package has no license file. This copy comes from its v1.31.1 source.
const onnx = await readFile(new URL('../licenses/onnxruntime.txt', import.meta.url), 'utf8');
notices.push(`onnxruntime-web and onnxruntime-common\n${onnx.trim()}\nNotices for its components: https://github.com/microsoft/onnxruntime/blob/v1.31.1/ThirdPartyNotices.txt`);
await writeFile('dist/THIRD-PARTY-LICENSES.txt', notices.join('\n\n') + '\n');
