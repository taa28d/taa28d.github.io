// HTML を作る・書きかえる小さな道具
import { clamp } from './math.js';

export const make = markup => {
  const template = document.createElement('template');
  template.innerHTML = markup;
  return template.content.firstElementChild;
};

export const button = (className, label, inside = '') => {
  const it = make(`<button type="button" class="${className}">${inside}</button>`);
  if (inside) it.setAttribute('aria-label', label); else it.textContent = label;
  return it;
};

export const anchor = (className, href, ...inside) => {
  const it = make(`<a class="${className}" target="_blank" rel="noopener noreferrer"></a>`);
  if (href) it.href = href;
  it.append(...inside);
  return it;
};

export const image = src => { const it = new Image(); it.src = src; it.alt = ''; it.decoding = 'async'; return it; };

export const line = (size, shapes, width = 1.7) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${shapes}</svg>`;

// 毎コマ書くので、前と同じ値なら何もしない
const kept = new WeakMap();
export const write = (element, name, value) => {
  let last = kept.get(element);
  if (!last) kept.set(element, last = {});
  if (last[name] === value) return;
  last[name] = value;
  element.style[name] = value;
};
// inherit にするのは、親が隠れたときに子だけ残らないように
export const show = (element, yes) => write(element, 'visibility', yes ? 'inherit' : 'hidden');
export const fade = (element, amount) => write(element, 'opacity', Math.round(clamp(amount) * 100) / 100);
export const move = (element, x, y, scale = 1) => write(element, 'transform', `translate(${x.toFixed(2)}px,${y.toFixed(2)}px)${scale === 1 ? '' : ` scale(${scale.toFixed(4)})`}`);
export const box = (element, w, h) => { write(element, 'width', w + 'px'); write(element, 'height', h + 'px'); };
