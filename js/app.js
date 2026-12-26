// 作業部屋のまとめ役。部品を組み立て、画面の大きさを決め、毎コマ描く
import { createGL } from './gl.js';
import { createGlass } from './glass.js';
import { Room } from './room.js';
import { createScreens } from './screens.js';
import { createCamera } from './camera.js';
import { createRouter } from './router.js';
import { readContent } from './content.js';
import { listen } from './input.js';
import { button, make } from './dom.js';
import { clamp, mix, motion } from './math.js';
import { createBar } from './parts/bar.js';
import { createLights } from './parts/lights.js';
import { THING_IDS, createLikes } from './parts/likes.js';
import { createMonitor } from './parts/monitor.js';
import { createPhone } from './parts/phone.js';

const PLACES = ['room', 'likes', 'works', 'career', 'github'], LIKES = 1, WORKS = 2, GITHUB = 4;
const PICTURES = ['room', 'desk', 'screen', 'screen', 'phone']; // その場所で使う、部屋の絵の名前（views.js）
const MOST_PIXELS = { d: 3.6e6, m: 2.0e6 };                      // 描く点の数の上限
const IDLE = 20000;                                              // これだけさわらなければ、描く回数を半分にする（ミリ秒）
const DETAILS = [1, .8, .64, .51];                               // 追いつかない端末では、描く細かさを1段ずつ下げる

// 部屋を開く。はじめの絵が出たら終わる。3D が使えない・絵が読めないときはエラーにして、文字のページに任せる
export const openRoom = async () => {
  const content = readContent(), root = make('<div class="room"><h1 class="unseen"></h1><canvas class="view" aria-hidden="true"></canvas><div class="safe"></div></div>');
  const [heading, canvas, safe] = root.children;
  heading.textContent = content.name;
  document.body.append(root);
  const stops = [() => root.remove()], close = () => { while (stops.length) stops.pop()(); };

  try {
    const G = createGL(canvas);
    if (!G) throw new Error('この端末では 3D が使えない');
    stops.push(() => { const gone = G.gl.getExtension('WEBGL_lose_context'); if (gone) gone.loseContext(); });

    const remembered = history.state && history.state.lights || {}; // 開き直したときは、明かりも前のまま
    const app = {
      root, canvas, G, content, places: PLACES, glass: createGlass(G), font: getComputedStyle(root).fontFamily,
      // place=いる場所  item=寄っている物  app=選んだアプリ（横長）  card=前のカード（縦長）  year=経歴の年
      state: {
        place: 0, item: -1, app: -1, card: Math.min(1, content.works.length - 1), year: Math.max(0, content.career.findIndex(step => step.start)),
        lamp: .8, day: 0, color: 0, ...remembered, panel: false, pickedAt: 0, cameFrom: -1, moveFocus: false
      },
      view: { w: 0, h: 0, dpr: 1, kind: '', safe: {}, bar: {}, monitor: {} },
      time: 0, age: 0, eye: null, pointer: { x: 0, y: 0 }, drag: null, touched: null, usedAt: performance.now()
    };
    const { state, view } = app;

    // ---- 部品
    let queued = 0;
    const redraw = app.redraw = () => { if (!motion.on && !queued) queued = requestAnimationFrame(() => { queued = 0; for (let i = 0; i < 3; i++) frame(.016); }); };
    const room = app.room = new Room(G, { onPicture: redraw, rest: () => new Promise(requestAnimationFrame) });
    const screens = app.screens = createScreens(G, { font: app.font, icons: content.works.map(work => work.icon), neon: room.live.neon, onChange: redraw });
    const camera = createCamera(app), likes = app.likes = createLikes(app), monitor = app.monitor = createMonitor(app), phone = createPhone(app), bar = createBar(app), lights = app.lights = createLights(app);
    const router = createRouter({ places: PLACES, items: THING_IDS.map(id => content.likes.some(like => like.id === id) ? id : null), onMove: (place, item) => arrive(place, item) });

    // ---- 場所を移る・物に寄る
    const want = item => room.closeUp(item).then(found => { if (!found && state.item === item) app.pick(-1); });
    const arrive = (place, item) => {
      if (place !== state.place) {
        state.place = place;
        if (place !== WORKS) state.app = -1;
        if (place === GITHUB) phone.restart();
      }
      if (item !== state.item) {
        state.moveFocus = likes.holdsFocus();
        state.cameFrom = state.item >= 0 ? state.item : item;
        state.item = item;
        state.pickedAt = app.time;
        if (item >= 0) want(item);
      }
      announce();
      redraw();
    };
    const announce = () => {
      const { place, item } = state, like = content.likes.find(({ id }) => id === THING_IDS[item]);
      document.title = place ? `${like ? like.name : content.titles[PLACES[place]]}｜${content.name}` : content.name;
      bar.mark();
    };
    app.go = place => {
      place = clamp(Math.round(place), 0, PLACES.length - 1);
      if (place === state.place) state.app = -1; // いまいる場所のボタンをもう一度押すと、選ぶ前に戻る
      arrive(place, -1);
      router.record(place, -1);
    };
    app.pick = item => {
      arrive(LIKES, item === state.item ? -1 : item);
      router.record(LIKES, state.item);
    };

    // ---- 大きさ
    let detail = 0, scene = null, flat = null, blur = null;
    const layout = () => {
      const edges = getComputedStyle(safe);
      view.w = root.clientWidth; view.h = root.clientHeight;
      view.kind = view.w >= view.h ? 'd' : 'm';
      view.safe = { top: parseFloat(edges.paddingTop), right: parseFloat(edges.paddingRight), bottom: parseFloat(edges.paddingBottom), left: parseFloat(edges.paddingLeft) };
      view.dpr = Math.min(devicePixelRatio || 1, 2, Math.sqrt(MOST_PIXELS[view.kind] / (view.w * view.h))) * DETAILS[detail];
      const w = canvas.width = Math.round(view.w * view.dpr), h = canvas.height = Math.round(view.h * view.dpr);
      for (const it of [scene, flat, blur]) if (it) it.dispose();
      scene = G.target(w, h, { hdr: true, depth: true, samples: w * h > 2.2e6 ? 0 : view.dpr < 1.6 ? 4 : 2 });
      flat = G.target(w, h);
      blur = G.blurChain(w, h, true, 6);
      bar.layout(); camera.layout(); monitor.layout(); phone.layout(); likes.layout(); bar.paint();
      const shown = room.show(view.kind, PICTURES[state.place], state.item).then(() => { if (state.item >= 0) want(state.item); });
      redraw();
      return shown;
    };

    // ---- 1コマ
    const frame = dt => {
      const clock = screens.clock();
      if (!room.ready || G.gl.isContextLost()) return;
      app.age = motion.on ? app.age + dt : 9;
      if (app.age > 3 && !prepared) { prepared = true; room.prepareCloseUps(); }
      lights.frame(dt);
      const shot = camera.frame(dt), levels = lights.levels(dt, shot.zoomed ? state.item : -1), night = lights.day.x, power = lights.power.x, far = shot.far;
      monitor.frame(dt, shot, lights);
      phone.frame(dt, shot, lights, clock);
      const eye = app.eye = room.draw(scene, shot.shot, view.w / view.h, levels, {
        sky: { source: screens.night, second: screens.day, power: lights.sky() * (.9 + .2 * night), power2: night },
        screen: { source: monitor.image, power: power * (state.place < WORKS ? 1.15 : 1), flip: true, cut: .8 },
        laptop: { source: screens.laptop, power: power * .9, solid: .4 },
        phone: { source: phone.image, power: power * mix(1, .8, clamp(far * 2)), flip: true, cut: state.place === GITHUB ? clamp(1.2 - far * 4) : 0 },
        fold0: { source: screens.fold0, power: power * .76, solid: .4 },
        fold1: { source: screens.fold1, power: power * .76, solid: .4 },
        game: { source: screens.game, power: power * .9, solid: .4 },
        watch: { source: screens.watch, power: power * .9, solid: .5 },
        neon: { source: screens.neon, power: 26, power2: 1, tint: levels[2], forward: .016 }
      }, dt, shot.focus);
      blur.run(scene);
      monitor.place(eye, shot, lights);
      phone.place(eye, shot);

      const panes = [];
      likes.frame(dt, shot, night, panes);
      phone.aside(dt, shot, night, panes);
      const { shown, ink, lenses } = bar.frame(dt, night, panes);
      lights.panel(dt, shown, panes);
      app.glass.panes(flat, scene, blur, view.w, view.h, panes, { hdr: true, bloom: .16, vignette: .30, focus: shot.blurred, ink });
      app.glass.lenses(null, flat, view.w, view.h, lenses, .012, app.time);
    };

    // ---- くり返し
    let handle = 0, prepared = false, last = 0, rested = false, seconds = 0, count = 0, slowest = 0, settled = false, ratio = devicePixelRatio;
    const touch = matchMedia('(pointer: coarse)');
    const loop = now => {
      handle = requestAnimationFrame(loop);
      const passed = Math.max(0, now - last), idle = now - app.usedAt > IDLE;
      if (touch.matches && passed < 10) return;       // 1秒に120回の画面のスマホでは、電池のために60回にする
      if (idle && (rested = !rested)) return;
      if (devicePixelRatio !== ratio) { ratio = devicePixelRatio; later(); } // 細かさのちがう画面へ、ウィンドウを移したとき
      last = now;
      const dt = Math.min(.04, passed / 1000);
      app.time += dt;
      frame(dt);
      if (idle || passed > 500 || app.age < 3 || settled) seconds = count = 0; else watch(passed / 1000);
    };
    // 描くのが追いつかなければ、細かさを下げる。2段下げても速くならないのは、端末が回数を決めているとき（省電力など）なので、元に戻す
    const watch = passed => {
      seconds += passed;
      if (++count < 50) return;
      const average = seconds / count;
      seconds = count = 0;
      if (average < .026) return;
      if (!detail) slowest = average;
      if (detail > 1 && average > slowest * .93) { detail = 0; settled = true; } else if (detail < DETAILS.length - 1) detail++; else { settled = true; return; }
      layout();
    };

    // 「視差効果を減らす」の人には、動かさずに見せる。押せば動く
    const calm = matchMedia('(prefers-reduced-motion: reduce)'), switcher = button('motion', '動かす');
    let asked = false;
    const sync = () => {
      motion.on = !calm.matches || asked;
      switcher.hidden = !calm.matches;
      switcher.textContent = motion.on ? '止める' : '動かす';
      cancelAnimationFrame(handle);
      last = performance.now();
      if (motion.on) handle = requestAnimationFrame(loop); else redraw();
    };
    switcher.addEventListener('click', () => { asked = !asked; sync(); });
    root.append(switcher);

    // ---- はじめる
    Object.assign(state, router.here());
    lights.mark();
    announce();
    const listening = [listen(app)];
    calm.addEventListener('change', sync);
    let timer = 0;
    const later = () => { clearTimeout(timer); timer = setTimeout(layout, 120); };
    const resized = new ResizeObserver(() => { if (root.clientWidth !== view.w || root.clientHeight !== view.h) later(); });
    resized.observe(root);

    // ほかのアプリを使っている間に、端末が 3D の中身を消すことがある。同じ場所のまま開き直す
    const lost = event => {
      event.preventDefault();
      cancelAnimationFrame(handle);
      const again = () => {
        const { lamp, day, color } = state;
        history.replaceState({ ...history.state, lost: (history.state && history.state.lost || 0) + 1, lights: { lamp, day, color } }, '');
        location.reload();
      };
      if (document.hidden) document.addEventListener('visibilitychange', again, { once: true }); else again();
    };
    canvas.addEventListener('webglcontextlost', lost);
    const steady = setTimeout(() => { if (history.state && history.state.lost) history.replaceState({ ...history.state, lost: 0 }, ''); }, 60000);
    stops.push(() => {
      for (const stop of listening) stop();
      calm.removeEventListener('change', sync); resized.disconnect(); canvas.removeEventListener('webglcontextlost', lost);
      clearTimeout(timer); clearTimeout(steady); cancelAnimationFrame(handle); cancelAnimationFrame(queued);
      motion.on = false;
    });

    await layout();
    frame(0); // 描けない端末なら、ここでエラーになって文字のページへ
    sync();
    if (new URLSearchParams(location.search).has('debug')) import('./debug.js').then(({ showNumbers }) => showNumbers(app));
    return { close };
  } catch (error) {
    close();
    throw error;
  }
};
