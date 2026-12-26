// モニターの中。「作ったもの」（アプリのカード）と「経歴」（年のつまみ）
import { Spring, clamp, mix, motion, quadTransform } from '../math.js';
import { anchor, box, button, fade, image, make, move, show, write } from '../dom.js';

const WORKS = 2, CAREER = 3, YEARS_HEIGHT = 54, ICON_BLUE = [.04, .40, 1, .80];
const easeInOut = t => t * t * (3 - 2 * t);

export const createMonitor = app => {
  const { view, state, G, glass, content } = app;
  const screen = make('<div class="monitor"></div>'), open = anchor('open', '', '開く'), years = make('<div class="years"></div>');
  const cards = content.works.map((work, i) => {
    const it = { work, button: button('app', work.name, '<span></span>'), name: make('<span class="name"></span>'), width: 0, x: new Spring(), y: new Spring(), size: new Spring(.8), alpha: new Spring(), label: new Spring() };
    it.button.firstChild.replaceWith(image(work.shot));
    it.name.textContent = work.name;
    it.button.addEventListener('click', () => {
      if (state.place !== WORKS) return app.go(WORKS);
      if (view.kind === 'm') state.card = i; else state.app = state.app === i ? -1 : i;
      app.redraw();
    });
    return it;
  });
  const steps = content.career.map(({ text, icons }) => {
    const it = make('<p class="step"></p>'), row = make('<span class="icons"></span>');
    it.append(text);
    if (icons.length) { row.append(...icons.map(image)); it.append(row); }
    return { it, icons: [...row.children], height: 0 };
  });
  const yearButtons = content.career.map(({ when, text }, i) => {
    const it = button('', `${when} ${text}`);
    it.addEventListener('click', () => { if (!justSlid) state.year = i; app.redraw(); });
    it.addEventListener('keydown', e => {
      const next = clamp(i + ({ ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key] || 0), 0, steps.length - 1);
      if (next !== i) { e.preventDefault(); state.year = next; yearButtons[next].focus({ preventScroll: true }); app.redraw(); }
    });
    write(it, 'left', i * 100 / content.career.length + '%');
    write(it, 'width', 100 / content.career.length + '%');
    return it;
  });
  years.append(...yearButtons);
  screen.append(...cards.map(c => c.button), ...cards.map(c => c.name), open, ...steps.map(s => s.it), years);
  app.root.append(screen);

  // 年のつまみ：なぞって動かせる
  let held = null, justSlid = false;
  const under = e => { const r = years.getBoundingClientRect(); return clamp((e.clientX - r.left) / r.width * steps.length - .5, 0, steps.length - 1); };
  years.addEventListener('pointerdown', e => { held = { id: e.pointerId, x: e.clientX, to: under(e), slid: false }; app.redraw(); });
  years.addEventListener('pointermove', e => {
    if (!held || e.pointerId !== held.id) return;
    if (!held.slid && Math.abs(e.clientX - held.x) > 5) { held.slid = true; years.setPointerCapture(held.id); }
    held.to = under(e);
  });
  for (const type of ['pointerup', 'pointercancel']) years.addEventListener(type, e => {
    if (!held || e.pointerId !== held.id) return;
    if (held.slid) { state.year = Math.round(held.to); justSlid = true; setTimeout(() => { justSlid = false; }); }
    held = null;
    app.redraw();
  });

  const row = new Spring(1), page = new Spring(), openSize = new Spring(), year = new Spring(state.year), grab = new Spring();
  let size = {}, plan = {}, buffers = [], blur = null, labels = null, count = 0;

  // カードの間隔（px）。縦長では1枚ずつ、横長では全部ならべる。横長では、となりの名前とぶつからない広さにする
  const pitch = () => plan.pitch;

  return {
    row, pitch, cards,
    // 横に払ったとき（縦長のみ）：勢いも見て、となりのカードへ
    fling(from, velocity) {
      state.card = clamp(Math.round(clamp(row.x - velocity * .18 / pitch(), from - 1, from + 1)), 0, cards.length - 1);
      row.v = -velocity / pitch();
    },

    layout() {
      const tall = view.kind === 'm', { w, h } = size = view.monitor, seen = Math.min(w, view.w - view.safe.left - view.safe.right);
      box(screen, w, h);
      const cardH = Math.round(h * (tall ? .64 : .60)), cardW = Math.round(cardH * .462), cardR = Math.round(cardW * .15);
      for (const { button, name } of cards) { box(button, cardW, cardH); write(button, 'borderRadius', cardR + 'px'); write(name, 'fontSize', (tall ? 16 : 13) + 'px'); }
      for (const card of cards) card.width = card.name.offsetWidth;
      const names = Math.max(0, ...cards.slice(1).map((card, i) => (card.width + cards[i].width) / 2)) + 20;

      // 経歴の板。文字は、板に入る大きさまでにする
      const panelW = tall ? Math.min(seen - 36, 380) : Math.min(600, Math.max(w * .6, Math.min(380, seen - 36))), panelH = tall ? 270 : Math.max(Math.min(300, h * .46), Math.min(196, h - 24));
      const g = document.createElement('canvas').getContext('2d'), largest = tall ? 28 : 32;
      g.font = `600 ${largest}px ${app.font}`;
      const font = Math.min(largest, largest * (panelW - 32) / Math.max(...content.career.map(({ text }) => g.measureText(text).width)));
      for (const step of steps) { write(step.it, 'fontSize', font.toFixed(1) + 'px'); step.height = step.it.offsetHeight; }
      const panelY = h * (tall ? .46 : .48), yearsW = panelW - 36;
      plan = { cardW, cardH, cardR, pitch: tall ? cardW + 26 : Math.max(cardW * 1.2, names), panelW, panelH, panelY, yearsW, yearsY: panelY + panelH / 2 - 18 - YEARS_HEIGHT / 2 };
      box(years, yearsW, YEARS_HEIGHT);

      const bw = Math.min(1800, Math.round(w * Math.min(2, view.dpr))), bh = Math.round(bw * h / w);
      for (const it of [...buffers, blur, labels]) if (it) it.dispose();
      buffers = [G.target(bw, bh), G.target(bw, bh), G.target(bw, bh, { mip: true })];
      blur = G.blurChain(bw, bh, false, 6);
      labels = G.canvasTexture(yearsW, YEARS_HEIGHT, (g, w, h) => {
        g.fillStyle = 'rgba(0,0,0,.26)'; g.beginPath(); g.roundRect(0, 0, w, h, h / 2); g.fill();
        g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `600 15px ${app.font}`;
        content.career.forEach(({ when }, i) => g.fillText(when, w * (i + .5) / steps.length, h / 2 + 1));
      }, { mip: false, scale: Math.max(view.dpr, 1) * 1.15 });
      count = 0;
    },

    get image() { return buffers[2]; },

    frame(dt, camera, lights) {
      const { place } = state, { time, drag } = app, { w, h } = size, tall = view.kind === 'm', power = lights.power.x, here = place === WORKS || place === CAREER;
      const middle = w / 2, cardY = h * (tall ? .445 : .455), last = cards.length - 1, panes = [];
      const turn = page.ease(place === CAREER ? 1 : 0, 7, dt); // 0=作ったもの 1=経歴
      const pulled = tall && drag && drag.axis === 'x' && place === WORKS;
      if (pulled) {
        const x = drag.card - (drag.x - drag.startX) / pitch();
        row.set(x < 0 ? x * .35 : x > last ? last + (x - last) * .35 : x);
      } else if (tall) row.to(state.card, 150, 21, dt);

      // ---- 作ったもの
      const chosen = tall ? -1 : state.app;
      cards.forEach((card, i) => {
        if (tall) {
          const off = Math.abs(i - row.x);
          card.x.x = middle + (i - row.x) * pitch(); card.y.x = cardY; card.alpha.x = 1;
          card.size.x = 1 - .09 * Math.min(1, off); card.label.x = clamp(1 - off * 1.7);
        } else {
          const picked = i === chosen, others = chosen >= 0 && !picked;
          const x = picked ? middle - plan.cardW * .52 : middle + (i - last / 2) * pitch() + (others ? (i < chosen ? -1 : 1) * w * .42 : 0);
          card.x.ease(x, 11, dt); card.y.ease(picked ? h * .5 : cardY, 11, dt);
          card.size.ease(picked ? 1.26 : others ? .9 : 1, 11, dt);
          card.alpha.ease(others ? 0 : 1, 12, dt); card.label.ease(others ? 0 : 1, 10, dt);
        }
        const x = card.x.x - turn * w * .9, y = card.y.x + (motion.on ? Math.sin(time * .8 + i * 1.3) * 2.2 : 0);
        const alpha = card.alpha.x * (1 - turn) * power, scale = card.size.x * (motion.on ? mix(.94, 1, power) : 1);
        move(card.button, x - plan.cardW / 2, y - plan.cardH / 2, scale);
        fade(card.button, alpha); show(card.button, alpha > .01);
        card.button.tabIndex = here && alpha > .5 ? 0 : -1;
        if (alpha > .01) panes.push({ x, y, w: (plan.cardW + 16) * scale, h: (plan.cardH + 16) * scale, r: (plan.cardR + 8) * scale, thick: 11 * scale, frost: .12, alpha, tint: [1, 1, 1, .06], rim: 1.1, spread: 26, shade: .34 });
        move(card.name, x - card.width / 2, y + plan.cardH / 2 * scale + (tall ? 20 : 18));
        fade(card.name, alpha * card.label.x); show(card.name, alpha * card.label.x > .01);
      });
      const front = tall ? Math.round(row.x) : chosen, work = cards[front] && cards[front].work, linked = place === WORKS && !!(work && work.href);
      openSize.ease(linked ? 1 : 0, 12, dt);
      if (linked && open.href !== work.href) { open.href = work.href; open.setAttribute('aria-label', `${work.name} を開く`); }
      const x = tall ? middle : middle + plan.cardW * .86, y = tall ? cardY + plan.cardH / 2 + 75 : h * .5, alpha = openSize.x * (1 - turn) * power;
      const scale = mix(.8, 1, openSize.x) * (tall ? 1 - clamp(Math.abs(row.x - Math.round(row.x)) * 2.4, 0, .5) : 1);
      move(open, x - 56, y - 23, scale);
      fade(open, alpha); show(open, alpha > .02);
      if (alpha > .02) panes.push({ x, y, w: 112 * scale, h: 46 * scale, r: 23 * scale, thick: 12, frost: .7, alpha, tint: ICON_BLUE, rim: 1.3, spread: 20, shade: .3 });

      // ---- 経歴
      const panelX = middle + (1 - turn) * w * .9, { panelW, panelH, panelY, yearsW, yearsY } = plan;
      if (turn > .004) panes.push({ x: panelX, y: panelY, w: panelW, h: panelH, r: 36, thick: 20, frost: .9, tint: [.03, .02, .06, .26], spread: 34, shade: .34 });
      const to = held ? held.to : state.year;
      year.to(to, held ? 420 : 190, held ? 34 : 22, dt);
      grab.ease(held || Math.abs(year.x - to) > .04 ? 1 : 0, held ? 16 : 9, dt);
      steps.forEach((step, i) => {
        const off = i - year.x, seen = clamp(1 - Math.abs(off) * 1.9) * clamp(turn * 1.3);
        move(step.it, panelX - middle + off * 46, panelY - panelH / 2 + (panelH - YEARS_HEIGHT - 18) / 2 - step.height / 2 + 2);
        fade(step.it, seen); show(step.it, seen > .01);
        step.icons.forEach((icon, k) => { // アイコンは1つずつ、ぽんと出る
          const t = easeInOut(clamp((1 - Math.abs(off) * 1.6 - k * .13) / .48) * clamp(turn * 1.6 - k * .12));
          write(icon, 'transform', `translateY(${((1 - t) * 18).toFixed(1)}px) scale(${(.4 + .6 * t + .16 * Math.sin(t * Math.PI)).toFixed(3)})`);
          fade(icon, t);
        });
      });
      move(years, panelX - yearsW / 2, yearsY - YEARS_HEIGHT / 2);
      show(years, turn > .02);
      write(screen, 'pointerEvents', here && camera.far < .6 ? 'auto' : 'none');

      // ---- 描く。遠くから見ている間は、3コマに1回で足りる
      if (!(power > .001 && place <= CAREER || camera.far > .05) || camera.toMonitor > .8 && count++ % 3) return;
      const [paper, plate, done] = buffers, speed = clamp(Math.abs(year.v) * .12), cell = yearsW / steps.length;
      app.screens.wallpaper(paper, { at: time, day: lights.day.x, zoom: tall ? .8 : 1, size: [w, h], color: lights.silk(), color2: lights.silk2() });
      blur.run(paper);
      glass.panes(plate, paper, blur, w, h, panes, { ink: { texture: labels.texture, x: panelX - yearsW / 2, y: yearsY - YEARS_HEIGHT / 2, w: yearsW, h: YEARS_HEIGHT } });
      glass.lenses(done, plate, w, h, turn > .01 ? [{
        x: panelX - yearsW / 2 + cell * (year.x + .5), y: yearsY, w: cell - 8 + grab.x * 12 + speed * 26, h: YEARS_HEIGHT - 8 + grab.x * 16 - speed * 8, r: 40, lift: grab.x, zoom: 1.14, thick: 15, tint: [1, 1, 1, .22]
      }] : []);
    },

    // 部屋の絵の上の、モニターの場所に重ねる
    place(eye, camera, lights) {
      const css = quadTransform(eye, app.room.screens.screen.corners, size.w, size.h, view.w, view.h);
      show(screen, !!css && (state.place <= CAREER || camera.far > .25));
      if (css) write(screen, 'transform', css);
      fade(screen, lights.power.x);
    }
  };
};
