// The small trained layer on top of the encoder. It reads the encoder's vector
// for a piece of text plus six plain facts about that text.
export const labels = ['warm', 'neutral', 'curt', 'frustrated', 'aside'];

const courtesy = /(?<!\p{L})(?:please|pls|plz|thanks?|thank you|thx|ty|appreciate\p{L}*|gracias|por favor|merci|s['’]il (?:te|vous) pla[iî]t|danke|vielen dank|bitte|obrigad[oa]|grazie|per favore|спасибо|пожалуйста)(?!\p{L})|谢谢|感谢|ありがと|お願い/iu;

export function facts(text) {
  const words = text.trim().split(/\s+/u).length;
  const letters = text.match(/\p{L}/gu) ?? [];
  const capitals = letters.filter((letter) => /\p{Lu}/u.test(letter)).length;
  return [
    Math.min(words, 4) / 4,
    Math.min(Math.log1p(words) / 5, 1),
    Number(courtesy.test(text)),
    Number(/[!！]/u.test(text)),
    Number(/[?？]/u.test(text)),
    Number(letters.length > 3 && capitals / letters.length > 0.7),
  ];
}

export function inputs(vector, text, { mean, scale, factWeight }) {
  const row = new Float64Array(vector.length + 6);
  for (let i = 0; i < vector.length; i++) row[i] = (vector[i] - mean[i]) * scale;
  facts(text).forEach((value, i) => { row[vector.length + i] = value * factWeight; });
  return row;
}

export function softmax(values) {
  const top = Math.max(...values);
  const powers = values.map((value) => Math.exp(value - top));
  const total = powers.reduce((sum, value) => sum + value, 0);
  return powers.map((value) => value / total);
}

export function applyHead(row, { weights, bias }) {
  return softmax(weights.map((weight, label) => {
    let sum = bias[label];
    for (let i = 0; i < row.length; i++) sum += weight[i] * row[i];
    return sum;
  }));
}
