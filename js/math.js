// 小さな計算の道具：ばね、ベクトル、カメラ

export const clamp = (v, low = 0, high = 1) => Math.min(high, Math.max(low, v));
export const mix = (a, b, t) => a + (b - a) * t;
export const smooth = (from, to, v) => { const t = clamp((v - from) / (to - from)); return t * t * (3 - 2 * t); };

// 「視差効果を減らす」の人には on=false。ばねを使わず、行き先へ直接うつす
export const motion = { on: true };

export class Spring {
  constructor(x = 0) { this.x = x; this.v = 0; }
  set(x) { this.x = x; this.v = 0; }

  // stiffness=引く強さ  damping=ブレーキ。細かく刻んで進めるので、コマが落ちてもはじけない
  to(target, stiffness, damping, dt) {
    if (!motion.on) { this.set(target); return target; }
    const steps = Math.max(1, Math.ceil(dt / .006)), h = dt / steps;
    for (let i = 0; i < steps; i++) {
      this.v += (stiffness * (target - this.x) - damping * this.v) * h;
      this.x += this.v * h;
    }
    return this.x;
  }

  // 行き過ぎずに止まるばね。speed が大きいほど速い
  ease(target, speed, dt) { return this.to(target, speed * speed, 2 * speed, dt); }
}

export const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const unit = a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

export const NEAR = .04, FAR = 9; // これより手前と奥は描かない（m）

const multiply = (a, b) => {
  const out = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
    out[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
  }
  return out;
};

// { at, to, up, fov } → 描くための行列 m と、カメラの向き（right・up・forward）
export const cameraMatrix = (camera, aspect) => {
  const forward = unit(sub(camera.to, camera.at)), right = unit(cross(forward, camera.up || [0, 1, 0])), up = cross(right, forward), p = camera.at;
  const view = new Float32Array([
    right[0], up[0], -forward[0], 0,
    right[1], up[1], -forward[1], 0,
    right[2], up[2], -forward[2], 0,
    -dot(right, p), -dot(up, p), dot(forward, p), 1
  ]);
  const t = 1 / Math.tan(camera.fov * Math.PI / 360);
  const lens = new Float32Array([t / aspect, 0, 0, 0, 0, t, 0, 0, 0, 0, (FAR + NEAR) / (NEAR - FAR), -1, 0, 0, 2 * FAR * NEAR / (NEAR - FAR), 0]);
  return { m: multiply(lens, view), at: p, right, up, forward };
};

// 部屋の中の点 → 画面の上の場所 [x, y, 奥行き]
export const toScreen = ({ m }, p, width, height) => {
  const row = r => m[r] * p[0] + m[4 + r] * p[1] + m[8 + r] * p[2] + m[12 + r], w = row(3);
  return [(row(0) / w * .5 + .5) * width, (.5 - row(1) / w * .5) * height, w];
};

// 部屋の中の四角（左上・右上・右下・左下）に、w×h の HTML をぴったり重ねる transform
export const quadTransform = ({ m }, corners, w, h, width, height) => {
  const [a, b, , d] = corners, across = sub(b, a).map(v => v / w), down = sub(d, a).map(v => v / h);
  const row = (p, k) => [0, 1, 3].map(r => m[r] * p[0] + m[4 + r] * p[1] + m[8 + r] * p[2] + m[12 + r] * k);
  const x = row(across, 0), y = row(down, 0), o = row(a, 1);
  if (o[2] <= 0) return null;
  const px = c => [(c[0] + c[2]) * .5 * width / o[2], (c[2] - c[1]) * .5 * height / o[2], c[2] / o[2]];
  const [x0, x1, x3] = px(x), [y0, y1, y3] = px(y), [o0, o1] = px(o);
  const flat = Math.abs(x3) * w < 1e-4 && Math.abs(y3) * h < 1e-4; // まっすぐ向いているときは、文字がくっきりするほうで
  return flat ? `matrix(${x0},${x1},${y0},${y1},${o0},${o1})` : `matrix3d(${x0},${x1},0,${x3},${y0},${y1},0,${y3},0,0,1,0,${o0},${o1},0,1)`;
};
