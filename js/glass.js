// ガラス。角の丸い板のふちで光を曲げ、うしろをぼかして見せる

// 明るさを、フィルムのようにやわらかく画面の範囲へおさめる（AgX）
const TONE = `
vec3 agx(vec3 c) {
  c = mat3(.842479, .0423283, .0423757, .0784336, .878469, .0784336, .0792237, .0791661, .879142) * c;
  c = clamp((log2(max(c, vec3(1e-10))) + 12.47393) / 16.5, 0., 1.);
  vec3 a = c * c, q = a * a;
  c = 15.5 * q * a - 40.14 * q * c + 31.96 * q - 6.868 * a * c + .4298 * a + .1191 * c - .00232;
  c = pow(max(c, 0.), vec3(1.16));
  float l = dot(c, vec3(.2126, .7152, .0722));
  c = l + (c - l) * 1.2;
  return clamp(mat3(1.19688, -.0528969, -.0529716, -.0980208, 1.1519, -.0980434, -.0990297, -.0989612, 1.15107) * c, 0., 1.);
}
vec3 srgb(vec3 c) {
  return mix(c * 12.92, 1.055 * pow(max(c, vec3(1e-5)), vec3(1. / 2.4)) - .055, step(.0031308, c));
}`;

// edge(): x=ふちまでの距離（中がマイナス）  yz=外向きの方向
// bend(): ふちの丸みで、うしろの景色がどれだけずれて見えるか
// rim():  ふちの細い光。左上がいちばん明るく、右下にも少し
const SHAPE = `
vec3 edge(vec2 p, vec2 b, float r) {
  r = min(r, min(b.x, b.y));
  vec2 w = abs(p) - (b - r), s = vec2(p.x < 0. ? -1. : 1., p.y < 0. ? -1. : 1.);
  float g = max(w.x, w.y);
  vec2 q = max(w, 0.);
  float l = length(q);
  return vec3((g > 0. ? l : g) - r, s * (g > 0. ? q / max(l, 1e-4) : (w.x > w.y ? vec2(1., 0.) : vec2(0., 1.))));
}
vec2 bend(vec3 s, float width, float height) {
  float e = clamp(-s.x / width, 0., 1.), m = 1. - e, m3 = m * m * m;
  float h = pow(max(1. - m3 * m, 0.), .25), slope = min(m3 / max(h * h * h, .02), 7.);
  vec3 n = normalize(vec3(s.yz * slope * height / width, 1.)), r = refract(vec3(0., 0., -1.), n, .67);
  return r.xy / max(-r.z, .2) * (h * height + height * .5);
}
float rim(vec3 s, float w) {
  float b = smoothstep(-w - .9, -w + .1, s.x) * smoothstep(.7, -.3, s.x), l = dot(s.yz, normalize(vec2(-.5, -.86)));
  return b * (.16 + .95 * pow(max(l, 0.), 2.4) + .55 * pow(max(-l, 0.), 3.2));
}`;

const MAX_PANES = 14, MAX_LENSES = 3;

const PANES = `${TONE}${SHAPE}
in vec2 v; out vec4 o;
uniform sampler2D uSource, uBlur, uBloom, uInk, uSoft1, uSoft2;
uniform vec2 uSize;
uniform float uHdr, uBloomAmount, uVignette, uFocus;
uniform vec4 uInkAt;                                  // 板の上にのせる文字の場所
uniform int uCount;
uniform vec4 uBox[${MAX_PANES}];                      // 中心 x,y と、幅・高さの半分
uniform vec4 uForm[${MAX_PANES}];                     // 角の丸み、厚み、くもり、濃さ
uniform vec4 uTint[${MAX_PANES}];                     // 色と量
uniform vec4 uLight[${MAX_PANES}];                    // ふちの光、影の広さ、影の濃さ
vec3 shown(vec4 c) { return uHdr > .5 ? mix(agx(c.rgb), srgb(clamp(c.rgb, 0., 1.)), clamp(c.a, 0., 1.)) : c.rgb; }
vec2 uvOf(vec2 p) { return vec2(p.x / uSize.x, 1. - p.y / uSize.y); }

void main() {
  vec2 p = vec2(v.x, 1. - v.y) * uSize;
  float shadow = 0., alpha = 0., shine = 0.;
  vec3 s = vec3(1e5, 0., 0.);
  vec4 form = vec4(0.), tint = vec4(0.);
  for (int i = 0; i < uCount; i++) {
    vec2 c = p - uBox[i].xy, b = uBox[i].zw;
    if (any(greaterThan(abs(c), b + 56.))) continue;
    vec3 t = edge(c, b, uForm[i].x);
    float a = uForm[i].w, f = max(edge(c - vec2(0., uLight[i].y * .35), b, uForm[i].x).x, 0.) / max(uLight[i].y, 1.);
    shadow = max(shadow, a * uLight[i].z * exp(-f * f * 2.2));
    if (t.x < s.x) { s = t; form = uForm[i]; tint = uTint[i]; shine = uLight[i].x; alpha = a; }
  }

  // うしろの部屋。ピントの外は、ぼかした絵へなめらかに替える（ぼけの量は a にマイナスで入っている）
  vec2 uv = uvOf(p);
  vec4 h = texture(uSource, uv);
  if (uFocus > 0.) {
    float f = clamp(-h.a, 0., 1.) * 3.;
    if (f > .01) {
      vec3 b1 = texture(uSoft1, uv).rgb, b2 = texture(uSoft2, uv).rgb;
      h.rgb = f < 1. ? mix(h.rgb, b1, f) : f < 2. ? mix(b1, b2, f - 1.) : mix(b2, texture(uBlur, uv).rgb, f - 2.);
    }
  }
  if (uHdr > .5) h.rgb += texture(uBloom, uv).rgb * uBloomAmount * (1. - clamp(h.a, 0., 1.) * .75);
  vec3 c = shown(h);
  if (uVignette > 0.) c *= 1. - uVignette * smoothstep(.25, .95, length(v - .5) * 1.25);
  c *= 1. - shadow;

  if (s.x < 1.) {
    float width = min(form.x, max(8., form.y * 1.15));
    vec2 off = bend(s, width, form.y);
    float e = clamp(-s.x / width, 0., 1.), cloudy = form.z * smoothstep(.0, .55, e), m = 1. - e;
    vec3 clear = vec3(shown(texture(uSource, uvOf(p + off))).r, shown(texture(uSource, uvOf(p + off * 1.06))).g, shown(texture(uSource, uvOf(p + off * 1.12))).b);
    vec3 g = mix(clear, shown(texture(uBlur, uvOf(p + off * .8))), cloudy);
    float l = dot(g, vec3(.2126, .7152, .0722));
    g = max(vec3(0.), l + (g - l) * 1.35);
    g = mix(g, tint.rgb, tint.a);
    g += shine * (.05 * m * m + rim(s, .35));
    if (uInkAt.z > 0.) {
      vec2 t = (p - uInkAt.xy) / uInkAt.zw;
      if (all(greaterThan(t, vec2(0.))) && all(lessThan(t, vec2(1.)))) { vec4 x = texture(uInk, t); g = g * (1. - x.a) + x.rgb; }
    }
    c = mix(c, g, smoothstep(.6, -.6, s.x) * alpha);
  }
  o = vec4(c, 1.);
}`;

// 板の上をすべるレンズ。下の文字ごと曲げて、少し大きく見せる
const LENSES = `${SHAPE}
in vec2 v; out vec4 o;
uniform sampler2D uSource;
uniform vec2 uSize;
uniform float uGrain, uTime;
uniform int uCount;
uniform vec4 uBox[${MAX_LENSES}];                     // 中心 x,y と、幅・高さの半分
uniform vec4 uForm[${MAX_LENSES}];                    // 角の丸み、持ち上がり、倍率、厚み
uniform vec4 uTint[${MAX_LENSES}];
float noise(vec2 p) { vec3 a = fract(vec3(p.xyx) * .1031); a += dot(a, a.yzx + 33.33); return fract((a.x + a.y) * a.z); }
vec2 uvOf(vec2 p) { return vec2(p.x / uSize.x, 1. - p.y / uSize.y); }

void main() {
  vec2 p = vec2(v.x, 1. - v.y) * uSize;
  vec3 c = texture(uSource, uvOf(p)).rgb;
  for (int i = 0; i < uCount; i++) {
    vec2 q = p - uBox[i].xy, b = uBox[i].zw;
    if (any(greaterThan(abs(q), b + 40.))) continue;
    float lift = uForm[i].y;
    vec3 s = edge(q, b, uForm[i].x);
    float f = max(edge(q - vec2(0., 5.), b, uForm[i].x).x, 0.) / 18.;
    c *= 1. - lift * .34 * exp(-f * f * 2.4);
    if (s.x < 1.) {
      float height = mix(3., uForm[i].w, lift), width = min(uForm[i].x, height * 1.25);
      vec2 off = bend(s, width, height), z = uBox[i].xy + q / mix(1., uForm[i].z, lift);
      vec3 g = vec3(texture(uSource, uvOf(z + off)).r, texture(uSource, uvOf(z + off * 1.07)).g, texture(uSource, uvOf(z + off * 1.14)).b);
      g = mix(g, uTint[i].rgb, uTint[i].a * (1. - lift * .82));
      float e = clamp(-s.x / width, 0., 1.);
      g += (.35 + .65 * lift) * (rim(s, .4) + .07 * (1. - e) * (1. - e));
      c = mix(c, g, smoothstep(.6, -.6, s.x));
    }
  }
  c += (noise(gl_FragCoord.xy + fract(uTime) * 61.) - .5) * uGrain;
  o = vec4(c, 1.);
}`;

const pack = (size, items, fields) => {
  const list4 = new Float32Array(size * 4);
  items.forEach((item, i) => list4.set(fields(item), i * 4));
  return { list4 };
};

export const createGlass = G => {
  const panesProgram = G.program(PANES), lensesProgram = G.program(LENSES);

  // 板1枚: { x, y, w, h, r, thick 厚み, frost くもり0〜1, alpha, tint [r,g,b,量], rim ふちの光, spread 影の広さ, shade 影の濃さ }
  // ink: { texture, x, y, w, h } 板にのせる文字
  const panes = (dst, source, blur, w, h, shapes, { hdr = false, bloom = 0, vignette = 0, focus = false, ink } = {}) => {
    const list = shapes.filter(s => s.alpha !== 0).slice(0, MAX_PANES);
    G.pass(dst, panesProgram, {
      uSource: source, uBlur: blur.at(3), uBloom: blur.at(Math.min(blur.levels - 1, 4)), uInk: ink || blur.at(3), uSoft1: blur.at(1), uSoft2: blur.at(2)
    }, {
      uSize: [w, h], uHdr: hdr ? 1 : 0, uBloomAmount: bloom, uVignette: vignette, uFocus: focus ? 1 : 0,
      uInkAt: ink ? [ink.x, ink.y, ink.w, ink.h] : [0, 0, 0, 0],
      uCount: { int: list.length },
      uBox: pack(MAX_PANES, list, s => [s.x, s.y, s.w / 2, s.h / 2]),
      uForm: pack(MAX_PANES, list, s => [s.r, s.thick ?? 14, s.frost ?? 1, s.alpha ?? 1]),
      uTint: pack(MAX_PANES, list, s => s.tint || [0, 0, 0, .3]),
      uLight: pack(MAX_PANES, list, s => [s.rim ?? 1, s.spread ?? 22, s.shade ?? .28, 0])
    });
  };

  // レンズ1つ: { x, y, w, h, r, lift 持ち上がり0〜1, zoom 倍率, thick, tint }
  const lenses = (dst, source, w, h, shapes, grain = 0, time = 0) => G.pass(dst, lensesProgram, { uSource: source }, {
    uSize: [w, h], uGrain: grain, uTime: time,
    uCount: { int: Math.min(MAX_LENSES, shapes.length) },
    uBox: pack(MAX_LENSES, shapes, s => [s.x, s.y, s.w / 2, s.h / 2]),
    uForm: pack(MAX_LENSES, shapes, s => [s.r, s.lift, s.zoom || 1.06, s.thick || 14]),
    uTint: pack(MAX_LENSES, shapes, s => s.tint || [1, 1, 1, .2])
  });

  return { panes, lenses };
};
