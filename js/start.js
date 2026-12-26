// 入口。部屋（3D）を開く。使えない端末・途中の失敗・時間がかかりすぎるときは、文字のページのままにする
const page = document.documentElement;
const WAIT = 9000; // はじめの絵がこれより遅いときは、待たせずに文字のページへ（ミリ秒。見えている間だけ数える）

const decide = mode => {
  if (page.dataset.mode) return false;
  page.dataset.mode = mode;
  return true;
};

// 裏のタブで開かれたときは、見に来るまで待つ（裏では絵を描けない）
const seen = async () => { while (document.hidden) await new Promise(done => document.addEventListener('visibilitychange', done, { once: true })); };

const open = async () => {
  // 3D の中身が端末に消されるのが続いたときは、あきらめて文字のページにする（app.js が数えている）
  if (history.state && history.state.lost >= 3) throw new Error('3D が続けられない');
  await seen();
  const { openRoom } = await import('./app.js');
  const room = await openRoom();
  if (!decide('room')) room.close();
};

let late = 0;
const count = () => { clearTimeout(late); if (!document.hidden) late = setTimeout(decide, WAIT, 'flat'); };
document.addEventListener('visibilitychange', count);
count();
open().catch(error => { console.info(error.message); decide('flat'); }).finally(() => { clearTimeout(late); document.removeEventListener('visibilitychange', count); });
