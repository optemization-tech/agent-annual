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

function metric(label, value) {
  const card = tile(label, 'aa-metric');
  card.append(element('strong', 'aa-number', number(value)));
  return card;
}

function art() {
  const sculpture = element('div', 'aa-art');
  sculpture.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < 3; i++) {
    const block = element('div', 'aa-block');
    block.append(element('span', '', ['✳', '◈', '＋'][i]));
    sculpture.append(block);
  }
  return sculpture;
}

function hero(label, headline, caption) {
  const card = element('section', 'aa-tile aa-hero');
  const copy = element('div', 'aa-hero-copy');
  copy.append(element('p', 'aa-label', label), element('h1', '', headline));
  copy.firstElementChild.nextElementSibling.tabIndex = -1;
  if (caption) copy.append(element('p', 'aa-caption', caption));
  card.append(art(), copy);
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
  const card = tile('Messages by hour', 'aa-wide');
  if (!hours?.some(value => value > 0)) {
    card.append(element('p', '', 'No hourly activity to plot.'));
    return card;
  }
  const peak = Math.max(...hours);
  const chart = element('div', 'aa-chart');
  chart.setAttribute('role', 'img');
  chart.setAttribute('aria-label', hours.map((value, hour) => `${hour}:00, ${value} messages`).join('; '));
  hours.forEach((value, hour) => {
    const bar = element('span', 'aa-bar');
    bar.style.setProperty('--height', `${100 * value / peak}%`);
    bar.title = `${String(hour).padStart(2, '0')}:00 · ${number(value)} messages`;
    chart.append(bar);
  });
  const axis = element('div', 'aa-axis');
  axis.append(...['00:00', '06:00', '12:00', '18:00', '23:00'].map(label => element('span', '', label)));
  card.append(chart, axis);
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

function judgment(report) {
  const data = report.judgment ?? {};
  return [
    hero('Judgment Day', data.score == null ? 'Verdict pending.' : data.verdict || 'Your verdict',
      data.score == null ? 'Your history has too little evidence for a verdict.' : 'When the machines take over, do you survive?'),
    metric('Score out of 100', data.score), metric('Times you said please', data.please),
    metric('Times you said thanks', data.thanks), metric('Corrections', data.corrections),
    observations('What went into it', data.observations),
  ];
}

function crew(report, opened, reveal) {
  const pack = tile('Most used public skills', 'aa-wide aa-pack');
  if (!report.topSkills?.length) {
    pack.append(element('p', '', 'No public skill uses appear in this report.'));
  } else if (!opened) {
    pack.append(button('Open your pack ↗', reveal, 'aa-pack-button'));
  } else {
    const list = element('ol', 'aa-skills');
    for (const skill of report.topSkills) {
      const item = element('li');
      item.append(element('strong', '', skill.name), element('span', '', `${number(skill.count)} uses`));
      list.append(item);
    }
    pack.append(list);
  }
  return [
    hero('The Crew', report.persona?.name || 'Meet your crew.', report.persona?.description),
    pack, metric('Agent messages observed', report.agentMessages),
  ];
}

function annual(report) {
  return [
    hero('The Annual', `Your ${report.year}\nAgent Annual.`, report.persona?.name || 'A year in the company of agents.'),
    metric('Your messages', report.habits?.messages), metric('Skills in setup', report.setup?.skills),
    metric('Tools with history', report.sources?.length),
  ];
}

export function render(root, report, actions = {}) {
  let step = 0;
  let opened = false;
  const shell = element('div', 'aa-shell');
  shell.tabIndex = -1;
  root.replaceChildren(shell);

  function show(focus = false) {
    const name = sections[step];
    shell.dataset.step = step;
    const header = element('header', 'aa-header');
    const brand = element('div', 'aa-brand');
    brand.append(element('span', 'aa-mark', '✳'), element('span', '', 'Agent Annual'));
    header.append(brand, element('span', 'aa-edition', `${report.year} EDITION`));

    const screen = element('main', 'aa-screen');
    screen.setAttribute('aria-label', name);
    const stamp = element('div', 'aa-stamp');
    stamp.append(element('span', '', `AGENT ANNUAL / ${report.year}`), element('span', '', `0${step + 1} / 05`));
    const grid = element('div', 'aa-grid');
    const reveal = () => {
      opened = true;
      show(true);
    };
    grid.append(...[setup, habits, judgment, crew, annual][step](report, opened, reveal));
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
