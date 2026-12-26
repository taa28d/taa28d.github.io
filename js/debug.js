// アドレスに ?debug を付けたときだけ出る、実機で確かめるための数字
import { make } from './dom.js';

export const showNumbers = app => {
  const box = make('<pre class="numbers"></pre>'), { view } = app, chip = app.G.gl.getExtension('WEBGL_debug_renderer_info');
  Object.assign(box.style, { position: 'absolute', left: view.safe.left + 8 + 'px', top: view.safe.top + 8 + 'px', margin: 0, padding: '8px 10px', borderRadius: '10px', background: 'rgba(0,0,0,.6)', font: '12px/1.45 monospace', pointerEvents: 'none', userSelect: 'text' });
  app.root.append(box);
  const name = chip ? app.G.gl.getParameter(chip.UNMASKED_RENDERER_WEBGL) : '', times = [];
  const count = now => {
    requestAnimationFrame(count);
    times.push(now);
    while (times[0] < now - 1000) times.shift();
  };
  requestAnimationFrame(count);
  setInterval(() => {
    const { safe } = view;
    box.textContent = [`${view.w}×${view.h}（画面 ${screen.width}×${screen.height}）×${devicePixelRatio}`, `余白 ${safe.top} ${safe.right} ${safe.bottom} ${safe.left}`, `描く細かさ ${view.dpr.toFixed(2)}　毎秒 ${times.length}`, name].join('\n');
  }, 500);
};
