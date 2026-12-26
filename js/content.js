// 載せる中身は index.html に書いてある。部屋で見せるために、ここで読み取る

const all = (from, selector) => [...from.querySelectorAll(selector)];
const own = node => [...node.childNodes].filter(n => n.nodeType === Node.TEXT_NODE).map(n => n.data).join('').trim();
const link = node => { const a = node.querySelector('a'); return a ? a.href : ''; };
const pictures = node => all(node, 'img').map(image => image.getAttribute('src'));

export const readContent = (page = document) => {
  const [github, ...repos] = all(page, '#github li').map(li => ({ name: li.textContent.trim(), icon: pictures(li)[0], href: link(li) }));
  return {
    name: page.querySelector('h1').textContent,
    titles: Object.fromEntries(all(page, 'main > section').map(section => [section.id, section.querySelector('h2').textContent])),
    likes: all(page, '#likes > ul > li').map(li => ({ id: li.dataset.id, name: own(li), models: all(li, 'li').map(own) })),
    works: all(page, '#works li').map(li => ({ name: li.textContent.trim(), icon: pictures(li)[0], shot: li.dataset.shot, href: link(li) })),
    career: all(page, '#career li').map(li => ({ when: li.querySelector('time').textContent, text: own(li), icons: pictures(li), start: 'start' in li.dataset })),
    github, repos
  };
};
