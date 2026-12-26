// 部屋の形。物を1つずつ、点と三角で組み立てる（単位はメートル。右が +x、上が +y、手前が +z）
// 部屋の絵は、これと同じ形に光を当てて計算して描いた物なので、絵を貼るとぴったり重なる
const PI = Math.PI,
  TAU = PI * 2,
  cos = Math.cos,
  sin = Math.sin,
  max = Math.max,
  min = Math.min;
const mul = (a, b) => {
  const o = [];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) o.push(a[i * 4] * b[j] + a[i * 4 + 1] * b[4 + j] + a[i * 4 + 2] * b[8 + j] + (j === 3 ? a[i * 4 + 3] : 0));
  return o;
};
const Mv = (x, y, z) => [1, 0, 0, x, 0, 1, 0, y, 0, 0, 1, z];
const RX = a => {
  const c = cos(a),
    s = sin(a);
  return [1, 0, 0, 0, 0, c, -s, 0, 0, s, c, 0];
};
const RY = a => {
  const c = cos(a),
    s = sin(a);
  return [c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0];
};
const RZ = a => {
  const c = cos(a),
    s = sin(a);
  return [c, -s, 0, 0, s, c, 0, 0, 0, 0, 1, 0];
};
const SC = (x, y = x, z = x) => [x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0];
const D = PI / 180;
export function buildModel() {
  let M0 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
  const put = (ms, fn) => {
    const o = M0;
    for (const m of ms) M0 = mul(M0, m);
    fn();
    M0 = o;
  };
  const rnd = (n => () => (n = n * 16807 % 2147483647) / 2147483647)(20261225);
  const rr = (a, b) => a + (b - a) * rnd();
  const V = [],
    I = [],
    live = {};

  const emit = (points, triangles) => {
    const base = V.length / 3,
      m = M0;
    for (const [x, y, z] of points) V.push(m[0] * x + m[1] * y + m[2] * z + m[3], m[4] * x + m[5] * y + m[6] * z + m[7], m[8] * x + m[9] * y + m[10] * z + m[11]);
    for (const [a, b, c] of triangles) {
      const i = (base + a) * 3,
        j = (base + b) * 3,
        k = (base + c) * 3;
      const ux = V[j] - V[i],
        uy = V[j + 1] - V[i + 1],
        uz = V[j + 2] - V[i + 2],
        vx = V[k] - V[i],
        vy = V[k + 1] - V[i + 1],
        vz = V[k + 2] - V[i + 2];
      const x = uy * vz - uz * vy,
        y = uz * vx - ux * vz,
        z = ux * vy - uy * vx;
      if (Math.sqrt(x * x + y * y + z * z) >= 1e-12) I.push(base + a, base + b, base + c);
    }
  };

  // ---- 形の部品
  const rrect = (hw, hd, R, s) => {
    const o = [];
    R = min(R, hw, hd);
    for (let q = 0; q < 4; q++) {
      const cx = (q === 0 || q === 3 ? 1 : -1) * (hw - R),
        cz = (q < 2 ? 1 : -1) * (hd - R);
      for (let i = 0; i <= s; i++) {
        const a = (q + i / s) * PI / 2;
        o.push([cx + R * cos(a), cz + R * sin(a)]);
      }
    }
    return o;
  };

  // rings=[[[x,y,z]...]...] を順に張り合わせ、両端をふさぐ
  const loft = (rings, m, o = {}) => {
    const P = [],
      F = [],
      n = rings[0].length;
    for (const r of rings) for (const p of r) P.push(p);
    for (let k = 0; k + 1 < rings.length; k++) for (let j = 0; j < n; j++) {
      const a = k * n + j,
        b = k * n + (j + 1) % n,
        c = a + n,
        d = b + n;
      F.push([a, c, b], [b, c, d]);
    }
    const cap = (k, up) => {
      const r = rings[k],
        c = P.length;
      P.push([0, 1, 2].map(i => r.reduce((s, p) => s + p[i], 0) / n));
      for (let j = 0; j < n; j++) F.push(up ? [c, k * n + (j + 1) % n, k * n + j] : [c, k * n + j, k * n + (j + 1) % n]);
    };
    if (o.bot !== false) cap(0, false);
    if (o.top !== false) cap(rings.length - 1, true);
    emit(P, F, m, o);
  };

  // 角の丸い板。w×d が平面、h が厚み、R が平面の角、r がふちの丸み
  const slab = (w, h, d, R, r, m, o = {}) => {
    const s = o.s || 4,
      b = o.b || 3,
      g = [],
      ring = (q, y) => g.push(rrect(w / 2 - q, d / 2 - q, max(R - q, 1e-4), s).map(([x, z]) => [x, y, z]));
    if (r > 0) {
      for (let k = 0; k <= b; k++) {
        const a = k / b * PI / 2;
        ring(r * (1 - sin(a)), -h / 2 + r * (1 - cos(a)));
      }
      for (let k = 0; k <= b; k++) {
        const a = k / b * PI / 2;
        ring(r * (1 - cos(a)), h / 2 - r + r * sin(a));
      }
    } else {
      ring(0, -h / 2);
      ring(0, h / 2);
    }
    loft(g, m, o);
  };
  const box = (w, h, d, m, r = .002, o) => slab(w, h, d, r, r, m, Object.assign({
    s: 2,
    b: 2
  }, o));
  const lathe = (pr, m, o = {}) => {
    const n = o.n || 32;
    loft(pr.map(([r, y]) => Array.from({
      length: n
    }, (_, j) => {
      const a = j / n * TAU;
      return [max(r, 1e-5) * cos(a), y, max(r, 1e-5) * sin(a)];
    })), m, o);
  };
  const cyl = (r, h, m, b = .0015, o) => lathe([[r - b, -h / 2], [r - b * .3, -h / 2 + b * .3], [r, -h / 2 + b], [r, h / 2 - b], [r - b * .3, h / 2 - b * .3], [r - b, h / 2]], m, o);
  const surf = (nu, nv, fn, m, o = {}) => {
    const P = [],
      F = [],
      uv = o.img ? [] : null,
      cu = o.cu,
      cv = o.cv,
      w = cu ? nu : nu + 1,
      h = cv ? nv : nv + 1;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      P.push(fn(i / nu, j / nv));
      if (uv) uv.push([i / nu, j / nv]);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = j * w + i,
        b = j * w + (i + 1) % w,
        c = (j + 1) % h * w + i,
        d = (j + 1) % h * w + (i + 1) % w;
      F.push([a, c, b], [b, c, d]);
    }
    emit(P, F, m, Object.assign({
      crease: 80
    }, o, uv ? {
      uv
    } : {}));
  };
  const ball = (a, b, c, m, n = 24, e = 1) => {
    const q = (v, p) => Math.sign(v) * Math.pow(Math.abs(v), p);
    surf(n, n / 2 | 0, (u, v) => {
      const t = u * TAU,
        f = v * PI - PI / 2;
      return [a * q(cos(f), e) * q(cos(t), e), b * q(sin(f), e), c * q(cos(f), e) * q(sin(t), e)];
    }, m, {
      cu: 1
    });
  };
  const quad = (w, h, m, o) => emit([[-w / 2, -h / 2, 0], [w / 2, -h / 2, 0], [w / 2, h / 2, 0], [-w / 2, h / 2, 0]], [[0, 1, 2], [0, 2, 3]], m, Object.assign({
    uv: o && o.meter ? undefined : [[0, 1], [1, 1], [1, 0], [0, 0]]
  }, o));
  const spline = (p, n, cl) => {
    const o = [],
      N = p.length,
      g = i => cl ? p[(i + N) % N] : p[max(0, min(N - 1, i))];
    for (let i = 0; i < (cl ? N : N - 1); i++) for (let k = 0; k < n; k++) {
      const t = k / n,
        a = g(i - 1),
        b = g(i),
        c = g(i + 1),
        d = g(i + 2);
      o.push([0, 1, 2].map(j => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t)));
    }
    if (!cl) o.push(p[N - 1]);
    return o;
  };
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
    cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
    nm = a => {
      const l = Math.hypot(...a) || 1;
      return [a[0] / l, a[1] / l, a[2] / l];
    },
    dt = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

  // 管。sx,sy で平たくもできる（ベルトなど）
  const tube = (p, r, m, o = {}) => {
    const n = o.n || 10,
      N = p.length,
      cl = o.closed,
      T = p.map((_, i) => nm(sub(cl ? p[(i + 1) % N] : p[min(N - 1, i + 1)], cl ? p[(i - 1 + N) % N] : p[max(0, i - 1)])));
    let u = o.up ? nm(o.up) : nm(cr(T[0], Math.abs(T[0][1]) < .9 ? [0, 1, 0] : [1, 0, 0]));
    const g = [];
    for (let i = 0; i < N; i++) {
      const t = T[i];
      if (o.up) u = nm(cr(t, cr(o.up, t)));else u = nm(sub(u, t.map(q => q * dt(u, t))));
      const w = cr(t, u),
        R = typeof r === 'function' ? r(i / (N - 1)) : r;
      g.push(Array.from({
        length: n
      }, (_, j) => {
        const a = -j / n * TAU,
          c = cos(a) * R * (o.sx || 1),
          s = sin(a) * R * (o.sy || 1);
        return [0, 1, 2].map(k => p[i][k] + u[k] * c + w[k] * s);
      }));
    }
    if (cl) g.push(g[0].map(q => q.slice()));
    loft(g, m, Object.assign({
      crease: 60
    }, o, cl ? {
      bot: false,
      top: false
    } : {}));
  };
  const line = (a, b, r, m, o) => tube([a, b], r, m, o);
  const UP = RX(PI / 2); // 平らな板を、こちらを向く板に起こす

  const hr = (n => () => (n = n * 48271 % 2147483647) / 2147483647)(20261226);

  const fuzz = (fn, o) => {
    const e = 1e-3,
      cl = v => max(.004, min(.996, v)),
      cen = o.cen || (() => [0, 0, 0]),
      nv_ = (u, v) => {
        v = cl(v);
        const a = fn(u + e, v),
          b = fn(u - e, v),
          c = fn(u, v + e),
          d = fn(u, v - e);
        let x = cr(sub(c, d), sub(a, b));
        const l = Math.hypot(...x) || 1e-12,
          s = dt(x, sub(fn(u, v), cen(u, v))) < 0 ? -1 : 1;
        return [[x[0] / l * s, x[1] / l * s, x[2] / l * s], l / (4 * e * e)];
      };
    const col = o.col || (() => [o.m, 1]),
      nu = o.nu || 32,
      nv = o.nv || 20,
      P = [],
      FF = {},
      inf = o.len * .5;
    for (let j = 0; j <= nv; j++) for (let i = 0; i < nu; i++) {
      const u = i / nu,
        v = o.lin ? j / nv : (1 - cos(PI * j / nv)) / 2,
        p = fn(u, v);
      if (inf) {
        const n = nv_(u, v)[0];
        P.push([p[0] + n[0] * inf, p[1] + n[1] * inf, p[2] + n[2] * inf]);
      } else P.push(p);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = j * nu + i,
        b = j * nu + (i + 1) % nu,
        c = a + nu,
        d = b + nu,
        q = [0, 1, 2].map(k => (P[a][k] + P[b][k] + P[c][k] + P[d][k]) / 4),
        m = [o.m || 'pB'][0] + 's';
      (FF[m] = FF[m] || []).push([a, c, b], [b, c, d]);
    }
    for (const m in FF) emit(P, FF[m], m, {
      crease: 80
    });
    return;
  };
  const sphD = f => (u, v) => {
    const y = 2 * v - 1,
      r = Math.sqrt(max(0, 1 - y * y)),
      t = u * TAU;
    return f([r * cos(t), y, r * sin(t)]);
  };
  const ellD = (a, b, c) => sphD(d => {
    const k = 1 + .02 * sin(4.7 * d[0] + 1.1) * sin(4.1 * d[1] + .6) * sin(5.2 * d[2] + 2.);
    return [a * d[0] * k, b * d[1] * k, c * d[2] * k];
  });

  // 点の列にそった、両はしの丸い棒
  const rope = (pts, R, o) => {
    const S = spline(pts, 12),
      N = S.length - 1,
      len = [0];
    for (let i = 0; i < N; i++) len.push(len[i] + Math.hypot(...sub(S[i + 1], S[i])));
    const T = len[N],
      at_ = s => {
        s = max(0, min(T, s));
        let i = 0;
        while (i < N - 1 && len[i + 1] < s) i++;
        const t = (s - len[i]) / (len[i + 1] - len[i]);
        return [[0, 1, 2].map(k => S[i][k] + (S[i + 1][k] - S[i][k]) * t), nm(sub(S[min(N, i + 1)], S[max(0, i - 1)]))];
      },
      sv = v => -R + v * (T + 2 * R);
    const cen = (u, v) => at_(sv(v))[0];
    fuzz((u, v) => {
      const s = sv(v),
        [c, t] = at_(s),
        k = s < 0 ? -s : s > T ? s - T : 0,
        r = Math.sqrt(max(0, R * R - k * k)) * (o.tp ? 1 + (o.tp - 1) * max(0, min(1, s / T)) : 1),
        x = s < 0 ? s : s > T ? s - T : 0,
        U = nm(cr(t, [.13, .2, 1])),
        W = cr(t, U),
        a = u * TAU;
      return [0, 1, 2].map(j => c[j] + t[j] * x + U[j] * r * cos(a) + W[j] * r * sin(a));
    }, Object.assign({
      cen,
      lin: 0
    }, o));
  };

  // Mimi のぬいぐるみ（すわった形。高さ約10cm、前が +z）

  const plush = () => {
    const HA = .0385,
      HB = .0288,
      HC = .0312,
      hd = d => {
        const g = (x, y, z, w) => Math.exp(-((d[0] - x) ** 2 + (d[1] - y) ** 2 + (d[2] - z) ** 2) / w),
          mz = g(0, -.36, .93, .15),
          ck = g(.55, -.42, .72, .15) + g(-.55, -.42, .72, .15),
          k = 1 + .014 * sin(4.7 * d[0] + 1.1) * sin(4.1 * d[1] + .6);
        return [HA * d[0] * k * (1 + .045 * ck), HB * d[1] * k - .0010 * mz, HC * d[2] * k + .0060 * mz + .0020 * ck];
      };
    const front = (f, a, b, x, y) => {
      let X = x / a,
        Y = y / b,
        p;
      for (let i = 0; i < 9; i++) {
        const q = X * X + Y * Y,
          z = Math.sqrt(max(.0004, 1 - q));
        p = f([X, Y, z]);
        X += (x - p[0]) / a;
        Y += (y - p[1]) / b;
      }
      return p[2];
    };
    const zh = (x, y) => front(hd, HA, HB, x, y),
      KP = [[0, -.12], [.16, -.165], [.42, -.27], [.72, -.17], [1, -.02], [1.6, .02]],
      bd = x => {
        x = Math.abs(x);
        let i = 0;
        while (i < 4 && x > KP[i + 1][0]) i++;
        const t = (x - KP[i][0]) / (KP[i + 1][0] - KP[i][0]),
          s = t * t * (3 - 2 * t);
        return KP[i][1] + (KP[i + 1][1] - KP[i][1]) * s;
      };
    const hcol = (p, sk) => {
      const X = p[0] / HA,
        Y = p[1] / HB,
        z = p[2] / HC,
        d = (Y - bd(X) + max(0, .12 - z) * 1.25) * HB,
        ed = Math.abs(d);
      if (!sk && ed < .00042) return null;
      let k = ed < .0018 ? .70 : 1;
      const ax = Math.abs(p[0]);
      if (z > .3) {
        const ey = Math.hypot(ax - .0131, (p[1] - .0010) * .92);
        if (ey < .0026 && !sk) return null;
        if (ey < .0056) k *= .52;
        const nx = Math.hypot(p[0] / .0084, (p[1] + .0062) / .0060);
        if (nx < .78 && !sk) return null;
        if (nx < 1.35) k *= .52;
        const mo = Math.hypot(p[0] / .0066, (p[1] + .0130) / .0030);
        if (mo < 1.3) k *= .55;
      }
      if (d > 0) return ['pB', k];
      if (z > .3) {
        const q = Math.hypot((Math.abs(X) - .585) / .155, (Y + .40) / .135);
        if (sk ? q < .82 : q < 1.3 && hr() < 1.25 * (1.3 - q)) return ['pP', k * .82];
      }
      return ['pC', k * .82];
    };
    const BY = .0288,
      BA = .0290,
      BB = .0290,
      BC = .0258,
      bo = d => {
        const w = 1 + .08 * -d[1],
          k = 1 + .016 * sin(5.1 * d[0] + .4) * sin(4.4 * d[1] + 1.7) * sin(4 * d[2] + 1);
        let y = BB * d[1] * k;
        if (y < -.0225) y = -.0225 - (-.0225 - y) * .38;
        return [BA * d[0] * w * k, y, BC * d[2] * w * k];
      },
      zb = (x, y) => front(bo, BA, BB, x, y);
    const bcol = (p, sk) => {
      if (p[2] > 0) {
        const q = Math.pow(Math.pow(Math.abs(p[0]) / .0145, 2.7) + Math.pow(Math.abs(p[1] + .0042) / .0182, 2.7), 1 / 2.7),
          d = (q - 1) * .0150;
        if (!sk && Math.abs(d) < .00042) return null;
        const k = Math.abs(d) < .0018 ? .7 : 1;
        if (d < 0) {
          const t = Math.abs(p[0]) < .0050 && p[1] > -.0075 && p[1] < .0145;
          return ['pC', k * (t ? .4 : .9)];
        }
        return ['pB', k];
      }
      return ['pB', 1];
    };
    put([Mv(0, BY, 0)], () => fuzz(sphD(bo), {
      m: 'pB',
      col: bcol,
      len: .0027,
      nu: 40,
      nv: 26,
      flow: p => [p[0] * 6, -1, 0]
    }));
    const HY = .0725,
      HZ = .0028;
    put([Mv(0, HY, HZ), RX(4 * D)], () => {
      fuzz(sphD(hd), {
        m: 'pB',
        col: hcol,
        len: .0026,
        den: 470,
        nu: 48,
        nv: 30,
        flow: p => {
          const x = p[0],
            y = p[1] + .006;
          return [x * 26, y * 26, -.35];
        }
      });
      for (const q of [-1, 1]) {
        put([Mv(q * .0131, .0010, zh(.0131, .0010) + .0004), RY(q * 20 * D)], () => ball(.0031, .0035, .0024, 'eyeG', 26));
        put([Mv(q * .0362, .0062, -.0030), RZ(q * -10 * D), RY(q * 24 * D)], () => fuzz(ellD(.0074, .0076, .0036), {
          m: 'pD',
          len: .0021,
          nu: 20,
          nv: 12,
          flow: p => [p[0] * 60, p[1] * 60, 0]
        }));
      }
      put([Mv(0, -.0056, zh(0, -.0056) + .0001)], () => ball(.0062, .0038, .0019, 'thK', 24));
      for (let i = 0; i < 41; i++) {
        const x = (i / 40 * 2 - 1) * .0073,
          a = Math.abs(x) / .00742,
          y0 = -.0052 + .0032 * Math.pow(max(0, 1 - Math.pow(a, 2.6)), 1 / 2.6) + .00022 * sin(i * 7.3),
          y1 = -.0052 - .0056 * Math.pow(max(0, 1 - Math.pow(a, 1.75)), 1 / 1.45) + .00022 * sin(i * 5.1);
        tube(Array.from({
          length: 7
        }, (_, j) => {
          const y = y0 + (y1 - y0) * j / 6,
            k = max(0, 1 - a * a - ((y + .0056) / .0054) ** 2);
          return [x, y, zh(x, y) + .0008 + .0017 * Math.sqrt(k)];
        }), .00023, 'thK', {
          n: 5,
          up: [1, 0, 0]
        });
      }
      const mo = [[0, -.0106], [0, -.0123], [-.0016, -.0139], [-.0034, -.0136], [-.0049, -.0117]];
      for (const q of [1, -1]) tube(spline(mo.map(([x, y]) => [x * q, y, zh(x * q, y) + .0014]), 5), .00040, 'thD', {
        n: 6
      });
    });
    // 手・足・しっぽ
    for (const q of [-1, 1]) {
      rope([[q * .0225, .0455, .0030], [q * .0290, .0385, .0065], [q * .0330, .0290, .0115]], .0066, {
        m: 'pD',
        len: .0024,
        nu: 22,
        nv: 16,
        flow: () => [q * .5, -1, .3]
      });
      put([Mv(q * .0158, .0098, .0222), RY(q * 14 * D), RX(-16 * D)], () => fuzz(ellD(.0098, .0090, .0150), {
        m: 'pD',
        len: .0023,
        nu: 26,
        nv: 16,
        flow: () => [0, .2, -1],
        col: (p, sk) => {
          const r = Math.hypot(p[0] / .0066, (p[1] + .0004) / .0060);
          if (p[2] < .0085) return ['pD', 1];
          if (!sk && Math.abs(r - 1) < .07) return null;
          return r < 1 ? ['pC', .5] : ['pD', .8];
        }
      }));
    }
    rope([[.004, .0125, -.0170], [.022, .0098, -.0225], [.040, .0110, -.0190], [.0520, .0200, -.0140], [.0565, .0310, -.0110]], .0070, {
      m: 'pD',
      len: .0026,
      nu: 22,
      nv: 30,
      tp: .82,
      flow: p => [1, p[0] > .045 ? 1.2 : 0, 0]
    });
    // ネクタイ（フェルト）と、縫い目
    const tz = y => zb(0, y) + .0023,
      ring = (y, w, t) => {
        const z = tz(y);
        return [[-w, z - t], [-w - .0002, z], [-w, z + t], [0, z + t + .0002], [w, z + t], [w + .0002, z], [w, z - t], [0, z - t]].map(([x, z_]) => [x, y, z_]);
      };
    put([Mv(0, BY, 0)], () => {
      loft([[.0128, .0021], [.0100, .0027], [.0060, .0036], [.0020, .0045], [-.0012, .0050], [-.0042, .0027], [-.0070, .0002]].map(([y, w]) => ring(y, w, .00065)).reverse(), 'tie', {
        crease: 50
      });
      loft([[.0168, .0030], [.0160, .0036], [.0132, .0029], [.0122, .0023]].map(([y, w], i) => ring(y, w, i % 3 ? .0017 : .0011)).reverse(), 'tie', {
        crease: 60
      });
      for (const q of [-1, 1]) tube([[.0110, .0014], [.0060, .0025], [.0020, .0034], [-.0008, .0038], [-.0038, .0018], [-.0056, .0002]].map(([y, x]) => [q * x, y, tz(y) + .00092]), .00016, 'tieT', {
        n: 5
      });
    });
    put([Mv(-.0270, .0165, .0065), RZ(24 * D), RY(-52 * D)], () => {
      box(.0066, .0092, .0005, 'paper', .0002, {
        s: 1,
        b: 1
      });
      for (const s of [0, 1]) put([Mv(0, 0, s ? .0003 : -.0003), RY(s ? 0 : PI)], () => quad(.0064, .0090, 'tag'));
    });
  };

  // お城（FairyTimeのホームと同じ形。塔の位置・幅・高さは shapes.ts の数字）。u=1目盛りの長さ、dz=奥行きの倍率

  const TW = [[16, 6, 9, 68, 94, 9], [35, 9, 13, 98, 144, 3], [64, 8, 12, 138, 192, 1], [83, 5, 7, 142, 170, 9], [100, 12, 16, 178, 240, -8], [117, 5, 7, 142, 170, 9], [136, 8, 12, 138, 192, 1], [165, 9, 13, 98, 144, 3], [184, 6, 9, 68, 94, 9]];
  const castle = (u, dz = 1) => {
    const arch = (w, h, z0, z1, m) => {
        const o = [[-w / 2, 0], [w / 2, 0]];
        for (let i = 0; i <= 10; i++) {
          const a = i / 10 * PI;
          o.push([w / 2 * cos(a), h - w / 2 + w / 2 * sin(a)]);
        }
        loft([z0, z1].map(z => o.map(([x, y]) => [x, y, z])), m, {
          crease: 40
        });
      },
      B = (x0, x1, y0, y1, z0, z1, m, r = .5) => put([Mv((x0 + x1) / 2 - 100, (y0 + y1) / 2, (z0 + z1) / 2)], () => box(x1 - x0, y1 - y0, z1 - z0, m, r, {
        s: 2,
        b: 1
      }));
    put([Mv(0, -.0030, -.002 * dz)], () => slab(206 * u, .006, 50 * u * dz, .010, .0018, 'oak', {
      s: 8,
      b: 3
    }));
    put([SC(u, u, u * dz)], () => {
      // 建物・城壁・門のまわり
      B(56, 144, 0, 120, -20, 7, 'caW');
      B(54.8, 145.2, 113, 116, -21, 8.2, 'caS');
      B(12, 188, 0, 50, -15, 10, 'caW');
      B(11, 189, 43.5, 46, -16, 11, 'caS');
      B(84, 116, 0, 56, 6, 16, 'caW');
      B(83, 117, 49, 51.5, 6, 17, 'caS');
      B(83, 117, 0, 3, 6, 17, 'caS');
      const mer = (x0, x1, y, z) => {
        const n = Math.round((x1 - x0) / 7.2);
        for (let i = 0; i < n; i++) {
          const x = x0 + (i + .5) * (x1 - x0) / n;
          B(x - 2, x + 2, y - .5, y + 4.4, z - 2.4, z, 'caW', .35);
        }
      };
      mer(57, 143, 120, 7);
      mer(57, 143, 120, -17.6);
      mer(24, 82, 50, 10);
      mer(118, 176, 50, 10);
      mer(84, 116, 56, 16);
      for (const [x, r, R, h, a, z] of TW) put([Mv(x - 100, 0, z)], () => {
        const tu = r === 5;
        lathe(tu ? [[0, 104], [1.2, 106], [r, 116], [r, h - 8], [r + 1, h - 6], [r + 1, h - .3], [r, h]] : [[r, 0], [r, h * .52 - 1], [r + .7, h * .52 - .6], [r + .7, h * .52 + .9], [r, h * .52 + 1.3], [r, h - 9], [r + 1.3, h - 6], [r + 1.3, h - .3], [r, h]], 'caW', {
          n: 36,
          crease: 35
        });
        const H = a - h,
          K = Math.max(5, Math.round(H / 4.6)),
          pr = [[r, h - .2], [R, h - .2], [R, h + .5]];
        for (let k = 0; k < K; k++) {
          const f = k / K,
            g = (k + 1) / K;
          pr.push([R * (1 - f) + (k ? .12 : 0), h + .5 + (H - .5) * f + (k ? .06 : 0)]);
          pr.push([max(.3, R * (1 - g) + .42), h + .5 + (H - .5) * g]);
        }
        pr.push([0, a]);
        lathe(pr, 'caR', {
          n: 40,
          crease: 22,
          bot: false
        });
        lathe([[.9, a - 3], [1.0, a - .4], [1.9, a + .9], [1.9, a + 1.9], [.8, a + 3.2], [.42, a + 4], [.34, x === 100 ? a + 13 : a + 8], [0, x === 100 ? a + 13.4 : a + 8.4]], 'brass', {
          n: 16
        });
        lathe([[R + .15, h - .5], [R + .5, h - .1], [R + .5, h + .7], [R + .1, h + 1.1]], 'brass', {
          n: 40,
          bot: false,
          top: false
        });
      });
      put([Mv(0, 0, -8)], () => emit([[.3, 252, 0], [11.5, 248.6, .7], [.3, 245, 0], [6, 250.2, .9], [6, 246.8, .9]], [[0, 3, 4], [0, 4, 2], [3, 1, 4]], 'caF'));
      // 窓・丸い窓・門
      const win = (x, y, w, h, z) => put([Mv(x - 100, y, z)], () => {
        arch(w + 2.2, h + 2.2, -2.5, .55, 'brass');
        put([Mv(0, .9, 0)], () => arch(w, h - .4, -2, .85, 'caG'));
        B(100 - w / 2 - 1.8, 100 + w / 2 + 1.8, -1.2, .2, -2, 1.5, 'caS', .2);
        B(99.75, 100.25, .8, h + .4, .7, 1.1, 'brass', .1);
        B(100 - w / 2, 100 + w / 2, h * .48, h * .48 + .5, .7, 1.1, 'brass', .1);
      });
      win(100, 146, 8, 12, 4);
      for (const q of [-1, 1]) {
        win(100 + q * 36, 106, 6, 10, 9);
        win(100 + q * 65, 68, 6, 10, 12);
        win(100 + q * 17, 84, 6, 10, 7);
      }
      put([Mv(0, 100, 7), UP], () => {
        lathe([[8.2, -1], [8.4, .8], [7.6, 1.5], [6.2, 1.4], [6, .5]], 'brass', {
          n: 40,
          bot: false,
          top: false
        });
        lathe([[6.2, .7], [0, .75]], 'caG', {
          n: 32,
          bot: false
        });
      });
      for (const a of [0, 45, 90, 135]) put([Mv(0, 100, 7.9), RZ(a * D)], () => box(12.4, .5, .5, 'brass', .1, {
        s: 1,
        b: 1
      }));
      put([Mv(0, 0, 16)], () => {
        arch(26, 35, -2, .9, 'caS');
        arch(23.4, 33, -2, 1.25, 'brass');
        arch(21, 31.2, -2, 1.5, 'caD');
        for (const x of [-7, -3.5, 0, 3.5, 7]) B(100 + x - .3, 100 + x + .3, 0, 20 + Math.sqrt(max(0, 110 - x * x)), 1.3, 2.0, 'brass', .1);
        for (const y of [8, 15, 22]) B(90.2, 109.8, y - .3, y + .3, 1.3, 2.0, 'brass', .1);
      });
      // 足もとの木立
      for (const [x, r] of [[14, 5], [22, 6.5], [31, 5], [40, 7], [50, 5.6], [60, 6.8], [70, 5], [77, 6], [123, 6], [130, 5], [140, 6.8], [150, 5.6], [160, 7], [169, 5], [178, 6.5], [186, 5]]) put([Mv(x - 100, r * .72, 15.5 + x % 3)], () => ball(r, r * .95, r * .8, 'caT', 14));
    });
  };

  // ヘッドホン（WH-1000XM5 の三面の写真から取った寸法。ロゴの代わりに名前）

  const EA = .0435,
    EB = .0515,
    egg = (i, y, q, j = i) => {
      const a = EA - i,
        b = EB - j,
        n = 2 / 2.42;
      return Array.from({
        length: 64
      }, (_, k) => {
        const t = k / 64 * TAU,
          c = cos(t),
          s = sin(t),
          x = Math.sign(c) * a * Math.pow(Math.abs(c), n),
          z = Math.sign(s) * b * Math.pow(Math.abs(s), n);
        return [x - q * .14 * z, y, z];
      });
    };

  // カップ：y=0 が耳あての面、上（+y）へ向かってすぼまる。−z が頭の側
  const cup = (q, k) => {
    const S = 'x' + k + 'S',
      P = 'x' + k + 'P',
      L = 'x' + k + 'L';
    loft([[.0024, .0189], [.0008, .0174], [.0002, .0138], [.0006, .0092], [.0024, .0048], [.0056, .0017], [.0098, .0003], [.0138, .0004], [.0176, .0022], [.0203, .0060], [.0214, .0110], [.0217, .0168]].map(([i, y]) => egg(i, y, q)), L, {
      top: false,
      bot: false,
      crease: 80
    });
    loft([egg(.0217, .0168, q), egg(.0300, .0172, q)], 'felt', {
      bot: false
    });
    loft([[.0050, .0184], [.0014, .0186], [.0003, .0194], [0, .0204], [0, .0214], [.0006, .0217], [.0006, .0223], [0, .0226], [0, .0240], [.0004, .0250], [.0018, .0270], [.0050, .0309], [.0088, .0357], [.0126, .0405], [.0146, .0431], [.0153, .0440], [.0158, .0444], [.0161, .0443]].map(([i, y]) => egg(i, y, q, i * 1.24)), S, {
      top: false,
      bot: false,
      crease: 50
    });
    loft([[.0161, .0443], [.0164, .0446], [.0172, .0448], [.0220, .0449]].map(([i, y]) => egg(i, y, q, i * 1.24)), P, {
      bot: false,
      crease: 60
    });
    const rim = (i, z) => -q * (EA - i) * Math.pow(max(0, 1 - Math.pow(Math.abs(z) / (EB - i * 1.24), 2.42)), 1 / 2.42) - q * .14 * z,
      on = (i, y, z, len, th, m) => {
        const a = [rim(i, z - len / 2), y, z - len / 2],
          b = [rim(i, z + len / 2), y, z + len / 2],
          c = [rim(i, z) - q * .0002, y, z];
        tube([a, c, b], th, m, {
          n: 8,
          up: [0, 1, 0]
        });
      };
    on(-.0001, .0232, .007, .0064, .00062, 'brass');
    on(.0032, .0288, -.015, .0070, .00058, 'felt');
  };

  // 軸：a（カップ側）→ b（バンド側）。up はカップの外を向く方向
  const arm = (a, b, up, k) => {
    const S = 'x' + k + 'S',
      Z = nm(sub(b, a)),
      X = nm(cr(up, Z)),
      Y = cr(Z, X),
      l = Math.hypot(...sub(b, a)),
      M = [X[0], Y[0], Z[0], a[0], X[1], Y[1], Z[1], a[1], X[2], Y[2], Z[2], a[2]];
    put([M], () => {
      put([Mv(0, 0, l / 2)], () => slab(.0126, .0088, l, .0030, .0026, S, {
        s: 5,
        b: 4
      }));
      put([Mv(0, -.0016, l / 2 - .0009)], () => slab(.0136, .0036, l * .98, .0036, .0014, 'x' + k + 'G', {
        s: 5,
        b: 2
      }));
      put([Mv(0, .00450, l * .40), RX(-PI / 2), RZ(PI / 2)], () => quad(.0135, .0028, 'x' + k + 'N'));
    });
  };

  // 革のバンド：path の点にそって、幅 2hw・厚み 2ht の角の丸い断面。はしは丸める
  const band = (path, up, k, hw = .0097, ht = .0082) => {
    const N = path.length,
      L = 'x' + k + 'L',
      n = 28,
      len = [0];
    for (let i = 1; i < N; i++) len.push(len[i - 1] + Math.hypot(...sub(path[i], path[i - 1])));
    const T = len[N - 1],
      seams = [[], []];
    const g = path.map((p, i) => {
      const t = nm(sub(path[min(N - 1, i + 1)], path[max(0, i - 1)])),
        U = nm(cr(t, cr(up, t))),
        W = cr(t, U),
        e = min(len[i], T - len[i]),
        s = e < .0046 ? .70 + .30 * Math.sqrt(max(0, 1 - (1 - e / .0046) ** 2)) : 1,
        gr = e > .0112 && e < .0122 ? .955 : 1;
      if (e > .012) for (const q of [0, 1]) seams[q].push([0, 1, 2].map(j => p[j] + U[j] * (q ? 1 : -1) * hw - W[j] * ht * .22));
      return Array.from({
        length: n
      }, (_, j) => {
        const a = -j / n * TAU,
          c = cos(a),
          d = sin(a),
          x = Math.sign(c) * Math.pow(Math.abs(c), 2 / 2.7) * hw * s * gr,
          y = Math.sign(d) * Math.pow(Math.abs(d), 2 / 2.5) * ht * s * gr;
        return [0, 1, 2].map(m => p[m] + U[m] * x + W[m] * y);
      });
    });
    loft(g, L, {
      crease: 60
    });
    for (const q of seams) tube(q, .00030, 'x' + k + 'D', {
      n: 5
    });
  };
  const arcB = f => {
    const o = [],
      w = .0775,
      h = .0857,
      sm = [0, .0006, .0016, .003, .0046, .008, .0113, .0121];
    for (const s of sm) o.push([w, s]);
    for (let i = 1; i < 60; i++) {
      const a = PI * i / 60,
        c = cos(a),
        y = .0125 + (h - .0125) * Math.pow(sin(a), 2 / 2.12);
      o.push([Math.sign(c) * w * Math.pow(Math.abs(c), 2 / 2.12), y]);
    }
    for (const s of sm.slice().reverse()) o.push([-w, s]);
    return o.map(f);
  };

  // 台に掛けた形（バンドのはしが y=0）
  const headsUp = k => {
    band(arcB(([x, y]) => [x, y, 0]), [0, 0, 1], k);
    for (const s of [-1, 1]) {
      const A = [s * .8746, -.4848],
        Lz = [-s * .4848, -.8746];
      tube([[s * .0775, .002, 0], [s * .0778, -.0125, 0]], .0052, 'x' + k + 'S', {
        n: 18,
        up: [0, 0, 1],
        sx: 1.1,
        sy: .82
      });
      arm([s * .0846, -.0368, 0], [s * .0777, -.0085, 0], [s, -.2, 0], k);
      put([[0, A[0], Lz[0], s * .0291, 0, A[1], Lz[1], -.0439, -s, 0, 0, 0]], () => cup(s, k));
    }
  };

  // 机に平らに置いた形（カップの面が上。z=0 がカップの中心）

  {}
  const gear = (r, h, n, m, a = .0004, b = .0008) => {
    const N = n * 4,
      ol = q => Array.from({
        length: N
      }, (_, j) => {
        const t = j / N * TAU,
          R = r + q + (j % 4 < 2 ? a : -a) / 2;
        return [R * cos(t), R * sin(t)];
      });
    loft([[-h / 2, -b], [-h / 2 + b, 0], [h / 2 - b, 0], [h / 2, -b]].map(([y, q]) => ol(q).map(([x, z]) => [x, y, z])), m, {
      crease: 25
    });
  };
  const disc = (r, m, n = 40) => {
    const P = [[0, 0, 0]],
      uv = [[.5, .5]],
      F = [];
    for (let i = 0; i < n; i++) {
      const a = i / n * TAU;
      P.push([r * cos(a), r * sin(a), 0]);
      uv.push([.5 + .5 * cos(a), .5 - .5 * sin(a)]);
      F.push([0, i + 1, (i + 1) % n + 1]);
    }
    emit(P, F, m, {
      uv
    });
  };

  // カメラ（前が +z、胴のまんなかが原点）
  const camera = (k = 1) => put([SC(k)], () => {
    const LX = .004;
    slab(.1260, .0460, .0360, .0130, .0008, 'leat', {
      s: 8,
      b: 2
    });
    for (const y of [-.0229, .0229]) put([Mv(0, y, 0)], () => slab(.1263, .0009, .0363, .0130, .0003, 'black', {
      s: 8,
      b: 1
    }));
    put([Mv(0, -.0272, 0)], () => slab(.1266, .0086, .0368, .0132, .0020, 'alu', {
      s: 8,
      b: 3
    }));
    put([Mv(0, .0325, 0)], () => slab(.1266, .0190, .0368, .0132, .0028, 'alu', {
      s: 8,
      b: 4
    }));
    loft([[.0400, .0225, .0184, .0040], [.0440, .0215, .0184, .0040], [.0505, .0182, .0168, .0040], [.0553, .0128, .0140, .0036], [.0566, .0112, .0126, .0032], [.0570, .0098, .0114, .0028]].map(([y, w, d, R]) => rrect(w, d, R, 4).map(([x, z]) => [x + LX, y, z])), 'alu', {
      crease: 34
    });
    put([Mv(LX, .0471, .0179), RX(-13.6 * D)], () => quad(.0262, .0056, 'hump'));
    put([Mv(LX, .0574, -.0010)], () => box(.0184, .0014, .0170, 'aluD', .0004));
    for (const s of [-1, 1]) {
      put([Mv(LX + s * .0082, .0588, -.0010)], () => box(.0016, .0026, .0170, 'alu', .0003, {
        s: 1,
        b: 1
      }));
      put([Mv(LX + s * .0070, .0602, -.0010)], () => box(.0040, .0008, .0170, 'alu', .0003, {
        s: 1,
        b: 1
      }));
    }
    put([Mv(.0450, .0462, -.0010)], () => {
      gear(.0100, .0084, 40, 'alu');
      put([Mv(0, .00425, 0), RX(-PI / 2), RZ(1.4)], () => disc(.0091, 'dial'));
    });
    put([Mv(.0300, .0428, .0070)], () => {
      lathe([[.0070, -.002], [.0070, .0014], [.0062, .0020], [.0052, .0016]], 'alu', {
        n: 36,
        bot: false
      });
      lathe([[.0045, 0], [.0045, .0040], [.0041, .0047], [.0028, .0046], [0, .0040]], 'orange', {
        n: 30,
        bot: false
      });
    });
    put([Mv(-.0440, .0447, -.0010)], () => {
      gear(.0118, .0056, 46, 'black');
      put([Mv(0, .0042, 0)], () => cyl(.0092, .0036, 'alu', .0009, {
        n: 40
      }));
      put([Mv(0, .0066, 0), RY(.5)], () => {
        box(.0160, .0014, .0036, 'alu', .0006);
        put([Mv(.0066, .0020, 0)], () => cyl(.0021, .0034, 'black', .0006, {
          n: 18
        }));
      });
    });
    put([Mv(-.0520, -.0002, .0180)], () => slab(.0172, .0438, .0150, .0072, .0030, 'leat', {
      s: 7,
      b: 3
    }));
    put([Mv(.0480, .0330, .0184), UP], () => {
      lathe([[.0046, -.001], [.0046, .0006], [.0040, .0009], [.0036, .0003]], 'alu', {
        n: 28,
        bot: false,
        top: false
      });
      lathe([[.0037, .0004], [0, .0006]], 'blackG', {
        n: 24,
        bot: false
      });
    });
    put([Mv(.0420, -.0120, .0180), UP], () => lathe([[.0036, -.001], [.0036, .0020], [.0030, .0026], [0, .0026]], 'alu', {
      n: 26,
      bot: false
    }));
    for (const s of [-1, 1]) {
      put([Mv(s * .0636, .0330, 0), RZ(-s * PI / 2)], () => cyl(.0032, .0024, 'alu', .0006, {
        n: 20
      }));
      tube(Array.from({
        length: 22
      }, (_, i) => {
        const a = i / 22 * TAU;
        return [s * (.0668 + .0040 * cos(a)), .0310 + .0050 * sin(a), 0];
      }), .00062, 'steel', {
        n: 8,
        closed: 1,
        up: [0, 0, 1]
      });
    }
    // レンズ
    put([Mv(LX, .0010, .0178), UP], () => {
      const band_ = (r, y0, y1, m) => surf(72, 1, (u, v) => {
          const a = (.5 - u) * TAU;
          return [r * sin(a), y1 - v * (y1 - y0), -r * cos(a)];
        }, m, {
          img: 1
        }),
        L = (p, m) => lathe(p, m, {
          n: 72,
          bot: false,
          top: false,
          crease: 32
        });
      L([[.0330, -.001], [.0330, .0022], [.0322, .0030], [.0300, .0032]], 'alu');
      L([[.0300, .0028], [.0300, .0060], [.0306, .0066], [.0306, .0070]], 'lensB');
      band_(.0306, .0070, .0136, 'aper');
      put([Mv(0, .0153, 0)], () => gear(.0308, .0034, 66, 'lensB', .0008, .0004));
      L([[.0296, .0166], [.0296, .0182]], 'lensB');
      put([Mv(0, .0260, 0)], () => gear(.0322, .0156, 48, 'rubber', .0012, .0007));
      L([[.0318, .0338], [.0314, .0344]], 'lensB');
      band_(.0314, .0344, .0398, 'dist');
      L([[.0314, .0398], [.0322, .0406], [.0322, .0470], [.0317, .0478], [.0298, .0480], [.0292, .0474], [.0288, .0462], [.0284, .0462], [.0282, .0450], [.0276, .0448], [.0274, .0440]], 'lensB');
      {
        const n = 72,
          P = [],
          uv = [],
          F = [];
        for (const [r, y] of [[.0275, .0440], [.0202, .0428]]) for (let i = 0; i < n; i++) {
          const a = i / n * TAU,
            x = r * cos(a),
            z = r * sin(a);
          P.push([x, y, z]);
          uv.push([.5 + x / .055, .5 + z / .055]);
        }
        for (let i = 0; i < n; i++) {
          const j = (i + 1) % n;
          F.push([i, i + n, j], [j, i + n, j + n]);
        }
        emit(P, F, 'lring', {
          uv
        });
      }
      L([[.0202, .0428], [.0200, .0410], [.0192, .0398]], 'black');
      lathe([[.0196, .0396], [.0160, .0424], [.0118, .0443], [.0070, .0455], [0, .0460]], 'lens', {
        n: 56,
        bot: false
      });
      put([Mv(0, .0046, -.0301)], () => ball(.0017, .0017, .0009, 'redD', 14));
      put([Mv(0, .0176, -.0297)], () => box(.0006, .0014, .0006, 'white', .0001, {
        s: 1,
        b: 1
      }));
    });
  });

  // ゲームのコントローラー（上が +y、手前が +z。いちばん低い所が y=-.019）
  const pad = m => {
    const W = .0795,
      v3 = L => spline(L.map(([x, z]) => [x, z, 0]), 14),
      at_ = S => x => {
        let i = 0;
        while (i < S.length - 2 && S[i + 1][0] < x) i++;
        const t = max(0, min(1, (x - S[i][0]) / max(1e-6, S[i + 1][0] - S[i][0])));
        return S[i][1] + (S[i + 1][1] - S[i][1]) * t;
      },
      zt = at_(v3([[0, -.0290], [.026, -.0302], [.048, -.0322], [.0640, -.0268], [.0740, -.0090], [W, .0150]])),
      zb = at_(v3([[0, .0262], [.0200, .0268], [.0345, .0322], [.0450, .0450], [.0540, .0590], [.0635, .0640], [.0725, .0570], [.0775, .0390], [W, .0150]])),
      sm = (a, b, x) => {
        x = max(0, min(1, (x - a) / (b - a)));
        return x * x * (3 - 2 * x);
      };
    const sec = x => {
        const a = Math.abs(x),
          t = zt(a),
          b = zb(a);
        return [(t + b) / 2, (b - t) / 2, (.0142 + .0020 * sm(.015, .055, a)) * Math.pow(max(0, 1 - Math.pow(a / W, 4.5)), 1 / 2.2)];
      },
      dr = z => .0120 * Math.pow(max(0, (z - .012) / .05), 1.6),
      P = (x, f) => {
        const [c, h, y] = sec(x),
          C = cos(f),
          S = sin(f),
          z = c + h * Math.sign(C) * Math.pow(Math.abs(C), 2 / 2.7);
        return [x, y * Math.sign(S) * Math.pow(Math.abs(S), 2 / 2.5) - dr(z), z];
      };
    let lo = 0;
    for (let i = 0; i < 60; i++) for (let j = 0; j < 40; j++) lo = min(lo, P(W * sin(i / 60 * PI / 2), j / 40 * TAU)[1]);
    const ty = (x, z) => {
      const [c, h, y] = sec(x),
        q = min(1, Math.pow(Math.abs(z - c) / h, 2.7 / 2));
      return y * Math.pow(Math.sqrt(max(0, 1 - q * q)), 2 / 2.5) - dr(z);
    };
    put([Mv(0, -.019 - lo, 0)], () => {
      surf(84, 48, (u, v) => P(W * sin((u - .5) * PI), v * TAU), m, {
        cv: 1
      });
      const on = (x, z, dy, fn) => {
        const e = .002,
          a = Math.atan2(ty(x, z + e) - ty(x, z - e), 2 * e),
          b = Math.atan2(ty(x + e, z) - ty(x - e, z), 2 * e);
        put([Mv(x, ty(x, z) + dy, z), RZ(b), RX(-a)], fn);
      };
      for (const s of [-1, 1]) {
        on(s * .0262, .0128, 0, () => {
          lathe([[.0142, -.004], [.0142, .0016], [.0134, .0024], [.0120, .0018], [.0085, .0012], [0, .0010]], 'black', {
            n: 40,
            bot: false
          });
          put([Mv(0, .0008, 0)], () => lathe([[.0062, -.001], [.0054, .0040], [.0062, .0052], [.0092, .0062], [.0098, .0072], [.0098, .0094], [.0091, .0102], [.0078, .0098], [.0050, .0089], [0, .0086]], 'rubber', {
            n: 40,
            bot: false
          }));
        });
        put([Mv(s * .0480, .0052, -.0318), RY(-s * 13 * D)], () => slab(.0340, .0070, .0098, .0040, .0026, 'black', {
          s: 5,
          b: 3
        }));
        put([Mv(s * .0500, -.0052, -.0330), RY(-s * 13 * D)], () => ball(.0155, .0078, .0085, 'black', 22, .8));
        on(s * .0290, -.0190, .0002, () => slab(.0032, .0014, .0068, .0016, .0005, 'gray'));
      }
      on(.0512, -.0062, 0, () => {
        [[0, 1], [1, 0], [-1, 0], [0, -1]].forEach(([a, b], i) => put([Mv(a * .0096, 0, b * .0096)], () => {
          lathe([[.0047, -.003], [.0047, .0016], [.0043, .0023], [0, .0024]], 'black', {
            n: 24,
            bot: false
          });
          put([Mv(0, .00246, 0), RX(-PI / 2)], () => quad(.0048, .0048, 'abxy', {
            uv: [[i / 4, 1], [i / 4 + .25, 1], [i / 4 + .25, 0], [i / 4, 0]]
          }));
        }));
      });
      on(-.0512, -.0062, .0004, () => {
        box(.0258, .0036, .0082, 'black', .0012, {
          s: 3,
          b: 3
        });
        box(.0082, .0036, .0258, 'black', .0012, {
          s: 3,
          b: 3
        });
        lathe([[.0030, .0017], [.0018, .0013], [0, .0012]], 'black', {
          n: 18,
          bot: false
        });
      });
      on(0, -.0128, .0001, () => slab(.0400, .0018, .0220, .0038, .0007, 'grayL', {
        s: 5
      }));
      on(0, .0072, .0002, () => cyl(.0042, .0016, 'black', .0005, {
        n: 24
      }));
    });
  };

  // 角の丸い平らな面（絵を貼れる。+z を向く）
  const face = (w, h, R, m, n = 8) => {
    const o = rrect(w / 2, h / 2, R, n),
      P = o.map(([a, b]) => [a, b, 0]),
      F = [];
    for (let i = 1; i < P.length - 1; i++) F.push([0, i, i + 1]);
    emit(P, F, m, {
      uv: o.map(([a, b]) => [a / w + .5, .5 - b / h])
    });
  };

  // 板を1枚わたす（a→b は [y,z]）
  const seg = (a, b, w, t, m) => {
    const y = b[0] - a[0],
      z = b[1] - a[1];
    put([Mv(0, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2), RX(Math.atan2(z, y))], () => box(w, Math.hypot(y, z) + t * .6, t, m, .0007));
  };

  // 3台とも黒（本人の色）。iPhone はほとんど黒のアルミ、Fold はつや消しの黒、Xiaomi は細かい粒の入った濃いグレー

  // 寄ったときに全部入るかを見るための角（部屋の中の位置）。4=スマホ3台 5=ノートPC
  live.box = {
    4: [],
    5: []
  };
  const bxp = (k, L) => {
    for (const [x, y, z] of L) live.box[k].push([0, 1, 2].map(i => +(M0[i * 4] * x + M0[i * 4 + 1] * y + M0[i * 4 + 2] * z + M0[i * 4 + 3]).toFixed(4)));
  };

  // Xiaomi 17 Ultra（162.9×77.6×8.29mm）。背面が +z、中心が原点
  const xiaomi = () => {
    for (const s of [-1, 1]) bxp(4, [[s * .0392, -.0815, 0], [s * .0392, .0815, 0]]);
    put([UP], () => slab(.0776, .0083, .1629, .0096, .0015, 'xiaM', {
      s: 10,
      b: 4
    }));
    put([Mv(0, 0, .00422)], () => face(.0752, .1605, .0084, 'xback'));
    put([Mv(0, 0, -.00422)], () => face(.0752, .1605, .0084, 'blackG'));
    for (const [y, l] of [[.0335, .0230], [.0090, .0115]]) put([Mv(-.0391, y, 0), RZ(PI / 2), RX(PI / 2)], () => slab(l, .0011, .0030, .0005, .0004, 'xiaM', {
      s: 2,
      b: 2
    }));
    put([Mv(0, .0445, .0042), UP], () => {
      const L = (p, m, n = 96) => lathe(p, m, {
        n,
        bot: false,
        top: false,
        crease: 30
      });
      L([[.0306, -.0002], [.0306, .0006], [.0301, .0010]], 'xiaM');
      put([Mv(0, .0017, 0)], () => gear(.0299, .0016, 96, 'ringM', .00035, .0003));
      L([[.0296, .0024], [.0302, .0026], [.0302, .0029], [.0296, .0031]], 'ringR');
      L([[.0298, .0030], [.0295, .0033], [.0288, .0037], [.0277, .0038], [.0270, .0035], [.0267, .0028]], 'ringM');
      lathe([[.0267, .0028], [.0262, .0034], [.0250, .0038], [.0200, .0041], [.0100, .0043], [0, .0043]], 'blackG', {
        n: 96,
        bot: false
      });
      for (const [x, y, r] of [[-.0137, .0071, .0088], [.0149, .0053, .0086], [-.0071, -.0176, .0060], [.0110, -.0163, .0054]]) put([Mv(x, .0037, -y)], () => {
        const q = r * .80;
        lathe([[r, 0], [r, .0009], [r - .0004, .0012], [q + .0004, .0012], [q, .0008]], 'lensM', {
          n: 48,
          bot: false,
          top: false,
          crease: 30
        });
        lathe([[q, .0008], [q * .90, .0003], [q * .62, .0002]], 'black', {
          n: 44,
          bot: false,
          top: false
        });
        lathe([[q * .64, .0002], [q * .40, .0007], [0, .0009]], 'lens', {
          n: 36,
          bot: false
        });
      });
      for (const x of [-.0024, .0024]) put([Mv(x, .0040, -.0212)], () => cyl(.0017, .0006, 'whiteG', .0002, {
        n: 20
      }));
    });
  };

  // スマホを立てる台（曲げた金属の板）。th=うしろへ倒す角度、fn=のせる物（下のはしが原点、画面のある側が -z）
  const stand = (th, fn) => {
    const B = [.0150, .0140],
      u = [cos(th), -sin(th)],
      n = [sin(th), cos(th)],
      at = (a, b) => [B[0] + u[0] * a + n[0] * b, B[1] + u[1] * a + n[1] * b];
    put([Mv(0, .0025, -.0100)], () => slab(.066, .005, .078, .013, .0018, 'alu', {
      s: 6
    }));
    seg(at(-.0016, -.0062), at(-.0016, .0078), .046, .0022, 'alu');
    seg(at(-.0016, .0072), at(.0058, .0072), .046, .0022, 'alu');
    seg(at(-.0016, -.0060), at(.0800, -.0060), .046, .0022, 'alu');
    seg(at(.0500, -.0065), [.0045, -.0420], .040, .0022, 'alu');
    put([Mv(0, B[0], B[1]), RX(-th)], fn);
  };

  // Galaxy Z Fold7（開いて 158.4×143.2×4.2mm）。内側の画面が +z、折り目の下のはしが原点。b=片側の傾き
  const fold7 = b => {
    live.fold = [];
    for (const s of [-1, 1]) put([Mv(0, .0792, 0), RY(-s * b)], () => {
      const W = .0716,
        H = .1584;
      bxp(4, [[s * W, H / 2, 0], [s * W, -H / 2, 0]]);
      put([Mv(s * W / 2, 0, -.0021), UP], () => slab(W, .0042, H, .0036, .0010, 'foldM', {
        s: 6,
        b: 3
      }));
      put([Mv(s * W / 2, 0, -.00422), RY(PI)], () => face(W - .0022, H - .0022, .0028, 'foldB'));
      put([Mv(s * (W / 2 - .0002), 0, .00004)], () => face(W - .0012, H - .0016, .0030, 'blackG'));
      put([Mv(s * .0340, 0, .0003)], () => {
        put([Mv(s * .00008, 0, 0)], () => live.fold.push({
          m: M0.slice(),
          w: .06786,
          h: .1510
        }));
        quad(.0680, .1510, 'foldS');
      });
      if (s > 0) {
        put([Mv(.0560, .0465, -.0054), UP], () => slab(.0185, .0026, .0500, .0092, .0008, 'foldB', {
          s: 8,
          b: 2
        }));
        for (const y of [-.0155, 0, .0155]) put([Mv(.0560, .0465 + y, -.0068), RX(-PI / 2)], () => {
          cyl(.0074, .0024, 'lensM', .0005, {
            n: 36
          });
        });
      }
      if (s < 0) {
        put([Mv(-W / 2, 0, -.0044), RY(PI)], () => face(W - .0040, H - .0060, .0030, 'blackG'));
      }
    });
    put([Mv(0, .0792, -.0032)], () => cyl(.0036, .1580, 'foldM', .0004, {
      n: 20
    }));
  };

  // ROG Zephyrus G14（311×220mm、14インチ 16:10）。数字は真上から見た写真の位置（1408 = 1m）。ロゴは入れない
  const G4 = {
    r: [[271, 286, [['esc', 112, 136], ...Array.from({
      length: 12
    }, (_, i) => ['F' + (i + 1), 149 + i * 26.6, 173 + i * 26.6]), ['del', 470, 494]]], [289, 311, [['`', 112, 131], ...[...'1234567890-='].map((c, i) => [c, 134 + i * 26.7, 157.5 + i * 26.7]), ['⌫', 455, 494]]], [314, 337, [['tab', 112, 144], ...[...'QWERTYUIOP[]'].map((c, i) => [c, 147 + i * 26.7, 170.6 + i * 26.7]), ['\\', 468, 494]]], [340, 363, [['caps', 112, 150], ...[...'ASDFGHJKL;\''].map((c, i) => [c, 153 + i * 26.7, 176.6 + i * 26.7]), ['enter', 448, 494]]], [366, 388, [['shift', 112, 163], ...[...'ZXCVBNM,./'].map((c, i) => [c, 166 + i * 26.7, 189.6 + i * 26.7]), ['shift', 434, 494]]], [391, 414, [['ctrl', 112, 137], ['fn', 140, 164], ['win', 167, 190], ['alt', 193, 217], ['', 220, 352], ['alt', 355, 378], ['ctrl', 381, 405]]], [403.5, 414, [['←', 408, 435], ['↓', 438, 464], ['→', 467, 494]]], [391, 401.500, [['↑', 438, 464]]], [251, 264, [['−', 149, 173], ['+', 176, 200], ['mic', 203, 227], ['•', 230, 254]]]]
  };
  const g14 = () => {
    const X = x => (x - 303) / 1408,
      Z = y => (y - 380) / 1408,
      top = .0056;
    for (const s of [-1, 1]) bxp(5, [[s * .1555, 0, .1099], [s * .1555, 0, -.1099]]);
    slab(.311, .0112, .2197, .0112, .0026, 'g14', {
      s: 8,
      b: 4
    });
    put([Mv(0, -.0060, 0)], () => slab(.286, .0014, .196, .010, .0004, 'black', {
      s: 4,
      b: 1
    }));
    put([Mv(0, top - .0001, Z(342))], () => slab(.3055, .0004, .1062, .0022, .0001, 'g14p', {
      s: 2,
      b: 1
    }));
    put([Mv(0, top + .00015, Z(342))], () => slab(.2730, .0002, .1040, .0018, 0, 'black', {
      s: 2
    }));
    for (const s of [-1, 1]) put([Mv(s * .14590, top + .0003, Z(342)), RX(-PI / 2)], () => quad(.0128, .1040, 'g14s'));
    for (const [a, b, r] of G4.r) for (const [t, p, q] of r) put([Mv(X((p + q) / 2), top, Z((a + b) / 2))], () => {
      const w = (q - p) / 1408,
        d = (b - a) / 1408;
      put([Mv(0, .0007, 0)], () => slab(w, .0014, d, .0016, .0003, 'g14c', {
        s: 1,
        b: 1
      }));
      put([Mv(0, .00142, 0), RX(-PI / 2)], () => quad(w - .0012, d - .0012, 'g14k', {
        uv: [[0, 1], [1, 1], [1, 0], [0, 0]].map(([u, v]) => [(p + (q - p) * u - 112) / 382, (a + (b - a) * v - 249) / 166.087])
      }));
    });
    put([Mv(X(455), top + .0002, Z(255))], () => {
      cyl(.0080, .0008, 'g14p', .0003, {
        n: 6
      });
    });
    put([Mv(0, top + .00005, Z(475))], () => slab(.1275, .0003, .0776, .0030, .0001, 'g14p', {
      s: 3,
      b: 1
    }));
    for (const [w, d, x, z] of [[.1283, .0004, 0, Z(475) - .0390], [.0004, .0780, -.0640, Z(475)], [.0004, .0780, .0640, Z(475)]]) put([Mv(x, top + .0001, z)], () => box(w, .0002, d, 'black', 0, {
      s: 1,
      b: 1
    }));
    put([Mv(0, .0030, -.1065)], () => box(.262, .0046, .0060, 'black', .001));
    put([Mv(0, .0068, -.1075), RX(-19 * D)], () => put([Mv(0, .1075, 0), UP], () => {
      for (const s of [-1, 1]) bxp(5, [[s * .1555, 0, -.1060]]);
      slab(.311, .0046, .2120, .0112, .0017, 'g14', {
        s: 8,
        b: 3
      });
      put([Mv(0, .0024, 0)], () => slab(.3076, .0003, .2086, .0098, .0001, 'blackG', {
        s: 6,
        b: 1
      }));
      put([Mv(0, .0027, -.1008)], () => cyl(.0013, .0002, 'lens', .0001, {
        n: 14
      }));
      live.laptop = {
        m: mul(M0, mul(Mv(0, .0028, -.0032), RX(-PI / 2))),
        w: .3016,
        h: .1885
      };
      put([Mv(0, .0028, -.0032), RX(-PI / 2)], () => quad(.3016, .1885, 'foldS'));
    }));
  };

  // ---- 部屋の箱
  const X = 2.4,
    H = 2.6,
    Z0 = -2,
    Z1 = 3.3;
  const wn = {
    z0: -1.12,
    z1: 1.1,
    y0: .66,
    y1: 2.3
  }; // 窓
  const poly = (p, m, o) => emit(p, [[0, 1, 2], [0, 2, 3]], m, o);
  poly([[-X, 0, Z0], [X, 0, Z0], [X, 0, Z1], [-X, 0, Z1]], 'floor', {
    grain: 'z'
  });
  poly([[-X, H, Z0], [X, H, Z0], [X, H, Z1], [-X, H, Z1]], 'ceil');
  poly([[-X, 0, Z0], [X, 0, Z0], [X, H, Z0], [-X, H, Z0]], 'wall');
  poly([[X, 0, Z0], [X, 0, Z1], [X, H, Z1], [X, H, Z0]], 'wall');
  poly([[-X, 0, Z1], [X, 0, Z1], [X, H, Z1], [-X, H, Z1]], 'wall');
  {
    const w = (z0, z1, y0, y1) => poly([[-X, y0, z0], [-X, y0, z1], [-X, y1, z1], [-X, y1, z0]], 'wall'),
      {
        z0,
        z1,
        y0,
        y1
      } = wn,
      t = -X - .2;
    w(Z0, z0, 0, H);
    w(z1, Z1, 0, H);
    w(z0, z1, 0, y0);
    w(z0, z1, y1, H);
    poly([[-X, y0, z0], [-X, y0, z1], [t, y0, z1], [t, y0, z0]], 'trim');
    poly([[-X, y1, z0], [-X, y1, z1], [t, y1, z1], [t, y1, z0]], 'trim');
    poly([[-X, y0, z0], [-X, y1, z0], [t, y1, z0], [t, y0, z0]], 'trim');
    poly([[-X, y0, z1], [-X, y1, z1], [t, y1, z1], [t, y0, z1]], 'trim');
    const fx = -X - .1,
      L = z1 - z0,
      K = y1 - y0;
    for (const y of [y0 + .02, y1 - .02]) put([Mv(fx, y, (z0 + z1) / 2)], () => box(.05, .04, L, 'black'));
    for (const q of [0, .333, .667, 1]) put([Mv(fx, (y0 + y1) / 2, z0 + .02 + (L - .04) * q)], () => box(.05, K, q % 1 ? .032 : .04, 'black'));
    put([Mv(-X + .02, y0 - .012, (z0 + z1) / 2)], () => box(.12, .024, L + .08, 'trim', .004));
    live.sky = [[t, y0, z1], [t, y0, z0], [t, y1, z0], [t, y1, z1]];
    poly([[t - .001, y0, z1], [t - .001, y0, z0], [t - .001, y1, z0], [t - .001, y1, z1]], 'sky', {
      uv: [[0, 1], [1, 1], [1, 0], [0, 0]]
    });
  }
  for (const [x, z, l, r] of [[X - .006, .65, Z1 - Z0, 1], [-X + .006, .65, Z1 - Z0, 1]]) put([Mv(x, .035, z)], () => box(.012, .07, l, 'trim', .003));
  for (const x of [-1.95, 1.95]) put([Mv(x, .035, Z0 + .006)], () => box(.9, .07, .012, 'trim', .003));

  // 木の格子の壁
  const SX = 1.5;
  poly([[-SX, 0, Z0 + .012], [SX, 0, Z0 + .012], [SX, H, Z0 + .012], [-SX, H, Z0 + .012]], 'felt');
  for (let i = 0; i < 60; i++) put([Mv(-SX + .025 + i * .05, H / 2, Z0 + .025)], () => box(.031, H, .026, 'slat', .0022, {
    grain: 'y',
    s: 1,
    b: 1
  }));
  for (const s of [-1, 1]) {
    put([Mv(s * (SX + .008), H / 2, Z0 + .022)], () => box(.016, H, .044, 'black', .002));
    put([Mv(s * (SX + .02), H / 2, Z0 + .012)], () => box(.006, H - .02, .008, 'led', .001, {
      s: 1,
      b: 1
    }));
  }

  // カーテン
  surf(60, 2, (u, v) => {
    const z = wn.z1 + .02 + u * .46;
    return [-X + .1 + .035 * sin(u * 52) + .008 * sin(u * 17), .03 + v * 2.42, z];
  }, 'linen');
  surf(34, 2, (u, v) => {
    const z = wn.z0 - .02 - u * .27;
    return [-X + .1 + .035 * sin(u * 31) + .008 * sin(u * 11), .03 + v * 2.42, z];
  }, 'linen');
  put([Mv(-X + .1, 2.47, .05)], () => put([RX(PI / 2)], () => cyl(.011, 3.05, 'black')));

  // 敷物
  put([Mv(.12, .008, -.28)], () => slab(2.3, .016, 1.62, .03, .006, 'rug'));

  // ---- 机
  const DT = .753,
    DZ = -1.555;
  put([Mv(0, DT - .016, DZ)], () => slab(1.92, .032, .78, .022, .005, 'desk', {
    s: 4
  }));
  for (const s of [-1, 1]) {
    put([Mv(s * .76, .36, DZ - .04)], () => box(.075, .68, .055, 'blackM', .006));
    put([Mv(s * .76, .018, DZ)], () => slab(.075, .032, .7, .03, .008, 'blackM'));
    put([Mv(s * .76, .708, DZ)], () => box(.06, .024, .62, 'blackM', .003));
  }
  put([Mv(0, .69, DZ - .04)], () => box(1.5, .05, .045, 'blackM', .004));
  put([Mv(0, .60, DZ - .27)], () => box(1.1, .09, .11, 'blackM', .01)); // 配線をまとめる箱
  put([Mv(.64, .712, DZ + .355)], () => {
    slab(.11, .02, .04, .008, .004, 'black');
    for (const i of [-1, 0, 1]) put([Mv(i * .022, .0, .0205), UP], () => cyl(.0055, .002, 'grayL', .0005, {
      n: 16
    }));
  });
  tube(spline([[.3, .6, DZ - .28], [.5, .34, DZ - .3], [.86, .18, DZ - .3], [1.05, .3, DZ - .28]], 8), .0045, 'black', {
    n: 6
  });
  tube(spline([[-.5, .58, DZ - .28], [-.62, .2, DZ - .32], [-.7, .02, DZ - .34], [-1.1, .01, DZ - .38]], 8), .0045, 'black', {
    n: 6
  });

  // LED（机のうしろ）
  put([Mv(0, DT - .04, Z0 + .062)], () => box(1.8, .008, .006, 'led', .001, {
    s: 1,
    b: 1
  }));

  // 棚台
  const RT = .876;
  put([Mv(0, RT - .011, -1.80)], () => slab(1.2, .022, .235, .014, .004, 'desk', {
    s: 3
  }));
  for (const s of [-1, 0, 1]) put([Mv(s * .535, (DT + RT - .022) / 2, -1.80)], () => box(.014, RT - .022 - DT, .2, 'blackM', .002));

  // 画面（モニター）
  const MC = [0, 1.243, -1.765],
    MW = .80,
    MH = .50;
  live.screen = {
    c: [0, MC[1], MC[2] + .0122],
    w: MW,
    h: MH
  };
  put([Mv(...MC), UP], () => {
    slab(MW + .02, .02, MH + .02, .013, .004, 'alu', {
      s: 5
    });
    put([Mv(0, .0102, 0)], () => slab(MW + .012, .001, MH + .012, .009, .0004, 'blackG', {
      s: 5
    }));
  });
  put([Mv(...live.screen.c)], () => quad(MW, MH, 'screen'));
  put([Mv(0, RT + .004, -1.795)], () => slab(.2, .008, .165, .01, .003, 'alu'));
  surf(1, 14, (u, v) => {
    const a = v,
      y = RT + .008 + a * .24,
      z = -1.862 + .03 * Math.pow(a, 2.2) * 2;
    return [(u - .5) * .17, y, z];
  }, 'alu', {
    crease: 30
  });
  put([Mv(0, 1.1, -1.812)], () => box(.17, .2, .05, 'alu', .008));
  for (const [w, h, x, y] of [[.5, .006, 0, -.15], [.5, .006, 0, .15], [.006, .3, -.25, 0], [.006, .3, .25, 0]]) put([Mv(x, MC[1] + y, MC[2] - .017)], () => box(w, h, .004, 'led', .001, {
    s: 1,
    b: 1
  }));

  // 画面の上のライト
  put([Mv(0, MC[1] + .274, MC[2] + .022), RZ(PI / 2)], () => cyl(.0115, .46, 'aluD', .003, {
    n: 20
  }));
  put([Mv(0, MC[1] + .269, MC[2] + .0)], () => box(.05, .034, .036, 'aluD', .005));
  put([Mv(0, MC[1] + .2636, MC[2] + .0285), RX(PI / 2 - .5)], () => quad(.43, .009, 'bar'));

  // スピーカー
  for (const s of [-1, 1]) put([Mv(s * .525, RT + .096, -1.80), RY(-s * 14 * D)], () => {
    box(.118, .188, .14, 'white', .012, {
      s: 4,
      b: 3
    });
    put([Mv(0, -.028, .0701), UP], () => {
      lathe([[.0485, 0], [.0485, .003], [.0465, .0042], [.0445, .0034]], 'grayL', {
        n: 48,
        bot: false,
        top: false
      });
      lathe([[.0446, .0034], [.0425, .0046], [.040, .0034], [.0385, .0010], [.030, .0006], [.0165, .0003]], 'black', {
        n: 48,
        bot: false,
        top: false
      });
      lathe([[.0165, .0003], [.0145, .0034], [.009, .0056], [0, .0063]], 'aluD', {
        n: 40,
        bot: false
      });
    });
    put([Mv(0, .054, .0701), UP], () => {
      lathe([[.0245, 0], [.0245, .002], [.022, .003], [.0145, .0006]], 'black', {
        n: 40,
        bot: false,
        top: false
      });
      lathe([[.0145, .0006], [.0120, .0032], [.006, .0052], [0, .0058]], 'aluD', {
        n: 32,
        bot: false
      });
    });
    put([Mv(.044, -.082, .0705)], () => ball(.0016, .0016, .0016, 'dot', 8));
  });

  // ネオンの名前
  {
    const k = .19,
      y0 = 1.735,
      z = Z0 + .078,
      r = .0052,
      arc = (cx, cy, rx, ry, a0, a1, n = 16) => Array.from({
        length: n + 1
      }, (_, i) => {
        const a = (a0 + (a1 - a0) * i / n) * D;
        return [cx + rx * cos(a), cy + ry * sin(a)];
      });
    const A = [arc(.25, .25, .25, .25, 0, 360, 28), [[.5, .5], [.5, 0]]],
      L = {
        t: [[[.14, .78], [.14, .2], ...arc(.3, .16, .16, .16, 180, 290, 8)], [[0, .5], [.34, .5]]],
        a: A,
        2: [[...arc(.23, .555, .23, .225, 165, -38, 16), [.0, .0], [.47, .0]]],
        8: [arc(.23, .575, .185, .185, -90, 270, 26), arc(.23, .195, .23, .195, 90, 450, 28)],
        d: [arc(.25, .25, .25, .25, 0, 360, 28), [[.5, .8], [.5, 0]]]
      };
    const w = {
        t: .37,
        a: .5,
        2: .47,
        8: .46,
        d: .5
      },
      tx = 'taa28d',
      g = .17;
    let W = -g;
    for (const c of tx) W += w[c] + g;
    const NS = [];
    let x = -W / 2;
    for (const c of tx) {
      for (const s of L[c]) {
        const cl = s.length > 20;
        const p = (cl ? s.slice(0, -1) : s).map(([a, b]) => [(x + a) * k, y0 + b * k, z]);
        tube(p, r, 'neon', {
          n: 8,
          closed: cl
        });
        NS.push({
          p: p.map(q => [q[0], q[1] - y0]),
          cl
        });
        for (const q of cl ? [0] : [0, p.length - 1]) line([p[q][0], p[q][1], z], [p[q][0], p[q][1], Z0 + .038], .0024, 'black', {
          n: 6
        });
      }
      x += w[c] + g;
    }
    live.neon = {
      y: y0 + .4 * k,
      w: W * k,
      h: .8 * k,
      y0,
      z,
      r,
      m: .06,
      s: NS
    };
  }

  // ---- 机の上のもの
  put([Mv(.0, DT + .0016, -1.335)], () => slab(.9, .0032, .335, .018, .0012, 'mat', {
    s: 4
  }));
  const MT = DT + .0032;

  // キーボード
  const KEY = {
    w: 16,
    rows: [[['esc', 1, 2], .25, ['F1'], ['F2'], ['F3'], ['F4'], .25, ['F5', 1, 1], ['F6', 1, 1], ['F7', 1, 1], ['F8', 1, 1], .25, ['F9'], ['F10'], ['F11'], ['F12'], .25, ['del', 1, 1]], [['`'], ['1'], ['2'], ['3'], ['4'], ['5'], ['6'], ['7'], ['8'], ['9'], ['0'], ['-'], ['='], ['⌫', 2, 1], ['home', 1, 1]], [['tab', 1.5, 1], ['Q'], ['W'], ['E'], ['R'], ['T'], ['Y'], ['U'], ['I'], ['O'], ['P'], ['['], [']'], ['\\', 1.5, 1], ['pgup', 1, 1]], [['caps', 1.75, 1], ['A'], ['S'], ['D'], ['F'], ['G'], ['H'], ['J'], ['K'], ['L'], [';'], ['\''], ['return', 2.25, 2], ['pgdn', 1, 1]], [['shift', 2.25, 1], ['Z'], ['X'], ['C'], ['V'], ['B'], ['N'], ['M'], [','], ['.'], ['/'], ['shift', 1.75, 1], ['↑', 1, 1], ['end', 1, 1]], [['ctrl', 1.25, 1], ['opt', 1.25, 1], ['cmd', 1.25, 1], ['', 6.25], ['cmd', 1, 1], ['fn', 1, 1], ['ctrl', 1, 1], ['←', 1, 1], ['↓', 1, 1], ['→', 1, 1]]]
  };
  put([Mv(-.05, MT + .0115, -1.335), RX(3.5 * D)], () => {
    const u = .0186,
      W = 16 * u,
      Dp = 6.15 * u;
    slab(W + .014, .017, Dp + .014, .008, .003, 'alu', {
      s: 4
    });
    put([Mv(0, .0083, 0)], () => slab(W + .003, .001, Dp + .003, .003, 0, 'black'));
    KEY.rows.forEach((r, j) => {
      let x = 0;
      const z = -Dp / 2 + (j ? j * u + .15 * u : 0) + u / 2,
        h = .0085;
      for (const k of r) {
        if (typeof k === 'number') {
          x += k;
          continue;
        }
        const [, q = 1, c = 0] = k,
          cx = -W / 2 + (x + q / 2) * u,
          hw = q * u / 2 - .0006,
          hd = u / 2 - .0006,
          tw = hw - .0022,
          td = hd - .0020;
        put([Mv(cx, .009, z)], () => {
          loft([[hw, hd, 0, .0012], [hw - .0003, hd - .0003, .002, .0016], [tw + .0007, td + .0007, h - .0009, .0022], [tw + .0002, td + .0002, h - .0002, .0024], [tw - .0004, td - .0004, h, .0024]].map(([a, b, y, R]) => rrect(a, b, R, 2).map(([p, s]) => [p, y, s])), ['kA', 'kB', 'kC'][c], {
            top: false,
            bot: false
          });
          const o = rrect(tw - .0004, td - .0004, .0024, 2),
            P = o.map(([p, s]) => [p, h, s]),
            F = [],
            uv = o.map(([p, s]) => [(x + q / 2 + p / u) / 16, (j + .5 + s / u) / 6.25]);
          for (let i = 1; i < P.length - 1; i++) F.push([0, i + 1, i]);
          emit(P, F, 'keys', {
            uv
          });
        });
        x += q;
      }
    });
    put([Mv(W / 2 - u * .5, .017, -Dp / 2 + u / 2)], () => cyl(.0074, .013, 'alu', .0012, {
      n: 40
    }));
  });

  // マウス
  put([Mv(.235, MT, -1.325), RY(-6 * D)], () => {
    surf(32, 14, (a, b) => {
      const t = a * TAU,
        f = b * PI / 2,
        q = (v, p) => Math.sign(v) * Math.pow(Math.abs(v), p),
        z = q(sin(t), .78) * q(cos(f), .55);
      return [.0315 * q(cos(t), .78) * q(cos(f), .55) * (1 - .10 * z), .037 * Math.pow(sin(f), .8) * (1 + .0 * z) * (1 - .22 * z * z - .08 * z) + .001, .057 * z];
    }, 'white', {
      cu: 1
    });
    put([Mv(0, .0315, -.027), RZ(PI / 2)], () => cyl(.0085, .006, 'rubber', .001, {
      n: 24
    }));
  });

  // iPhone
  const PH = {
    x: .572,
    y: DT + .0045,
    z: -1.265,
    r: -9 * D,
    w: .0728,
    h: .1585
  };
  live.phone = {
    c: [PH.x, PH.y + .00452, PH.z],
    w: PH.w,
    h: PH.h,
    r: PH.r,
    R: .0102,
    W: .0780,
    H: .1634
  };
  {
    const cr = cos(PH.r),
      sr = sin(PH.r);
    for (const a of [-1, 1]) for (const b of [-1, 1]) {
      const x = a * .0390,
        y = b * .0817;
      live.box[4].push([cr * x - sr * y + PH.x, PH.y, -sr * x - cr * y + PH.z].map(v => +v.toFixed(4)));
    }
  }
  put([Mv(PH.x, PH.y, PH.z), RY(PH.r)], () => {
    slab(.0780, .0087, .1634, .0134, .0022, 'phK', {
      s: 10,
      b: 4
    });
    put([Mv(0, .00425, 0)], () => slab(.0760, .0004, .1614, .0124, .0001, 'blackG', {
      s: 10,
      b: 1
    }));
    put([Mv(0, .00452, 0), RX(-PI / 2)], () => {
      const o = rrect(PH.w / 2, PH.h / 2, .0102, 8),
        P = o.map(([a, b]) => [a, b, 0]),
        F = [];
      for (let i = 1; i < P.length - 1; i++) F.push([0, i, i + 1]);
      emit(P, F, 'phone', {
        uv: o.map(([a, b]) => [a / PH.w + .5, .5 - b / PH.h])
      });
    });
    for (const [s, z, l] of [[-1, -.0490, .0080], [-1, -.0315, .0125], [-1, -.0155, .0125], [1, -.0265, .0200], [1, .0170, .0170]]) put([Mv(s * .0391, 0, z)], () => slab(.0012, .0032, l, .0005, .0004, 'phK', {
      s: 2,
      b: 2
    }));
  });

  // 時計
  put([Mv(.70, DT + .0062, -1.30), RY(14 * D)], () => {
    slab(.0375, .0108, .0445, .0118, .0045, 'aluD', {
      s: 8,
      b: 5
    });
    put([Mv(0, .0052, 0)], () => slab(.034, .0012, .041, .0102, .0006, 'blackG', {
      s: 8,
      b: 2
    }));
    live.watch = {
      m: M0.slice(),
      w: .0295,
      h: .0365,
      y: .00595,
      R: .0075
    };
    put([Mv(.0196, .0006, -.008), RZ(PI / 2)], () => cyl(.0034, .0032, 'aluD', .0006, {
      n: 24
    }));
    put([Mv(.0191, .0006, .008)], () => slab(.0012, .003, .011, .0005, .0004, 'aluD', {
      s: 2,
      b: 1
    }));
    for (const s of [-1, 1]) surf(6, 16, (u, v) => {
      const L = .084,
        w = .0122 - .0014 * v,
        x = (u - .5) * 2,
        z = s * (.0195 + v * L),
        y = -.0002 - .0046 * Math.min(1, v * 6) + .0024 * (1 - x * x * x * x) + .0022 * sin(v * PI);
      return [x * w, y, z];
    }, 'strap');
  });

  // イヤホンのケース
  put([Mv(.665, DT + .0112, -1.186), RY(-24 * D)], () => {
    slab(.0606, .0217, .0452, .0205, .0105, 'whiteG', {
      s: 10,
      b: 6
    });
    put([Mv(0, 0, -.0065), UP], () => slab(.0599, .0005, .0220, .0108, 0, 'gray', {
      s: 10
    }));
    put([Mv(0, .0, .0226)], () => ball(.0011, .0011, .0006, 'dot', 8));
  });

  // Xiaomi 17 Ultra（台に立てて、背面をこちらへ）と、Galaxy Z Fold7（少し開いて立てる）
  put([Mv(.602, DT, -1.500), RY(-12 * D)], () => stand(15 * D, () => put([Mv(0, .08145, 0)], () => xiaomi())));
  put([Mv(.765, DT, -1.458), RY(-20 * D)], () => fold7(26 * D));

  // ヘッドホン（台つき）
  put([Mv(.80, DT, -1.765), RY(18 * D)], () => {
    put([Mv(0, .005, 0)], () => cyl(.056, .01, 'alu', .002, {
      n: 56
    }));
    line([0, .01, 0], [0, .234, 0], .0046, 'alu', {
      n: 20
    });
    tube(Array.from({
      length: 15
    }, (_, i) => {
      const x = -.030 + i * .06 / 14;
      return [x, .2355 - x * x / .150, 0];
    }), .0022, 'alu', {
      n: 14,
      up: [0, 0, 1],
      sx: 5.2
    });
    put([Mv(0, .1605, 0)], () => headsUp('k'));
  });

  // ノートPC（台つき）
  put([Mv(-.70, DT, -1.565), RY(24 * D)], () => {
    surf(1, 20, (u, v) => {
      const p = spline([[0, .003, .1], [0, .003, -.075], [0, .012, -.098], [0, .10, -.07], [0, .122, -.045], [0, .098, .115]], 6),
        i = v * (p.length - 1),
        k = min(p.length - 2, i | 0),
        t = i - k,
        q = p[k].map((a, j) => a + (p[k + 1][j] - a) * t);
      return [(u - .5) * .22, q[1], q[2]];
    }, 'alu', {
      crease: 50
    });
    put([Mv(0, .1195, .012), RX(8.5 * D)], () => g14());
  });

  // マグカップ
  put([Mv(-.545, DT, -1.29)], () => {
    lathe([[.028, 0], [.035, .003], [.0385, .012], [.0395, .085], [.0385, .0865], [.037, .085], [.0362, .07]], 'cream', {
      n: 48,
      top: false
    });
    lathe([[.0364, .072], [0, .072]], 'coffee', {
      n: 40,
      bot: false,
      top: false
    });
    tube(spline([[-.038, .07, 0], [-.058, .068, 0], [-.066, .046, 0], [-.056, .024, 0], [-.037, .02, 0]], 6), .0048, 'cream', {
      n: 12,
      sx: .8,
      sy: 1.3
    });
  });

  // ノートとペン
  put([Mv(-.735, DT, -1.262), RY(12 * D)], () => {
    put([Mv(0, .0065, 0)], () => {
      slab(.127, .013, .182, .006, .0012, 'paper', {
        s: 3,
        b: 1
      });
      for (const s of [-1, 1]) put([Mv(0, s * .0064, 0)], () => slab(.13, .0016, .186, .007, .0006, 'green', {
        s: 3,
        b: 1
      }));
      put([Mv(-.0645, 0, 0)], () => box(.002, .0136, .186, 'green', .0006));
    });
    put([Mv(.02, .0182, .01), RY(24 * D), RX(PI / 2)], () => {
      lathe([[.0008, -.072], [.0016, -.069], [.0046, -.056], [.0046, .06], [.0042, .066], [.001, .068]], 'black', {
        n: 20
      });
    });
  });

  // ゲームのコントローラー
  put([Mv(.36, DT + .02, -1.605), RY(-16 * D)], () => pad('white'));

  // 携帯ゲーム機
  put([Mv(-.33, DT + .0072, -1.60), RY(9 * D)], () => {
    slab(.172, .0132, .1, .006, .003, 'black', {
      s: 3
    });
    put([Mv(0, .0067, 0)], () => slab(.166, .0004, .095, .004, .0001, 'blackG', {
      s: 2,
      b: 1
    }));
    live.game = {
      m: mul(M0, mul(Mv(0, .0071, 0), RX(-PI / 2))),
      w: .152,
      h: .0855
    };
    for (const s of [-1, 1]) {
      put([Mv(s * .1035, 0, 0)], () => slab(.0345, .0135, .1, .015, .0045, s < 0 ? 'teal' : 'orange', {
        s: 6
      }));
      put([Mv(s * .1035, .0066, s < 0 ? -.021 : .012)], () => lathe([[.0088, -.001], [.0088, .0008], [.0045, .0015], [.004, .0042], [.0074, .0056], [.0074, .0074], [0, .0068]], 'black', {
        n: 24,
        bot: false
      }));
      for (const [a, b] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) put([Mv(s * .1035 + a * .0072, .0072, (s < 0 ? .012 : -.021) + b * .0072)], () => cyl(.0032, .0022, 'black', .0005, {
        n: 14
      }));
    }
  });

  // 棚台の下の小物
  put([Mv(.40, DT + .0135, -1.79)], () => slab(.127, .027, .127, .03, .004, 'alu', {
    s: 6
  }));
  put([Mv(.22, DT + .006, -1.77), RY(5 * D)], () => slab(.055, .011, .1, .009, .003, 'blue', {
    s: 4
  }));
  put([Mv(-.28, DT, -1.79)], () => {
    let y = 0;
    for (const [m, h, w, r, sp] of [['blue', .024, .2, 2, 'spine1'], ['rust', .026, .19, -3, 'spine2'], ['cream', .016, .17, 4]]) {
      put([Mv(0, y + h / 2, 0), RY(r * D)], () => {
        if (sp) put([Mv(0, 0, .0700)], () => quad(w - .004, h - .002, sp));
        box(w, h, .135, m, .002);
        put([Mv(.002, 0, .002)], () => box(w - .002, h - .005, .1345, 'paper', .0005));
      });
      y += h;
    }
  });

  // ---- 植物
  const leafS = (L, w, bend, m, tw = 0) => surf(2, 7, (u, v) => {
    const x = (u - .5) * 2,
      s = Math.pow(sin(PI * Math.pow(v, .72)), .85) * w * (1 - .1 * v),
      a = v * bend,
      y = L * (bend ? sin(a) / bend : v),
      z = L * (bend ? (1 - cos(a)) / bend : 0);
    return [x * s * cos(tw * v), y + Math.abs(x) * s * .22, z + x * s * sin(tw * v) + Math.abs(x) * s * .12];
  }, m, {
    crease: 70
  });
  put([Mv(-1.93, 0, -1.55)], () => {
    lathe([[.13, 0], [.16, .01], [.19, .3], [.195, .335], [.18, .335], [.175, .30]], 'pot', {
      n: 48,
      top: false
    });
    lathe([[.178, .30], [0, .305]], 'soil', {
      n: 32,
      bot: false,
      top: false
    });
    const tr = [spline([[0, .3, 0], [.02, .7, .01], [-.01, 1.1, .03], [.03, 1.62, .0]], 7), spline([[.03, .3, .02], [.07, .62, .05], [.10, .95, .04], [.17, 1.28, .10]], 7), spline([[-.03, .3, .0], [-.06, .58, .04], [-.05, .86, .1], [-.10, 1.14, .15]], 7)];
    tr.forEach((p, i) => {
      tube(p, t => .0125 - .006 * t - i * .002, 'stem', {
        n: 8
      });
      const N = [30, 20, 18][i];
      for (let k = 0; k < N; k++) {
        const f = .3 + .7 * (k + .5) / N,
          q = p[min(p.length - 1, Math.round(f * (p.length - 1)))],
          a = k * 2.399 + i * 1.3,
          tilt = (62 - 40 * (k / N) + rr(-10, 10)) * D,
          L = rr(.17, .27) * (1 - .25 * (k / N));
        put([Mv(...q), RY(a), RX(tilt)], () => {
          line([0, 0, 0], [0, .035, 0], .0022, 'stem', {
            n: 5
          });
          put([Mv(0, .03, 0)], () => leafS(L, L * .30, rr(.5, 1.05), 'leaf'));
        });
      }
    });
  });
  const small = (n, L, m, p) => {
    lathe([[.036, 0], [.044, .003], [.05, .07], [.051, .078], [.046, .078], [.045, .068]], p, {
      n: 40,
      top: false
    });
    lathe([[.046, .068], [0, .070]], 'soil', {
      n: 24,
      bot: false,
      top: false
    });
    for (let k = 0; k < n; k++) put([Mv(cos(k * 2.4) * .018 * (k / n), .066, sin(k * 2.4) * .018 * (k / n)), RY(k * 2.399), RX((16 + 58 * (k / n) + rr(-6, 6)) * D)], () => leafS(L * rr(.75, 1.1), L * .17, rr(.3, .9), m));
  };
  put([Mv(-.885, DT, -1.80)], () => small(20, .17, 'leaf2', 'potD'));

  // ---- 椅子
  put([Mv(.52, 0, -.62), RY(-140 * D)], () => {
    const prof = spline([[0, .448, .235], [0, .462, .17], [0, .446, .03], [0, .442, -.09], [0, .475, -.175], [0, .57, -.222], [0, .69, -.248], [0, .81, -.268]], 5),
      W = v => v < .5 ? .205 + .03 * sin(v * PI) : .235 - .06 * Math.pow((v - .5) * 2, 2.2);
    const side = d => (u, v) => {
      const i = v * (prof.length - 1),
        k = min(prof.length - 2, i | 0),
        t = i - k,
        p = prof[k].map((a, j) => a + (prof[k + 1][j] - a) * t),
        x = (u - .5) * 2,
        wing = Math.pow(Math.abs(x), 3),
        b = Math.min(1, Math.max(0, (v - .32) / .2)),
        end = Math.min(1, Math.min(v, 1 - v) * 9),
        w = W(v) * (.82 + .18 * Math.sqrt(end));
      return [x * w, p[1] + wing * .06 * (1 - b) + d * (1 - b), p[2] + wing * .085 * b + d * b];
    };
    surf(18, 34, side(0), 'shell', {
      crease: 70
    });
    surf(18, 34, side(-.008), 'shell', {
      crease: 70
    });
    surf(16, 14, (u, v) => {
      const x = (u - .5) * 2,
        z = .215 - v * .29,
        y = .458 + .014 * (1 - Math.pow(Math.abs(x), 5)) * Math.min(1, Math.min(v, 1 - v) * 9) - .012 * Math.sin(v * PI) + Math.pow(Math.abs(x), 3) * .03;
      return [x * .175, y, z];
    }, 'leather', {
      crease: 70
    });
    for (const [a, b] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) line([a * .11, .435, b * .09 - .01], [a * .225, .002, b * .205 - .015], t => .0115 + .0035 * (1 - t), 'oak', {
      n: 14
    });
    line([.165, .22, .13], [-.165, .22, -.155], .0045, 'black', {
      n: 8
    });
    line([-.165, .22, .13], [.165, .22, -.155], .0045, 'black', {
      n: 8
    });
  });

  // ---- 右奥の本棚
  put([Mv(1.975, 0, -1.835)], () => {
    const w = .8,
      d = .29,
      ys = [.09, .47, .85, 1.23, 1.61, 1.97];
    for (const x of [-1, 1]) for (const z of [-1, 1]) put([Mv(x * (w / 2 - .01), 1.0, z * (d / 2 - .01))], () => box(.018, 2.0, .018, 'black', .001));
    for (const y of ys) put([Mv(0, y, 0)], () => box(w - .02, .022, d - .008, 'desk', .002));
    put([Mv(0, ys[4] - .014, d / 2 - .03)], () => box(w - .06, .005, .01, 'led', .001, {
      s: 1,
      b: 1
    }));
    put([Mv(0, ys[3] - .014, d / 2 - .03)], () => box(w - .06, .005, .01, 'led', .001, {
      s: 1,
      b: 1
    }));
    const pal = ['cream', 'rust', 'green', 'blue', 'white', 'gray', 'paper', 'orange', 'black', 'teal', 'grayL', 'yellow'],
      books = (y, x0, x1) => {
        let x = x0;
        while (x < x1 - .02) {
          const t = rr(.014, .042),
            h = rr(.19, .30),
            q = rr(.15, .21);
          if (x + t > x1) break;
          const m = pal[rnd() * pal.length | 0];
          put([Mv(x + t / 2, y + .011 + h / 2, d / 2 - .035 - q / 2)], () => {
            box(t, h, q, m, .0015, {
              s: 1,
              b: 1
            });
            if (rnd() > .5) put([Mv(0, h * .28, q / 2 + .0003)], () => box(t * .6, h * .06, .0008, 'paper', .0002, {
              s: 1,
              b: 1
            }));
          });
          x += t + .0012;
        }
        return x;
      };
    books(ys[0], -.37, .02);
    put([Mv(.21, ys[0] + .13, .02)], () => box(.30, .24, .22, 'linen', .008));
    put([Mv(.21, ys[0] + .17, .132)], () => box(.06, .02, .006, 'leather', .002));
    books(ys[1], -.05, .37);
    put([Mv(-.22, ys[1] + .105, .03)], () => {
      box(.26, .18, .2, 'grayL', .01);
      put([Mv(0, .0, .1002), UP], () => {
        lathe([[.072, 0], [.072, .004], [.068, .006], [.063, .002]], 'alu', {
          n: 48,
          bot: false,
          top: false
        });
        lathe([[.063, .002], [.03, .0008], [.02, .0008], [.016, .005], [0, .008]], 'black', {
          n: 48,
          bot: false
        });
      });
    });
    books(ys[2], -.37, -.1);
    put([Mv(.13, ys[2] + .078, .03), RY(-14 * D)], () => camera(1.15));
    put([Mv(.31, ys[2] + .011, .0)], () => {
      lathe([[.032, 0], [.04, .004], [.042, .09], [.036, .11], [.018, .125], [.018, .15], [.022, .154]], 'teal', {
        n: 36
      });
    });
    // VRゴーグル
    put([Mv(-.18, ys[3] + .066, .03), RY(-10 * D)], () => {
      surf(30, 12, (u, v) => {
        const a = u * TAU,
          q = (t, p) => Math.sign(t) * Math.pow(Math.abs(t), p),
          f = v * PI - PI / 2;
        return [.092 * q(cos(a), .62) * q(cos(f), .5), .05 * q(sin(a), .72) * q(cos(f), .5), .035 * q(sin(f), .7) + .02 - .035 * Math.pow(cos(a) * q(cos(f), .5), 2)];
      }, 'white', {
        cu: 1
      });
      put([Mv(0, .002, .042)], () => slab(.1, .042, .012, .006, .005, 'blackG', {
        s: 4
      }));
      tube(Array.from({
        length: 21
      }, (_, i) => {
        const a = PI * i / 20;
        return [.088 * cos(a), 0, -.01 - .10 * sin(a)];
      }), .015, 'gray', {
        n: 10,
        sx: .16,
        sy: 1,
        up: [1, 0, 0]
      });
    });
    // おもちゃのロボット
    put([Mv(.12, ys[3] + .011, .03), RY(12 * D)], () => {
      for (const s of [-1, 1]) {
        put([Mv(s * .022, .024, 0)], () => box(.026, .048, .032, 'gray', .004));
        put([Mv(s * .054, .082, 0), RZ(s * 8 * D)], () => box(.016, .07, .02, 'gray', .005));
      }
      put([Mv(0, .084, 0)], () => box(.082, .074, .05, 'orange', .01));
      put([Mv(0, .152, 0)], () => {
        box(.07, .052, .052, 'cream', .014);
        for (const s of [-1, 1]) put([Mv(s * .016, .003, .0262)], () => ball(.0062, .0062, .003, 'black', 14));
      });
      line([0, .178, 0], [0, .20, 0], .0018, 'steel', {
        n: 8
      });
      put([Mv(0, .203, 0)], () => ball(.006, .006, .006, 'orange', 14));
    });
    put([Mv(.28, ys[3] + .011, .02)], () => small(15, .13, 'leaf2', 'pot'));
    books(ys[4], .0, .37);
    put([Mv(-.2, ys[4] + .075, .03), RY(8 * D)], () => {
      box(.2, .125, .06, 'cream', .012);
      put([Mv(-.045, 0, .031), UP], () => cyl(.036, .003, 'gray', .001, {
        n: 36
      }));
      put([Mv(.05, .025, .031)], () => box(.07, .024, .003, 'black', .001));
      for (const i of [0, 1, 2]) put([Mv(.028 + i * .022, -.028, .032), UP], () => cyl(.0075, .006, 'steel', .001, {
        n: 20
      }));
      line([.08, .062, -.01], [.13, .2, -.02], .0014, 'steel', {
        n: 6
      });
    });
    put([Mv(-.14, ys[5] + .011, 0)], () => {
      lathe([[.055, 0], [.066, .004], [.075, .11], [.07, .112], [.068, .10]], 'potD', {
        n: 40,
        top: false
      });
      lathe([[.069, .10], [0, .103]], 'soil', {
        n: 24,
        bot: false,
        top: false
      });
      for (let k = 0; k < 13; k++) {
        const a = -1.2 + k / 12 * 3.5,
          L = rr(.28, .85),
          p = spline([[cos(a) * .02, .1, sin(a) * .02], [cos(a) * .08, .16, sin(a) * .08], [cos(a) * .125, .08, sin(a) * .13 + .02], [cos(a) * .14, .1 - L * .5, sin(a) * .13 + .045], [cos(a) * .15 + rr(-.03, .03), .1 - L, sin(a) * .12 + .05]], 7);
        if (p[p.length - 1][2] < -.1) continue;
        tube(p, .0016, 'stem', {
          n: 5
        });
        for (let j = 3; j < p.length; j += 2) put([Mv(...p[j]), RY(rr(0, TAU)), RX(rr(95, 140) * D)], () => leafS(rr(.045, .075), .024, .7, 'leaf2'));
      }
    });
    put([Mv(.2, ys[5] + .011, 0)], () => {
      put([Mv(0, .06, 0)], () => box(.24, .12, .2, 'black', .004));
      put([Mv(0, .06, .1008)], () => box(.08, .03, .001, 'paper', .0004));
    });
  });

  // スピーカーの上：Mimi のぬいぐるみと、お城
  put([Mv(-.525, RT + .1885, -1.785), RY(20 * D), SC(.86)], () => plush());
  put([Mv(.525, RT + .1960, -1.80), RY(-18 * D)], () => castle(.00062));

  // 壁の棚と飾り（左）
  put([Mv(-1.02, 1.50, Z0 + .135)], () => {
    box(.62, .022, .19, 'desk', .003);
    put([Mv(0, -.014, .06)], () => box(.56, .005, .01, 'led', .001, {
      s: 1,
      b: 1
    }));
    put([Mv(-.2, .011, .01)], () => small(16, .16, 'leaf', 'pot'));
    put([Mv(.02, .062, .02), RY(14 * D)], () => camera(.95));
    put([Mv(.2, .011, .01), RY(-10 * D)], () => {
      box(.001, .001, .001, 'black');
      put([Mv(0, .105, 0), RX(-6 * D)], () => {
        box(.15, .2, .012, 'black', .002);
        put([Mv(0, 0, .0066)], () => quad(.13, .18, 'photo'));
      });
    });
  });

  // 道具をかける板（右）
  put([Mv(1.02, 1.36, Z0 + .052)], () => {
    box(.62, .56, .014, 'black', .004);
    for (let i = 0; i < 12; i++) for (let j = 0; j < 11; j++) put([Mv(-.275 + i * .05, -.25 + j * .05, .0072)], () => quad(.007, .016, 'felt'));
    const hook = (x, y, l = .05) => tube(spline([[x, y, .006], [x, y - .002, l * .7], [x, y + .006, l], [x, y + .016, l + .002]], 4), .0024, 'steel', {
      n: 8
    });
    hook(-.19, .19);
    hook(-.13, .19);
    put([Mv(-.16, .155, .042), RX(74 * D)], () => pad('orange'));
    hook(.05, .22, .06);
    hook(.05, .20, .06);
    {
      const p = Array.from({
        length: 60
      }, (_, i) => {
        const a = i / 60 * TAU * 4;
        return [.05 + sin(a) * (.052 + .003 * sin(i)), .14 + cos(a) * .072, .03 + .010 * sin(i * .9)];
      });
      tube(p, .0032, 'orange', {
        n: 6
      });
    }
    hook(.2, .2, .06);
    {
      const p = Array.from({
        length: 40
      }, (_, i) => {
        const a = i / 40 * TAU * 3;
        return [.2 + sin(a) * .045, .125 + cos(a) * .072, .03 + .009 * sin(i * .8)];
      });
      tube(p, .0026, 'white', {
        n: 6
      });
    }
    put([Mv(0, -.075, .06)], () => {
      box(.56, .01, .105, 'oak', .002);
      put([Mv(-.2, .038, 0)], () => {
        box(.085, .066, .06, 'cream', .008);
        put([Mv(0, .0, .0302), UP], () => cyl(.021, .006, 'black', .001, {
          n: 32
        }));
        put([Mv(0, 0, .0335), UP], () => lathe([[.015, 0], [.008, .003], [0, .004]], 'lens', {
          n: 24,
          bot: false
        }));
        put([Mv(.028, .022, .0303)], () => box(.014, .010, .002, 'whiteG', .0005));
        put([Mv(0, -.018, .0305)], () => box(.085, .004, .0012, 'orange', .0002));
      });
      put([Mv(-.05, .03, 0)], () => {
        cyl(.03, .05, 'alu', .003, {
          n: 40
        });
        put([Mv(0, .026, 0)], () => cyl(.026, .003, 'glow', .001, {
          n: 40
        }));
      });
      put([Mv(.12, .005, 0)], () => {
        for (let k = 0; k < 5; k++) put([Mv(k * .017 - .034, .05, 0), RZ((k === 4 ? -9 : 0) * D)], () => box(.0145, .09, .068, ['blue', 'white', 'rust', 'gray', 'yellow'][k], .001));
      });
    });
    hook(-.2, -.13, .03);
    hook(-.12, -.13, .03);
    hook(-.04, -.13, .03);
    put([Mv(-.2, -.19, .024)], () => {
      box(.012, .1, .008, 'rust', .003);
      put([Mv(0, -.075, 0)], () => box(.005, .06, .003, 'steel', .001));
    });
    put([Mv(-.12, -.185, .024)], () => {
      box(.012, .09, .008, 'gray', .003);
      put([Mv(0, -.07, 0)], () => box(.004, .06, .003, 'steel', .001));
    });
    put([Mv(-.04, -.19, .024)], () => {
      box(.014, .1, .006, 'yellow', .003);
      put([Mv(0, -.07, 0)], () => box(.010, .05, .002, 'steel', .001));
    });
    hook(.13, -.12, .05);
    put([Mv(.13, -.185, .03), UP], () => {
      lathe([[.028, -.012], [.05, -.012], [.05, .012], [.028, .012], [.028, -.012]], 'grayL', {
        n: 40,
        top: false,
        bot: false
      });
    });
  });

  // ---- 床の鉢植え
  put([Mv(1.27, 0, -1.62)], () => {
    lathe([[.085, 0], [.105, .006], [.128, .20], [.130, .222], [.120, .222], [.116, .20]], 'potD', {
      n: 44,
      top: false
    });
    lathe([[.118, .198], [0, .203]], 'soil', {
      n: 28,
      bot: false,
      top: false
    });
    for (let k = 0; k < 26; k++) {
      const f = k / 26,
        a = k * 2.399,
        L = rr(.20, .30) * (1.1 - .45 * f),
        H1 = rr(.10, .34) * (1.05 - .6 * f),
        t = (10 + 40 * f) * D;
      put([Mv(cos(a) * .045 * f, .20, sin(a) * .045 * f), RY(a), RX(t)], () => {
        line([0, 0, 0], [0, H1, 0], .0024, 'stem', {
          n: 5
        });
        put([Mv(0, H1 - .004, 0), RX(rr(8, 26) * D)], () => leafS(L, L * .34, rr(.5, 1.1), k % 3 ? 'leaf' : 'leaf2'));
      });
    }
  });

  // ロボット掃除機
  put([Mv(-1.25, 0, -.98)], () => {
    lathe([[.155, .008], [.168, .014], [.17, .03], [.17, .074], [.166, .082], [.158, .085], [0, .086]], 'white', {
      n: 64,
      bot: false
    });
    put([Mv(0, .092, -.05)], () => cyl(.036, .014, 'black', .003, {
      n: 40
    }));
    lathe([[.171, .038], [.1715, .040], [.1715, .058], [.171, .06]], 'black', {
      n: 64,
      top: false,
      bot: false
    });
    put([Mv(0, .0868, .07)], () => slab(.05, .002, .014, .006, .0006, 'grayL'));
  });

  // ---- 窓の下の低い棚とレコード
  put([Mv(-2.165, 0, -.02)], () => {
    const w = .43,
      L = 2.0,
      h = .43;
    put([Mv(0, h / 2 + .06, 0)], () => {
      box(w, h - .06, L, 'desk', .004, {
        grain: 'z'
      });
      for (const i of [-1, 0, 1]) put([Mv(w / 2 + .004, 0, i * L / 3)], () => {
        box(.014, h - .09, L / 3 - .008, 'slat', .003, {
          grain: 'y'
        });
        put([Mv(.008, .1, (i === 1 ? -1 : 1) * L / 7)], () => box(.004, .06, .014, 'black', .001));
      });
    });
    for (const z of [-.9, .9]) for (const x of [-.16, .16]) put([Mv(x, .045, z)], () => cyl(.014, .09, 'black', .001, {
      n: 16
    }));
    const y = h + .031;
    put([Mv(.0, y, .52)], () => {
      put([Mv(0, .052, 0)], () => slab(.35, .07, .43, .012, .005, 'white'));
      for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) put([Mv(a * .14, .01, b * .18)], () => cyl(.022, .02, 'rubber', .002, {
        n: 24
      }));
      put([Mv(0, .095, -.03)], () => {
        cyl(.152, .016, 'alu', .002, {
          n: 72
        });
        put([Mv(0, .0095, 0)], () => cyl(.1505, .003, 'vinyl', .0008, {
          n: 72
        }));
        put([Mv(0, .0113, 0)], () => cyl(.05, .0006, 'orange', .0002, {
          n: 40
        }));
        put([Mv(0, .016, 0)], () => cyl(.0032, .012, 'steel', .0008, {
          n: 14
        }));
      });
      put([Mv(-.12, .1, .17)], () => cyl(.022, .024, 'black', .002, {
        n: 28
      }));
      tube(spline([[-.12, .12, .19], [-.12, .12, .15], [-.10, .121, .04], [-.065, .117, -.03]], 7), .0036, 'steel', {
        n: 10
      });
      put([Mv(-.06, .114, -.04), RY(-28 * D)], () => box(.012, .008, .026, 'black', .001));
    });
    put([Mv(-.02, y + .055, -.08)], () => {
      box(.32, .1, .40, 'alu', .004);
      put([Mv(.1605, .012, -.02)], () => box(.002, .05, .20, 'black', .001));
      put([Mv(.1618, .012, -.02)], () => quadY(.19, .04, 'glowW'));
      for (const z of [.12, .155, -.155]) put([Mv(.166, .008, z), RZ(PI / 2)], () => cyl(z < 0 ? .024 : .012, .016, 'alu', .002, {
        n: 36
      }));
    });
    put([Mv(-.1, y + .158, -.52)], () => {
      for (let k = 0; k < 9; k++) put([Mv(k * .012, 0, 0), RZ(-(7 + k * .4) * D)], () => box(.005, .31, .31, ['orange', 'cream', 'blue', 'black', 'rust', 'white', 'teal', 'gray', 'cover'][k], .0005, {
        s: 1,
        b: 1
      }));
      put([Mv(9 * .012 + .001, 0, 0), RZ(-10.6 * D), Mv(.0032, 0, 0), RY(PI / 2)], () => quad(.31, .31, 'cover2'));
    });
    put([Mv(.02, y, -.84)], () => {
      lathe([[.05, 0], [.058, .004], [.058, .012], [.012, .02], [.008, .06], [.008, .16]], 'brass', {
        n: 40,
        top: false
      });
      lathe([[.082, .15], [.054, .27], [.052, .27], [.08, .15]], 'linen', {
        n: 48,
        top: false,
        bot: false
      });
      put([Mv(0, .2, 0)], () => ball(.024, .03, .024, 'lamp', 20));
    });
  });
  function quadY(w, h, m) {
    put([RY(PI / 2)], () => quad(w, h, m));
  }

  // ---- 床のライトと天井のライト
  put([Mv(-1.33, 0, -1.70)], () => {
    put([Mv(0, .008, 0)], () => cyl(.12, .016, 'black', .003, {
      n: 48
    }));
    line([0, .01, 0], [0, 1.24, 0], .0068, 'black', {
      n: 14
    });
    put([Mv(0, 1.25, 0)], () => cyl(.03, .03, 'black', .003, {
      n: 28
    }));
    put([Mv(0, 1.375, 0)], () => ball(.118, .118, .118, 'globe', 40));
  });
  put([Mv(0, H - .012, -1.12)], () => {
    box(2.1, .024, .036, 'black', .003);
    for (const x of [-.72, 0, .72]) put([Mv(x, -.045, 0)], () => {
      line([0, .04, 0], [0, -.01, 0], .006, 'black', {
        n: 10
      });
      put([Mv(0, -.055, 0), RX(40 * D)], () => {
        lathe([[.0, .062], [.024, .062], [.030, .056], [.0315, .05], [.0315, -.055], [.029, -.057], [.0275, -.055], [.0265, .012]], 'black', {
          n: 32,
          top: false
        });
        put([Mv(0, .010, 0)], () => lathe([[0, .001], [.025, .0], [0, 0]], 'spot', {
          n: 28,
          bot: false,
          top: false
        }));
      });
    });
  });

  // 壁のスイッチ
  put([Mv(-1.78, 1.18, Z0 + .005)], () => {
    box(.075, .12, .008, 'white', .003);
    put([Mv(0, .0, .005)], () => box(.03, .056, .006, 'white', .002));
  });
  return {
    points: new Float32Array(V),
    faces: new Uint32Array(I),
    live
  };
}
