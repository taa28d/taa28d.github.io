// WebGL2 の下回り：計算式（シェーダー）、描く先（target）、絵の置き場、ぼかし

const HEAD = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
precision highp sampler2DArray;
`;

// 画面いっぱいの三角を1枚。v は左下が 0,0、右上が 1,1
const FULL = `out vec2 v;
void main() {
  vec2 p = vec2(gl_VertexID == 1 ? 2. : 0., gl_VertexID == 2 ? 2. : 0.);
  v = p;
  gl_Position = vec4(p * 2. - 1., 0., 1.);
}`;

// 半分に縮めながらぼかし、戻しながらもう一度ぼかす
const BLUR_DOWN = `in vec2 v; out vec4 o;
uniform sampler2D uSource; uniform vec2 uStep;
void main() {
  vec4 c = texture(uSource, v) * 4.;
  c += texture(uSource, v + uStep * vec2(1., 1.));
  c += texture(uSource, v + uStep * vec2(-1., 1.));
  c += texture(uSource, v + uStep * vec2(1., -1.));
  c += texture(uSource, v + uStep * vec2(-1., -1.));
  o = min(c / 8., vec4(60.));
}`;
const BLUR_UP = `in vec2 v; out vec4 o;
uniform sampler2D uSource; uniform vec2 uStep;
void main() {
  vec4 c = vec4(0.);
  c += texture(uSource, v + uStep * vec2(-1., 0.)) * 2.;
  c += texture(uSource, v + uStep * vec2(1., 0.)) * 2.;
  c += texture(uSource, v + uStep * vec2(0., 1.)) * 2.;
  c += texture(uSource, v + uStep * vec2(0., -1.)) * 2.;
  c += texture(uSource, v + uStep * vec2(-.7, -.7));
  c += texture(uSource, v + uStep * vec2(.7, -.7));
  c += texture(uSource, v + uStep * vec2(-.7, .7));
  c += texture(uSource, v + uStep * vec2(.7, .7));
  o = c / 12.;
}`;

// 使えない端末では null を返す
export const createGL = canvas => {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: true });
  if (!gl) return null;
  if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) return null;
  gl.getExtension('EXT_float_blend');

  // 計算式の用意は頼むだけにして、はじめて使うときに結果を受け取る（用意を待つ間、画面が止まらない）
  const program = (fragment, vertex = FULL) => {
    const id = gl.createProgram();
    const shaders = [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]].map(([type, source]) => {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, HEAD + source);
      gl.compileShader(shader);
      gl.attachShader(id, shader);
      return shader;
    });
    gl.linkProgram(id);
    let places;
    return {
      id,
      get places() {
        if (places) return places;
        if (!gl.getProgramParameter(id, gl.LINK_STATUS)) throw new Error(shaders.map(s => gl.getShaderInfoLog(s)).join('') + gl.getProgramInfoLog(id));
        places = {};
        for (let i = 0, n = gl.getProgramParameter(id, gl.ACTIVE_UNIFORMS); i < n; i++) {
          const { name } = gl.getActiveUniform(id, i);
          places[name.replace('[0]', '')] = gl.getUniformLocation(id, name);
        }
        return places;
      }
    };
  };

  let current;
  const use = p => { current = p; gl.useProgram(p.id); };

  // 数・配列はそのまま、{ int }・{ list1 }・{ list3 }・{ list4 }・{ matrix } は型を付けて渡す
  const set = values => {
    for (const name in values) {
      const at = current.places[name], v = values[name];
      if (at == null) continue;
      if (typeof v === 'number') gl.uniform1f(at, v);
      else if (v.int != null) gl.uniform1i(at, v.int);
      else if (v.list1) gl.uniform1fv(at, v.list1);
      else if (v.list3) gl.uniform3fv(at, v.list3);
      else if (v.list4) gl.uniform4fv(at, v.list4);
      else if (v.matrix) gl.uniformMatrix4fv(at, false, v.matrix);
      else gl[`uniform${v.length}f`](at, ...v);
    }
  };

  // 絵を渡す。{ layers } は重ねて入れてある絵
  const bind = textures => {
    let slot = 0;
    for (const name in textures) {
      if (current.places[name] == null) continue;
      const t = textures[name];
      gl.activeTexture(gl.TEXTURE0 + slot);
      gl.bindTexture(t.layers ? gl.TEXTURE_2D_ARRAY : gl.TEXTURE_2D, t.layers || t.texture);
      gl.uniform1i(current.places[name], slot++);
    }
  };

  const filter = (type, kind) => { // kind: 'near' | 'linear' | 'mip'
    gl.texParameteri(type, gl.TEXTURE_MIN_FILTER, kind === 'mip' ? gl.LINEAR_MIPMAP_LINEAR : kind === 'linear' ? gl.LINEAR : gl.NEAREST);
    gl.texParameteri(type, gl.TEXTURE_MAG_FILTER, kind === 'near' ? gl.NEAREST : gl.LINEAR);
    gl.texParameteri(type, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(type, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  };

  // ふちのギザギザを消すための、点を多めに取る置き場
  const createSmooth = (w, h, wanted) => {
    const able = gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES), samples = Math.min(wanted, able && able.length ? able[0] : 0);
    if (samples < 2) return null;
    const color = gl.createRenderbuffer(), depth = gl.createRenderbuffer(), framebuffer = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    for (const [buffer, format, point] of [[color, gl.RGBA16F, gl.COLOR_ATTACHMENT0], [depth, gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]]) {
      gl.bindRenderbuffer(gl.RENDERBUFFER, buffer);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, format, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, point, gl.RENDERBUFFER, buffer);
    }
    const dispose = () => { gl.deleteRenderbuffer(color); gl.deleteRenderbuffer(depth); gl.deleteFramebuffer(framebuffer); };
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE) return { framebuffer, dispose };
    dispose();
    return null;
  };

  // 描く先。hdr=明るさの幅を広く取る  mip=縮めた絵も持つ
  const target = (w, h, { hdr = false, depth = false, mip = false, samples = 0 } = {}) => {
    w = Math.max(1, w | 0); h = Math.max(1, h | 0);
    const texture = gl.createTexture(), framebuffer = gl.createFramebuffer();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texStorage2D(gl.TEXTURE_2D, mip ? 1 + Math.floor(Math.log2(Math.max(w, h))) : 1, hdr ? gl.RGBA16F : gl.RGBA8, w, h);
    filter(gl.TEXTURE_2D, mip ? 'mip' : 'linear');
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    let buffer;
    if (depth) {
      buffer = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, buffer);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, buffer);
    }
    const smooth = samples ? createSmooth(w, h, samples) : null;
    return {
      texture, framebuffer, w, h, mip, smooth,
      dispose() { gl.deleteTexture(texture); gl.deleteFramebuffer(framebuffer); if (buffer) gl.deleteRenderbuffer(buffer); if (smooth) smooth.dispose(); }
    };
  };

  // 画面いっぱいに1回描く。dst が null なら、見えている画面へ
  const empty = gl.createVertexArray();
  const pass = (dst, p, textures, values) => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, dst ? dst.framebuffer : null);
    gl.viewport(0, 0, dst ? dst.w : canvas.width, dst ? dst.h : canvas.height);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    use(p); bind(textures); set(values);
    gl.bindVertexArray(empty);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (dst && dst.mip) { gl.bindTexture(gl.TEXTURE_2D, dst.texture); gl.generateMipmap(gl.TEXTURE_2D); }
  };

  // ふつうの canvas に描いた絵を、部屋の中で使えるようにする
  const canvasTexture = (w, h, paint, { mip = true, scale = 1 } = {}) => {
    const image = document.createElement('canvas'), g = image.getContext('2d'), texture = gl.createTexture();
    image.width = Math.max(1, Math.round(w * scale)); image.height = Math.max(1, Math.round(h * scale));
    const it = {
      texture, w, h,
      update(draw = paint) {
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.clearRect(0, 0, image.width, image.height);
        g.setTransform(scale, 0, 0, scale, 0, 0);
        draw(g, w, h);
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, image);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
        filter(gl.TEXTURE_2D, mip ? 'mip' : 'linear');
        if (mip) gl.generateMipmap(gl.TEXTURE_2D);
        return it;
      },
      dispose() { gl.deleteTexture(texture); }
    };
    return it.update();
  };

  // ぼかしの段。at(1) が弱く、数が大きいほど強い
  const down = program(BLUR_DOWN), up = program(BLUR_UP);
  const blurChain = (w, h, hdr, levels) => {
    const downs = [], ups = [];
    for (let i = 1; i <= levels; i++) {
      downs.push(target(w >> i, h >> i, { hdr }));
      if (i > 1 && i < levels) ups[i - 1] = target(w >> i, h >> i, { hdr });
    }
    return {
      levels,
      run(source) {
        let from = source;
        for (const to of downs) { pass(to, down, { uSource: from }, { uStep: [1 / from.w, 1 / from.h] }); from = to; }
        for (let i = levels - 2; i > 0; i--) { pass(ups[i], up, { uSource: from }, { uStep: [1.4 / from.w, 1.4 / from.h] }); from = ups[i]; }
      },
      at: i => ups[i - 1] || downs[i - 1],
      dispose() { for (const t of [...downs, ...ups]) if (t) t.dispose(); }
    };
  };

  return { gl, program, use, set, bind, filter, target, pass, canvasTexture, blurChain };
};
