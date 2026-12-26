import { mkdir, readFile, writeFile } from 'node:fs/promises';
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
await writeFile('dist/THIRD-PARTY-LICENSES.txt', notices.join('\n\n') + '\n');
