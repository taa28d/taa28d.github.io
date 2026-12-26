// 部屋の明かり。はじめに順に灯る動きと、右上のパネル（明るさ・昼と夜・LED の色）
import { Spring, clamp, mix } from '../math.js';
import { button, fade, line, make, move, show, write } from '../dom.js';

// LED の色。led=光そのもの  silk・silk2=同じ色あいの壁紙
const COLORS = [
  { name: 'だいだい色', led: [1, .46, .15], silk: [1, .40, .12], silk2: [.70, .08, .34] },
  { name: '桃色', led: [1.05, .20, .40], silk: [1, .20, .38], silk2: [.38, .10, .85] },
  { name: '紫', led: [.62, .30, 1.25], silk: [.46, .18, 1], silk2: [.04, .42, .95] },
  { name: '青', led: [.16, .46, 1.35], silk: [.05, .30, .95], silk2: [.10, .78, .80] }
];
// 物に寄ったときの明るさ（キャラクター・テーマパーク・韓国語と英語・ヘッドホン・スマホ・パソコン）
const CLOSE_UP = [1.15, 1.10, 1.25, 2.40, 1.85, 1.30];
const PANEL = { w: 196, h: 200 }, CLOSED = 50, SLIDER = 164;

const MOON = 'M19 14.5A7.5 7.5 0 0 1 9.5 5a7.5 7.5 0 1 0 9.5 9.5Z';
const SUN = 'M12 4v1.5M12 18.5V20M4 12h1.5M18.5 12H20M6.3 6.3l1.1 1.1M16.6 16.6l1.1 1.1M6.3 17.7l1.1-1.1M16.6 7.4l1.1-1.1M15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0Z';
const BRIGHT = '<circle cx="12" cy="12" r="4"/><path d="M12 3.5v1.8M12 18.7v1.8M3.5 12h1.8M18.7 12h1.8M6 6l1.3 1.3M16.7 16.7 18 18M6 18l1.3-1.3M16.7 7.3 18 6"/>';
const BULB = '<path d="M9.3 17.5h5.4M10 20.5h4M12 3.5a6 6 0 0 0-3.6 10.8c.7.6.9 1.3.9 2v1.2h5.4v-1.2c0-.7.2-1.4.9-2A6 6 0 0 0 12 3.5Z"/>';

export const createLights = app => {
  const { view, state } = app, springs = name => COLORS[0][name].map(v => new Spring(v));
  const led = springs('led'), silk = springs('silk'), silk2 = springs('silk2');
  const day = new Spring(), sky = new Spring(), lamp = new Spring(), strip = new Spring(), power = new Spring(), exposure = new Spring(1);
  const opening = new Spring(), level = new Spring(), away = new Spring();

  const panel = make('<div class="panel"></div>'), toggle = button('bulb', '部屋の明かり', line(24, BULB));
  const slider = make(`<div class="dimmer" role="slider" tabindex="0" aria-label="明るさ" aria-valuemin="0" aria-valuemax="100"><i></i>${line(24, BRIGHT, 1.9)}</div>`);
  const night = button('night', '昼と夜', line(28, `<path d="${MOON}"/>`)), colors = COLORS.map(({ name }) => button('color', name, '<i></i>'));
  const [fill, bright] = slider.children;
  panel.append(slider, night, ...colors);
  app.root.append(panel, toggle);
  colors.forEach((it, i) => {
    write(it, 'left', 94 + i % 2 * 42 + 'px');
    write(it, 'top', 94 + (i >> 1) * 44 + 'px');
    it.firstChild.style.background = `rgb(${COLORS[i].led.map(v => Math.min(255, Math.pow(v, .6) * 255) | 0)})`;
    it.addEventListener('click', () => { state.color = i; mark(); });
  });

  const mark = () => {
    slider.setAttribute('aria-valuenow', Math.round(state.lamp * 100));
    night.setAttribute('aria-pressed', !!state.day);
    night.querySelector('path').setAttribute('d', state.day ? SUN : MOON);
    colors.forEach((it, i) => it.setAttribute('aria-pressed', i === state.color));
    toggle.setAttribute('aria-expanded', state.panel);
    app.redraw();
  };
  const dim = value => { state.lamp = clamp(value); mark(); };
  const open = value => { state.panel = value; mark(); };

  toggle.addEventListener('click', () => open(!state.panel));
  night.addEventListener('click', () => { state.day = state.day ? 0 : 1; mark(); });
  let held = null;
  slider.addEventListener('pointerdown', e => { held = { id: e.pointerId, y: e.clientY, from: state.lamp }; slider.setPointerCapture(e.pointerId); });
  slider.addEventListener('pointermove', e => { if (held && e.pointerId === held.id) dim(held.from - (e.clientY - held.y) / SLIDER); });
  for (const type of ['pointerup', 'pointercancel']) slider.addEventListener(type, () => { held = null; });
  slider.addEventListener('keydown', e => {
    const step = { ArrowUp: .1, ArrowRight: .1, ArrowDown: -.1, ArrowLeft: -.1 }[e.key];
    if (step) { e.preventDefault(); dim(state.lamp + step); }
  });

  return {
    day, power, mark, open,
    silk: () => silk.map(s => s.x), silk2: () => silk2.map(s => s.x), sky: () => sky.x,
    // 壁のランプを押したとき
    switchLamp() { dim(state.lamp > .05 ? 0 : .8); },

    // はじめ：窓 → LED が2回またたいて点く → 照明 → 画面
    frame(dt) {
      const { age } = app, to = COLORS[state.color];
      for (let i = 0; i < 3; i++) { led[i].ease(to.led[i], 5, dt); silk[i].ease(to.silk[i], 4, dt); silk2[i].ease(to.silk2[i], 4, dt); }
      day.ease(state.day, 3.2, dt);
      sky.ease(age > .15 ? 1 : 0, 2.6, dt);
      if (age < 1.2) strip.x = age < .7 ? 0 : age < .78 ? .9 : age < .90 ? .05 : age < 1 ? .7 : age < 1.12 ? .15 : 1;
      else strip.ease(1, 8, dt);
      lamp.ease(age > 1.15 ? state.lamp * (1 - .9 * state.day) : 0, 4, dt);
      power.ease(age > 1.6 ? 1 : 0, 5, dt);
    },

    // 部屋の絵にかける、3つの明かりの強さ
    levels(dt, item) {
      const d = day.x, k = exposure.ease(item >= 0 ? mix(CLOSE_UP[item], 1 + (CLOSE_UP[item] - 1) * .35, d) : 1, 4, dt), glow = strip.x * (2.6 - 1.7 * d) * mix(1, k, .6) / 4;
      return [
        [.040 + 1.060 * d, .060 + .950 * d, .135 + .800 * d].map(v => v * sky.x * k / 1.5),
        [1, 1, 1].map(v => v * lamp.x * k * .94),
        led.map(s => s.x * glow)
      ];
    },

    // 丸いボタンが、そのままパネルに広がる
    panel(dt, shown, panes) {
      const tall = view.kind === 'm', side = view.safe.right + (tall ? 14 : 18), top = view.safe.top + (tall ? 14 : 18);
      const x = opening.to(state.panel ? 1 : 0, state.panel ? 230 : 300, state.panel ? 23 : 32, dt), k = clamp(x, -.05, 1.08);
      const w = mix(CLOSED, PANEL.w, k), h = mix(CLOSED, PANEL.h, k), up = (1 - shown) * 90 + away.ease(tall && app.places[state.place] === 'github' && !state.panel ? 1 : 0, 7, dt) * (90 + view.safe.top);
      panes.push({ x: view.w - side - w / 2, y: top + h / 2 - up, w, h, r: mix(25, 42, k), thick: 17, frost: .86, alpha: shown > .01 ? 1 : 0, tint: [.05, .04, .04, .34 + .20 * day.x], spread: 26, shade: .32 });
      move(toggle, -side, top - up);
      show(toggle, up < 70);
      fade(toggle.firstChild, 1 - x * 3);
      write(toggle, 'pointerEvents', state.panel ? 'none' : 'auto');
      const seen = clamp(x * 2 - 1);
      show(panel, seen > .01);
      fade(panel, seen);
      move(panel, view.w - side - PANEL.w, top, mix(.6, 1, clamp(x, 0, 1.08)));
      write(fill, 'transform', `scaleY(${level.ease(state.lamp, 18, dt).toFixed(3)})`);
      write(bright, 'stroke', level.x > .17 ? '#6b5f55' : '#fff');
    }
  };
};
