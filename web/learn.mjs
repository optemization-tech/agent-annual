import { topics, skillText, selectableFacts, recommendations } from '../learning/topics.mjs';

const styles = `
.aa-learn {
  --paper:#ffd486; color:#f5f2eb; background:#19191e; color-scheme:dark;
  border:1px solid #504950; border-radius:22px; padding:0;
  width:min(880px, calc(100% - 32px)); max-width:none;
  max-height:calc(100dvh - 32px); font: 15px/1.45 system-ui,sans-serif;
  overflow-wrap:anywhere; scroll-padding-top:120px;
}
.aa-learn::backdrop { background:#100c13bf; }
.aa-learn *, .aa-learn { box-sizing:border-box; }
.aa-learn header {
  padding:clamp(18px, 4vw, 36px); background:var(--paper); color:#25191c;
  display:flex; justify-content:space-between; align-items:start; gap:12px;
  position:sticky; top:0; z-index:1;
}
.aa-learn h2 { font-size:clamp(30px, 6vw, 60px); line-height:.95; letter-spacing:-.065em; margin:7px 0 0; }
.aa-learn h3 { margin:0 0 8px; font-size:19px; }
.aa-learn h4 { margin:12px 0 6px; }
.aa-learn p { margin:5px 0 10px; }
.aa-learn button {
  font:650 14px/1.2 system-ui,sans-serif; color:inherit; cursor:pointer;
  background:#ffffff14; border:1px solid currentColor; border-radius:8px;
  padding:8px 12px; min-height:42px;
}
.aa-learn button:hover { background:#ffffff26; }
.aa-learn button:disabled { opacity:.55; cursor:default; }
.aa-learn :focus-visible { outline:2px solid currentColor; outline-offset:3px; }
.aa-learn a { color:var(--paper); }
.aa-learn .aa-learn-body { padding:clamp(12px, 3vw, 26px); display:grid; gap:18px; }
.aa-learn .aa-learn-grid { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:8px; align-items:start; }
.aa-learn details, .aa-learn aside { background:#242329; border:1px solid #48434a; border-radius:12px; }
.aa-learn aside { padding:14px; }
.aa-learn aside ul { margin:0; padding-left:20px; }
.aa-learn summary { cursor:pointer; padding:12px 14px; }
.aa-learn summary span { display:block; color:#d0c7c9; font-size:13px; margin:4px 0 0 17px; }
.aa-learn .aa-learn-detail { padding:0 14px 14px; }
.aa-learn .aa-learn-tag { font:650 11px/1.4 ui-monospace,monospace; letter-spacing:.12em; text-transform:uppercase; }
.aa-learn .aa-learn-detail ol, .aa-learn .aa-learn-detail ul { padding-left:20px; }
.aa-learn .aa-learn-detail li { margin-bottom:6px; }
.aa-learn fieldset { border:0; padding:0; margin:0 0 12px; display:flex; flex-wrap:wrap; gap:4px 12px; }
.aa-learn label { display:flex; align-items:center; gap:5px; min-height:30px; }
.aa-learn input { accent-color:var(--paper); }
.aa-learn textarea {
  display:block; width:100%; min-height:140px; padding:10px; border-radius:8px;
  margin:4px 0 8px; background:#151419; color:inherit; font:inherit; resize:vertical;
}
.aa-learn output { margin-left:8px; }
@media(max-width:580px) { .aa-learn .aa-learn-grid { grid-template-columns:1fr; } }
`;

function node(tag, text, className) {
  const result = document.createElement(tag);
  if (text != null) result.textContent = text;
  if (className) result.className = className;
  return result;
}

function button(label, onClick) {
  const result = node('button', label);
  result.type = 'button';
  result.addEventListener('click', onClick);
  return result;
}

function list(tag, items) {
  const result = node(tag);
  for (const item of items) result.append(node('li', item));
  return result;
}

function learningCard(topic) {
  const card = node('details');
  card.id = 'aa-learn-' + topic.id;
  const summary = node('summary');
  summary.append(node('strong', topic.title), node('span', topic.summary));
  const detail = node('div', null, 'aa-learn-detail');
  if (topic.pack) {
    const pack = topic.pack;
    const save = button('Download SKILL.md', () => {
      const url = URL.createObjectURL(new Blob([skillText(pack)], { type: 'text/markdown;charset=utf-8' }));
      const link = node('a');
      link.href = url;
      link.download = 'SKILL.md';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
    detail.append(
      node('p', 'Skill pack', 'aa-learn-tag'), list('ol', pack.steps),
      node('h4', 'Practice'), node('p', pack.practice),
      node('h4', 'Check your work'), node('p', pack.check),
      node('p', `Save SKILL.md in a folder named ${pack.name}. Check your agent’s skill guide for where to place the folder.`), save,
    );
  }
  const links = node('ul');
  for (const [title, url, description] of topic.refs) {
    const item = node('li');
    const link = node('a', title + ' ↗');
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    item.append(link, node('div', description));
    links.append(item);
  }
  detail.append(node('h4', 'Public reading'), links);
  card.append(summary, detail);
  return card;
}

function followUp(report) {
  const section = node('details');
  section.append(node('summary', 'Make a follow-up prompt'));
  const detail = node('div', null, 'aa-learn-detail');
  const fieldset = node('fieldset');
  fieldset.append(node('legend', 'Choose which counts to include'));
  const preview = node('textarea');
  preview.readOnly = true;
  preview.id = 'aa-learn-preview';
  const label = node('label', 'Prompt preview');
  label.htmlFor = preview.id;
  const status = node('output');
  const copy = button('Copy prompt', async () => {
    try {
      await navigator.clipboard.writeText(preview.value);
      status.textContent = 'Prompt copied.';
    } catch {
      preview.focus();
      preview.select();
      status.textContent = 'Text selected. Use your device’s copy command.';
    }
  });
  const facts = selectableFacts(report).map(([name, value]) => {
    const check = node('input');
    check.type = 'checkbox';
    const option = node('label');
    option.append(check, document.createTextNode(`${name} (${value})`));
    fieldset.append(option);
    return { check, name, value };
  });
  function update() {
    const selected = facts.filter(({ check }) => check.checked);
    preview.value = selected.length ? [
      'Use only the selected Agent Annual counts below as context.',
      'Suggest one small workflow improvement I can test this week. Include a success check.',
      'Ask me before you take any action.',
      '', ...selected.map(({ name, value }) => `- ${name}: ${value}`),
    ].join('\n') : '';
    preview.placeholder = 'Select a count to build your prompt.';
    copy.disabled = !selected.length;
    status.textContent = '';
  }
  fieldset.addEventListener('change', update);
  update();
  detail.append(node('p', 'Choose counts to preview and copy a prompt. If you paste it into an agent, that agent receives the selected counts.'));
  if (facts.length) detail.append(fieldset, label, preview, copy, status);
  else detail.append(node('p', 'This report has no counts to include.'));
  section.append(detail);
  return section;
}

export function openLearning(report) {
  const existing = document.querySelector('.aa-learn[open]');
  if (existing) return existing;
  const opener = document.activeElement;
  const dialog = node('dialog', null, 'aa-learn');
  dialog.setAttribute('aria-labelledby', 'aa-learn-title');
  const heading = node('h2', 'What’s next?');
  heading.id = 'aa-learn-title';
  const title = node('div');
  title.append(node('div', '✳ Agent Annual', 'aa-learn-tag'), heading);
  function restoreFocus() {
    dialog.remove();
    if (opener?.isConnected && !opener.disabled) opener.focus();
  }

  function dismiss() {
    dialog.close();
    restoreFocus();
  }

  const close = button('Close', dismiss);
  close.autofocus = true;
  const header = node('header');
  header.append(title, close);

  const suggestion = node('aside');
  suggestion.append(node('h3', 'Where to start'));
  const picks = node('ul');
  for (const [id, reason] of recommendations(report)) {
    const pick = node('li');
    const jump = node('a', topics.find(topic => topic.id === id).title);
    jump.href = '#aa-learn-' + id;
    jump.addEventListener('click', event => {
      event.preventDefault();
      const card = dialog.querySelector(jump.hash);
      card.open = true;
      const summary = card.querySelector('summary');
      summary.focus();
      summary.scrollIntoView({ block: 'nearest' });
    });
    pick.append(jump, document.createTextNode(' · ' + reason));
    picks.append(pick);
  }
  suggestion.append(picks);

  const choices = node('section');
  const grid = node('div', null, 'aa-learn-grid');
  grid.append(...topics.map(learningCard));
  choices.append(node('h3', 'Choose a topic'), grid);
  const body = node('div', null, 'aa-learn-body');
  body.append(suggestion, choices, followUp(report));

  dialog.append(node('style', styles), header, body);
  dialog.addEventListener('cancel', event => {
    event.preventDefault();
    dismiss();
  });
  dialog.addEventListener('close', () => {
    if (dialog.isConnected) restoreFocus();
  }, { once: true });
  document.body.append(dialog);
  dialog.showModal();
  return dialog;
}
