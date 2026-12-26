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
// Атли, маскот Atlas (нарисован учениками)
const ATLI = 'data:image/webp;base64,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';
const ATLI_HEAD = 'data:image/webp;base64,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';
document.querySelectorAll('link[rel*="icon"]').forEach(l => l.remove());
document.head.insertAdjacentHTML('beforeend', `<link rel="icon" href="${ATLI_HEAD}"><style>
.atli-empty{text-align:center;margin:32px auto;opacity:.95}.atli-empty img{width:130px;height:130px;border-radius:32px;display:block;margin:0 auto 10px}
.m img.pic[src^="data:image/webp"]{width:120px;height:120px;border-radius:24px}
.atli-av{width:28px;height:28px;border-radius:50%;vertical-align:middle;margin-right:8px}</style>`);
function empties() {
  [['nl', 'Пока тихо. Напиши первый пост!'], ['hl', 'Пока нет домашки']].forEach(([id, text]) => {
    if (!$(id).children.length) $(id).innerHTML = `<div class="atli-empty"><img src="${ATLI}" alt="Атли">${text}</div>`;
  });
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
const del = i => i.log ? '<br><small>' + new Date(i.at).toLocaleString('ru') + '</small>' : me.role === 'teacher' || i.who === me.name ? `<br><button type="button" data-del="${esc(i.id)}" aria-label="Удалить" title="Удалить">×</button>` : '';
document.head.insertAdjacentHTML('beforeend', '<style>.post:has([data-del]),.m:has([data-del]){position:relative;padding-right:38px}button[data-del]{position:absolute;top:6px;right:6px;width:26px;height:26px;padding:0;border:0;border-radius:50%;background:#8883;color:inherit;font:18px/26px sans-serif;cursor:pointer}br:has(+button[data-del]){display:none}#cl [data-del]{display:none}#cl [data-del]+br{display:none}</style>');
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
function openDM(name) {
  document.querySelectorAll('body > div').forEach(d => { if (d.style.zIndex === '150') d.remove() });
  if (!chats[name]) { chats[name] = [['Atlas', 'Напиши первым', ATLI]]; rc(); }
  document.querySelector('nav button[data-p=chat]').click();
  openC(name);
}
async function messages() {
  try {
    const { names } = await api({ a: 'members' }), box = overlay();
    line(box, 'h2', 'Сообщения в личку');
    const others = names.filter(n => n !== me.name).sort((x, y) => x.localeCompare(y, 'ru'));
    if (!others.length) line(box, 'p', 'Пока писать некому');
    others.forEach(n => line(box, 'button', n, () => openDM(n)));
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
  [...$('cl').children].forEach(row => { const b = row.querySelector('b'); if (!b) return;
    const name = [...b.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join('');
    badge(b, count[name]);
    if (name === 'Входы' && !b.querySelector('img')) b.insertAdjacentHTML('afterbegin', `<img class="atli-av" src="${ATLI_HEAD}" alt="">`); });
  const nav = document.querySelector('nav button[data-p=chat]');
  if (nav) badge(nav, Object.values(count).reduce((a, n) => a + n, 0));
}
document.addEventListener('click', () => setTimeout(() => me && badges()));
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
    if (!chats[k].length) chats[k] = [['Atlas', 'Напиши первым', ATLI]];
  }
  rn(); rh(); rc(); if (cur) rm();
  empties();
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
  pr.append(button('Сообщения в личку', messages));
  const set = document.createElement('div');
  set.className = 'set';
  set.append(button('Сменить пароль', async () => {
    const old = prompt('Старый пароль'), pass = old && prompt('Новый пароль (от 6 символов)');
    if (!pass) return;
    try { me = await api({ a: 'passwd', old, pass }); localStorage.setItem('me', JSON.stringify(me)); alert('Пароль изменён'); }
    catch (e) { alert(e.message) }
  }));
  if (me.role === 'teacher') {
    chats['Входы'] = [['Atlas', 'Загрузка…', '']]; rc();
    set.append(button('Ученики', students));
    $('hw').insertBefore(add, $('hl'));
  }
  $('settings').append(set);
  $('av').firstChild.textContent = me.name[0].toUpperCase();
  load().catch(e => alert(e.message));
  setInterval(() => { if (!document.hidden) load().catch(() => {}) }, 10000);
}
if (me) return start();

const box = document.createElement('div');
box.style.cssText = 'position:fixed;inset:0;z-index:150;overflow:auto;display:flex;background:var(--bg,Canvas);color:var(--tx,CanvasText);padding:24px';
box.innerHTML = `<style>
#lf{margin:auto;width:100%;max-width:340px;display:grid;gap:14px;animation:lin .4s}
#lf .logo{width:120px;height:120px;border-radius:30px;justify-self:center}
#lf h2{margin:0;font-size:30px}#lf p{margin:0;opacity:.6}
#lf label{display:grid;gap:6px;font-size:13px;font-weight:600}
#lf input{box-sizing:border-box;width:100%;padding:15px;border-radius:14px;border:1.5px solid #8884;background:#8881;color:inherit;font-size:16px;outline:none}
#lf input:focus{border-color:var(--tx,CanvasText)}
#lf button{border:0;border-radius:99px;padding:16px;font:700 16px sans-serif;background:var(--tx,CanvasText);color:var(--bg,Canvas)}
#lf button:disabled{opacity:.5}
#le{color:#ff4d63;font-size:14px;min-height:18px}
@keyframes lin{from{opacity:0;transform:translateY(12px)}}
</style>
<form id="lf"><img class="logo" alt="Атли"><h2>Atlas</h2><p>Соцсеть нашего класса</p>
<label>Номерок<input id="lc" autocomplete="username" autocapitalize="characters" required></label>
<label>Пароль<input id="lp" type="password" autocomplete="current-password" placeholder="Не меньше 6 символов" minlength="6" required></label>
<p>Входите впервые? Придумайте пароль и запомните его.</p>
<p style="font-size:12px">Входы записываются и видны учителю.</p><div id="le" role="alert"></div><button id="lin">Войти</button></form>`;
document.body.appendChild(box);
box.querySelector('.logo').src = ATLI;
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
