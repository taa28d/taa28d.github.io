// 部屋。光を計算して描いておいた絵を、同じ形の立体に貼って見せる
// 絵は1枚に3つの明かり（窓・照明・LED）が縦に積んであり、足し合わせる量で昼・夜・色が変わる
import { buildModel } from './model.js';
import { VIEWS } from './views.js';
import { NEAR, FAR, cameraMatrix, clamp, distance, motion } from './math.js';

// 絵の大きさ。big=ふだん止まって見る場所  small=その間  near=物に寄った絵  depth=見え隠れを調べる奥行き
const SIZES = {
  d: { big: [1920, 1200], small: [1152, 720], near: [1408, 880], depth: [1152, 720], aspect: 1.6 },
  m: { big: [1008, 1792], small: [612, 1088], near: [720, 1280], depth: [612, 1088], aspect: .5625 }
};
const BLEND = 3, FILL = 4; // 近い3枚を混ぜ、そこに写っていない所だけ、ほかの4枚から借りる

const ROOM_VERTEX = `layout(location = 0) in vec3 aPoint;
out vec3 P;
uniform mat4 uCamera;
void main() { P = aPoint; gl_Position = uCamera * vec4(aPoint, 1.); }`;

const ROOM = `in vec3 P; out vec4 o;
uniform sampler2DArray uBig, uSmall, uNear, uDepth;
uniform mat4 uView[${BLEND + FILL}];                  // 絵を撮ったカメラ
uniform vec4 uPicture[${BLEND + FILL}];               // 絵の入っている段、置き場（0 small・1 big・2 near）、奥行きの段、重み
uniform vec3 uWide, uFloor, uSearch;                  // はしまで写っている絵か、隠れた所に残す重み、物のふちを探す広さ
uniform vec3 uWindow, uLamp, uLed;                    // 3つの明かりの強さ
uniform vec2 uTexel;
uniform vec3 uEye, uForward;
uniform vec4 uFocus;                                  // ピントの距離、ぼけの強さ、ぼけない幅、ぼけきる幅

vec3 decode(vec3 y) { vec3 q = pow(min(y, vec3(.9925)), vec3(2.2)); return q / (1. - q); }
float metres(float d) { return ${(NEAR * FAR).toFixed(4)} / (${FAR.toFixed(3)} - d * ${(FAR - NEAR).toFixed(4)}); }
float depthAt(vec2 u, float layer) { return metres(textureLod(uDepth, vec3(u, layer), 0.).r); }

void main() {
  vec3 sum = vec3(0.);
  float total = 0., rest = 0., best = 0.;
  for (int i = 0; i < ${BLEND + FILL}; i++) {
    if (i >= ${BLEND} && best > .6) break;
    if (uPicture[i].w <= 0.) continue;
    int j = min(i, ${BLEND - 1});
    bool main = i < ${BLEND};
    float weight = main ? uPicture[i].w + rest : .05 * (1. - best / .6);
    if (main) rest = weight;
    vec4 c = uView[i] * vec4(P, 1.);
    if (c.w <= 0.) continue;

    // 絵のはしに近いほど薄くして、つなぎ目を消す
    vec2 u = c.xy / c.w * .5 + .5, side = min(u, 1. - u);
    float inside = smoothstep(.0, .055, min(side.x, side.y));
    if (main && uWide[j] > .5) { inside = max(inside, .004); u = clamp(u, .003, .997); }
    if (inside <= 0.) continue;
    if (main) rest = weight * (1. - inside);

    // この点が、その絵から見えていたか。まわりの奥行きも見て、物のふちの色が壁にうつらないようにする
    float layer = uPicture[i].z, z0 = depthAt(u, layer), z = z0;
    vec4 around = vec4(depthAt(u + vec2(uTexel.x, 0.), layer), depthAt(u - vec2(uTexel.x, 0.), layer), depthAt(u + vec2(0., uTexel.y), layer), depthAt(u - vec2(0., uTexel.y), layer));
    vec2 d0 = around.xz - z0, d1 = around.yw - z0, slope = step(d0 * d1, vec2(0.)) * min(abs(d0), abs(d1));
    float slack = min((slope.x + slope.y) / c.w * 1.6, .06);
    vec4 other = 1. - step(.010 + slack, abs(around - c.w) / c.w);
    z = min(z, min(min(around.x, around.y), min(around.z, around.w)));
    float seen = 1. - smoothstep(.006 + slack, .016 + slack, (c.w - z) / c.w);
    if (main && uSearch[j] > .5) {
      vec2 h = uTexel * uSearch[j], g = h * .7;
      float front = min(
        min(min(depthAt(u + vec2(h.x, 0.), layer), depthAt(u - vec2(h.x, 0.), layer)), min(depthAt(u + vec2(0., h.y), layer), depthAt(u - vec2(0., h.y), layer))),
        min(min(depthAt(u + g, layer), depthAt(u - g, layer)), min(depthAt(u + vec2(g.x, -g.y), layer), depthAt(u + vec2(-g.x, g.y), layer))));
      float loose = slack * uSearch[j] + .02;
      seen *= 1. - smoothstep(loose, loose + .02, (c.w - front) / c.w);
    }
    float k = weight * inside * (main ? mix(uFloor[j], 1., seen) : seen);
    best = max(best, seen * inside);
    if (k <= 0.) continue;

    u += vec2(other.x - other.y, other.z - other.w) * uTexel * 1.1;
    vec3 at = vec3(u.x, 1. - u.y, uPicture[i].x), next = vec3(0., 0., 1.), a, b, g;
    if (uPicture[i].y > 1.5) { a = textureLod(uNear, at, 0.).rgb; b = textureLod(uNear, at + next, 0.).rgb; g = textureLod(uNear, at + next * 2., 0.).rgb; }
    else if (uPicture[i].y > .5) { a = textureLod(uBig, at, 0.).rgb; b = textureLod(uBig, at + next, 0.).rgb; g = textureLod(uBig, at + next * 2., 0.).rgb; }
    else { a = textureLod(uSmall, at, 0.).rgb; b = textureLod(uSmall, at + next, 0.).rgb; g = textureLod(uSmall, at + next * 2., 0.).rgb; }
    sum += k * (decode(a) * uWindow + decode(b) * uLamp + decode(g) * uLed);
    total += k;
  }
  o = vec4(sum / max(total, 1e-9), -uFocus.y * clamp((abs(dot(P - uEye, uForward) - uFocus.x) - uFocus.z) / uFocus.w, 0., 1.));
}`;

const DEPTH_VERTEX = `layout(location = 0) in vec3 aPoint;
uniform mat4 uCamera;
void main() { gl_Position = uCamera * vec4(aPoint, 1.); }`;

// 動く画面（モニター・スマホ・時計・ネオン）と、窓の外の空。uKind: 0 画面  1 空  2 ネオン
const LIVE_VERTEX = `layout(location = 0) in vec3 aPoint;
layout(location = 1) in vec2 aAt;
out vec2 u; out vec3 P;
uniform mat4 uCamera; uniform vec3 uEye; uniform float uForwardBy;
void main() {
  u = aAt; P = aPoint;
  gl_Position = uCamera * vec4(aPoint, 1.);
  if (uForwardBy > 0.) { vec4 c = uCamera * vec4(aPoint + normalize(uEye - aPoint) * uForwardBy, 1.); gl_Position.z = c.z / c.w * gl_Position.w; }
  gl_Position.z -= .00006 * gl_Position.w;
}`;
const LIVE = `in vec2 u; in vec3 P; out vec4 o;
uniform sampler2D uImage, uImage2;
uniform int uKind;
uniform float uPower, uPower2, uRound, uSolid, uCut, uFlip;
uniform vec2 uSize; uniform vec3 uEye, uForward, uTint; uniform vec4 uFocus;
vec3 linear(vec3 c) { return pow(c, vec3(2.2)); }
float blurred() { return clamp((abs(dot(P - uEye, uForward) - uFocus.x) - uFocus.z) / uFocus.w, 0., 1.); }
void main() {
  if (uKind == 2) {
    vec3 m = linear(texture(uImage, u).rgb);
    o = vec4(uTint * (m.r * uPower + m.g * uPower2), -blurred() * uFocus.y);
    return;
  }
  if (uKind == 1) {
    vec3 d = normalize(P - uEye);
    float across = atan(d.z, -d.x), height = atan(d.y, length(d.xz));
    vec2 t = vec2(.5 - across * .38, .62 - height * .62);
    o = vec4(mix(linear(texture(uImage, t).rgb) * 1.6, linear(texture(uImage2, t).rgb) * 5.5, uPower2) * uPower, 0.);
    return;
  }
  vec2 q = abs((u - .5) * uSize) - (uSize * .5 - uRound);
  float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - uRound, a = smoothstep(.5, -.5, d / max(fwidth(d), 1e-6));
  vec3 c = linear(texture(uImage, vec2(u.x, uFlip > .5 ? 1. - u.y : u.y)).rgb);
  o = uCut > 0. ? vec4(0., 0., 0., a * uCut) : vec4(c * uPower * a, mix(a * uSolid, -blurred(), uFocus.y));
}`;

// 動く画面の四隅（左上・右上・右下・左下）を、部屋の形から取り出す
const findScreens = live => {
  const place = (m, x, y, z = 0) => [0, 1, 2].map(i => m[i * 4] * x + m[i * 4 + 1] * y + m[i * 4 + 2] * z + m[i * 4 + 3]);
  const flat = (m, w, h) => [place(m, -w / 2, h / 2), place(m, w / 2, h / 2), place(m, w / 2, -h / 2), place(m, -w / 2, -h / 2)];
  const screens = {}, put = (name, m, { w, h }, round) => { screens[name] = { corners: flat(m, w, h), w, h, round }; };
  const { screen, phone, laptop, game, fold, watch, neon, sky } = live;
  screens.screen = { corners: [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([x, y]) => [screen.c[0] + x * screen.w / 2, screen.c[1] + y * screen.h / 2, screen.c[2]]), w: screen.w, h: screen.h, round: .004 };
  const c = Math.cos(phone.r), s = Math.sin(phone.r);
  put('phone', [c, -s, 0, phone.c[0], 0, 0, 1, phone.c[1], -s, -c, 0, phone.c[2]], phone, phone.R);
  put('laptop', laptop.m, laptop, .004);
  put('game', game.m, game, .001);
  fold.forEach((half, i) => put('fold' + i, half.m, half, .0013));
  screens.watch = { corners: [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, z]) => place(watch.m, x * watch.w / 2, watch.y + .0006, z * watch.h / 2)), w: watch.w, h: watch.h, round: watch.R };
  const x = neon.w / 2 + neon.m, low = neon.y0 - neon.m, high = neon.y0 + neon.h + neon.m;
  screens.neon = { corners: [[-x, high, neon.z], [x, high, neon.z], [x, low, neon.z], [-x, low, neon.z]], w: 2 * x, h: high - low, round: 0 };
  screens.sky = { corners: [sky[3], sky[2], sky[1], sky[0]], w: 1, h: 1, round: 0 };
  return screens;
};

// 向き（d か m）ひとつ分の絵。18段の細かい絵などを置くので、向きが変わったら前の分は捨てる
class Pictures {
  constructor(room, kind) {
    const { gl } = room.G, size = SIZES[kind];
    this.room = room; this.kind = kind; this.size = size; this.alive = true;
    this.views = VIEWS[kind].map((view, i) => ({ ...view, kind: view.big ? 1 : 0, depth: i, matrix: cameraMatrix(view, size.aspect).m, shown: 0 }));
    let big = 0, small = 0;
    for (const view of this.views) view.layer = (view.big ? big++ : small++) * 3;
    this.nears = VIEWS[kind + 'Near'];
    // 寄りの絵の置き場は2つ。いま見ている物と、ひとつ前の物
    this.slots = [0, 1].map(k => ({ item: -1, used: 0, shown: 0, kind: 2, layer: k * 3, depth: this.views.length + k }));
    this.turn = 0; this.waiting = [];
    this.big = this.array(gl.RGBA8, size.big, big * 3, 'linear');
    this.small = this.array(gl.RGBA8, size.small, small * 3, 'linear');
    this.near = this.array(gl.RGBA8, size.near, 6, 'linear');
    this.depth = this.array(gl.DEPTH_COMPONENT24, size.depth, this.views.length + 2, 'near');
    this.measure(this.views);
  }

  array(format, [w, h], count, filter) {
    const { gl } = this.room.G, layers = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, layers);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, format, w, h, count);
    this.room.G.filter(gl.TEXTURE_2D_ARRAY, filter);
    return { layers };
  }

  // 絵を撮ったカメラから見た奥行きを描いておく
  measure(views) {
    const { room } = this, { gl } = room.G, framebuffer = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.viewport(0, 0, ...this.size.depth);
    room.G.use(room.depthProgram);
    gl.bindVertexArray(room.mesh);
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LESS); gl.disable(gl.BLEND);
    gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
    for (const view of views) {
      gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, this.depth.layers, 0, view.depth);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      room.G.set({ uCamera: { matrix: view.matrix } });
      gl.drawElements(gl.TRIANGLES, room.count, gl.UNSIGNED_INT, 0);
    }
    gl.deleteFramebuffer(framebuffer);
    gl.bindVertexArray(null);
  }

  async fetch(name, tries = 3) {
    for (let n = 1; ; n++) {
      try {
        const answer = await fetch(`img/room/${name}.webp`);
        if (!answer.ok) throw new Error(`${name} が読めない（${answer.status}）`);
        return await answer.blob();
      } catch (error) {
        if (n >= tries || !this.alive) throw error;
        await new Promise(done => setTimeout(done, 500 * n));
      }
    }
  }

  // 縦に積んだ3つの明かりを切り分けて、1段ずつ入れる（1コマで全部入れると動きが引っかかるので、分ける）
  async put(array, layer, blob, [w, h], from = [w, h]) {
    const { gl } = this.room.G, options = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' };
    if (from[0] !== w) Object.assign(options, { resizeWidth: w, resizeHeight: h, resizeQuality: 'medium' });
    const lights = await Promise.all([0, 1, 2].map(k => createImageBitmap(blob, 0, from[1] * k, from[0], from[1], options)));
    for (let k = 0; k < 3; k++) {
      if (k) await this.room.rest();
      if (this.alive) {
        gl.bindTexture(gl.TEXTURE_2D_ARRAY, array.layers);
        gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, layer + k, w, h, 1, gl.RGBA, gl.UNSIGNED_BYTE, lights[k]);
      }
      lights[k].close();
    }
  }

  async load(i, before) {
    const view = this.views[i], blob = await this.fetch(this.kind + i);
    view.here = true;
    if (before) await before();
    await this.put(view.big ? this.big : this.small, view.layer, blob, view.big ? this.size.big : this.size.small);
    if (!this.alive) return;
    if (!view.shown) view.shown = 1e-6; // ここから、すっと濃くしていく
    this.room.onPicture();
  }

  // はじめに要る絵。quick なら、小さい絵ですぐ見せておいて、細かい絵が届いたら入れかえる
  async first(i, quick) {
    const view = this.views[i];
    if (!quick) { await this.load(i); view.shown = 1; return; }
    let putting = null;
    const sharp = this.load(i, () => putting), small = this.fetch(this.kind + i + 's', 1).then(blob => {
      if (view.here) return sharp; // 細かい絵のほうが先に届いた
      return putting = this.put(this.big, view.layer, blob, this.size.big, this.size.big.map(v => v / 4));
    });
    sharp.catch(() => {});
    await Promise.any([sharp, small]);
    view.shown = 1;
  }

  // 残りの絵を、よく止まる場所から順に2枚ずつ。1枚読めなくても、ほかの絵で動きつづける
  async others() {
    const order = this.views.map((_, i) => i).filter(i => !this.views[i].shown).sort((a, b) => (this.views[b].big ? 1 : 0) - (this.views[a].big ? 1 : 0));
    for (let i = 0; i < order.length && this.alive; i += 2) await Promise.all(order.slice(i, i + 2).map(k => this.load(k).catch(() => {})));
  }

  keep(item) { return this.waiting[item] ||= this.fetch(this.kind + 'c' + item).catch(() => { this.waiting[item] = null; return null; }); }

  // 物に寄った絵を用意する。読めなかったら false
  async closeUp(item) {
    const here = this.slots.find(s => s.item === item);
    if (here) { here.used = ++this.turn; return true; }
    const slot = this.slots[0].used <= this.slots[1].used ? this.slots[0] : this.slots[1];
    slot.used = ++this.turn; slot.item = item; slot.shown = 0;
    const blob = await this.keep(item);
    if (!this.alive || slot.item !== item) return true;
    if (!blob) { slot.item = -1; slot.used = 0; return false; }
    const view = this.nears[item];
    slot.at = view.at; slot.near = true; slot.first = item === 0; slot.matrix = cameraMatrix(view, this.size.aspect).m;
    this.measure([slot]);
    await this.put(this.near, slot.layer, blob, this.size.near);
    if (!this.alive || slot.item !== item) return true;
    slot.shown = 1e-6;
    this.room.onPicture();
    return true;
  }

  dispose() {
    const { gl } = this.room.G;
    this.alive = false;
    for (const array of [this.big, this.small, this.near, this.depth]) gl.deleteTexture(array.layers);
  }
}

export class Room {
  // onPicture=絵が1枚届いた  rest=次のコマまで休む
  constructor(G, { onPicture, rest }) {
    const { gl } = G, { points, faces, live } = buildModel();
    Object.assign(this, { G, live, onPicture, rest, count: faces.length, pictures: null, coming: null });
    this.program = G.program(ROOM, ROOM_VERTEX);
    this.depthProgram = G.program('void main() {}', DEPTH_VERTEX);
    this.liveProgram = G.program(LIVE, LIVE_VERTEX);
    const buffer = (type, data) => { gl.bindBuffer(type, gl.createBuffer()); gl.bufferData(type, data, gl.STATIC_DRAW); };
    this.mesh = gl.createVertexArray();
    gl.bindVertexArray(this.mesh);
    buffer(gl.ARRAY_BUFFER, points);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    buffer(gl.ELEMENT_ARRAY_BUFFER, faces);
    this.screens = findScreens(live);
    for (const screen of Object.values(this.screens)) {
      const [a, b, c, d] = screen.corners;
      screen.mesh = gl.createVertexArray();
      gl.bindVertexArray(screen.mesh);
      buffer(gl.ARRAY_BUFFER, new Float32Array([...a, 0, 0, ...b, 1, 0, ...d, 0, 1, ...c, 1, 1]));
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 20, 0);
      gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 20, 12);
    }
    gl.bindVertexArray(null);
  }

  get ready() { return !!this.pictures; }

  // 向きに合う絵にする。新しい絵が届くまでは、前の絵で描きつづける。はじめに要る分がそろったら終わり（残りは後ろで読む）
  // place=いま見ている絵の名前、item=寄っている物（なければ -1）
  async show(kind, place = 'room', item = -1) {
    if (this.coming) { this.coming.dispose(); this.coming = null; }
    if (this.pictures && this.pictures.kind === kind) return;
    const next = this.coming = new Pictures(this, kind), start = !this.pictures;
    const here = next.views.findIndex(view => view.name === place);
    try {
      // 部屋の絵だけは必ず要る。いまいる場所と物の絵は、読めなくても部屋の絵で見せられる
      await Promise.all([next.first(0, start), here > 0 && next.first(here).catch(() => {}), item >= 0 && next.closeUp(item)]);
    } catch (error) {
      if (next.alive) { next.dispose(); if (this.coming === next) this.coming = null; if (start) throw error; }
      return;
    }
    if (!next.alive) return;
    if (this.pictures) this.pictures.dispose();
    this.pictures = next; this.coming = null;
    this.onPicture();
    next.others();
  }

  closeUp(item) { return this.pictures ? this.pictures.closeUp(item) : Promise.resolve(true); }
  hasCloseUp(item) { return !!this.pictures && this.pictures.slots.some(s => s.item === item && s.shown > 0); }
  async prepareCloseUps() { const { pictures } = this; for (let i = 0; pictures && pictures.alive && i < pictures.nears.length; i++) await pictures.keep(i); }

  // camera から見た部屋を dst に描く。lights=[窓, 照明, LED] の強さ  images=動く画面の絵
  draw(dst, camera, aspect, lights, images, dt, focus) {
    const { G, pictures } = this, { gl } = G, eye = cameraMatrix(camera, aspect), { size } = pictures;
    const all = [...pictures.views, ...pictures.slots];
    for (const p of all) if (p.shown > 0 && p.shown < 1) p.shown = motion.on ? Math.min(1, p.shown + dt * 2.5) : 1;

    // 近い順にならべ、上の3枚を混ぜる。はしまで写っている絵は必ず3枚に入れる
    const near = all.filter(p => p.shown > 0).map(p => ({ p, d: distance(p.at, camera.at) })).sort((a, b) => a.d - b.d);
    const reach = (near[BLEND] ? near[BLEND].d : near[near.length - 1].d + .5) + 1e-4;
    const wide = near.findIndex(({ p }) => p.wide);
    if (wide >= BLEND) near.splice(BLEND - 1, 0, ...near.splice(wide, 1));
    let sum = 0;
    const main = near.slice(0, BLEND).map(({ p, d }) => {
      const q = Math.max(0, 1 - d / reach), weight = Math.max(q * q, p.wide ? .02 : 0) / (d * d + 2e-5) * p.shown;
      sum += weight;
      return { p, d, weight };
    });
    const others = near.slice(BLEND).map(({ p }) => p), close = others.filter(p => !p.wide).slice(0, 2);
    const fill = [...close, ...others.filter(p => !close.includes(p)).sort((a, b) => (b.wide ? 1 : 0) - (a.wide ? 1 : 0))].slice(0, FILL);
    const matrices = new Float32Array(16 * (BLEND + FILL)), info = new Float32Array(4 * (BLEND + FILL));
    main.forEach(({ p, weight }, i) => { matrices.set(p.matrix, i * 16); info.set([p.layer, p.kind, p.depth, weight / sum], i * 4); });
    fill.forEach((p, i) => { matrices.set(p.matrix, (BLEND + i) * 16); info.set([p.layer, p.kind, p.depth, p.shown], (BLEND + i) * 4); });
    const each = fn => [0, 1, 2].map(i => main[i] ? fn(main[i]) : 0);

    gl.bindFramebuffer(gl.FRAMEBUFFER, dst.smooth ? dst.smooth.framebuffer : dst.framebuffer);
    gl.viewport(0, 0, dst.w, dst.h);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.disable(gl.BLEND);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    G.use(this.program);
    G.bind({ uBig: pictures.big, uSmall: pictures.small, uNear: pictures.near, uDepth: pictures.depth });
    G.set({
      uCamera: { matrix: eye.m }, uEye: camera.at, uForward: eye.forward, uFocus: focus,
      uView: { matrix: matrices }, uPicture: { list4: info },
      uWindow: lights[0], uLamp: lights[1], uLed: lights[2],
      uTexel: [1 / size.depth[0], 1 / size.depth[1]],
      uWide: each(({ p }) => p.wide ? 1 : 0),
      uFloor: [0, 1, 2].map(i => .0015 * Math.pow(.004, clamp(((main[i] ? main[i].d : 1) - .02) / .16))),
      uSearch: each(({ p, d }) => p.first ? 14 * clamp((d - .07) / .1) : 0) // 毛のあるぬいぐるみだけ、ふちを広めに見る
    });
    gl.bindVertexArray(this.mesh);
    gl.drawElements(gl.TRIANGLES, this.count, gl.UNSIGNED_INT, 0);

    // 光る画面を、上から足す
    gl.enable(gl.BLEND); gl.depthMask(false);
    const glow = () => gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ONE, gl.ZERO);
    glow();
    G.use(this.liveProgram);
    for (const name in images) {
      const screen = this.screens[name], image = images[name];
      if (!(image.power > 0)) continue;
      G.bind({ uImage: image.source, uImage2: image.second || image.source });
      G.set({
        uCamera: { matrix: eye.m }, uEye: camera.at, uForward: eye.forward, uFocus: focus,
        uKind: { int: name === 'sky' ? 1 : name === 'neon' ? 2 : 0 }, uSize: [screen.w, screen.h], uRound: screen.round,
        uPower: image.power, uPower2: image.power2 || 0, uTint: image.tint || [1, 1, 1], uForwardBy: image.forward || 0,
        uFlip: image.flip ? 1 : 0, uSolid: image.solid ?? 1, uCut: image.cut || 0
      });
      gl.bindVertexArray(screen.mesh);
      if (image.cut > 0) { // うしろの絵を先に暗くしてから、画面を重ねる
        gl.blendFuncSeparate(gl.ZERO, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        glow();
        G.set({ uCut: 0 });
      }
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    gl.depthMask(true);
    gl.bindVertexArray(null);
    if (dst.smooth) {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, dst.smooth.framebuffer);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, dst.framebuffer);
      gl.blitFramebuffer(0, 0, dst.w, dst.h, 0, 0, dst.w, dst.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    }
    return eye;
  }
}
