// 好きなもの。物につけた札を押すと、その物に寄る。スマホとパソコンは、寄ると1台ずつの名前が出る
import { Spring, clamp, mix, motion, toScreen } from '../math.js';
import { button, fade, make, move, show, write } from '../dom.js';

// 札の出し方。at=線の根もと（部屋の中の場所）  lean=札を出す向き（右が+、下が+）  side=根もとの右(1)・左(-1)に置くか、まっすぐ上下(0)か
const spot = (x, y, z, leanX, leanY, side = 0) => ({ at: [x, y, z], lean: [leanX, leanY], side });

// 並び順は、寄りの絵（views.js の dNear・mNear）と同じ
// tag=机を見わたすときの札  low=背の低い画面での札  near=寄ったときの札（どちらも、ちがうときだけ）  touch=物そのものを押せる範囲（中心と半径）
const THINGS = {
  characters: { tag: spot(-.525, 1.158, -1.780, -.35, -.95), touch: [-.525, 1.12, -1.795, .085] },
  parks: { tag: spot(.525, 1.238, -1.800, .35, -.95), near: { d: spot(.572, 1.150, -1.79, .8, -.25, 1) }, touch: [.525, 1.13, -1.80, .10] },
  languages: { tag: spot(-.186, .806, -1.660, .45, 0, 1), near: { m: spot(-.28, .846, -1.72, .2, -1) }, touch: [-.28, .79, -1.72, .065] },
  headphones: { tag: spot(.80, 1.010, -1.765, .9, -.9), near: { d: spot(.862, .940, -1.755, .8, -.25, 1) }, touch: [.80, .95, -1.765, .11] },
  phones: {
    tag: spot(.816, .850, -1.405, .5, .10, 1), touch: [.70, .83, -1.475, .13],
    models: {
      d: [spot(.534, .762, -1.271, -.5, .1, -1), spot(.816, .850, -1.405, .5, .10, 1), spot(.566, .872, -1.505, -.5, .1, -1)],
      m: [spot(.590, .762, -1.184, 0, 1), spot(.765, .912, -1.458, .2, -1), spot(.602, .912, -1.520, -.2, -1)]
    }
  },
  laptop: {
    tag: spot(-.780, 1.108, -1.672, -.2, -.95), low: spot(-.780, 1.108, -1.672, -1, -.95), touch: [-.73, .96, -1.62, .17],
    models: { d: [spot(-.889, 1.030, -1.606, -.5, -.1, -1)], m: [spot(-.752, 1.110, -1.684, 0, -1)], narrow: [spot(-.752, 1.110, -1.684, 0, -1)] } // narrow=正方形に近い画面
  }
};
export const THING_IDS = Object.keys(THINGS);
const LIST = Object.values(THINGS), IN_ROOM = [5, 0, 2, 1, 4, 3]; // IN_ROOM=部屋の左から右への順（横に払ったときに使う）
const PLAIN = [[-.33, .767, -1.60, .075], [-.05, .775, -1.335, .12]]; // ゲーム機とキーボード。押しても何も起きない
export const NOTHING = -1, PLAIN_THING = -2;
const LIKES = 1, HEIGHT = 32, MONITOR_TOP = [0, 1.525, -1.75];

export const createLikes = app => {
  const { view, state } = app, layer = make('<div class="tags"></div>'), tags = [];

  const addTag = (item, name, model = -1) => {
    const tag = { item, model, button: button('tag', name), thread: make('<i class="thread"></i>'), size: new Spring(), since: null, seen: false, close: false, width: 0 };
    tag.button.addEventListener('click', e => press(tag, e));
    tags.push(tag);
  };
  const known = app.content.likes.map(({ id, ...like }) => ({ item: THING_IDS.indexOf(id), ...like })).filter(like => like.item >= 0);
  for (const { item, name } of known) addTag(item, name);
  for (const { item, models } of known) if (LIST[item].models) models.slice(0, LIST[item].models.d.length).forEach((name, i) => addTag(item, name, i));
  layer.append(...tags.map(tag => tag.thread), ...tags.map(tag => tag.button));
  app.root.append(layer);
  const exists = item => tags.some(tag => tag.item === item);

  // 画面のその場所にある物。何もなければ NOTHING
  const under = (x, y) => {
    if (!app.eye || state.place !== LIKES || state.item >= 0) return NOTHING;
    let best = NOTHING, least = 1;
    [...LIST.map(thing => thing.touch), ...PLAIN].forEach(([px, py, pz, r], i) => {
      const [sx, sy, depth] = toScreen(app.eye, [px, py, pz], view.w, view.h);
      const d = Math.hypot(sx - x, sy - y) / Math.max(24, r / depth * view.h);
      if (depth > 0 && d < least) { least = d; best = i < LIST.length ? exists(i) ? i : NOTHING : PLAIN_THING; }
    });
    return best;
  };

  // 指で押すと、ブラウザが近くの札へ寄せて click を出すことがある。本当に触れた所が札の外なら、そこにある物を選ぶ
  const press = (tag, e) => {
    const { touched } = app;
    if (e.detail && touched && state.item < 0) {
      const r = tag.button.getBoundingClientRect(), { x, y } = touched, outside = Math.max(r.left - x, x - r.right, r.top - y, y - r.bottom);
      const thing = outside > 0 ? under(x, y) : NOTHING;
      if (thing === PLAIN_THING && outside > 8) return;
      if (thing >= 0) { app.pick(thing); return; }
    }
    app.pick(tag.item);
  };

  // キーで選んだときは、寄った先・戻った先の札へ焦点も移す
  const focusTarget = () => {
    if (state.item < 0) return tags.find(tag => tag.item === state.cameFrom && tag.model < 0);
    return tags.find(tag => tag.item === state.item && tag.model === 0) || tags.find(tag => tag.item === state.item);
  };

  return {
    under,
    holdsFocus: () => tags.some(tag => tag.button === document.activeElement),
    // 部屋の中で、となりにある物
    beside(item, step) { const order = IN_ROOM.filter(exists); return order[order.indexOf(item) + step] ?? NOTHING; },
    layout() { for (const tag of tags) tag.width = 0; },

    frame(dt, camera, night, panes) {
      const { time } = app, { place, item } = state, { zoomed } = camera, tall = view.kind === 'm', { safe } = view, floor = view.bar.y - view.bar.h / 2 - 24;
      const waiting = place === LIKES && item >= 0 && !zoomed; // 寄りの絵が届くのを待っている
      const open = place === LIKES && app.age > 2 && (waiting || (zoomed ? camera.arrived : camera.far < .45)), waited = time - state.pickedAt - .35;
      const pulse = waiting && motion.on && waited > 0 ? .6 + .4 * Math.cos(waited * 5.2) : 1;
      const narrow = view.w < view.h * 1.35, lean = tall ? 34 : 46, above = toScreen(app.eye, MONITOR_TOP, view.w, view.h)[1] - 24;

      for (const tag of tags) {
        const thing = LIST[tag.item], name = tag.model >= 0;
        const wanted = name ? zoomed && item === tag.item : item < 0 || item === tag.item && !(zoomed && thing.models);
        if (open && wanted) tag.close = zoomed; // 消えていく間は、前の置き方のまま
        const far = !tag.close && !name, way = name ? (narrow && thing.models.narrow || thing.models[view.kind])[tag.model] : far ? view.low && thing.low || thing.tag : thing.near && thing.near[view.kind] || thing.tag;
        const root = toScreen(app.eye, way.at, view.w, view.h);

        // 縦長の画面では、机のはしの物は画面の外にある。札は、その物がある側のはしに置く。モニターの両わきの物は、上にそろえる
        const pinned = far && (tall ? tag.item > 2 : root[0] < safe.left + 6 || root[0] > view.w - safe.right - 6), onTop = far && tall && tag.item < 2;
        const atLeft = tall ? tag.item === 5 : root[0] < view.w / 2;
        if (pinned) {
          root[0] = atLeft ? safe.left - 4 : view.w - safe.right + 4;
          const down = (view.w < 350 ? { 3: 94, 4: 74 } : { 3: 44, 4: 10 })[tag.item]; // 右はしのヘッドホンとスマホ。せまい画面では、まん中の札の下に並べる
          root[1] = Math.min(root[1] + (tall ? down ?? Math.max(view.h, view.w / .5625) * .083 : 0), floor);
        }
        const outside = !pinned && !onTop && (root[0] < 6 || root[0] > view.w - 6 || root[1] < 30 || root[1] > floor + 24);

        // 1つずつ順に出す。2回目からは早く
        tag.size.to(open && wanted && !outside ? 1 : 0, open ? 150 : 260, open ? 17 : 30, dt);
        if (!open) tag.since = null; else tag.since ??= time;
        const order = name ? tag.model : tag.item, delay = tag.seen ? .02 * order : .12 * order + (name ? .05 : .15);
        const early = open && motion.on && time - tag.since < delay;
        if (early) tag.size.set(0); else if (open && time - tag.since > 1) tag.seen = true;
        if (place !== LIKES) tag.seen = false;

        const size = clamp(tag.size.x, 0, 1.2), alpha = clamp(size * 1.4), visible = alpha > .02;
        show(tag.button, visible); show(tag.thread, visible);
        if (!visible) continue;
        if (state.moveFocus && open && !waiting && size > .5 && (item >= 0) === zoomed && tag === focusTarget()) {
          state.moveFocus = false;
          if (document.activeElement !== tag.button) tag.button.focus({ preventScroll: true });
        }

        const w = tag.width ||= tag.button.offsetWidth + 28, scale = mix(.7, 1, size);
        const y = onTop ? above : pinned ? root[1] : clamp(root[1] + way.lean[1] * lean, safe.top + 32, floor);
        const bulb = name && y < safe.top + 90 ? tall ? 74 : 86 : 8; // 右上の明かりのボタンをよける
        const x = clamp(root[0] + way.lean[0] * lean + way.side * w / 2, safe.left + w / 2 + 8, view.w - safe.right - w / 2 - bulb);
        write(tag.button, 'width', w + 'px');
        move(tag.button, x - w / 2, y - 22, scale);
        fade(tag.button, alpha * pulse);

        // 物から札への細い線
        const toX = pinned ? atLeft ? x - w / 2 + 1 : x + w / 2 - 1 : onTop ? clamp(root[0], x - w / 2 + 16, x + w / 2 - 16) : x - way.side * (w / 2 - 1);
        const toY = way.side || pinned ? y : y - Math.sign(way.lean[1]) * 15, dx = toX - root[0], dy = toY - root[1], length = Math.hypot(dx, dy);
        write(tag.thread, 'transform', `translate(${root[0].toFixed(1)}px,${root[1].toFixed(1)}px) rotate(${Math.atan2(dy, dx).toFixed(4)}rad) scale(${(length * size).toFixed(1)},1)`);
        fade(tag.thread, alpha * .8 * clamp(length / 6 - 1));
        panes.push({ x, y, w: w * scale, h: HEIGHT * scale, r: 16, thick: 9, frost: .75, alpha, tint: [.04, .03, .03, .36 + .22 * night], rim: .95, spread: 16, shade: .3 });
      }
    }
  };
};
