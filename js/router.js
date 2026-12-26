// アドレスと「戻る」。#works や #likes/phones の形で、いまいる場所を表す
const PASSING = 700; // これより早く次へ移った場所は、通りすぎただけなので履歴に残さない（ミリ秒）

export const createRouter = ({ places, items, onMove }) => {
  let moved = -Infinity, leaving = null;

  const here = () => {
    let name = '', id = '';
    try { [name, id = ''] = decodeURIComponent(location.hash.slice(1)).split('/'); } catch { /* 読めない文字なら、部屋へ */ }
    const place = Math.max(0, places.indexOf(name));
    return { place, item: place === 1 ? items.indexOf(id) : -1 };
  };
  const address = (place, item) => place ? `#${places[place]}${item >= 0 ? '/' + items[item] : ''}` : location.pathname + location.search;

  // 場所を書きとめる。ひとつ前の場所へ戻る動きなら、ブラウザの「戻る」と同じことをして、同じ場所が2つ並ばないようにする
  const record = (place, item) => {
    if (leaving) { leaving = [place, item]; return; }
    const now = here(), state = history.state || {}, from = address(now.place, now.item), to = address(place, item);
    if (from === to) return;
    const time = performance.now(), passing = now.item < 0 && item < 0 && time - moved < PASSING;
    const closing = now.item >= 0 && item < 0 && place === now.place, swapping = now.item >= 0 && item >= 0;
    moved = time;
    if ((passing || closing) && state.from === to) { leaving = [place, item]; history.back(); return; }
    const replace = passing || swapping;
    try { history[replace ? 'replaceState' : 'pushState']({ ...state, from: replace ? state.from : from }, '', to); } catch { /* 短い間に多すぎると断られる。動きには関係ない */ }
  };

  addEventListener('popstate', () => {
    const now = here();
    if (leaving) {
      const [place, item] = leaving;
      leaving = null;
      if (place !== now.place || item !== now.item) record(place, item);
      return;
    }
    moved = -Infinity;
    onMove(now.place, now.item);
  });

  return { here, record };
};
