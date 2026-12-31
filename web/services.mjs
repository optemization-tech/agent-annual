import { displayReport } from '../src/score/names.mjs';

const skills = new Set([
  'imagegen', 'openai-docs', 'skill-creator', 'skill-installer', 'pdf',
  'spreadsheet', 'doc', 'playwright',
]);
export const cards = Object.freeze({
  messages: 'Human messages',
  skills: 'Installed skills',
  agents: 'Installed agents',
  verdict: 'Local Judgment Day score',
});
const integer = (n, min, max) => Number.isInteger(n) && n >= min && n <= max;
const object = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const only = (value, keys) => object(value) && Object.keys(value).every((key) => keys.includes(key));
const COMPARISON_VERSION = 2; // Version 2 separates tone-model bands from old courtesy-word bands.
const PUBLICATION_VERSION = 1;
const base = (value, version) => value.version === version && integer(value.year, 2000, new Date().getUTCFullYear());

export function validComparison(value) {
  return only(value, ['version', 'year', 'messages', 'scoreBand', 'skillIds']) && base(value, COMPARISON_VERSION)
    && integer(value.messages, 1, 10_000_000)
    && (value.scoreBand === null || integer(value.scoreBand, 0, 4))
    && Array.isArray(value.skillIds) && value.skillIds.length <= skills.size
    && new Set(value.skillIds).size === value.skillIds.length
    && value.skillIds.every((id) => skills.has(id));
}

export function validPublication(value) {
  return only(value, ['version', 'year', 'name', 'handle', 'cards']) && base(value, PUBLICATION_VERSION)
    && typeof value.name === 'string' && /^[\p{L}\p{M}\p{N}][\p{L}\p{M}\p{N} .'’_-]{0,39}$/u.test(value.name)
    && (value.handle === undefined || (typeof value.handle === 'string' && /^[A-Za-z0-9_]{1,15}$/u.test(value.handle)))
    && only(value.cards, Object.keys(cards)) && Object.keys(value.cards).length > 0
    && Object.entries(value.cards).every(([key, n]) => integer(n, 0, key === 'verdict' ? 100 : 10_000_000));
}

export function comparisonPayload(report) {
  const score = report.judgment?.score;
  return {
    version: COMPARISON_VERSION,
    year: report.year,
    messages: report.habits?.messages,
    scoreBand: integer(score, 0, 100) ? Math.min(4, Math.floor(score / 20)) : null,
    skillIds: [...new Set((displayReport(report).skills?.top ?? []).map(({ name }) => name).filter((id) => skills.has(id)))].sort(),
  };
}

export function publicationOptions(report) {
  const values = {
    messages: report.habits?.messages,
    skills: report.setup?.skills,
    agents: report.setup?.agents,
    verdict: report.judgment?.score,
  };
  return Object.entries(values).filter(([key, n]) => integer(n, 0, key === 'verdict' ? 100 : 10_000_000));
}

function element(tag, text) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  return node;
}

function consent({ title, explanation, endpoint, action, fields, read, validate }) {
  const dialog = element('dialog');
  dialog.setAttribute('aria-label', title);
  const form = element('form');
  const preview = element('pre');
  const status = element('p');
  status.setAttribute('role', 'status');
  const send = element('button', title);
  send.type = 'submit';
  const cancel = element('button', 'Cancel');
  cancel.type = 'button';
  cancel.onclick = () => dialog.close();
  function update() {
    const payload = read();
    preview.textContent = JSON.stringify(payload, null, 2);
    send.disabled = !validate(payload);
  }
  form.append(element('h2', title), element('p', explanation), ...fields,
    element('p', 'Data to send to ' + endpoint.hostname), preview,
    element('p', 'The request also sends a random key for your private removal link.'), send, cancel, status);
  const privateLink = element('a', 'Save this private removal link');
  const receipt = element('p');
  receipt.hidden = true;
  receipt.append(privateLink);
  form.append(receipt);
  let removalKey;
  form.addEventListener('input', update);
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const payload = read();
    if (send.disabled || !validate(payload)) return;
    send.disabled = true;
    cancel.disabled = true;
    for (const input of form.querySelectorAll('input')) input.disabled = true;
    try {
      removalKey ??= btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(24))))
        .replaceAll('+', '-').replaceAll('/', '_');
      privateLink.href = new URL('?action=remove#' + removalKey, endpoint).href;
      privateLink.target = '_blank';
      privateLink.rel = 'noopener noreferrer';
      const response = await fetch(new URL('?action=' + action, endpoint), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Annual-Removal-Key': removalKey },
        body: JSON.stringify(payload),
        credentials: 'omit',
        redirect: 'error',
        referrerPolicy: 'no-referrer',
      });
      if (!response.ok) throw Error();
      const result = await response.json();
      status.textContent = result.comparison
        ? `Your message count is at or above ${result.comparison.percentile}% of contributions in this group, in 10-point bands.`
        : action === 'compare' ? 'Comparison unavailable for this group.' : 'Your page is public.';
      if (result.pageUrl) {
        const url = new URL(result.pageUrl);
        if (url.origin === endpoint.origin && url.pathname === endpoint.pathname) {
          const link = element('a', 'View public page');
          link.href = url.href;
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
          const row = element('p');
          row.append(link);
          form.append(row);
        }
      }
      cancel.textContent = 'Close';
    } catch {
      status.textContent = 'The request could not be confirmed.';
      for (const input of form.querySelectorAll('input')) input.disabled = false;
      update();
    } finally {
      receipt.hidden = !removalKey;
      cancel.disabled = false;
    }
  });
  dialog.addEventListener('cancel', (event) => {
    if (cancel.disabled) event.preventDefault();
  });
  dialog.addEventListener('close', () => dialog.remove());
  dialog.append(form);
  document.body.append(dialog);
  update();
  dialog.showModal();
}

export function createServices(report) {
  if (typeof document === 'undefined' || typeof globalThis.HTMLDialogElement?.prototype.showModal !== 'function') {
    return {};
  }
  const settings = document.querySelector('meta[name="agent-annual-services"]');
  let endpoint;
  try {
    endpoint = new URL(settings?.content);
    if (endpoint.protocol !== 'https:' || endpoint.href !== endpoint.origin + '/api/annual') return {};
  } catch {
    return {};
  }
  const callbacks = {};
  if (settings.dataset.compare === 'on' && validComparison(comparisonPayload(report))) {
    callbacks.compare = () => {
      // Read the report now, because the user can hide names after it loads.
      const comparison = comparisonPayload(report);
      consent({
        title: 'Add my numbers',
        explanation: 'Send these numbers to contribute to a group comparison. Save your private removal link.',
        endpoint, action: 'compare', fields: [], read: () => comparison, validate: validComparison,
      });
    };
  }
  const options = publicationOptions(report);
  if (settings.dataset.publish === 'on' && options.length) {
    callbacks.publish = () => {
      const name = element('input');
      name.value = 'Anonymous';
      name.maxLength = 40;
      const handle = element('input');
      handle.maxLength = 15;
      const nameLabel = element('label', 'Display name ');
      const handleLabel = element('label', 'Optional handle without @ ');
      nameLabel.append(name);
      handleLabel.append(handle);
      const selection = options.map(([id, value]) => {
        const input = element('input');
        input.type = 'checkbox';
        const label = element('label', ' ' + cards[id] + ' · ' + value);
        label.prepend(input);
        return { id, value, input, label };
      });
      consent({
        title: 'Publish my page',
        explanation: 'Anyone with the link can view the fields you choose. Save your private removal link.',
        endpoint, action: 'publish', validate: validPublication,
        fields: [nameLabel, handleLabel, ...selection.map(({ label }) => {
          const row = element('p');
          row.append(label);
          return row;
        })],
        read: () => ({
          version: PUBLICATION_VERSION, year: report.year, name: name.value.trim(),
          ...(handle.value.trim() ? { handle: handle.value.trim() } : {}),
          cards: Object.fromEntries(selection.filter(({ input }) => input.checked).map(({ id, value }) => [id, value])),
        }),
      });
    };
  }
  return callbacks;
}
