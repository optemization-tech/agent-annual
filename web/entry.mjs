import { demoForYear } from './demo-data.mjs';
import { collect, cursorMissingDates } from '../src/import/index.mjs';
import { createScorer } from '../src/score/index.mjs';
import { classify } from '../src/import/paths.mjs';
import { toolYear } from './findings.mjs';
import { render } from './story.mjs';
import { openLearning } from './learn.mjs';
import { createServices } from './services.mjs';
import { copyImage, downloadImage, downloadWallpaper } from './export.mjs';

const currentYear = new Date().getFullYear();

export function coverage(facts) {
  if (!facts.sources.length) return 'empty';
  const dates = facts.sources.flatMap(({ first, last }) => [first, last])
    .map(date => Date.parse(`${date.slice(0, 10)}T00:00:00Z`));
  const days = (Math.max(...dates) - Math.min(...dates)) / 86_400_000 + 1;
  return days <= 31 ? 'confirm' : 'ready';
}

// The note about Cursor is a banner only when the Setup screen shows Cursor.
// The import notes hold it in each case.
export function importNotes(report, diagnostics) {
  const shown = toolYear(report.sources, report.year).rows.some(({ name }) => name === 'Cursor');
  return { banner: shown && diagnostics.includes(cursorMissingDates) ? cursorMissingDates : undefined, notes: diagnostics };
}

export async function* browserFiles(files) {
  for (const file of files) {
    const path = file.webkitRelativePath;
    if (path && classify(path)) yield { path, stream: () => file.stream() };
  }
}

async function analyze(files, year) {
  const scorer = createScorer();
  const facts = await collect(files, { year, onMessage: scorer.onMessage });
  return { report: scorer.finish(facts), diagnostics: facts.warnings };
}

function element(tag, text) {
  const result = document.createElement(tag);
  if (text) result.textContent = text;
  return result;
}

function button(text, action) {
  const result = element('button', text);
  result.type = 'button';
  result.addEventListener('click', action);
  return result;
}

export function start() {
  const root = document.querySelector('#app');
  const inputs = [];
  let year = currentYear;

  function finish(report, isDemo = false, diagnostics = []) {
    const { banner, notes } = importNotes(report, diagnostics);
    const actions = {
      download: downloadImage,
      wallpaper: downloadWallpaper,
      sample: isDemo,
      coverageNote: banner,
      ...(notes.length ? { showImportNotes: () => openImportNotes(notes) } : {}),
      restart: () => {
        inputs.length = 0;
        show();
      },
      ...(!isDemo ? createServices(report) : {}),
    };
    if (globalThis.ClipboardItem && navigator.clipboard?.write) actions.copy = copyImage;
    actions.learn = () => openLearning(report);
    render(root, report, actions);
    root.querySelector('h1')?.focus();
  }

  function openImportNotes(notes) {
    const opener = document.activeElement;
    const dialog = element('dialog');
    dialog.className = 'entry-import-notes';
    dialog.setAttribute('aria-label', 'History coverage and import notes');
    const list = element('ul');
    for (const note of notes) list.append(element('li', note));
    const close = button('Close', () => dialog.close());
    close.autofocus = true;
    dialog.append(element('h2', 'History coverage and import notes'), list, close);
    document.body.append(dialog);
    dialog.addEventListener('close', () => {
      dialog.remove();
      opener?.focus();
    }, { once: true });
    dialog.showModal();
  }

  function review({ report, diagnostics = [] }, panel, notice) {
    if (diagnostics.length) {
      const list = element('ul');
      for (const diagnostic of diagnostics) list.append(element('li', diagnostic));
      notice.replaceChildren(list);
    }
    switch (coverage(report)) {
      case 'ready':
        finish(report, false, diagnostics);
        break;
      case 'empty':
        notice.prepend(element('p', diagnostics.includes(cursorMissingDates)
          ? `No dated messages are available for the ${report.year} Annual. Add a dated Claude Code or Codex folder, or try the sample.`
          : `No dated activity for ${report.year}. Choose another folder or try the sample.`));
        break;
      case 'confirm':
        notice.prepend(element('p', 'The records span 31 calendar days or less. Is this all your history since you started?'));
        notice.append(button('Yes, show my Annual', () => finish(report, false, diagnostics)));
        break;
    }
  }

  function show(initial) {
    const panel = element('main');
    panel.className = 'entry-panel';
    const mark = element('span', '✳');
    mark.className = 'entry-mark';
    panel.append(mark, element('h1', 'Agent Annual'),
      element('p', 'Your year with Claude Code, Codex, and Cursor.'));
    const privacy = element('p', 'History stays on this device. Choose your agent folders to make your Annual.');
    privacy.className = 'entry-muted';
    panel.append(privacy);
    const yearLabel = element('label', 'Calendar year');
    const yearInput = element('input');
    yearInput.type = 'number';
    yearInput.min = '2000';
    yearInput.max = String(currentYear);
    yearInput.value = String(year);
    yearLabel.append(yearInput);
    panel.append(yearLabel);
    const notice = element('div');
    notice.setAttribute('aria-live', 'polite');
    const controls = element('div');
    controls.className = 'entry-controls';
    const picker = element('input');
    picker.type = 'file';
    picker.setAttribute('webkitdirectory', '');
    picker.multiple = true;
    picker.hidden = true;
    const load = button('Make my Annual', async () => {
      if (!yearInput.reportValidity()) return;
      year = Number(yearInput.value);
      notice.textContent = 'Reading local history…';
      load.disabled = true;
      try {
        review(await analyze(browserFiles(inputs), year), panel, notice);
      } catch {
        notice.textContent = 'Could not read the selected folders. Try again or use the local command.';
      } finally {
        load.disabled = false;
      }
    });
    load.disabled = !inputs.length;
    const picked = element('p');
    picked.className = 'entry-muted';
    picker.addEventListener('change', () => {
      notice.replaceChildren();
      for (const file of picker.files) inputs.push(file);
      picker.value = '';
      picked.textContent = `${inputs.length} local files selected.`;
      load.disabled = !inputs.length;
    });
    if ('webkitdirectory' in picker) controls.append(button('Add folder', () => picker.click()), load);
    controls.append(button('Try a sample', () => {
      if (!yearInput.reportValidity()) return;
      year = Number(yearInput.value);
      finish(demoForYear(year), true);
    }));
    panel.append(picker, controls, picked, notice,
      element('p', 'If your browser hides agent folders, use the local command from the Agent Annual skill.'));
    root.replaceChildren(panel);
    if (initial) review(initial, panel, notice);
  }

  const local = document.querySelector('#local-annual');
  const initial = local ? JSON.parse(local.textContent) : null;
  if (initial?.demo) {
    finish(demoForYear(initial.year), true);
  } else {
    if (initial?.report) year = initial.report.year;
    show(initial);
  }
}
