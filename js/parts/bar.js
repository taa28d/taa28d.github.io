// 下のバー。押す・つかんで滑らせると、場所を移る。文字は絵にしておき、すべるガラスのレンズで曲げて見せる
import { Spring, clamp, motion, smooth } from '../math.js';
import { button, line, make, write } from '../dom.js';

const ICONS = {
  room: '<path d="M4 11.3 12 4.6l8 6.7M6.3 9.8V19h11.4V9.8M10 19v-4.8h4V19"/>',
  likes: '<path d="M12 19.3S4.3 14.9 4.3 9.6A4 4 0 0 1 12 7.9a4 4 0 0 1 7.7 1.7c0 5.3-7.7 9.7-7.7 9.7Z"/>',
  works: '<rect x="4.8" y="4.8" width="6" height="6" rx="1.9"/><rect x="13.2" y="4.8" width="6" height="6" rx="1.9"/><rect x="4.8" y="13.2" width="6" height="6" rx="1.9"/><rect x="13.2" y="13.2" width="6" height="6" rx="1.9"/>',
  career: '<path d="M7.7 16.3l2.6-2.6M13.7 10.3l2.6-2.6"/><circle cx="6" cy="18" r="2.2"/><circle cx="12" cy="12" r="2.2"/><circle cx="18" cy="6" r="2.2"/>',
  github: '<path d="M7 7.7v8.6M17 10.2c0 3.8-10 1.6-10 6"/><circle cx="7" cy="5.5" r="2.2"/><circle cx="7" cy="18.5" r="2.2"/><circle cx="17" cy="8" r="2.2"/>'
};
export const githubIcon = size => line(size, ICONS.github, 1.8);

// SVG の図形を、canvas の線として描く
const strokeIcon = (g, shapes) => {
  for (const shape of make(`<svg>${shapes}</svg>`).children) {
    const n = name => +shape.getAttribute(name), path = new Path2D(shape.getAttribute('d') || undefined);
    if (shape.tagName === 'rect') path.roundRect(n('x'), n('y'), n('width'), n('height'), n('rx'));
    if (shape.tagName === 'circle') path.arc(n('cx'), n('cy'), n('r'), 0, 7);
    g.stroke(path);
  }
};

export const createBar = app => {
  const { view, state, G } = app;
  const nav = make('<nav class="bar" aria-label="メニュー"></nav>'), tabs = app.places.map((id, i) => button('tab', i ? app.content.titles[id] : '部屋'));
  const at = new Spring(), lift = new Spring();
  let labels = null, held = null, justSlid = false; // justSlid=滑らせて離した直後に来る click は数えない
  nav.append(...tabs);
  app.root.append(nav);

  // 押したまま滑らせる
  const under = e => clamp((e.clientX - view.bar.x + view.bar.w / 2 - 6) / view.bar.tab - .5, 0, tabs.length - 1);
  nav.addEventListener('pointerdown', e => { held = { id: e.pointerId, x: e.clientX, to: under(e), slid: false }; app.redraw(); });
  nav.addEventListener('pointermove', e => {
    if (!held || e.pointerId !== held.id) return;
    if (!held.slid && Math.abs(e.clientX - held.x) > 6) { held.slid = true; nav.setPointerCapture(held.id); }
    held.to = under(e);
  });
  const release = e => {
    if (!held || e.pointerId !== held.id) return;
    const { slid, to } = held;
    held = null;
    if (slid && e.type === 'pointerup') { justSlid = true; setTimeout(() => { justSlid = false; }); app.go(Math.round(to)); }
    app.redraw();
  };
  nav.addEventListener('pointerup', release);
  nav.addEventListener('pointercancel', release);
  tabs.forEach((tab, i) => tab.addEventListener('click', () => { if (!justSlid) app.go(i); }));

  return {
    layout() {
      const tall = view.kind === 'm', w = tall ? Math.min(view.w - 24, 420) : 476, h = tall ? 62 : 60, gap = Math.max(tall ? 20 : 16, view.safe.bottom);
      view.bar = { x: view.w / 2, y: view.h - gap - h / 2, w, h, tab: (w - 12) / tabs.length };
      write(nav, 'width', w - 12 + 'px');
      write(nav, 'height', h + 'px');
      write(nav, 'transform', `translate(${view.bar.x - w / 2 + 6}px,${view.bar.y - h / 2}px)`);
    },
    paint() {
      if (labels) labels.dispose();
      labels = G.canvasTexture(view.bar.w, view.bar.h, (g, w, h) => {
        g.textAlign = 'center'; g.lineCap = g.lineJoin = 'round'; g.strokeStyle = g.fillStyle = '#fff';
        g.font = `600 10.5px ${app.font}`;
        tabs.forEach((tab, i) => {
          const x = 6 + view.bar.tab * (i + .5);
          g.save();
          g.translate(x - 11.5, h / 2 - 22); g.scale(.96, .96); g.lineWidth = 1.75;
          strokeIcon(g, ICONS[app.places[i]]);
          g.restore();
          g.fillText(tab.textContent, x, h / 2 + 18);
        });
      }, { mip: false, scale: Math.max(view.dpr, 1) * 1.15 });
    },
    mark() { tabs.forEach((tab, i) => tab.setAttribute('aria-current', i === state.place ? 'page' : 'false')); },
    // 返すのは、板とレンズと、上にのせる文字。rise=下から出てくる分のずれ
    frame(dt, night, panes) {
      const { bar } = view, shown = motion.on ? smooth(1.7, 2.5, app.age) : 1, rise = (1 - shown) * 90, to = held ? held.to : state.place;
      write(nav, 'opacity', shown);
      at.to(to, held ? 460 : 170, held ? 36 : 22, dt);
      const speed = clamp(Math.abs(at.v) * .10);
      lift.ease(held || Math.abs(at.x - to) > .06 ? 1 : 0, held ? 18 : 8.5, dt);
      const y = bar.y + rise, k = lift.x;
      panes.push({ x: bar.x, y, w: bar.w, h: bar.h, r: bar.h / 2, thick: 17, frost: .86, alpha: shown > .01 ? 1 : 0, tint: [.05, .04, .04, .42 + .28 * night], spread: 26, shade: .34 });
      return {
        shown, rise,
        ink: { texture: labels.texture, x: bar.x - bar.w / 2, y: y - bar.h / 2, w: bar.w, h: bar.h },
        lenses: shown > .02 ? [{ x: bar.x - bar.w / 2 + 6 + bar.tab * (at.x + .5), y, w: bar.tab - 2 + k * 10 + speed * 30, h: bar.h - 12 + k * 22 - speed * 10, r: 60, lift: k, zoom: 1.13, thick: 17, tint: [1, 1, 1, .13] }] : []
      };
    }
  };
};
