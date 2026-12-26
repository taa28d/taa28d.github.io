// カメラ。場所ごとの構図と、そこへ移る動き
import { Spring, add, cameraMatrix, clamp, distance, dot, mix, motion, sub, toScreen } from './math.js';
import { VIEWS } from './views.js';

const HALF = Math.PI / 360, UP = [0, 1, 0]; // HALF=画角（度）を、半分の角度（ラジアン）に
const ROOM = 0, LIKES = 1, GITHUB = 4;
const SWAY = [.09, .06, 0, 0, 0]; // 場所ごとの、ゆれの大きさ（m）
const numbers = shot => [...shot.at, ...shot.to, ...shot.up, shot.fov];
const between = (a, b, t) => a.map((v, i) => mix(v, b[i], t));

export const createCamera = app => {
  const { state, view, room } = app, { live } = room;
  const shots = [], first = numbers({ at: UP, to: UP, up: UP, fov: 0 }).map(() => new Spring()), second = first.map(() => new Spring());
  const mouseX = new Spring(), mouseY = new Spring(), sway = new Spring(), swayNear = new Spring(), blur = new Spring();
  let placed = false, phoneDistance = 1, focusAt = null, focusLength = 1, framed = {};

  // 絵より横長の画面では、絵の外が見えないように画角をせまくする。least=せまくする限度
  const cover = (fov, least = 0) => {
    const own = view.kind === 'm' ? .5625 : 1.6, aspect = view.w / view.h, t = Math.tan(fov * HALF);
    return Math.atan(aspect > own ? t * Math.max(own / aspect, least) : t) / HALF;
  };

  // 物に寄る構図。スマホとパソコンは、物の角が全部入るように、入らないときだけ向きと画角を直す
  const closeUp = item => {
    const tall = view.kind === 'm', { at, to, fov } = VIEWS[view.kind + 'Near'][item];
    const shot = { at, to, up: UP, fov: cover(fov - 3, tall ? 0 : .88) }, corners = live.box[item];
    if (!corners) return shot;
    const key = [view.kind, item, view.w, view.h, view.bar.y].join();
    if (framed.key === key) return framed.shot;
    const side = tall ? 12 : 24, left = view.safe.left + side, right = view.w - view.safe.right - side;
    const top = view.safe.top + (tall || view.w < view.h * 1.35 && item === 5 ? 62 : 16), bottom = view.bar.y - view.bar.h / 2 - (tall && item === 4 ? 54 : 16);
    for (let n = 0; n < 5; n++) {
      const eye = cameraMatrix(shot, view.w / view.h), points = corners.map(p => toScreen(eye, p, view.w, view.h));
      const xs = points.map(p => p[0]), ys = points.map(p => p[1]);
      let x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
      const over = Math.max(1, (x1 - x0) / (right - left), (y1 - y0) / (bottom - top)), shrink = (v, center) => center + (v - center) / over;
      x0 = shrink(x0, view.w / 2); x1 = shrink(x1, view.w / 2); y0 = shrink(y0, view.h / 2); y1 = shrink(y1, view.h / 2);
      const dx = x0 < left ? left - x0 : x1 > right ? right - x1 : 0, dy = y0 < top ? top - y0 : y1 > bottom ? bottom - y1 : 0;
      if (over < 1.002 && Math.abs(dx) < .5 && Math.abs(dy) < .5) break;
      const t = Math.tan(shot.fov * HALF) * over, metres = distance(shot.to, shot.at) * t / (view.h / 2);
      shot.fov = Math.atan(t) / HALF;
      shot.to = add(add(shot.to, eye.right, -dx * metres), eye.up, dy * metres);
    }
    framed = { key, shot };
    return shot;
  };

  const layout = () => {
    const tall = view.kind === 'm', { screen, phone } = live, { safe, bar } = view;
    const top = safe.top + (tall ? 16 : 20), height = bar.y - bar.h / 2 - (tall ? 14 : 16) - top, shift = top + height / 2 - view.h / 2;
    // 上のはしと下のバーの間に、物がちょうど入る距離
    const fit = (w, h, fov, overflow) => {
      const scale = overflow ? height / h : Math.min((view.w - safe.left - safe.right - (tall ? 28 : 48)) / w, height / h);
      return { scale, away: view.h / (2 * Math.tan(fov * HALF) * scale), down: shift / scale };
    };
    const screenFov = tall ? 44 : 40, a = fit(screen.w, screen.h, screenFov, tall), b = fit(phone.W, phone.H, 38);
    view.area = { top, height };
    view.monitor = { w: Math.round(screen.w * a.scale), h: Math.round(screen.h * a.scale) }; // モニターの中の、画面の上での大きさ
    view.phoneScale = b.scale * phone.w / 390;                                                  // iPhone の中の 1px が、画面で何 px か

    shots[ROOM] = { ...VIEWS[view.kind][0], up: UP, fov: cover(tall ? 50 : 43) };
    if (tall) {
      const fov = cover(57);
      shots[LIKES] = { at: [0, 1.98, .45], to: [0, 1.015 + 2.11 * Math.max(0, .413 - .86 * Math.tan(fov * HALF)), -1.66], up: UP, fov };
    } else shots[LIKES] = { at: [.05, 1.42, .20], to: [.02, 1.135, -1.75], up: UP, fov: cover(49, .92) };
    const [sx, sy, sz] = screen.c, [px, py, pz] = phone.c, up = [Math.sin(-phone.r), 0, -Math.cos(phone.r)], center = [px + up[0] * b.down, py, pz + up[2] * b.down];
    shots[2] = shots[3] = { at: [sx, sy + a.down, sz + a.away], to: [sx, sy + a.down, sz], up: UP, fov: screenFov };
    shots[GITHUB] = { at: [center[0], py + b.away, center[2]], to: center, up, fov: 38 };
    phoneDistance = b.away;
  };

  // 毎コマ：行き先を決めて近づける
  // far=いまの場所の構図までの距離  zoomed=寄りの絵を使っている  arrived=寄り終わった  toMonitor=モニターを見る構図までの距離
  const frame = dt => {
    const { place, item } = state, { time, drag } = app;
    let goal = shots[place], zoomed = false;
    if (place === LIKES && item >= 0) {
      const near = closeUp(item);
      if (room.hasCloseUp(item)) {
        const { at, to } = VIEWS[view.kind + 'Near'][item];
        goal = near; zoomed = true; focusLength = distance(at, to); focusAt = to;
      } else if (motion.on && time - state.pickedAt > .1) { // 絵を待つ間は、少しだけ近づいておく
        goal = { at: between(goal.at, near.at, .2), to: between(goal.to, near.to, .2), up: UP, fov: mix(goal.fov, near.fov, .2) };
      }
    }
    if (place === GITHUB) { focusLength = phoneDistance; focusAt = goal.to; }
    const sharp = place === GITHUB || zoomed;
    blur.ease(sharp ? 1 : 0, sharp ? 3.5 : 9, dt);

    // 指で引っぱっている間は、次の場所へ少しついていく
    let aim = numbers(goal);
    if (drag && drag.axis === 'y') {
      const pull = clamp((drag.startY - drag.y) / view.h * 1.1, -.42, .42), next = clamp(place + Math.sign(pull), 0, shots.length - 1);
      if (next !== place) aim = between(aim, numbers(shots[next]), Math.abs(pull));
    }
    if (!placed) { placed = true; aim.forEach((v, i) => { first[i].set(v); second[i].set(v); }); }
    const now = aim.map((v, i) => second[i].ease(first[i].ease(v, 5.2, dt), 7.5, dt));
    const shot = { at: now.slice(0, 3), to: now.slice(3, 6), up: now.slice(6, 9), fov: now[9] };
    const far = distance(shot.at, shots[place].at), arrived = zoomed && distance(shot.at, goal.at) < .35;

    // マウスの向きと、息をするようなゆれ
    mouseX.ease(app.pointer.x, 4, dt); mouseY.ease(app.pointer.y, 4, dt);
    const amount = item >= 0 ? 0 : SWAY[place];
    sway.ease(amount, amount ? 2.5 : 4.5, dt); swayNear.ease(zoomed ? 1 : 0, 3, dt);
    if (motion.on) {
      const breathX = Math.sin(time * .33), breathY = Math.sin(time * .27 + 1);
      shot.at[0] += (mouseX.x + breathX * .22) * sway.x;
      shot.at[1] += (-mouseY.x * .55 + breathY * .14) * sway.x;
      if (swayNear.x > .01) {
        shot.to[0] += (mouseX.x + breathX * .35) * swayNear.x * .0045;
        shot.to[1] += (-mouseY.x + breathY * .35) * swayNear.x * .003;
      }
    }

    const ahead = sub(shot.to, shot.at), length = Math.hypot(...ahead) || 1;
    const depth = Math.max(.04, dot(ahead, sub(focusAt || shot.to, shot.at)) / length), wide = clamp(depth / focusLength, 1, 8);
    const [keep, fall] = place === GITHUB ? [.03, .8] : [.05, .42];
    return { shot, far, zoomed, arrived, toMonitor: distance(shot.at, shots[2].at), blurred: blur.x > .01, focus: [depth, blur.x, keep * wide, fall * wide * wide] };
  };

  return { layout, frame };
};
