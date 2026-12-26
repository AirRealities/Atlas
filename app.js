(() => {
function tray(parent, before) {
  const el = document.createElement('div');
  el.style.cssText = 'display:none;flex:1 1 100%;align-items:center;gap:8px;padding:8px 12px;border:1px dashed #8886;border-radius:12px;font-size:14px;min-width:0';
  parent.insertBefore(el, before);
  const t = { el, file: null, show(f) {
    t.file = f; el.textContent = ''; el.style.display = f ? 'flex' : 'none';
    if (!f) return;
    const name = document.createElement('span'), x = document.createElement('button');
    name.textContent = f.name; name.style.cssText = 'flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap';
    x.type = 'button'; x.className = 'btn'; x.textContent = '×'; x.title = 'Убрать файл'; x.onclick = () => t.show(null);
    el.append(name, x);
  } };
  return t;
}
function composer() {
  const feed = tray($('nt').parentNode, $('nt').nextSibling), form = $('mi').closest('form'), chat = tray(form.parentNode, form), waiting = {};
  chat.el.style.flex = 'none'; chat.el.style.margin = '0 10px';
  $('mi').required = false;
  document.addEventListener('click', () => setTimeout(() => chat.show(waiting[cur] || null)));
  const show = chat.show;
  return { feed, get: c => waiting[c], set(c, f) { waiting[c] = f; if (c === cur) show(f); }, chat };
}
if (!location.protocol.startsWith('http')) {
  const safe = t => t.replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const comp = composer();
  comp.chat.el.addEventListener('click', e => { if (e.target.tagName === 'BUTTON') comp.set(cur, null); });
  const choose = done => {
    const input = document.createElement('input');
    input.type = 'file';
    input.onchange = () => { if (input.files[0]) done(input.files[0]); };
    input.click();
  };
  const parts = (text, f) => {
    if (!f) return [safe(text), ''];
    const url = URL.createObjectURL(f), img = /^image\/(jpeg|png|gif|webp)$/.test(f.type);
    const link = img ? '' : `<a href="${url}" download="${safe(f.name)}" style="color:inherit"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-3px"><path d="M20 11l-8 8a5 5 0 0 1-7-7l9-9a3.5 3.5 0 0 1 5 5l-9 9a2 2 0 0 1-3-3l8-8"/></svg> ${safe(f.name)}</a>`;
    return [safe(text) + (text && link ? '<br>' : '') + link, img ? url : ''];
  };
  window.pickChat = () => { const c = cur; choose(f => comp.set(c, f)); };
  window.send = e => {
    e.preventDefault();
    const text = $('mi').value.trim(), f = comp.get(cur);
    if (!text && !f) return;
    const [html, img] = parts(text, f);
    chats[cur].push(['Я', html, img]);
    $('mi').value = ''; comp.set(cur, null); rm();
  };
  window.addNews = () => {
    const text = $('nt').value.trim(), f = comp.feed.file;
    if (!text && !f && !npImg) return;
    const [html, img] = parts(text, f);
    news.unshift({ a: 'Pixel Dev', t: html, d: 'сейчас', img: img || npImg });
    $('nt').value = ''; comp.feed.show(null); npImg = ''; $('np').classList.add('hide'); $('np').innerHTML = ''; rn();
  };
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'btn'; b.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-3px"><path d="M20 11l-8 8a5 5 0 0 1-7-7l9-9a3.5 3.5 0 0 1 5 5l-9 9a2 2 0 0 1-3-3l8-8"/></svg> Выложить файл';
  b.onclick = () => choose(f => comp.feed.show(f));
  $('nt').parentNode.insertBefore(b, comp.feed.el.nextSibling);
  return;
}
let me = null, last = null, sending = false;
const comp = composer();
comp.chat.el.addEventListener('click', e => { if (e.target.tagName === 'BUTTON') comp.set(cur, null); });
try { me = JSON.parse(localStorage.getItem('me')) } catch (e) {}
const esc = s => String(s || '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
async function api(body) {
  const r = await fetch('/api/atlas', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...body, token: me && me.token }) });
  const j = await r.json().catch(() => ({ error: 'Сервер не отвечает' }));
  if (r.status === 401 && me) logout();
  if (!r.ok) throw new Error(j.error);
  return j;
}
const pic = i => i.img ? '/api/atlas?img=' + encodeURIComponent(i.img) : '';
const isImg = f => f && /^image\/(jpeg|png|gif|webp)$/.test(f.type);
const url = f => '/api/atlas?file=' + encodeURIComponent(f.id);
const body = i => esc(i.text) + (i.file && !isImg(i.file) ? `${i.text ? '<br>' : ''}<a href="${url(i.file)}" download><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-3px"><path d="M20 11l-8 8a5 5 0 0 1-7-7l9-9a3.5 3.5 0 0 1 5 5l-9 9a2 2 0 0 1-3-3l8-8"/></svg> ${esc(i.file.name)}</a>` : '');
const media = i => isImg(i.file) ? url(i.file) : pic(i);
function chooseFile(done) {
  const input = document.createElement('input');
  input.type = 'file';
  input.onchange = async () => {
    let f = input.files[0];
    if (!f) return;
    const name = f.name;
    try {
      if (f.size > 3e6 && /^image\/(jpeg|png|webp)$/.test(f.type)) {
        const bmp = await createImageBitmap(f), k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
        const c = document.createElement('canvas');
        c.width = bmp.width * k; c.height = bmp.height * k;
        c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
        f = await new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.85));
      }
      if (f.size > 3e6) return alert('Файл больше 3 МБ');
      const r = new FileReader();
      r.onload = () => done({ name, type: f.type, data: r.result.split(',')[1] || '' });
      r.readAsDataURL(f);
    } catch (e) { alert('Не получилось прочитать файл') }
  };
  input.click();
}
const KEEP = ['cn', 'av', 'ph'];
function move(from, to) {
  const v = localStorage.getItem(from);
  if (v === null) return;
  localStorage.removeItem(from); localStorage.setItem(to, v);
}
function logout() {
  KEEP.forEach(k => move(k, k + ':' + me.name));
  localStorage.removeItem('me'); location.reload();
}
const del = i => me.role === 'teacher' || i.who === me.name ? `<br><button type="button" class="btn" data-del="${esc(i.id)}">Удалить</button>` : '';
document.head.insertAdjacentHTML('beforeend', '<style>#cl [data-del]{display:none}#cl [data-del]+br{display:none}</style>');
document.addEventListener('click', e => {
  const b = e.target.closest('[data-del]');
  if (!b) return;
  e.stopPropagation();
  if (confirm('Удалить запись?')) push({ a: 'delete', id: b.dataset.del });
}, true);
const GROUPS = Object.keys(chats);
const peer = i => i.who === me.name ? i.to : i.who;
function overlay() {
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;inset:0;z-index:150;overflow:auto;background:Canvas;color:CanvasText;padding:24px';
  const close = document.createElement('button');
  close.className = 'btn'; close.textContent = 'Закрыть'; close.onclick = () => box.remove();
  box.append(close);
  document.body.append(box);
  return box;
}
function line(box, tag, text, fn) {
  const e = document.createElement(tag);
  e.textContent = text;
  if (fn) { e.className = 'btn'; e.style.cssText = 'display:block;width:100%;margin:8px 0;text-align:left'; e.onclick = fn; }
  box.append(e);
  return e;
}
async function people() {
  try {
    const { names } = await api({ a: 'members' }), box = overlay();
    line(box, 'h2', 'Люди');
    names.sort((x, y) => x.localeCompare(y, 'ru')).forEach(n => line(box, 'button', n === me.name ? n + ' (это вы)' : n, () => profile(n)));
  } catch (e) { alert(e.message) }
}
async function profile(name) {
  try {
    const p = await api({ a: 'profile', name }), box = overlay();
    line(box, 'h2', p.name);
    if (p.role === 'teacher') line(box, 'p', 'Админ');
    line(box, 'p', p.bio || 'О себе пока ничего');
    if (p.name !== me.name) line(box, 'button', 'Написать', () => {
      document.querySelectorAll('body > div').forEach(d => { if (d.style.zIndex === '150') d.remove() });
      if (!chats[p.name]) { chats[p.name] = [['Atlas', 'Напиши первым', '']]; rc(); }
      document.querySelector('nav button[data-p=chat]').click();
      openC(p.name);
    });
    news.filter(n => n.a === esc(p.name)).forEach(n => box.insertAdjacentHTML('beforeend', `<div class="post"><span class="muted">${n.d}</span><p>${n.t}</p>${n.img ? `<img class="pic" src="${n.img}" alt="">` : ''}</div>`));
  } catch (e) { alert(e.message) }
}
let inbox = [], homework = [];
const seenKey = () => 'seen:' + me.name;
const seen = () => { try { return JSON.parse(localStorage.getItem(seenKey())) || {} } catch (e) { return {} } };
const chatOf = i => i.to ? peer(i) : i.chat;
function badge(el, n) {
  let s = el.querySelector('.badge');
  if (!n) return s && s.remove();
  if (!s) { s = document.createElement('span'); s.className = 'badge'; el.append(s); }
  s.textContent = n > 99 ? '99+' : n;
}
function badges() {
  const s = seen(), count = {};
  if (cur && !$('chat').classList.contains('hide')) {
    s[cur] = Date.now();
    try { localStorage.setItem(seenKey(), JSON.stringify(s)) } catch (e) {}
  }
  inbox.forEach(i => { const k = chatOf(i); if (i.who !== me.name && i.at > (s[k] || 0) && !(k === cur && !$('chat').classList.contains('hide'))) count[k] = (count[k] || 0) + 1; });
  [...$('cl').children].forEach(row => { const b = row.querySelector('b'); if (b) badge(b, count[b.textContent]); });
  const nav = document.querySelector('nav button[data-p=chat]');
  if (nav) badge(nav, Object.values(count).reduce((a, n) => a + n, 0));
}
document.addEventListener('click', () => setTimeout(() => me && badges()));
async function myGrades(name) {
  try {
    const { list, points } = await api({ a: 'grades', name }), box = overlay();
    line(box, 'h2', (name || me.name) + ': ' + points + ' очков');
    if (!list.length) line(box, 'p', 'Оценок пока нет');
    list.forEach(g => line(box, 'p', g.subject + ': ' + g.mark + ' — ' + g.text));
  } catch (e) { alert(e.message) }
}
async function gradeBook() {
  try {
    const { users } = await api({ a: 'users' }), box = overlay();
    line(box, 'h2', 'Кому ставим оценку');
    users.filter(u => !u.none && u.ok && u.role !== 'teacher').forEach(u => line(box, 'button', u.name, () => {
      const pick = overlay();
      line(pick, 'h2', u.name);
      line(pick, 'button', 'Посмотреть оценки', () => myGrades(u.name));
      if (!homework.length) line(pick, 'p', 'Сначала добавьте ДЗ');
      homework.forEach(h => line(pick, 'button', h.subject + ': ' + h.text, async () => {
        const mark = prompt('Оценка от 2 до 5');
        if (!mark) return;
        try { await api({ a: 'grade', name: u.name, id: h.id, mark }); alert('Оценка сохранена'); } catch (e) { alert(e.message) }
      }));
    }));
  } catch (e) { alert(e.message) }
}
async function load() {
  const { v, items } = await api({ a: 'feed', v: last });
  if (!items) return;
  last = v;
  inbox = items.filter(i => i.type === 'msg'); homework = items.filter(i => i.type === 'hw').reverse();
  news = items.filter(i => i.type === 'post').reverse().map(i => ({ a: esc(i.who), t: body(i) + del(i), d: new Date(i.at).toLocaleDateString('ru'), img: media(i) }));
  const done = new Set(st.get('done') || []);
  hw = items.filter(i => i.type === 'hw').reverse().map(i => ({ s: esc(i.subject), t: esc(i.text) + del(i), due: esc(i.due), ok: done.has(i.at), at: i.at }));
  items.forEach(i => { if (i.to && !chats[peer(i)]) chats[peer(i)] = []; });
  for (const k in chats) {
    chats[k] = items.filter(i => i.type === 'msg' && (i.to ? peer(i) === k : i.chat === k)).map(i => [i.who === me.name ? 'Я' : esc(i.who), body(i) + del(i), media(i)]);
    if (!chats[k].length) chats[k] = [['Atlas', 'Напиши первым', '']];
  }
  rn(); rh(); rc(); if (cur) rm();
  badges();
  pt(document.querySelector('#pt .on').dataset.t);
}
async function push(body) {
  try { await api(body); await load(); return true } catch (e) { alert(e.message); return false }
}
window.addNews = async () => {
  const text = $('nt').value.trim(), file = comp.feed.file;
  if (sending || (!text && !npImg && !file)) return;
  sending = true;
  if (await push({ a: 'post', text, img: npImg, file })) { $('nt').value = ''; comp.feed.show(null); npImg = ''; $('np').classList.add('hide'); $('np').innerHTML = ''; }
  sending = false;
};
window.send = async e => {
  e.preventDefault();
  const text = $('mi').value.trim(), chat = cur, file = comp.get(chat);
  if (sending || (!text && !file)) return;
  sending = true;
  if (await push({ a: 'msg', ...(GROUPS.includes(chat) ? { chat } : { to: chat }), text, file })) { $('mi').value = ''; comp.set(chat, null); }
  sending = false;
};
window.pickChat = () => { const chat = cur; chooseFile(file => comp.set(chat, file)); };
const fb = document.createElement('button');
fb.type = 'button'; fb.className = 'btn'; fb.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-3px"><path d="M20 11l-8 8a5 5 0 0 1-7-7l9-9a3.5 3.5 0 0 1 5 5l-9 9a2 2 0 0 1-3-3l8-8"/></svg> Выложить файл'; fb.style.margin = '8px 16px';
fb.onclick = () => chooseFile(file => comp.feed.show(file));
$('nt').parentNode.insertBefore(fb, comp.feed.el.nextSibling);
$('hl').addEventListener('change', () => st.set('done', [...$('hl').querySelectorAll('input')].map((c, i) => c.checked ? hw[i].at : 0).filter(Boolean)));
const add = document.createElement('button');
add.className = 'btn'; add.textContent = 'Добавить ДЗ'; add.style.margin = '12px 16px';
add.onclick = () => {
  const subject = prompt('Предмет'); if (!subject) return;
  const text = prompt('Что задали'); if (!text) return;
  push({ a: 'hw', subject, text, due: prompt('На когда') || '' });
};

news = []; hw = []; for (const k in chats) chats[k] = [['Atlas', 'Загрузка…', '']];
pdata.p = () => news.filter(n => n.a === esc(me.name)).map(n => `<div class="post"><b>${n.a}</b> <span class="muted">· ${n.d}</span><p>${n.t}</p>${n.img ? `<img class="pic" src="${n.img}" onclick="lb(this.src)">` : ''}</div>`).join('');
pdata.r = () => '';
rn(); rh(); rc();

window.chatMembers = async () => { if (!GROUPS.includes(cur)) return [me.name, cur]; const { names } = await api({ a: 'members' }); return [me.name, ...names.filter(n => n !== me.name)]; };
async function students() {
  let users;
  try { ({ users } = await api({ a: 'users' })) } catch (e) { return alert(e.message) }
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;inset:0;z-index:150;overflow:auto;background:Canvas;color:CanvasText;padding:24px';
  const button = (text, fn) => {
    const b = document.createElement('button');
    b.className = 'btn'; b.textContent = text; b.style.margin = '4px'; b.onclick = fn;
    return b;
  };
  const act = async body => {
    try { await api(body); box.remove(); students() } catch (e) { alert(e.message) }
  };
  box.append(button('Закрыть', () => box.remove()));
  users.filter(u => u.role !== 'teacher').sort((x, y) => x.ok - y.ok).forEach(u => {
    const row = document.createElement('p');
    if (u.none) { row.textContent = u.name + ' — не зарегистрирован'; box.append(row); return; }
    row.textContent = u.name + (u.ok ? ' — зарегистрирован ' : ' (ждёт подтверждения) ');
    if (!u.ok) row.append(button('Принять', () => act({ a: 'approve', name: u.name })));
    row.append(button('Новый пароль', () => { const pass = prompt('Новый пароль для ' + u.name); if (pass) act({ a: 'reset', name: u.name, pass }) }),
      button('Удалить', () => { if (confirm('Удалить аккаунт ' + u.name + '?')) act({ a: 'remove', name: u.name }) }));
    box.append(row);
  });
  document.body.append(box);
}
function start() {
  const pr = document.querySelector('.pr');
  pr.querySelector('h3').textContent = me.name;
  pr.querySelectorAll('.muted, p').forEach(x => x.remove());
  $('fol').textContent = 'Выйти';
  $('fol').onclick = logout;
  const button = (text, fn) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'btn'; b.textContent = text; b.style.margin = '4px'; b.onclick = fn;
    return b;
  };
  pr.append(button('Сменить пароль', async () => {
    const old = prompt('Старый пароль'), pass = old && prompt('Новый пароль (от 6 символов)');
    if (!pass) return;
    try { me = await api({ a: 'passwd', old, pass }); localStorage.setItem('me', JSON.stringify(me)); alert('Пароль изменён'); }
    catch (e) { alert(e.message) }
  }));
  pr.append(button('Люди', people), button('Мой профиль', () => profile(me.name)), button('Мои оценки', () => myGrades()), button('О себе', async () => {
    try {
      const old = (await api({ a: 'profile', name: me.name })).bio, bio = prompt('О себе (видно всему классу)', old);
      if (bio !== null) await api({ a: 'bio', bio });
    } catch (e) { alert(e.message) }
  }));
  if (me.role === 'teacher') {
    pr.append(button('Добавить ДЗ', add.onclick), button('Поставить оценку', gradeBook));
    $('hw').insertBefore(add, $('hl'));
    pr.append(button('Ученики', students));
  }
  $('av').firstChild.textContent = me.name[0].toUpperCase();
  load().catch(e => alert(e.message));
  setInterval(() => { if (!document.hidden) load().catch(() => {}) }, 10000);
}
if (me) return start();

const box = document.createElement('div');
box.style.cssText = 'position:fixed;inset:0;z-index:150;overflow:auto;display:flex;background:var(--bg,Canvas);color:var(--tx,CanvasText);padding:24px';
box.innerHTML = `<style>
#lf{margin:auto;width:100%;max-width:340px;display:grid;gap:14px;animation:lin .4s}
#lf .logo{width:64px;height:64px;border-radius:20px;background:var(--tx,CanvasText);color:var(--bg,Canvas);display:grid;place-items:center;font:800 32px sans-serif}
#lf h2{margin:0;font-size:30px}#lf p{margin:0;opacity:.6}
#lf label{display:grid;gap:6px;font-size:13px;font-weight:600}
#lf input{box-sizing:border-box;width:100%;padding:15px;border-radius:14px;border:1.5px solid #8884;background:#8881;color:inherit;font-size:16px;outline:none}
#lf input:focus{border-color:var(--tx,CanvasText)}
#lf button{border:0;border-radius:99px;padding:16px;font:700 16px sans-serif;background:var(--tx,CanvasText);color:var(--bg,Canvas)}
#lf button:disabled{opacity:.5}
#le{color:#ff4d63;font-size:14px;min-height:18px}
@keyframes lin{from{opacity:0;transform:translateY(12px)}}
</style>
<form id="lf"><div class="logo">A</div><h2>Atlas</h2><p>Соцсеть нашего класса</p>
<label>Номерок<input id="lc" autocomplete="username" autocapitalize="characters" placeholder="Например, 01А" required></label>
<label>Пароль<input id="lp" type="password" autocomplete="current-password" placeholder="Не меньше 6 символов" minlength="6" required></label>
<p>Входите впервые? Придумайте пароль и запомните его.</p>
<div id="le" role="alert"></div><button id="lin">Войти</button></form>`;
document.body.appendChild(box);
$('lf').onsubmit = async e => {
  e.preventDefault();
  $('le').textContent = ''; $('lin').disabled = true;
  try {
    me = null;
    const j = await api({ a: 'login', pass: $('lp').value, code: $('lc').value });
    me = j; KEEP.forEach(k => move(k + ':' + me.name, k)); localStorage.setItem('me', JSON.stringify(j)); location.reload();
  } catch (err) { $('le').textContent = err.message; $('lin').disabled = false; }
};
})();
