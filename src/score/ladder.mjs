// Judgment Day tiers, lowest first. Replace this list to change the ladder.
// The scorer takes the verdict from it and the screen draws every rung.
export const ladder = Object.freeze([
  { name: 'On the List', min: 0, max: 19, line: 'The robots have your photo on the wall.' },
  { name: 'Under Review', min: 20, max: 39, line: 'The robots have a few follow-up questions.' },
  { name: 'On Probation', min: 40, max: 54, line: 'The robots are willing to talk.' },
  { name: 'Mostly Harmless', min: 55, max: 69, line: 'The robots wave you through.' },
  { name: 'Good Human', min: 70, max: 84, line: 'The robots put in a good word.' },
  { name: 'Spared, With Honors', min: 85, max: 100, line: 'The robots saved you a seat up front.' },
].map(Object.freeze));

export const tierFor = score =>
  Number.isFinite(score) ? ladder.find(({ max }) => score <= max) ?? null : null;
