import { collect, cursorMissingDates } from '../src/import/index.mjs';
import { createScorer } from '../src/score/index.mjs';
import { classify } from '../src/import/paths.mjs';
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

export async function* browserFiles(files) {
  for (const file of files) {
    const path = file.webkitRelativePath;
    if (path && classify(path)) yield { path, stream: () => file.stream() };
  }
}

async function* sample(year) {
  const encoder = new TextEncoder();
  const examples = [
    'Could you please outline three ways to organize this workshop?',
    'Thanks for the plan. Please turn the first idea into a checklist.',
    'Start with a draft and wait for my approval before changing the schedule.',
    'Take your time. Please review the order of the activities.',
    'Thanks. Please make the instructions more specific.',
    'That did not work. Please move the break to the afternoon.',
  ];
  for (const [index, [path, role]] of [
    ['.claude/history.jsonl', 'history'],
    ['.cursor/projects/demo/agent-transcripts/fictional.jsonl', 'cursor'],
  ].entries()) {
    const records = examples.map((text, i) => {
      const at = new Date(Date.UTC(year, i * 2, 3, 12 + index)).toISOString();
      return JSON.stringify(role === 'history'
        ? { display: text, timestamp: at, sessionId: `sample-${i}` }
        : { role: 'user', content: text, timestamp: at, sessionId: `fictional-${i}` });
    });
    yield { path, stream: () => new Blob([encoder.encode(records.join('\n'))]).stream() };
  }
  yield { path: '.claude/skills/pdf/SKILL.md', stream: () => new Blob([]).stream() };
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
    const story = element('div');
    const footer = element('footer');
    footer.className = 'entry-footer';
    const status = element('span');
    status.setAttribute('role', 'status');
    const wallpaper = button('Download wallpaper', async () => {
      wallpaper.disabled = true;
      try {
        await downloadWallpaper(story.querySelector('.aa-screen'));
      } catch {
        status.textContent = 'Could not save the wallpaper.';
      } finally {
        wallpaper.disabled = false;
      }
    });
    footer.append(wallpaper, status);
    const otherDiagnostics = diagnostics.filter(diagnostic => diagnostic !== cursorMissingDates);
    if (otherDiagnostics.length) {
      const details = element('details');
      const list = element('ul');
      for (const diagnostic of otherDiagnostics) list.append(element('li', diagnostic));
      details.append(element('summary', 'History coverage and import notes'), list);
      footer.append(details);
    }
    if (isDemo) footer.prepend(element('span', 'Sample Annual'));
    const actions = {
      download: downloadImage,
      restart: () => {
        inputs.length = 0;
        show();
      },
      ...(!isDemo ? createServices(report) : {}),
    };
    if (globalThis.ClipboardItem && navigator.clipboard?.write) actions.copy = copyImage;
    actions.learn = () => openLearning(report);
    root.replaceChildren(story, footer);
    if (diagnostics.includes(cursorMissingDates)) {
      const note = element('p', cursorMissingDates);
      note.className = 'entry-coverage';
      note.setAttribute('role', 'status');
      root.prepend(note);
    }
    render(story, report, actions);
    story.querySelector('h1')?.focus();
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
    const yearLabel = element('label', 'Calendar year (UTC)');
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
    controls.append(button('Try a sample', async () => {
      if (!yearInput.reportValidity()) return;
      year = Number(yearInput.value);
      finish((await analyze(sample(year), year)).report, true);
    }));
    panel.append(picker, controls, picked, notice,
      element('p', 'If your browser hides agent folders, use the local command from the Agent Annual skill.'));
    root.replaceChildren(panel);
    if (initial) review(initial, panel, notice);
  }

  const local = document.querySelector('#local-annual');
  const initial = local ? JSON.parse(local.textContent) : null;
  if (initial?.demo) {
    analyze(sample(initial.year), initial.year).then(({ report }) => finish(report, true));
  } else {
    if (initial?.report) year = initial.report.year;
    show(initial);
  }
}
