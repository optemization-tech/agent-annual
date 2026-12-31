// Rebuild src/tone/head.json from the fictional messages in training/.
// Needs the downloaded encoder. Real chat history must never go in here.
import { writeFile } from 'node:fs/promises';
import { facts, labels, softmax } from '../src/tone/head.mjs';
import { loadEncoder } from '../src/tone/model.mjs';
import { trainingSet } from '../training/tone-examples.mjs';

const factWeight = 2;
const decay = 1;
const steps = 800;
const round = (value) => Number(value.toPrecision(4));

const rows = trainingSet();
const encoder = await loadEncoder();
const vectors = await encoder.encode(rows.map(({ text }) => text));
await encoder.close();

const size = vectors[0].length;
const mean = Array.from({ length: size }, (_, i) => vectors.reduce((sum, v) => sum + v[i], 0) / rows.length);
const spread = mean.reduce((sum, m, i) =>
  sum + Math.sqrt(vectors.reduce((total, v) => total + (v[i] - m) ** 2, 0) / rows.length), 0) / size;
const scale = 4 / (spread * Math.sqrt(size));
const x = vectors.map((v, r) => Float64Array.from([
  ...v.map((value, i) => (value - mean[i]) * scale),
  ...facts(rows[r].text).map((value) => value * factWeight),
]));
const y = rows.map(({ label }) => labels.indexOf(label));
const width = x[0].length;

// Logistic regression over five labels, with momentum and weight decay.
const weights = labels.map(() => new Float64Array(width + 1));
const speed = labels.map(() => new Float64Array(width + 1));
let correct = 0;
for (let step = 0; step < steps; step++) {
  const change = labels.map(() => new Float64Array(width + 1));
  correct = 0;
  for (let r = 0; r < x.length; r++) {
    const row = x[r];
    const p = softmax(weights.map((w) => {
      let sum = w[width];
      for (let i = 0; i < width; i++) sum += w[i] * row[i];
      return sum;
    }));
    correct += Number(p.indexOf(Math.max(...p)) === y[r]);
    for (let k = 0; k < labels.length; k++) {
      const error = p[k] - Number(k === y[r]);
      for (let i = 0; i < width; i++) change[k][i] += error * row[i];
      change[k][width] += error;
    }
  }
  for (let k = 0; k < labels.length; k++) {
    for (let i = 0; i <= width; i++) {
      const slope = (change[k][i] + (i < width ? decay * weights[k][i] : 0)) / x.length;
      speed[k][i] = 0.95 * speed[k][i] + slope;
      weights[k][i] -= 0.05 * speed[k][i];
    }
  }
}
await writeFile(new URL('../src/tone/head.json', import.meta.url), JSON.stringify({
  labels, factWeight, scale: round(scale), mean: mean.map(round),
  weights: weights.map((w) => [...w.slice(0, width)].map(round)), bias: weights.map((w) => round(w[width])),
}) + '\n');
console.log(`Trained on ${rows.length} fictional messages. ${correct} fit.`);
process.exit(0);
