// The pack reveal: the pack strains, tears open, the cards rise and fan out face
// down, then land one by one with the top skill last.
const STRAIN = 1050;
const TEAR = 520;
const RISE = 380;
const FAN = 420;
const HOLD = 420;
const DEAL = 560;
const STAGGER = 120;

const ease = 'cubic-bezier(.2,.75,.25,1)';

function strain() {
  // The shake grows, so the tear feels earned.
  const frames = [{ transform: 'none', offset: 0 }];
  for (let index = 1; index < 12; index++) {
    const force = (index / 11) ** 2;
    const side = index % 2 ? 1 : -1;
    frames.push({
      transform: `translate(${side * force * 5}px, ${-10 * index / 11}px) rotate(${side * force * 4.5}deg) scale(${1 + 0.08 * index / 11})`,
      offset: index / 12,
    });
  }
  return [...frames, { transform: 'translateY(-10px) scale(1.1)', offset: 1 }];
}

export function openPack({ table, seal, glow, list, onStart, onDone }) {
  let running = null;

  function settle() {
    for (const animation of running ?? []) animation.cancel();
    running = [];
    const focused = seal.contains(document.activeElement);
    seal.remove();
    glow.remove();
    table.classList.remove('aa-sealed', 'aa-opening');
    onDone();
    if (focused) {
      list.tabIndex = -1;
      list.focus({ preventScroll: true });
    }
  }

  function start() {
    const part = name => seal.querySelector(name);
    const pack = part('.aa-pack');
    const cards = [...list.children];
    const origin = pack.getBoundingClientRect();
    const centerX = origin.left + origin.width / 2;
    const centerY = origin.top + origin.height / 2;
    const middle = (cards.length - 1) / 2;
    const reach = Math.min(70, (table.clientWidth - cards[0].offsetWidth * 1.35) / Math.max(1, cards.length - 1));
    const total = RISE + FAN + HOLD + DEAL + STAGGER * (cards.length - 1);
    const emptied = RISE + 260;
    const place = (left, top, angle, flip, scale) =>
      `perspective(1100px) translate(${left}px, ${top}px) rotate(${angle}deg) rotateY(${flip}deg) scale(${scale})`;

    // Opacity on a card would flatten its two sides, so the pack hides the cards instead.
    table.classList.add('aa-opening');
    running = [
      pack.animate(strain(), { duration: STRAIN, fill: 'both' }),
      part('.aa-invite').animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, fill: 'both' }),
      glow.animate([
        { opacity: 0, transform: 'translate(-50%, -50%) scale(.3)' },
        { opacity: 0.6, transform: 'translate(-50%, -50%) scale(.8)', offset: 0.4 },
        { opacity: 1, transform: 'translate(-50%, -50%) scale(1.5)', offset: 0.56 },
        { opacity: 0, transform: 'translate(-50%, -50%) scale(2)' },
      ], { duration: STRAIN + TEAR + 900, fill: 'both', easing: 'ease-in-out' }),
      part('.aa-tear').animate([
        { transform: 'none', opacity: 1 },
        { transform: 'translate(26%, -14px) rotate(9deg)', opacity: 1, offset: 0.45 },
        { transform: 'translate(130%, -90px) rotate(58deg)', opacity: 0 },
      ], { duration: TEAR, delay: STRAIN, fill: 'both', easing: 'ease-in' }),
      part('.aa-slot').animate([
        { transform: 'none', opacity: 0 },
        { transform: 'none', opacity: 1, offset: 0.2 },
        { transform: 'translateY(46px)', opacity: 0 },
      ], { duration: 560, delay: STRAIN - 40, fill: 'both' }),
      part('.aa-wrap').animate([
        { transform: 'none', opacity: 1 },
        { transform: 'translateY(46px)', opacity: 1, offset: RISE / emptied },
        { transform: 'translateY(230px) rotate(-6deg)', opacity: 0 },
      ], { duration: emptied, delay: STRAIN + TEAR * 0.5, fill: 'both', easing: 'ease-in-out' }),
      ...cards.map((card, index) => {
        const box = card.getBoundingClientRect();
        const x = centerX - (box.left + box.width / 2);
        const y = centerY - (box.top + box.height / 2);
        const small = Math.min(1, 0.8 * origin.width / card.offsetWidth, 0.7 * origin.height / card.offsetHeight);
        const turn = index - middle;
        const tilt = parseFloat(card.style.getPropertyValue('--tilt'));
        const deal = RISE + FAN + HOLD + STAGGER * (cards.length - 1 - index);
        const fanned = place(x + turn * reach, y - 34 + Math.abs(turn) ** 1.7 * 4.5, turn * 6, 180, small);
        return card.animate([
          { transform: place(x, y + 12, 0, 180, small), offset: 0, easing: ease },
          { transform: place(x + turn * 1.5, y - 84, turn * 0.7, 180, small), offset: RISE / total, easing: ease },
          { transform: fanned, offset: (RISE + FAN) / total },
          { transform: fanned, offset: deal / total, easing: ease },
          { transform: place(0, 0, tilt, 0, index ? 1.03 : 1.14), offset: (deal + DEAL * 0.72) / total },
          { transform: place(0, 0, tilt, 0, 1), offset: 1 },
        ], { duration: total, delay: STRAIN + TEAR * 0.5, fill: 'both' });
      }),
      cards[0].firstElementChild.animate([
        { boxShadow: '0 0 0 0 #f4ffc400' }, { boxShadow: '0 0 60px 18px #f4ffc4b0' }, { boxShadow: '0 0 0 0 #f4ffc400' },
      ], { duration: 700, delay: STRAIN + TEAR * 0.5 + total - DEAL * 0.55, fill: 'both' }),
    ];
    Promise.all(running.map(animation => animation.finished)).then(settle, () => {});
  }

  seal.addEventListener('click', () => {
    if (running) {
      // A second press skips to the cards.
      settle();
      return;
    }
    onStart();
    running = [];
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) settle();
    else start();
  });
}
