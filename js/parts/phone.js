// iPhone の中。GitHub の草と、リポジトリへのリンク。着くと、上の黒い所に通知が3つ続けて出る
import { Spring, clamp, mix, motion, quadTransform, smooth } from '../math.js';
import { anchor, fade, image, make, move, show, write } from '../dom.js';
import { githubIcon } from './bar.js';
import { GRASS } from '../grass.js';

const GITHUB = 4, W = 390, H = 849; // 中の HTML は、いつもこの大きさで作って縮める
const FIRST = .55, EACH = 1.85;     // 通知の始まりと、1つ分の長さ（秒）
const GREEN = ['', '#1f7a45', '#2ea75a', '#3fcf6d', '#6df296'];

const STATUS = `<svg class="status" width="74" height="14" viewBox="0 0 74 14" fill="#fff" aria-hidden="true"><rect y="8" width="3" height="5" rx="1"/><rect x="4.6" y="5.5" width="3" height="7.5" rx="1"/><rect x="9.2" y="3" width="3" height="10" rx="1"/><rect x="13.8" y=".5" width="3" height="12.5" rx="1"/><text x="31.5" y="12.1" text-anchor="middle" font-size="14" font-weight="600" letter-spacing="-.2">5G</text><rect x="46.5" y="1.5" width="24" height="11" rx="3.5" fill="none" stroke="#fff" stroke-opacity=".5"/><rect x="48.2" y="3.2" width="18" height="7.6" rx="2"/><rect x="72" y="5" width="1.8" height="4" rx=".9" fill-opacity=".5"/></svg>`;
// まわる輪が一周して、チェックが付く
const RING = `<svg viewBox="0 0 34 34" fill="none" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><circle cx="17" cy="17" r="14" stroke="#fff" stroke-opacity=".22"/><circle cx="17" cy="17" r="14" stroke="#4be37a" fill="#4be37a" fill-opacity="0" stroke-dasharray="88" stroke-dashoffset="88" transform="rotate(-90 17 17)"/><path d="M10.8 17.4l4.3 4.3 8.4-9" stroke="#04210e" stroke-width="3.4" stroke-dasharray="19" stroke-dashoffset="19"/></svg>`;

export const createPhone = app => {
  const { view, state, G, glass, content } = app, { repos, github } = content, notes = repos.slice(0, 3), END = FIRST + EACH * notes.length;
  const screen = make(`<div class="phone"><span class="time"></span>${STATUS}<span class="who"></span><div class="grass" aria-hidden="true"></div></div>`);
  const [time, status, who, field] = screen.children;
  who.textContent = content.name;

  const cells = [...GRASS.levels].map(level => {
    const cell = document.createElement('i');
    if (+level) cell.style.background = GREEN[level];
    return cell;
  });
  field.append(...cells);
  const links = repos.map(({ name, icon, href }, i) => {
    const it = anchor('repo', href, image(icon), name);
    write(it, 'left', 22 + 119 * i + 'px');
    return it;
  });
  const main = anchor('github', github.href, make(githubIcon(24)), 'GitHub');

  // 通知：黒い所が広がって1つずつ見せ、終わると小さなアイコン3つに分かれる
  const island = make('<div class="island" aria-hidden="true"></div>'), rest = image(notes[1] ? notes[1].icon : notes[0].icon), lens = make('<div class="lens"></div>');
  const cards = notes.map(({ name, icon }) => {
    const it = make(`<div class="note"><b></b>${RING}</div>`);
    it.prepend(image(icon));
    it.querySelector('b').textContent = name;
    const [, ring, check] = it.querySelector('svg').children;
    return { it, ring, check };
  });
  const bubbles = [notes[0], notes[2]].filter(Boolean).map(({ icon }) => { const it = make('<div class="bubble" aria-hidden="true"></div>'); it.append(image(icon)); return it; });
  island.append(rest, ...cards.map(card => card.it));
  screen.append(...links, main, ...bubbles, island, lens);

  // 背の低い画面（スマホの横向き）では iPhone の中が小さすぎて押せないので、横に札を出す
  const shortcuts = [...repos, github].map(({ name, href }) => ({ it: anchor('tag', href, name === github.name ? 'GitHub' : name), size: new Spring(), width: 0 }));
  app.root.append(screen, ...shortcuts.map(s => s.it));

  const wide = new Spring(86), high = new Spring(34), open = new Spring(), split = new Spring(), seen = new Spring();
  let since = null, grownSince = null, turn = -1, busy = false, buffers = [], blur = null, at = 40, drawn = null;
  const replay = () => { if (state.place === GITHUB && motion.on && !busy && since != null) { since = app.time - FIRST; app.redraw(); } };
  for (const it of [island, ...bubbles]) it.addEventListener('click', replay);

  const wallpaper = (dst, lights) => app.screens.wallpaper(dst, { at, day: lights.day.x, zoom: .72, size: [W, H], color: lights.silk2(), color2: lights.silk() });

  return {
    get image() { return buffers[2]; },
    restart() { since = grownSince = null; },

    layout() {
      const w = Math.min(780, Math.round(W * view.phoneScale * view.dpr)), h = Math.round(w * H / W);
      for (const it of [...buffers, blur]) if (it) it.dispose();
      buffers = [G.target(w, h), G.target(w, h), G.target(w, h, { mip: true })];
      blur = G.blurChain(w, h, false, 6);
      drawn = null;
      view.low = view.kind === 'd' && view.phoneScale < .53;
      for (const it of [...links, main]) { it.tabIndex = view.low ? -1 : 0; write(it, 'pointerEvents', view.low ? 'none' : 'auto'); }
      for (const shortcut of shortcuts) shortcut.width = shortcut.it.offsetWidth + 28;
    },

    frame(dt, camera, lights, clock) {
      const here = state.place === GITHUB, { on } = motion, now = app.time;
      if (here && since == null && camera.far < .16) since = grownSince = now;
      const t = since == null ? on ? 0 : 99 : now - since, grown = grownSince == null ? on ? 0 : 99 : now - grownSince;
      busy = here && on && t > FIRST && t < END;
      const ended = here && (!on || t >= END), next = busy ? Math.floor((t - FIRST) / EACH) : -1;
      if (next > 0 && next !== turn) { wide.v -= 980; high.v -= 340; } // 次の通知に替わるとき、少し縮んでから広がる
      turn = next;
      wide.to(busy ? 356 : 86, busy ? 210 : 240, busy ? 24 : 27, dt);
      high.to(busy ? 76 : 34, busy ? 230 : 260, busy ? 25 : 28, dt);
      open.ease(busy ? 1 : 0, busy ? 14 : 22, dt);
      split.to(ended && (!on || t > END + .14) ? 1 : 0, ended ? 180 : 320, ended ? 20 : 36, dt);
      seen.ease(here && camera.far < .7 ? 1 : 0, here ? 6 : 15, dt);

      if (!here && seen.x <= .01) { // 見ていない間は、明かりの色が変わったときだけ壁紙を描き直す
        const tones = [...lights.silk(), ...lights.silk2(), lights.day.x];
        if (!drawn || tones.some((v, i) => Math.abs(v - drawn[i]) > .004)) { drawn = tones; wallpaper(buffers[2], lights); }
        return;
      }
      if (time.textContent !== clock) time.textContent = clock;
      move(island, W / 2 - wide.x / 2, 12);
      write(island, 'width', wide.x.toFixed(2) + 'px');
      write(island, 'height', high.x.toFixed(2) + 'px');
      write(island, 'borderRadius', Math.min(38, high.x / 2).toFixed(1) + 'px');
      const room = clamp((182 - wide.x) / 14); // 広がっている間は、時計と電波を引っこめる
      fade(time, room); fade(status, room);
      fade(rest, ended ? clamp((118 - wide.x) / 26) : 0);
      cards.forEach(({ it, ring, check }, i) => {
        const u = t - FIRST - i * EACH, enter = smooth(0, .36, u), leave = smooth(EACH - .14, EACH + .12, u), final = i === cards.length - 1;
        const alpha = busy || open.x > .02 ? clamp(enter * (1 - leave) * (i ? 1 : open.x) * (final ? Math.max(open.x, 1 - leave) : 1)) : 0;
        fade(it, alpha); show(it, alpha > .01);
        if (alpha <= .01) return;
        const come = i ? 1 - enter : 0, blurred = (come + leave) * 7;
        write(it, 'transform', `translateY(${(come * 20 - leave * 20).toFixed(2)}px) scale(${(1 - .08 * come - .08 * leave).toFixed(3)})`);
        write(it, 'filter', blurred > .15 ? `blur(${blurred.toFixed(1)}px)` : 'none');
        write(ring, 'strokeDashoffset', (88 * (1 - smooth(.28, 1.08, u))).toFixed(1));
        write(ring, 'fillOpacity', smooth(1.06, 1.20, u).toFixed(2));
        write(check, 'strokeDashoffset', (19 * (1 - smooth(1.12, 1.36, u))).toFixed(1));
      });
      bubbles.forEach((it, i) => {
        const k = split.x;
        show(it, k > .02);
        if (k <= .02) return;
        move(it, W / 2 + (i ? 1 : -1) * mix(18, 66, k) - 17, 12, mix(.6, 1, clamp(k, 0, 1.1)));
        fade(it.firstChild, k * 1.8 - .8);
      });
      cells.forEach((cell, i) => { // 草が、左上から順に生える
        const k = on ? clamp((grown - .05 - (i / 7 | 0) * .055 - i % 7 * .018) * 4.5) : 1, size = k * k * (3 - 2 * k);
        write(cell, 'transform', `scale(${(.3 + .7 * size).toFixed(3)})`);
        fade(cell, size);
      });

      const [paper, plate, done] = buffers, alpha = seen.x;
      at = now + 40; drawn = null;
      wallpaper(paper, lights);
      blur.run(paper);
      glass.panes(plate, paper, blur, W, H, [
        { x: 195, y: 239, w: 358, h: 274, r: 34, thick: 18, frost: .9, alpha, tint: [.02, .02, .05, .30], spread: 26, shade: .3 },
        { x: 195, y: 781, w: 338, h: 76, r: 38, thick: 18, frost: .7, alpha, tint: [.03, .02, .05, .46], spread: 24, shade: .3 }
      ]);
      glass.lenses(done, plate, W, H, []);
    },

    place(eye, camera) {
      const css = quadTransform(eye, app.room.screens.phone.corners, W, H, view.w, view.h);
      show(screen, !!css && seen.x > .01);
      if (css) write(screen, 'transform', css);
      fade(screen, seen.x);
      write(screen, 'pointerEvents', state.place === GITHUB && camera.far < .2 ? 'auto' : 'none');
    },

    // 背の低い画面で、iPhone の右に出す札
    aside(dt, camera, night, panes) {
      const shown = view.low && state.place === GITHUB && camera.far < .16, { top, height } = view.area, left = view.w / 2 + 215 * view.phoneScale + 26;
      shortcuts.forEach(({ it, size, width: w }, i) => {
        size.to(shown ? 1 : 0, shown ? 150 : 260, shown ? 17 : 30, dt);
        const k = clamp(size.x, 0, 1.2), alpha = clamp(k * 1.4), scale = mix(.7, 1, k), x = left + w / 2, y = top + height * (i + .5) / shortcuts.length;
        show(it, alpha > .02);
        if (alpha <= .02) return;
        write(it, 'width', w + 'px');
        move(it, x - w / 2, y - 22, scale);
        fade(it, alpha);
        panes.push({ x, y, w: w * scale, h: 36 * scale, r: 18, thick: 9, frost: .75, alpha, tint: [.04, .03, .03, .36 + .22 * night], rim: .95, spread: 16, shade: .3 });
      });
    }
  };
};
