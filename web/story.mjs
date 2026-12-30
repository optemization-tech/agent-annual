import { storyArt } from './story-art.mjs';

const sections = ['The Setup', 'The Habits', 'Judgment Day', 'The Crew', 'The Annual'];
const setupLabels = {
  skills: 'Skills', agents: 'Subagents', connectors: 'Connectors',
  hooks: 'Hooks', rules: 'Rules', memory: 'Memory notes',
};
const formatNumber = new Intl.NumberFormat('en', { maximumFractionDigits: 1 });
const formatDate = new Intl.DateTimeFormat('en', {
  month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC',
});

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

function number(value) {
  return Number.isFinite(value) ? formatNumber.format(value) : '—';
}

function date(value) {
  return value && Number.isFinite(Date.parse(value)) ? formatDate.format(new Date(value)) : 'Unknown';
}

function button(label, run, className = '') {
  const control = element('button', className, label);
  control.type = 'button';
  control.onclick = run;
  return control;
}

function tile(label, className = '') {
  const card = element('section', 'aa-tile ' + className);
  card.append(element('h2', 'aa-label', label));
  return card;
}

function metric(label, value, missing) {
  const card = tile(label, 'aa-metric');
  const placeholder = !Number.isFinite(value) && missing;
  card.append(element('strong', placeholder ? 'aa-number aa-unrated' : 'aa-number', placeholder || number(value)));
  return card;
}

function art(index) {
  const stage = element('div', 'aa-art');
  stage.setAttribute('aria-hidden', 'true');
  const object = element('img', 'aa-object');
  object.src = storyArt[index];
  object.alt = '';
  object.draggable = false;
  stage.append(object);
  return stage;
}

function allowArtMotion(card) {
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  card.addEventListener('pointermove', event => {
    if (motion.matches || event.pointerType === 'touch') return;
    const bounds = card.getBoundingClientRect();
    const x = (event.clientX - bounds.left) / bounds.width - 0.5;
    const y = (event.clientY - bounds.top) / bounds.height - 0.5;
    card.style.setProperty('--art-x', `${x * 25}px`);
    card.style.setProperty('--art-y', `${y * 16}px`);
    card.style.setProperty('--art-turn', `${x * 10}deg`);
  });
  card.addEventListener('pointerleave', () => {
    for (const name of ['--art-x', '--art-y', '--art-turn']) card.style.removeProperty(name);
  });
}

function hero(label, headline, caption) {
  const card = element('section', 'aa-tile aa-hero');
  const copy = element('div', 'aa-hero-copy');
  copy.append(element('p', 'aa-label', label), element('h1', '', headline));
  copy.firstElementChild.nextElementSibling.tabIndex = -1;
  if (caption) copy.append(element('p', 'aa-caption', caption));
  card.append(art(sections.indexOf(label)), copy);
  allowArtMotion(card);
  return card;
}

function observations(title, lines) {
  const card = tile(title, 'aa-wide');
  for (const line of lines ?? []) card.append(element('p', '', line));
  if (!lines?.length) card.append(element('p', '', 'More history can help fill in this part of your Annual.'));
  return card;
}

function setup(report) {
  const sources = report.sources ?? [];
  const card = tile('History coverage', 'aa-coverage');
  if (!sources.length) card.append(element('p', '', 'No dated history in this report.'));
  for (const source of sources) {
    const row = element('div', 'aa-source');
    row.append(
      element('strong', '', source.name),
      element('span', '', `${date(source.first)} – ${date(source.last)}`),
      element('span', 'aa-days', `${number(source.days)} active days · ${number(source.sessions)} sessions`),
    );
    card.append(row);
  }
  if (sources.length) card.append(element('p', 'aa-muted', 'Dates show the first and last records found. History can have gaps.'));
  const warnings = report.warnings ?? [];
  // The coverage caveat goes in exports. Import diagnostics stay with the entry flow.
  if (warnings.length) card.append(element('p', 'aa-muted', 'The import reported limited coverage.'));
  return [
    hero('The Setup', sources.length === 1 ? 'One tool.\nYour workbench.' : sources.length ?
      `${number(sources.length)} tools.\nOne workbench.` : 'Your agent\nworkbench.', 'This is just for you.'),
    ...Object.entries(setupLabels).map(([key, label]) => metric(label, report.setup?.[key])),
    card,
  ];
}

function rhythm(hours) {
  const card = tile('Messages by hour · UTC', 'aa-rhythm');
  if (!hours?.some(value => value > 0)) {
    card.append(element('p', '', 'No hourly activity to plot.'));
    return card;
  }
  const peak = Math.max(...hours);
  const peakHour = hours.indexOf(peak);
  const hourText = (hour, count) => `${String(hour).padStart(2, '0')}:00 · ${number(count)} messages`;
  const selected = element('p', 'aa-chart-readout', hourText(peakHour, peak));
  const chart = element('div', 'aa-chart');
  chart.setAttribute('role', 'img');
  chart.setAttribute('aria-label', hours.map((count, hour) => hourText(hour, count)).join('; '));
  hours.forEach((value, hour) => {
    const column = element('span', 'aa-column');
    const bar = element('span', 'aa-bar');
    bar.style.setProperty('--height', `${100 * value / peak}%`);
    bar.style.setProperty('--delay', `${hour * 13}ms`);
    if (hour === peakHour) bar.classList.add('aa-peak');
    column.addEventListener('pointerenter', () => { selected.textContent = hourText(hour, value); });
    column.append(bar);
    chart.append(column);
  });
  chart.addEventListener('pointerleave', () => { selected.textContent = hourText(peakHour, peak); });
  const axis = element('div', 'aa-axis');
  axis.append(...['00', '06', '12', '18', '23'].map(label => element('span', '', label)));
  card.append(selected, chart, axis);
  return card;
}

function habits(report) {
  const data = report.habits ?? {};
  const month = tile('Busiest month', 'aa-metric');
  month.append(element('strong', 'aa-number aa-month', data.busiestMonth ?? '—'));
  return [
    hero('The Habits', 'You had\na rhythm.', 'A look at when and how you worked with your agents.'),
    metric('Your messages', data.messages), metric('Words per message', data.avgWords), month,
    rhythm(data.hours), observations('What stood out', data.observations),
  ];
}

function verdicts(data) {
  const card = tile('All verdicts', 'aa-wide aa-verdicts');
  const list = element('ol', 'aa-ladder');
  for (const [index, tier] of [...(data.ladder ?? [])].entries()) {
    const item = element('li', '', tier.name);
    if (index === data.tier) item.setAttribute('aria-current', 'true');
    item.append(element('span', '', `${tier.min}–${tier.max}`));
    list.prepend(item);
  }
  card.append(list);
  return card;
}

function judgment(report) {
  const data = report.judgment ?? {};
  return [
    hero('Judgment Day', data.score == null ? 'No verdict yet.' : data.verdict || 'Your verdict',
      data.score == null ? 'These are the verdicts you could get.' :
        data.ladder?.[data.tier]?.line || 'A playful score for how you talk to your agents.'),
    metric('Score out of 100', data.score, 'Unrated'), metric('Messages with a please', data.please),
    metric('Messages with a thank-you', data.thanks), metric('Corrections', data.corrections),
    observations('What went into it', [data.coverage, ...(data.observations ?? [])].filter(Boolean)),
    verdicts(data),
  ];
}

function crew(report, opened, remember) {
  const pack = tile('Recognized public skill activity', 'aa-pack');
  const skills = report.topSkills ?? [];
  if (!skills.length) {
    pack.append(
      element('p', '', 'No supported skill calls found.'),
      element('p', '', 'Annual counts a limited list of public skills when their use appears in a supported history record. Your other skills may still have been used.'),
    );
  } else {
    const list = element('ol', 'aa-skills');
    list.hidden = !opened;
    for (const [index, skill] of skills.entries()) {
      const item = element('li');
      item.style.setProperty('--delay', `${index * 55}ms`);
      item.append(element('strong', '', skill.name), element('span', '', `${number(skill.count)} uses`));
      list.append(item);
    }
    const seal = button('Open your pack', () => {
      remember();
      seal.hidden = true;
      list.hidden = false;
      list.tabIndex = -1;
      list.focus({ preventScroll: true });
    }, 'aa-pack-button');
    seal.hidden = opened;
    const foil = element('span', 'aa-foil', '✳');
    foil.setAttribute('aria-hidden', 'true');
    seal.prepend(foil);
    pack.append(seal, list);
  }
  return [
    hero('The Crew', report.persona?.name || 'Meet your crew.', report.persona?.description),
    metric('Agent messages observed', report.agentMessages),
    metric('Recognized public skills', skills.length || null, 'No matches'),
    pack,
  ];
}

function annual(report) {
  const sources = report.sources ?? [];
  const totalSessions = sources.length && sources.every(source => Number.isFinite(source.sessions))
    ? sources.reduce((total, source) => total + source.sessions, 0)
    : null;
  return [
    hero('The Annual', `Your ${report.year}\nAgent Annual.`, report.persona?.name || 'A year in the company of agents.'),
    metric('Your messages', report.habits?.messages), metric('Skills in setup', report.setup?.skills),
    metric('Tools with history', report.sources?.length), metric('Recorded sessions', totalSessions),
  ];
}

export function render(root, report, actions = {}) {
  let step = 0;
  let opened = false;
  const columns = [
    [[1, 2, 3, 4, 5, 6], [7]],
    [[1, 2, 3], [4, 5]],
    [[1, 6], [2, 3, 4, 5]],
    [[1, 2], [3]],
    [[1, 2], [3, 4]],
  ];
  const shell = element('div', 'aa-shell');
  shell.tabIndex = -1;
  root.replaceChildren(shell);

  function show(focus = false) {
    const name = sections[step];
    shell.dataset.step = step;
    const header = element('header', 'aa-header');
    const brand = element('div', 'aa-brand');
    brand.append(element('span', 'aa-mark', '✳'), element('span', '', 'Agent Annual'));
    header.append(brand);
    if (actions.coverageNote) {
      const note = element('span', 'aa-coverage-note', actions.coverageNote);
      note.setAttribute('role', 'status');
      header.append(note);
    }
    if (actions.showImportNotes) header.append(button('Import notes', actions.showImportNotes, 'aa-import-button'));
    header.append(element('span', 'aa-edition', actions.sample ? `FICTIONAL SAMPLE / ${report.year}` : `${report.year} EDITION`));

    const screen = element('main', 'aa-screen');
    screen.setAttribute('aria-label', name);
    const stamp = element('div', 'aa-stamp');
    stamp.append(element('span', '', `AGENT ANNUAL / ${report.year}`), element('span', '', `0${step + 1} / 05`));
    const grid = element('div', 'aa-grid');
    const tiles = [setup, habits, judgment, crew, annual][step](report, opened, () => { opened = true; });
    const [left, right] = columns[step].map((indices, side) => {
      const rail = element('div', side ? 'aa-rail aa-right' : 'aa-rail aa-left');
      rail.append(...indices.map(index => tiles[index]));
      return rail;
    });
    grid.append(tiles[0], left, right);
    screen.append(stamp, grid);

    const footer = element('footer', 'aa-footer');
    const progress = element('nav', 'aa-progress');
    progress.setAttribute('aria-label', 'Annual chapters');
    for (const [index, label] of sections.entries()) {
      const chapter = button(label, () => go(index), 'aa-chapter');
      if (step === index) chapter.setAttribute('aria-current', 'step');
      progress.append(chapter);
    }
    const controls = element('div', 'aa-controls');
    const exports = element('div', 'aa-actions');
    const movement = element('div', 'aa-movement');
    const status = element('span', 'aa-status');
    status.setAttribute('role', 'status');
    function addAction(key, label, receiver, args = []) {
      if (typeof actions[key] !== 'function') return;
      const control = button(label, async () => {
        control.disabled = true;
        status.textContent = '';
        try {
          await actions[key](...args);
          if (key === 'copy') status.textContent = 'Image copied.';
        } catch {
          status.textContent = `Could not complete “${label}”. Try again.`;
        } finally {
          control.disabled = false;
        }
      });
      receiver.append(control);
    }
    addAction('copy', 'Copy as image', exports, [screen]);
    addAction('download', 'Download image', exports, [screen]);
    addAction('wallpaper', 'Download wallpaper', exports, [screen]);
    if (step === sections.length - 1) {
      addAction('compare', 'Add my numbers', exports);
      addAction('publish', 'Make my page', exports);
      addAction('learn', 'Explore what’s next', exports);
      addAction('restart', 'Start over', exports);
    }
    const back = button('← Back', () => go(step - 1));
    back.disabled = step === 0;
    movement.append(back);
    if (step < sections.length - 1) movement.append(button('Next →', () => go(step + 1), 'aa-next'));
    controls.append(exports, movement);
    footer.append(progress, controls, status);
    shell.replaceChildren(header, screen, footer);
    if (focus) {
      shell.querySelector('h1').focus({ preventScroll: true });
      shell.scrollIntoView({ block: 'start' });
    }
  }

  function go(index) {
    if (index < 0 || index >= sections.length || index === step) return;
    step = index;
    show(true);
  }

  shell.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.defaultPrevented) return;
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    go(step + (event.key === 'ArrowRight' ? 1 : -1));
  });
  show();
}
