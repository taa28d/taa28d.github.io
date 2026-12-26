// 操作：払う、押す、ホイール、キー。バーとつまみの上の操作は、それぞれの部品が受け持つ
import { clamp, mix, toScreen } from './math.js';
import { NOTHING } from './parts/likes.js';

const ROOM = 0, LIKES = 1, WORKS = 2, GITHUB = 4;
const LAMP = [-1.33, 1.375, -1.70], PHONE = [.572, .76, -1.265], DESK = [.05, .82, -1.55]; // 部屋の中の、押せる場所
const STEPS = { ArrowRight: 1, ArrowDown: 1, PageDown: 1, ArrowLeft: -1, ArrowUp: -1, PageUp: -1 };

export const listen = app => {
  const { root, canvas, view, state, likes, lights } = app;
  const project = p => toScreen(app.eye, p, view.w, view.h);

  // 動く画面（モニター・iPhone）の四角の中か
  const inside = (name, x, y) => {
    const points = app.room.screens[name].corners.map(project);
    if (points.some(p => p[2] < .01)) return false;
    const turns = points.map(([ax, ay], i) => { const [bx, by] = points[(i + 1) % 4]; return Math.sign((bx - ax) * (y - ay) - (by - ay) * (x - ax)); });
    return Math.abs(turns.reduce((a, b) => a + b)) === 4;
  };
  const near = (p, radius, x, y) => { const [px, py, depth] = project(p); return depth > 0 && Math.hypot(px - x, py - y) < Math.max(26, radius / depth * view.h); };

  // 画面のその場所を押すと、何が起きるか
  const what = (x, y) => {
    if (!app.eye) return null;
    if (state.item >= 0) return { cursor: 'zoom-out', run: () => app.pick(NOTHING) };
    if (state.place === WORKS && state.app >= 0) return { run: () => { state.app = -1; app.redraw(); } };
    if (state.place > LIKES) return null;
    if (inside('screen', x, y)) return { run: () => app.go(WORKS) };
    if (near(LAMP, .13, x, y)) return { run: () => lights.switchLamp() };
    if (inside('phone', x, y) || state.place === LIKES && near(PHONE, .06, x, y)) return { run: () => app.go(GITHUB) };
    const thing = likes.under(x, y);
    if (thing >= 0) return { run: () => app.pick(thing) };
    return state.place === ROOM && near(DESK, .5, x, y) ? { run: () => app.go(LIKES) } : null;
  };

  // ---- 指とマウス。上下に払うと次の場所へ、横に払うととなりの物・カードへ
  root.addEventListener('pointerdown', e => {
    app.usedAt = performance.now();
    if (!e.isPrimary) { app.drag = null; return; } // 2本目の指。拡大はブラウザに任せる
    if (state.panel && !e.target.closest('.panel, .bulb')) { lights.open(false); return; }
    if (e.target.closest('.bar, .panel, .bulb, .years, .motion')) return;
    const x = e.clientX, y = e.clientY;
    app.touched = { x, y };
    app.drag = { id: e.pointerId, startX: x, startY: y, x, y, vx: 0, vy: 0, time: performance.now(), axis: '', card: state.card, element: e.target.closest('a, button') };
  });
  root.addEventListener('pointermove', e => {
    app.usedAt = performance.now();
    const x = e.clientX, y = e.clientY, { drag } = app;
    if (e.pointerType === 'mouse') {
      app.pointer = { x: x / view.w * 2 - 1, y: y / view.h * 2 - 1 };
      if (!drag) { const it = what(x, y); canvas.style.cursor = it ? it.cursor || 'pointer' : ''; }
    }
    if (!drag || e.pointerId !== drag.id) return;
    const now = performance.now(), dt = Math.max(1, now - drag.time);
    drag.vx = mix(drag.vx, (x - drag.x) / dt * 1000, .5); drag.vy = mix(drag.vy, (y - drag.y) / dt * 1000, .5);
    drag.time = now; drag.x = x; drag.y = y;
    const dx = Math.abs(x - drag.startX), dy = Math.abs(y - drag.startY);
    if (!drag.axis && Math.hypot(dx, dy) > 9) { drag.axis = dx > dy ? 'x' : 'y'; root.setPointerCapture(drag.id); }
  });
  const release = e => {
    const { drag } = app;
    if (!drag || e.pointerId !== drag.id) return;
    app.drag = null;
    app.redraw();
    if (e.type === 'pointercancel') return;
    const { axis, startX, startY, vx, vy } = drag, x = e.clientX, y = e.clientY;
    if (!axis) { const it = !drag.element && what(x, y); if (it) it.run(); return; }
    const along = axis === 'x' ? x - startX : y - startY, thrown = along + (axis === 'x' ? vx : vy) * .2; // 離したあと、勢いで進む先
    if (axis === 'x' && state.place === WORKS && view.kind === 'm') app.monitor.fling(drag.card, vx);
    else if (axis === 'x' && state.item >= 0) { const next = likes.beside(state.item, -Math.sign(along)); if (Math.abs(thrown) > 60 && next !== NOTHING) app.pick(next); }
    else if (Math.abs(thrown) > 70) app.go(state.place - Math.sign(thrown));
  };
  root.addEventListener('pointerup', release);
  root.addEventListener('pointercancel', release);

  // ---- ホイール：1回の動きで1つ進む。トラックパッドの惰性で飛びすぎないよう、弱まっていく間は数えない
  let sum = 0, last = 0, movedAt = 0, peak = 0;
  root.addEventListener('wheel', e => {
    if (e.ctrlKey) return; // 拡大
    e.preventDefault();
    const now = app.usedAt = performance.now(), delta = Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX, size = Math.abs(delta);
    if (now - last > 170) sum = movedAt = peak = 0;
    last = now;
    if (movedAt && (now - movedAt < 620 || size <= peak * 1.3 + 3)) { peak = Math.max(size, peak * .92); return; }
    peak = size;
    sum += delta * (e.deltaMode ? 30 : 1);
    if (Math.abs(sum) > 36) { app.go(state.place + Math.sign(sum)); sum = 0; movedAt = now; }
  }, { passive: false });

  // ---- キー：矢印でとなりへ、Esc で戻る
  const keys = e => {
    app.usedAt = performance.now();
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const step = STEPS[e.key], sideways = e.key === 'ArrowLeft' || e.key === 'ArrowRight';
    if (step) {
      e.preventDefault();
      if (sideways && state.item >= 0) { const next = likes.beside(state.item, step); if (next !== NOTHING) app.pick(next); }
      else if (sideways && state.app >= 0) { state.app = clamp(state.app + step, 0, app.content.works.length - 1); app.redraw(); }
      else app.go(state.place + step);
    } else if (e.key === 'Escape') {
      if (state.panel) lights.open(false);
      else if (state.item >= 0) app.pick(NOTHING);
      else if (state.app >= 0) { state.app = -1; app.redraw(); }
      else app.go(ROOM);
    }
  };
  addEventListener('keydown', keys);
  return () => removeEventListener('keydown', keys);
};
