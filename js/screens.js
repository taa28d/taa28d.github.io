// 部屋の中で光っている物の絵：窓の外、ノートPC、ゲーム機、時計、Fold、ネオン。それと、画面の壁紙

const random = seed => () => (seed = seed * 16807 % 2147483647) / 2147483647;
const DOT = Math.PI * 2;

// 上から下（または斜め）への色の移り変わり。stops=[[場所, 色], …]
const blend = (g, [x0, y0, x1, y1], stops) => {
  const gradient = g.createLinearGradient(x0, y0, x1, y1);
  for (const [at, color] of stops) gradient.addColorStop(at, color);
  return gradient;
};
const glow = (g, x, y, size, color, tall = 1) => {
  const gradient = g.createRadialGradient(x, y, 0, x, y, size);
  gradient.addColorStop(0, color);
  gradient.addColorStop(1, color.replace(/[\d.]+\)$/, '0)'));
  g.fillStyle = gradient;
  g.fillRect(x - size, y - size * tall, size * 2, size * tall * 2);
};
const dot = (g, x, y, r, color) => { g.fillStyle = color; g.beginPath(); g.arc(x, y, r, 0, DOT); g.fill(); };
const pill = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };

// ---- 窓の外の街
const SKY_NIGHT = [[0, '#070b1f'], [.45, '#152046'], [.72, '#3a3565'], [.9, '#8a4b66'], [1, '#d9805a']];
const SKY_DAY = [[0, '#6fa6dc'], [.55, '#a9cdec'], [1, '#f3ead9']];
const TOWERS_NIGHT = ['#3c3560', '#262548', '#171833', '#0c0e1f'], TOWERS_DAY = ['#b9cbdc', '#9fb4c8', '#8499b0', '#6c8198'];
const WINDOWS = ['#ffd9a0', '#ffc27a', '#fff0d2', '#bfe0ff'], LAMPS = ['rgba(255,190,110,.9)', 'rgba(255,120,90,.8)', 'rgba(160,210,255,.8)'];

const paintCity = night => (g, w, h) => {
  const r = random(77);
  g.fillStyle = blend(g, [0, 0, 0, h * .64], night ? SKY_NIGHT : SKY_DAY);
  g.fillRect(0, 0, w, h);
  if (!night) for (let i = 0; i < 70; i++) { const x = r() * w, y = h * (.18 + r() * .36); glow(g, x, y, 30 + r() * 110, 'rgba(255,255,255,.34)', .6); } // 雲
  for (let row = 0; row < 4; row++) for (let x = -20; x < w;) {
    const wide = 18 + r() * (34 + row * 16), tall = h * (.05 + r() * r() * (.15 + .05 * row)) + (r() > .94 ? h * .11 : 0), y = h * (.63 + row / 3 * .05) - tall;
    g.fillStyle = (night ? TOWERS_NIGHT : TOWERS_DAY)[row];
    g.fillRect(x, y, wide, h);
    if (!night && row > 0) for (let a = x + 3; a < x + wide - 4; a += 6) for (let b = y + 6; b < h * .80; b += 8) {
      g.fillStyle = r() < .3 ? 'rgba(255,255,255,.34)' : 'rgba(60,80,104,.26)';
      g.fillRect(a, b, 3.2, 4);
    }
    if (night) for (let a = x + 3; a < x + wide - 3; a += 5.5) for (let b = y + 5; b < h * .80; b += 7) if (r() < .30 + .10 * row) {
      g.fillStyle = WINDOWS[r() * r() * 4 | 0];
      g.globalAlpha = .35 + .65 * r();
      g.fillRect(a, b, 2.6, 3.2);
      g.globalAlpha = 1;
    }
    x += wide + (r() > .8 ? r() * 14 : 0);
  }
  if (night) for (let i = 0; i < 60; i++) { const x = r() * w, y = h * (.60 + r() * .2), size = 5 + r() * 12; glow(g, x, y, size, LAMPS[r() * 3 | 0]); }
};

// ---- ノートPC：書きかけのコード
const CODE = ['#ff8f6b', '#8fd18a', '#7db7ff', '#c9a2ff', '#e9d28a', '#9aa3b5'], INDENT = [0, 18, 36, 36, 18, 0, 0];
const paintLaptop = (g, w, h) => {
  const r = random(9);
  g.fillStyle = '#14161d'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#1b1e27'; g.fillRect(0, 0, 118, h);
  for (let i = 0; i < 13; i++) { g.fillStyle = i === 4 ? '#39414f' : '#2a2f3b'; pill(g, 14 + (i % 3 ? 10 : 0), 34 + i * 22, 50 + r() * 36, 7, 3); }
  for (let i = 0; i < 21; i++) {
    let x = 146 + INDENT[i % 7];
    g.fillStyle = '#2d323e'; g.fillRect(128, 30 + i * 16, 8, 5);
    for (let k = 0; k < 1 + r() * 4; k++) {
      const long = 18 + r() * 74;
      g.fillStyle = CODE[r() * 6 | 0]; g.globalAlpha = .85;
      pill(g, x, 29 + i * 16, long, 7, 3);
      x += long + 8;
    }
    g.globalAlpha = 1;
  }
};

// ---- ゲーム機：丘を走るゲーム
const paintGame = (g, w, h) => {
  g.fillStyle = blend(g, [0, 0, 0, h], [[0, '#3a5bd0'], [1, '#ffb98a']]); g.fillRect(0, 0, w, h);
  dot(g, 228, 56, 20, '#fff3c4');
  for (const [y, color, wave] of [[96, '#5a4fa8', 26], [118, '#3f3a86', 20], [138, '#2c7a5a', 10]]) {
    g.fillStyle = color; g.beginPath(); g.moveTo(0, h);
    for (let x = 0; x <= w; x += 8) g.lineTo(x, y + Math.sin(x * .035 + y) * wave * .5 + Math.sin(x * .011 + y * 2) * wave);
    g.lineTo(w, h); g.fill();
  }
  for (let i = 0; i < 5; i++) dot(g, 70 + i * 22, 96 - Math.sin(i / 4 * 3.14) * 24, 5, '#ffd34d');
  g.fillStyle = '#ff6b4a'; pill(g, 44, 112, 16, 20, 5);
};

// ---- 時計：3つの輪と時刻
const paintWatch = (font, time) => (g, w, h) => {
  g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
  g.lineCap = 'round'; g.lineWidth = 7;
  for (const [color, amount, r] of [['#ff7a3c', .82, 46], ['#4be37a', .6, 36.5], ['#57b6ff', .7, 27]]) {
    g.strokeStyle = color;
    g.globalAlpha = .22; g.beginPath(); g.arc(w / 2, 92, r, 0, DOT); g.stroke();
    g.globalAlpha = 1; g.beginPath(); g.arc(w / 2, 92, r, -DOT / 4, -DOT / 4 + amount * DOT); g.stroke();
  }
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = `600 25px ${font}`;
  g.fillText(time, w / 2, 28);
};

// ---- 開いた Fold：重なる波の壁紙、時刻、アプリ4つ。左右の半分ずつ描く
const WAVES = [[.40, '#3d57c4', '#8db4f2', .10], [.55, '#5b7fe0', '#c9defb', .13], [.70, '#2c3f9c', '#6f95ea', .09], [.86, '#17205a', '#4260c8', .07]];
const paintFold = (half, font, now, time, icons) => g => {
  const W = 680, H = 755;
  g.translate(-half * W / 2, 0);
  g.fillStyle = blend(g, [0, 0, W * .4, H], [[0, '#141a44'], [.55, '#2b3f9a'], [1, '#1a2150']]); g.fillRect(0, 0, W, H);
  WAVES.forEach(([y, dark, light, high], i) => {
    g.save();
    g.shadowColor = 'rgba(6,10,40,.55)'; g.shadowBlur = 38; g.shadowOffsetY = -10;
    g.fillStyle = blend(g, [0, H * (y - .12), W, H * (y + .2)], [[0, dark], [.5, light], [1, dark]]);
    g.beginPath(); g.moveTo(-40, H * (y + high));
    g.bezierCurveTo(W * .28, H * (y - high * 1.7), W * .52, H * (y + high * 1.9), W + 40, H * (y - high * (i % 2 ? .4 : 1.5)));
    g.lineTo(W + 40, H + 40); g.lineTo(-40, H + 40); g.fill();
    g.restore();
  });
  g.fillStyle = '#fff'; g.textAlign = 'left';
  g.font = `600 104px ${font}`; g.fillText(time, 42, 150);
  g.font = `600 27px ${font}`; g.fillText(`${now.getMonth() + 1}月${now.getDate()}日 ${'日月火水木金土'[now.getDay()]}曜日`, 48, 196);
  g.fillStyle = 'rgba(12,16,44,.42)'; pill(g, 156, H - 128, 368, 100, 34);
  icons.forEach((icon, i) => {
    if (!icon) return;
    const x = 176 + i * 86;
    g.save(); g.beginPath(); g.roundRect(x, H - 112, 68, 68, 19); g.clip();
    g.drawImage(icon, x, H - 112, 68, 68);
    g.restore();
  });
  dot(g, 510, 24, 9, '#05060b'); // カメラの穴
};

// ---- ネオンの管。明るい芯（赤の成分）と、まわりのにじみ（緑の成分）を分けて描いておき、色は後で付ける
const paintNeon = neon => (g, w, h) => {
  const scale = w / (neon.w + 2 * neon.m), r = neon.r;
  g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
  g.translate(w / 2, h - neon.m * scale); g.scale(scale, -scale);
  g.lineCap = g.lineJoin = 'round'; g.globalCompositeOperation = 'lighter';
  g.beginPath();
  for (const { p, cl } of neon.s) { p.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); if (cl) g.closePath(); }
  for (let i = 0; i < 24; i++) { g.lineWidth = 2 * (r + neon.m * .92 * Math.pow(1 - i / 23, 1.7)); g.strokeStyle = 'rgb(0,10,0)'; g.stroke(); }
  for (let i = 0; i < 10; i++) { g.lineWidth = 2 * r * (1.62 - .075 * i); g.strokeStyle = 'rgb(26,0,0)'; g.stroke(); }
};

// ---- 壁紙：絹のひだが、部屋の明かりと同じ色でゆっくりゆれる
const SILK = `in vec2 v; out vec4 o;
uniform float uTime, uDay, uZoom;
uniform vec2 uSize;
uniform vec3 uColor, uColor2;
void main() {
  vec2 p = (v - .5) * vec2(uSize.x / uSize.y, 1.) * uZoom;
  float t = uTime * .05;
  vec3 c = mix(uColor2 * .05 + vec3(.004, .004, .012), uColor * .10 + uColor2 * .06, smoothstep(-.6, .7, p.y + p.x * .25));
  for (int i = 0; i < 6; i++) {
    float f = float(i);
    float y = .17 * sin(p.x * 1.35 + f * .62 + t * 1.3) + .075 * sin(p.x * 3.1 - f * 1.15 - t * 2.1) + .02 * sin(p.x * 6.7 + f * 2. + t * 3.) + (2.6 - f) * .17 + p.x * .16;
    float d = p.y - y, w = .34 + .09 * sin(p.x * 1.9 + f * 1.7 + t * 2.);
    float e = .003 + 1.3 * fwidth(d), over = smoothstep(-e, e, d), b = smoothstep(w, 0., d) * over, l = smoothstep(w * .9, 0., d);
    vec3 k = mix(uColor, uColor2, clamp(f / 5. + .32 * sin(p.x * 1.25 + f * .9 + t), 0., 1.));
    c = mix(c, k * (.10 + 1.05 * l * l), b * .86);
    c += (k + .12) * smoothstep(.016 + e, 0., d) * over * .42;
    c *= 1. - .34 * smoothstep(-.09, 0., d) * (1. - over);
  }
  c = mix(c, c * 1.18 + .03, uDay) * (uZoom < .75 ? .55 : .61);
  c /= 1. + 1.8 * max(0., dot(c, vec3(.2126, .7152, .0722)) - .12); // 明るい帯の上でも、白い文字が読めるように抑える
  o = vec4(pow(clamp(c, 0., 1.), vec3(1. / 2.2)), 1.);
}`;

export const createScreens = (G, { font, icons, neon, onChange }) => {
  const blank = () => {}, width = neon.w + 2 * neon.m, height = neon.h + 2 * neon.m;
  const screens = {
    night: G.canvasTexture(2048, 1024, paintCity(true)),
    day: G.canvasTexture(2048, 1024, paintCity(false)),
    laptop: G.canvasTexture(600, 375, paintLaptop),
    game: G.canvasTexture(304, 171, paintGame),
    neon: G.canvasTexture(1536, Math.round(1536 * height / width), paintNeon(neon)),
    watch: G.canvasTexture(118, 146, blank, { scale: 2 }),
    fold0: G.canvasTexture(340, 755, blank),
    fold1: G.canvasTexture(340, 755, blank)
  };
  const pictures = [], silk = G.program(SILK);
  let time = '';

  // 1分ごとに、時計と Fold の時刻を描き直す
  const paint = (now, text) => {
    screens.watch.update(paintWatch(font, text));
    for (const half of [0, 1]) screens['fold' + half].update(paintFold(half, font, now, text, pictures));
  };
  const clock = () => {
    const now = new Date(), text = `${now.getHours()}:${String(now.getMinutes()).padStart(2, '0')}`;
    if (text !== time) paint(now, time = text);
    return time;
  };
  icons.forEach(async (src, i) => {
    try { pictures[i] = await createImageBitmap(await (await fetch(src)).blob()); } catch { return; } // なくても困らない
    if (time) { paint(new Date(), time); onChange(); }
  });

  return {
    ...screens, clock,
    wallpaper(dst, { at, day, zoom, size, color, color2 }) {
      G.pass(dst, silk, {}, { uTime: at, uDay: day, uZoom: zoom, uSize: size, uColor: color, uColor2: color2 });
    }
  };
};
