import { displayReport } from '../src/score/names.mjs';
import * as find from './findings.mjs';
import { openPack } from './pack.mjs';
import { storyArt } from './story-art.mjs';

const { number, count, shorten } = find;
const sections = ['The Setup', 'The Habits', 'Judgment Day', 'The Crew', 'The Annual'];
const PACK_SIZE = 10;
const site = 'agent-annual.vercel.app';
const anonymizeKey = 'agent-annual:anonymize-names';

function savedAnonymize() {
  try {
    return localStorage.getItem(anonymizeKey);
  } catch {
    return null;
  }
}

function saveAnonymize(on) {
  try {
    localStorage.setItem(anonymizeKey, on ? 'on' : 'off');
  } catch { /* The choice still holds until the page closes. */ }
}

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

function button(label, run, className = '') {
  const control = element('button', className, label);
  control.type = 'button';
  control.onclick = run;
  return control;
}

// Every tile has a label and one sentence that says something about the user.
function tile(label, finding, className = '') {
  const card = element('section', 'aa-tile ' + className);
  card.append(element('h2', 'aa-label', label));
  if (finding) card.append(element('p', 'aa-finding', finding));
  return card;
}

function fact(label, value, text) {
  const card = tile(label, null, 'aa-fact');
  const size = value.length > 13 ? ' aa-long' : '';
  card.append(element('strong', 'aa-big' + size, value), element('p', 'aa-note', text));
  return card;
}

function pair(...tiles) {
  const group = element('div', 'aa-pair');
  group.append(...tiles);
  return group;
}

// The unit is a word, such as 'use', or a function that writes the amount.
function ranking(entries, key, unit) {
  const list = element('ol', 'aa-ranking');
  const top = entries[0]?.[key];
  for (const entry of entries) {
    const row = element('li');
    const name = element('strong', '', shorten(entry.label ?? entry.name));
    name.title = entry.label ?? entry.name;
    const bar = element('span', 'aa-share');
    bar.style.setProperty('--width', `${100 * entry[key] / top}%`);
    row.append(name, element('span', 'aa-count', typeof unit === 'function' ? unit(entry[key]) : count(entry[key], unit)), bar);
    list.append(row);
  }
  return list;
}

function footnote([value, text]) {
  const line = element('p', 'aa-footnote');
  line.append(element('strong', '', value), ` ${text}`);
  return line;
}

// One scrubber for every column chart: hover, drag a finger, or use arrow keys.
function columns({ label, values, describe, ticks, className = '' }) {
  const peak = Math.max(...values);
  const home = values.indexOf(peak);
  const readout = element('p', 'aa-readout');
  const chart = element('div', 'aa-chart');
  chart.tabIndex = 0;
  chart.setAttribute('role', 'slider');
  chart.setAttribute('aria-label', label);
  chart.setAttribute('aria-valuemin', 0);
  chart.setAttribute('aria-valuemax', values.length - 1);
  const bars = values.map((value, index) => {
    const bar = element('span', 'aa-bar');
    bar.style.setProperty('--height', `${100 * value / peak}%`);
    bar.style.setProperty('--delay', `${index * 13}ms`);
    chart.append(bar);
    return bar;
  });
  let selected;
  function select(index) {
    bars[selected]?.classList.remove('aa-selected');
    selected = Math.max(0, Math.min(values.length - 1, index));
    bars[selected].classList.add('aa-selected');
    readout.textContent = describe(selected);
    chart.setAttribute('aria-valuenow', selected);
    chart.setAttribute('aria-valuetext', readout.textContent);
  }
  function point(event) {
    const { left, width } = chart.getBoundingClientRect();
    select(Math.floor(values.length * (event.clientX - left) / width));
  }
  chart.addEventListener('pointerdown', point);
  chart.addEventListener('pointermove', point);
  chart.addEventListener('pointerleave', event => { if (event.pointerType === 'mouse') select(home); });
  chart.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const next = {
      ArrowLeft: selected - 1, ArrowDown: selected - 1, ArrowRight: selected + 1, ArrowUp: selected + 1,
      Home: 0, End: values.length - 1,
    }[event.key];
    if (next === undefined) return;
    // The shell uses the same arrows to change chapters.
    event.preventDefault();
    select(next);
  });
  select(home);
  const axis = element('div', 'aa-axis');
  axis.setAttribute('aria-hidden', 'true');
  axis.append(...ticks.map(text => element('span', '', text)));
  const plot = element('div', 'aa-plot ' + className);
  plot.append(readout, chart, axis);
  return plot;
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

function setup(report) {
  const sources = report.sources ?? [];
  const skills = find.skillFindings(report.skills);
  const connectors = find.connectorFindings(report.connectors);
  const subagents = find.subagentFindings(report.subagents);
  const { rows, headline } = find.toolYear(sources, report.year);

  const skillTile = tile('Top skills', skills.headline);
  if (skills.list.length) skillTile.append(ranking(skills.list.slice(0, 3), 'uses', skills.loaded ? 'load' : 'use'));
  if (skills.note) skillTile.append(footnote(skills.note));

  const connectorTile = tile('Top connectors', connectors.headline);
  if (connectors.top.length) connectorTile.append(ranking(connectors.top.slice(0, 3), 'calls', 'call'));
  if (connectors.caveat) connectorTile.append(element('p', 'aa-footnote', connectors.caveat));
  else if (connectors.note) connectorTile.append(footnote(connectors.note));

  const history = tile('Your year, tool by tool', headline, 'aa-history');
  if (rows.length) {
    const list = element('ol', 'aa-timeline');
    for (const row of rows) {
      const item = element('li');
      const track = element('span', 'aa-track');
      const span = element('span', 'aa-span');
      span.style.left = `${row.left}%`;
      span.style.width = `${row.width}%`;
      track.append(span);
      item.append(
        element('strong', '', shorten(row.name)),
        element('span', 'aa-count', count(row.days, 'active day')),
        track,
        element('span', 'aa-dates', [row.dates, row.pace].filter(Boolean).join(' · ')),
      );
      list.append(item);
    }
    const axis = element('div', 'aa-axis aa-months');
    axis.setAttribute('aria-hidden', 'true');
    axis.append(...find.months.map(month => element('span', '', month[0])));
    history.append(list, axis);
  }
  // This caveat goes in exports. Import diagnostics stay with the entry flow.
  history.append(report.warnings?.length ? element('p', 'aa-muted', 'Some of your history could not be read, so these numbers may run low.')
    : element('p', 'aa-muted aa-optional', 'Bars run from the first to the last record found.'));

  const facts = find.setupFindings(report).map(({ label, value, text }) => fact(label, value, text));
  if (subagents.record) {
    facts.unshift(fact('Subagents', number(subagents.record), `Your most in one session. ${subagents.usual ?? ''}`.trim()));
  }
  return {
    hero: hero('The Setup', sources.length === 1 ? 'One tool.\nYour workbench.' : sources.length ?
      `${number(sources.length)} tools.\nOne workbench.` : 'Your agent\nworkbench.', 'This is just for you.'),
    left: [skillTile, connectorTile],
    right: [history, ...(facts.length ? [pair(...facts)] : [])],
  };
}

function habits(report) {
  const data = report.habits ?? {};
  const trend = find.lengthTrend(data.messageLength);
  const active = data.messages > 0;

  const length = tile('Message length', trend?.headline ?? 'Too few months to see a trend.', 'aa-chart-tile');
  if (trend) {
    const words = find.byMonth(data.messageLength, 'avgWords');
    length.append(element('p', 'aa-note', trend.detail), columns({
      label: 'Average words per message, by month', values: words,
      describe: index => `${find.months[index]} · ${words[index] ? count(words[index], 'word') : 'too few messages'}`,
      ticks: find.months.map(month => month[0]), className: 'aa-by-month',
    }));
  }

  const facts = [];
  const { longestStreak: streak, longestSession: session } = data;
  if (streak?.days > 1) {
    facts.push(fact('Longest streak', count(streak.days, 'day'), `In a row, from ${find.day(streak.first)} to ${find.day(streak.last)}.`));
  }
  if (session?.minutes > 0) {
    facts.push(fact('Longest session', find.duration(session.minutes),
      `${count(session.messages, 'message')} on ${find.day(session.date)}, with no break over an hour.`));
  }

  const hours = tile('Time of day, local time', !active ? 'No hours to plot yet.' : data.busiestHour == null
    ? 'No single hour stood out.' : `${find.hourName(data.busiestHour)} was your peak hour.`, 'aa-chart-tile');
  if (data.hours?.some(value => value > 0)) {
    hours.append(columns({
      label: 'Messages by hour, local time', values: data.hours,
      describe: hour => `${find.hourName(hour)} · ${count(data.hours[hour], 'message')}`,
      ticks: ['12 AM', '6 AM', '12 PM', '6 PM', '11 PM'],
    }));
  }
  const names = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const week = tile('Day of the week, local time', !active ? 'No days to plot yet.' : data.busiestWeekday
    ? `${data.busiestWeekday} was your busiest day.` : 'No single day stood out.', 'aa-chart-tile');
  if (data.weekdays?.some(value => value > 0)) {
    week.append(columns({
      label: 'Messages by weekday, local time', values: data.weekdays,
      describe: index => `${names[index]} · ${count(data.weekdays[index], 'message')}`,
      ticks: names.map(name => name.slice(0, 3)), className: 'aa-by-week',
    }));
  }
  return {
    hero: hero('The Habits', !active ? 'No messages\nto show yet.' : data.busiestWeekday ? `${data.busiestWeekday} was\nyour day.` : 'You had\na rhythm.',
      !active ? 'More history can help fill in this chapter.' : data.busiestMonth
        ? `You sent ${count(data.messages, 'message')} this year. ${data.busiestMonth} was the busiest month.`
        : `You sent ${count(data.messages, 'message')} this year.`),
    left: [length, ...(facts.length ? [pair(...facts)] : [])],
    right: [hours, week],
  };
}

function ladderTile(judgment) {
  const { tier, rungs, reason } = find.verdictFindings(judgment);
  const card = tile('The ladder', reason ?? `Your verdict is ${tier.name}.`, 'aa-ladder-tile');
  const list = element('ol', 'aa-ladder');
  for (const rung of rungs) {
    const item = element('li');
    item.append(element('strong', '', rung.name), element('span', 'aa-range', `${rung.min}–${rung.max}`),
      element('span', 'aa-line', rung.line));
    if (rung === tier) {
      item.setAttribute('aria-current', 'true');
      item.querySelector('.aa-range').textContent = `You · ${number(judgment.score)}`;
    }
    list.append(item);
  }
  card.append(list);
  if (tier && judgment.coverage) card.append(element('p', 'aa-footnote', judgment.coverage));
  return card;
}

function judgment(report) {
  const data = report.judgment ?? {};
  const { tier } = find.verdictFindings(data);
  const right = [];
  // Too few rated messages for a score are too few for these tiles as well.
  const tones = tier && find.toneFindings(data.messageTones);
  if (tones) {
    const sounded = tile('How you sounded', tones.headline, 'aa-tones');
    sounded.append(ranking(tones.labels, 'count', number));
    right.push(sounded);

    const months = find.kindByMonth(data.messageTones);
    if (months) {
      const year = tile('Kind messages by month', months.headline, 'aa-chart-tile');
      year.append(element('p', 'aa-note', months.detail), columns({
        label: 'Share of kind messages, by month', values: months.values.map(value => value ?? 0),
        describe: index => `${find.months[index]} · ${months.values[index] == null ? 'too few messages' : `${months.values[index]}% kind`}`,
        ticks: find.months.map(month => month[0]), className: 'aa-by-month',
      }));
      right.push(year);
    }
    const tools = find.kindByTool(data.messageTones);
    if (tools) {
      const card = tile('Kind messages by tool', tools.headline);
      card.append(ranking(tools.shares, 'share', share => `${share}%`));
      right.push(card);
    }
  }
  return {
    hero: hero('Judgment Day', tier?.name ?? 'No verdict yet.',
      tier?.line ?? 'These are the verdicts the robots can give.'),
    left: [ladderTile(data)],
    right,
  };
}

function skillCard(skill, index, unit) {
  const card = element('li', index ? 'aa-card' : 'aa-card aa-first');
  card.style.setProperty('--tilt', `${[-1.4, 1.1, -0.7, 1.5, -1.1][index % 5]}deg`);
  const name = element('strong', '', shorten(skill.label, 24));
  name.title = skill.label;
  // The type shrinks for a long word, so no word breaks across lines.
  const longest = Math.max(...name.textContent.split(' ').map(word => word.length));
  if (longest > 12) name.className = 'aa-longer';
  else if (longest > 9 || name.textContent.length > 15) name.className = 'aa-long';
  const face = element('div', 'aa-face');
  face.append(element('span', 'aa-rank', `No. ${index + 1}`), name,
    element('span', 'aa-count', count(skill.uses, unit)), element('span', 'aa-season', find.season(skill)));
  const back = element('span', 'aa-back', '✳');
  back.setAttribute('aria-hidden', 'true');
  card.append(face, back);
  return card;
}

function packTile(skills, opened, remember) {
  const { list: top, loaded, reads } = find.skillUse(skills);
  const shown = top.slice(0, PACK_SIZE);
  if (!shown.length) return tile('Your skill pack', 'No skill use found in this history.', 'aa-stage');
  const leader = !find.leads(top, 'uses') ? find.skillFindings(skills).headline
    : loaded ? `${shorten(top[0].label)} was loaded by your agents the most.` : `${shorten(top[0].label)} led the pack.`;
  const card = tile('Your skill pack', opened ? leader : loaded ? 'These skills were loaded by your agents.'
    : shown.length === 1 ? 'One skill did the work.' : `Your top ${shown.length} skills are in here.`, 'aa-stage');
  const table = element('div', 'aa-table');
  const list = element('ol', 'aa-cards');
  list.setAttribute('aria-label', 'Your most-used skills');
  list.style.setProperty('--across', shown.length <= 4 ? shown.length : Math.ceil(shown.length / 2));
  list.append(...shown.map((skill, index) => skillCard(skill, index, loaded ? 'load' : 'use')));
  const more = top.length - shown.length;
  const rest = element('p', 'aa-footnote', [
    more > 0 && `And ${count(more, 'more skill')} on the bench.`,
    reads > 0 && `Your agents also read skill files ${count(reads, 'time')}.`,
  ].filter(Boolean).join(' '));
  table.append(list);
  card.append(table, rest);
  if (opened) return card;

  table.classList.add('aa-sealed');
  rest.style.visibility = 'hidden';
  const seal = element('button', 'aa-seal');
  seal.type = 'button';
  const pack = element('span', 'aa-pack');
  pack.append(element('span', 'aa-slot'), element('span', 'aa-wrap'), element('span', 'aa-tear'));
  pack.querySelector('.aa-wrap').append(element('span', 'aa-emblem', '✳'), element('span', 'aa-pack-name', 'Skill pack'),
    element('span', 'aa-pack-count', count(shown.length, 'card')));
  seal.append(pack, element('span', 'aa-invite', 'Open your pack'));
  const glow = element('span', 'aa-glow');
  table.append(glow, seal);
  openPack({ table, seal, glow, list, onStart: remember, onDone: () => {
    card.querySelector('.aa-finding').textContent = leader;
    rest.style.visibility = '';
  } });
  return card;
}

function crew(report, opened, remember) {
  const subagents = find.subagentFindings(report.subagents);
  const roster = tile('Your subagents', subagents.lead ?? 'No subagent runs found in this history.', 'aa-roster');
  if (subagents.top.length) roster.append(ranking(subagents.top.slice(0, 4), 'runs', 'run'));
  const notes = find.crewNotes(report.skills).map(({ label, name, text }) => fact(label, shorten(name), text));
  return {
    hero: hero('The Crew', report.persona?.name || 'Meet your crew.', report.persona?.description),
    left: notes.length ? [pair(...notes)] : [],
    right: [packTile(report.skills, opened, remember), roster],
  };
}

// The share card. It has its own layout, and exports keep its shape.
function annual(report) {
  const cover = hero('The Annual', report.persona?.name ?? 'Your year\nwith agents.', report.persona?.description);
  cover.querySelector('.aa-label').textContent = `Your ${report.year} Agent Annual`;

  const found = find.highlights(report);
  const board = element('div', 'aa-board');
  board.dataset.found = found.length;
  const seen = new Set();
  found.forEach(({ chapter, value, text }, index) => {
    const card = element('section', index < 2 ? 'aa-tile aa-highlight aa-feature' : 'aa-tile aa-highlight');
    card.dataset.chapter = chapter;
    if (index < 2 && !seen.has(chapter)) {
      const object = element('img', 'aa-charm');
      object.src = storyArt[chapter];
      object.alt = '';
      card.append(object);
    }
    seen.add(chapter);
    card.append(element('strong', value.length > 13 ? 'aa-big aa-long' : 'aa-big', value), element('p', 'aa-note', text));
    board.append(card);
  });
  if (!found.length) board.append(tile('Your highlights', 'More history can help fill in this page.'));

  const monthly = find.byMonth(report.habits?.messageLength, 'messages');
  if (monthly.some(value => value > 0)) {
    const year = tile('Your year', report.habits.busiestMonth ? `${report.habits.busiestMonth} was your biggest month.`
      : 'Your messages, month by month.', 'aa-chart-tile aa-year');
    year.append(columns({
      label: 'Messages by month', values: monthly,
      describe: index => `${find.months[index]} · ${count(monthly[index], 'message')}`,
      ticks: find.months.map(month => month.slice(0, 3)), className: 'aa-by-month',
    }));
    board.append(year);
  }
  return { hero: cover, left: [], right: [board] };
}

export function render(root, report, actions = {}) {
  let step = 0;
  let opened = false;
  let noticed = false;
  const saved = savedAnonymize();
  if (saved) report.namesHidden = saved === 'on';
  const shell = element('div', 'aa-shell');
  shell.tabIndex = -1;
  root.replaceChildren(shell);

  function setNamesHidden(hidden) {
    report.namesHidden = hidden;
    saveAnonymize(hidden);
    show();
    shell.classList.add('aa-still');
  }

  // Shown once, before the first image. Each choice clicks the image button
  // again inside its own click, because the clipboard needs a user action.
  function askAboutNames(key) {
    const dialog = element('dialog', 'aa-notice');
    const title = element('h2', '', 'Your images show real names');
    title.id = 'aa-notice-title';
    dialog.setAttribute('aria-labelledby', title.id);
    const choose = hide => () => {
      noticed = true;
      dialog.close();
      dialog.remove();
      if (hide) setNamesHidden(true);
      const control = shell.querySelector(`[data-action="${key}"]`);
      control.focus();
      control.click();
    };
    const choices = element('div', 'aa-actions');
    choices.append(button('Anonymize names', choose(true), 'aa-next'), button('Continue', choose(false)));
    dialog.append(title, element('p', '', 'An image shows the real names of your skills, connectors and subagents. A name can reveal a tool or a client.'), choices);
    // The arrow keys of the shell would change the chapter behind the notice.
    dialog.addEventListener('keydown', event => event.stopPropagation());
    dialog.addEventListener('close', () => dialog.remove(), { once: true });
    shell.append(dialog);
    dialog.showModal();
  }

  function show(focus = false) {
    const name = sections[step];
    shell.dataset.step = step;
    shell.classList.remove('aa-still');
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
    header.append(element('span', 'aa-edition', `${report.year} EDITION`));

    const screen = element('main', step === sections.length - 1 ? 'aa-screen aa-share-card' : 'aa-screen');
    screen.setAttribute('aria-label', name);
    const stamp = element('div', 'aa-stamp');
    stamp.append(element('span', '', `✳ AGENT ANNUAL / ${report.year}${actions.sample ? ' / FICTIONAL SAMPLE' : ''}`),
      step === sections.length - 1 ? element('span', 'aa-site', site) : element('span', '', `0${step + 1} / 05`));
    const grid = element('div', 'aa-grid');
    const chapter = [setup, habits, judgment, crew, annual][step](displayReport(report), opened, () => { opened = true; });
    grid.append(chapter.hero);
    for (const side of ['left', 'right']) {
      if (!chapter[side].length) {
        grid.classList.add(`aa-no-${side}`);
        continue;
      }
      const rail = element('div', `aa-rail aa-${side}`);
      rail.append(...chapter[side]);
      grid.append(rail);
    }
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
        if (args.length && !noticed && !actions.sample && find.showsRealNames(report)) {
          askAboutNames(key);
          return;
        }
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
      control.dataset.action = key;
      receiver.append(control);
    }
    const anonymize = element('label', 'aa-switch');
    const toggle = element('input');
    toggle.type = 'checkbox';
    toggle.setAttribute('role', 'switch');
    toggle.checked = Boolean(report.namesHidden);
    toggle.addEventListener('change', () => {
      setNamesHidden(toggle.checked);
      shell.querySelector('.aa-switch input').focus();
    });
    anonymize.append(toggle, 'Anonymize names');
    addAction('copy', 'Copy as image', exports, [screen]);
    addAction('download', 'Download image', exports, [screen]);
    addAction('wallpaper', 'Download wallpaper', exports, [screen]);
    exports.append(anonymize);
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
