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
  const r = await fetch('/api/atlas5', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...body, token: me && me.token }) });
  const j = await r.json().catch(() => ({ error: 'Сервер не отвечает' }));
  if (r.status === 401 && me) logout();
  if (!r.ok) throw new Error(j.error);
  return j;
}
const pic = i => i.img ? '/api/atlas5?img=' + encodeURIComponent(i.img) : '';
const isImg = f => f && /^image\/(jpeg|png|gif|webp)$/.test(f.type);
const url = f => '/api/atlas5?file=' + encodeURIComponent(f.id);
// ссылки в постах и сообщениях: Яндекс Музыка и YouTube становятся плеерами (идея из версии Алисы)
const embedOf = u => {
  let m;
  if ((m = u.match(/^https:\/\/music\.yandex\.ru\/album\/(\d+)\/track\/(\d+)/))) return ['https://music.yandex.ru/iframe/#track/' + m[2] + '/' + m[1], 180];
  if ((m = u.match(/^https:\/\/music\.yandex\.ru\/album\/(\d+)/))) return ['https://music.yandex.ru/iframe/#album/' + m[1], 360];
  if ((m = u.match(/^https:\/\/music\.yandex\.ru\/track\/(\d+)/))) return ['https://music.yandex.ru/iframe/#track/' + m[1], 180];
  if ((m = u.match(/^https:\/\/(?:(?:www\.|m\.)?youtube\.com\/(?:watch\?(?:[^\s#]*&)?v=|shorts\/)|youtu\.be\/)([\w-]{11})/))) return ['https://www.youtube-nocookie.com/embed/' + m[1], 160];
  return null;
};
const rich = t => String(t || '').split(/(https?:\/\/[^\s<>"']+)/).map((p, n) => {
  if (!(n % 2)) return esc(p);
  const a = `<a href="${esc(p)}" target="_blank" rel="noopener" style="color:inherit;word-break:break-all">${esc(p)}</a>`, e = embedOf(p);
  return e ? a + `<iframe src="${esc(e[0])}" title="Плеер" style="display:block;border:0;border-radius:12px;width:270px;max-width:100%;height:${e[1]}px;margin-top:6px" loading="lazy" allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowfullscreen></iframe>` : a;
}).join('');
const body = i => isRec(i.file) ? rich(i.text) + playBtn(i.file) : rich(i.text) + (i.file && !isImg(i.file) ? `${i.text ? '<br>' : ''}<a href="${url(i.file)}" download><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-3px"><path d="M20 11l-8 8a5 5 0 0 1-7-7l9-9a3.5 3.5 0 0 1 5 5l-9 9a2 2 0 0 1-3-3l8-8"/></svg> ${esc(i.file.name)}</a>` : '');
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
const HERO = 'data:image/webp;base64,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';
const LOGO = 'data:image/webp;base64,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';
const ATLI_HEAD = 'data:image/webp;base64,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';
document.querySelectorAll('link[rel*="icon"]').forEach(l => l.remove());
document.head.insertAdjacentHTML('beforeend', `<link rel="icon" href="${ATLI_HEAD}"><style>
.atli-empty{text-align:center;margin:24px auto;padding:0 16px}.atli-empty img{width:240px;max-width:90%;border-radius:28px;display:block;margin:0 auto 12px}.atli-empty b{display:block;font-size:18px;margin-bottom:4px}.ava{width:32px;height:32px;border-radius:50%;object-fit:cover;vertical-align:middle;margin-right:8px}
.m img.pic[src^="data:image/webp"]{width:200px;height:auto;border-radius:20px}
.atli-av{width:28px;height:28px;border-radius:50%;vertical-align:middle;margin-right:8px}</style>`);
function empties() {
  [['nl', 'Пока тихо. Напиши первый пост!'], ['hl', 'Пока нет домашки']].forEach(([id, text]) => {
    if (!$(id).children.length) $(id).innerHTML = `<div class="atli-empty"><img src="${ATLI}" alt="Атли"><b>Здесь пока ничего нет</b>${text}</div>`;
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
document.head.insertAdjacentHTML('beforeend', '<style>.post:has([data-del]),.m:has([data-del]){position:relative;padding-right:38px}button[data-del]{position:absolute;top:6px;right:6px;width:26px;height:26px;padding:0;border:0;border-radius:50%;background:#8883;color:inherit;font:18px/26px sans-serif;cursor:pointer}br:has(+button[data-del]){display:none}[data-fresh]:has(+#cl.hide){display:none}@media(max-width:700px){#chat:not(.hide):has(#cw:not(.hide)){height:100vh;height:100dvh;box-sizing:border-box;display:flex;flex-direction:column;overflow:hidden;padding-bottom:calc(88px + env(safe-area-inset-bottom))}#chat:has(#cw:not(.hide))>header{flex:none}#chat #cw:not(.hide){flex:1;height:auto;min-height:0}#chat #cw form{flex:none}body:has(#chat:not(.hide) #cw:not(.hide)) main{padding-bottom:0!important}}#adm .stats{display:grid;grid-template-columns:1fr 1fr;gap:10px}#adm .stats div{border:1px solid #8884;border-radius:16px;padding:12px;font-size:13px}#adm .stats b{display:block;font-size:26px}#adm p{border:1px solid #8884;border-radius:16px;padding:12px}#cl iframe{display:none}#cl [data-del]{display:none}#cl [data-play]{pointer-events:none;background:none;border:0;padding:0;font:inherit;color:inherit}#cl [data-del]+br{display:none}.cover,.dark .cover{animation:none!important;background:var(--soft,#8882)}</style>');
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
    others.forEach(n => line(box, 'button', shown(n), () => openDM(n)).insertAdjacentHTML('afterbegin', ava(n)));
  } catch (e) { alert(e.message) }
}
let inbox = [], homework = [], folks = {};
const link = (name, html) => `<span data-user="${esc(name)}" style="cursor:pointer">${html}</span>`;
function profile(name) {
  if (name === me.name) return document.querySelector('nav button[data-p=profile]').click();
  const p = folks[name] || {}, box = overlay();
  if (p.cover) box.insertAdjacentHTML('beforeend', `<div style="height:130px;border-radius:18px;margin-top:12px;background:center/cover url(${photo(p.cover)})"></div>`);
  if (p.av) box.insertAdjacentHTML('beforeend', `<img src="${photo(p.av)}" alt="" style="width:88px;height:88px;border-radius:50%;object-fit:cover;margin-top:12px">`);
  line(box, 'h2', shown(name));
  if (p.username) line(box, 'p', '@' + p.username);
  line(box, 'button', 'Сообщения в личку', () => openDM(name));
  news.filter(n => n.who === name).forEach(n => box.insertAdjacentHTML('beforeend', `<div class="post">${n.t}<br><small class="muted">${n.d}</small>${n.img ? `<img class="pic" src="${n.img}" alt="">` : ''}</div>`));
}
document.addEventListener('click', e => {
  const who = e.target.closest('[data-user]');
  if (!who || who.closest('#cl')) return;
  e.stopPropagation();
  profile(who.dataset.user);
}, true);
const photo = key => key ? '/api/atlas5?img=' + encodeURIComponent(key) : '';
const shown = name => (folks[name] && folks[name].nick) || name;
const ava = name => folks[name] && folks[name].av ? `<img class="ava" src="${photo(folks[name].av)}" alt="">` : '';
const author = name => ava(name) + esc(shown(name)) + (folks[name] && folks[name].username ? ` <small class="muted">@${esc(folks[name].username)}</small>` : '');
function mine() {
  const p = folks[me.name] || {}, pr = document.querySelector('.pr'), av = $('av'), cover = document.querySelector('.cover');
  pr.querySelector('h3').textContent = shown(me.name);
  let un = pr.querySelector('.un');
  if (!un) { un = document.createElement('div'); un.className = 'muted un'; pr.querySelector('h3').after(un); }
  un.textContent = p.username ? '@' + p.username : '';
  av.firstChild.textContent = shown(me.name)[0].toUpperCase();
  av.style.backgroundImage = p.av ? `url(${photo(p.av)})` : '';
  // тёмная тема сбрасывает масштаб, поэтому задаём его прямо здесь
  av.style.backgroundSize = 'cover'; av.style.backgroundPosition = 'center'; av.classList.toggle('has', !!p.av);
  cover.textContent = p.cover ? '' : 'Нажмите, чтобы добавить фон';
  cover.style.background = p.cover ? `center/cover url(${photo(p.cover)})` : '';
}
async function setProfile(data) {
  try { await api({ a: 'setprofile', ...data }); await load(); } catch (e) { alert(e.message) }
}
function upload(key, max, square) {
  // поле должно быть на странице, а тип файла Android иногда не сообщает вовсе
  const input = document.createElement('input');
  input.type = 'file'; input.accept = 'image/*'; input.style.display = 'none';
  input.onchange = async () => {
    const f = input.files[0];
    input.remove();
    if (!f) return;
    const data = await shrink(new Blob([f], { type: 'image/jpeg' }), max, square);
    if (!data) return alert('Не получилось открыть фото. Попробуйте JPG или PNG, например скриншот');
    setProfile({ [key]: data });
  };
  document.body.append(input);
  input.click();
}
const seenKey = () => 'seen:' + me.name;
const seen = () => { try { return JSON.parse(localStorage.getItem(seenKey())) || {} } catch (e) { return {} } };
const chatOf = i => i.to ? peer(i) : i.chat;
function badge(el, n) {
  let s = el.querySelector('.badge');
  if (!n) return s && s.remove();
  if (!s) { s = document.createElement('span'); s.className = 'badge'; el.append(s); }
  s.textContent = n > 99 ? '99+' : n;
}
function retitle() {
  const head = $('ch') || document.querySelector('#chat header');
  if (!head || !cur) return;
  const walk = document.createTreeWalker(head, NodeFilter.SHOW_TEXT);
  for (let n; (n = walk.nextNode());) {
    if (n.textContent.trim() === cur) n.chatKey = cur;
    if (n.chatKey === cur) n.textContent = ' ' + shown(cur);
  }
}
function badges() {
  retitle();
  const s = seen(), count = {};
  if (cur && !$('chat').classList.contains('hide')) {
    s[cur] = Date.now();
    try { localStorage.setItem(seenKey(), JSON.stringify(s)) } catch (e) {}
  }
  inbox.forEach(i => { const k = chatOf(i); if (i.who !== me.name && i.at > (s[k] || 0) && !(k === cur && !$('chat').classList.contains('hide'))) count[k] = (count[k] || 0) + 1; });
  [...$('cl').children].forEach(row => { const b = row.querySelector('b'); if (!b) return;
    const name = b.dataset.key || [...b.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join('');
    b.dataset.key = name;
    // в личных чатах показываем выбранное имя, а ключом остаётся настоящее
    [...b.childNodes].forEach(n => { if (n.nodeType === 3 && n.textContent === name && shown(name) !== name) n.textContent = shown(name); });
    badge(b, count[name]);
    if (name === 'Входы' && !b.querySelector('img')) b.insertAdjacentHTML('afterbegin', `<img class="atli-av" src="${ATLI_HEAD}" alt="">`); });
  const nav = document.querySelector('nav button[data-p=chat]');
  if (nav) badge(nav, Object.values(count).reduce((a, n) => a + n, 0));
}
document.addEventListener('click', () => setTimeout(() => me && badges()));
// голосовые и кружочки: запись в браузере, отправка обычным файлом
const isRec = f => f && /^(voice|circle)-\d+\./.test(f.name);
const playBtn = f => {
  const [, kind, sec] = f.name.match(/^(voice|circle)-(\d+)/);
  return `<button type="button" class="btn" data-play="${esc(f.id)}" data-kind="${kind}" data-type="${esc(f.type)}">▶ ${kind === 'voice' ? 'Голосовое' : 'Кружочек'} ${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}</button>`;
};
const played = {};
const playing = () => [...document.querySelectorAll('audio[data-rec],video[data-rec]')].some(m => !m.paused);
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-play]');
  if (!b || b.closest('#cl')) return;
  e.stopPropagation();
  const { play: id, kind, type } = b.dataset;
  const m = document.createElement(kind === 'voice' ? 'audio' : 'video');
  m.dataset.rec = '1'; m.controls = kind === 'voice'; m.playsInline = true;
  m.style.cssText = kind === 'voice' ? 'width:220px;max-width:100%' : 'width:200px;height:200px;border-radius:50%;object-fit:cover;display:block';
  if (kind === 'circle') m.onclick = () => m.paused ? m.play() : m.pause();
  b.disabled = true;
  try {
    if (!played[id]) {
      const r = await fetch(url({ id }));
      if (!r.ok) throw 0;
      played[id] = URL.createObjectURL(new Blob([await r.arrayBuffer()], { type }));
    }
    m.src = played[id]; b.replaceWith(m); await m.play();
  } catch (err) { if (b.isConnected) { b.disabled = false; alert('Не получилось проиграть запись'); } }
}, true);
let recording = false;
async function record(kind) {
  if (recording) return;
  const chat = cur, video = kind === 'circle', limit = video ? 15 : 120;
  let stream;
  recording = true;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: video && { width: 360, height: 360, facingMode: 'user' } }); }
  catch (e) { recording = false; return alert('Разрешите доступ к ' + (video ? 'камере и микрофону' : 'микрофону') + ' в настройках браузера'); }
  const type = (video ? ['video/mp4', 'video/webm'] : ['audio/mp4', 'audio/webm', 'audio/ogg']).find(t => MediaRecorder.isTypeSupported(t));
  const rec = new MediaRecorder(stream, { mimeType: type, audioBitsPerSecond: 32000, videoBitsPerSecond: 400000 });
  const parts = [], started = Date.now(), box = document.createElement('div');
  box.style.cssText = 'position:fixed;inset:0;z-index:160;background:#000e;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:20px';
  box.innerHTML = `${video ? '<video muted autoplay playsinline style="width:260px;height:260px;border-radius:50%;object-fit:cover;transform:scaleX(-1)"></video>' : ''}<div style="font-size:28px">● 0 с</div><div><button type="button" class="btn">Отмена</button> <button type="button" class="btn">Отправить</button></div>`;
  document.body.append(box);
  if (video) box.querySelector('video').srcObject = stream;
  let send = false;
  const stop = ok => { send = ok; if (rec.state !== 'inactive') rec.stop(); };
  const [no, yes] = box.querySelectorAll('button');
  no.onclick = () => stop(false); yes.onclick = () => stop(true);
  const timer = setInterval(() => {
    const s = Math.round((Date.now() - started) / 1000);
    box.querySelector('div').textContent = '● ' + s + ' с из ' + limit;
    if (s >= limit) stop(true);
  }, 500);
  rec.ondataavailable = e => parts.push(e.data);
  rec.onstop = () => {
    clearInterval(timer); stream.getTracks().forEach(t => t.stop()); box.remove(); recording = false;
    if (!send) return;
    const blob = new Blob(parts, { type }), sec = Math.max(1, Math.round((Date.now() - started) / 1000));
    if (blob.size > 2.2e6) return alert('Запись получилась слишком большой, запишите покороче');
    const reader = new FileReader();
    reader.onload = async () => {
      const data = reader.result.slice(reader.result.indexOf('base64,') + 7);
      const file = { name: kind + '-' + sec + '.' + type.split('/')[1], type, data };
      await push({ a: 'msg', ...(GROUPS.includes(chat) ? { chat } : { to: chat }), text: '', file });
    };
    reader.readAsDataURL(blob);
  };
  rec.start();
}
(() => {
  const form = $('mi').closest('form'), send = form.querySelector('button[type=submit],button:not([type])') || form.lastElementChild;
  [['voice', 'Записать голосовое', '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>'], ['circle', 'Записать кружочек', '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3"/>']].forEach(([kind, label, icon]) => {
    const b = document.createElement('button');
    b.type = 'button'; b.title = label; b.setAttribute('aria-label', label);
    b.style.cssText = 'flex:none;width:34px;height:34px;padding:5px;border:0;background:none;color:inherit;cursor:pointer';
    b.innerHTML = `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">${icon}</svg>`;
    b.onclick = () => record(kind);
    send.before(b);
  });
})();
async function load() {
  if (playing()) return;
  const { v, items, people } = await api({ a: 'feed', v: last });
  if (!items) return;
  folks = people || {};
  last = v;
  inbox = items.filter(i => i.type === 'msg'); homework = items.filter(i => i.type === 'hw').reverse();
  news = items.filter(i => i.type === 'post').reverse().map(i => ({ who: i.who, a: link(i.who, author(i.who)), t: body(i) + del(i), d: new Date(i.at).toLocaleDateString('ru'), img: media(i) }));
  const done = new Set(st.get('done') || []);
  hw = items.filter(i => i.type === 'hw').reverse().map(i => ({ s: esc(i.subject), t: rich(i.text) + del(i), due: esc(i.due), ok: done.has(i.at), at: i.at }));
  items.forEach(i => { if (i.to && !chats[peer(i)]) chats[peer(i)] = []; });
  for (const k in chats) {
    chats[k] = items.filter(i => i.type === 'msg' && (i.to ? peer(i) === k : i.chat === k)).map(i => [i.who === me.name ? 'Я' : link(i.who, esc(shown(i.who))), body(i) + del(i), media(i)]);
    if (!chats[k].length) chats[k] = [['Atlas', 'Напиши первым', ATLI]];
  }
  rn(); rh(); rc(); if (cur) rm();
  empties();
  mine();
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
pdata.p = () => news.filter(n => n.who === me.name).map(n => `<div class="post"><b>${n.a}</b> <span class="muted">· ${n.d}</span><p>${n.t}</p>${n.img ? `<img class="pic" src="${n.img}" onclick="lb(this.src)">` : ''}</div>`).join('');
pdata.r = () => '';
rn(); rh(); rc();

window.chatMembers = async () => { if (!GROUPS.includes(cur)) return [me.name, cur]; const { names } = await api({ a: 'members' }); return [me.name, ...names.filter(n => n !== me.name)]; };
async function students() {
  let users;
  try { ({ users } = await api({ a: 'users' })) } catch (e) { return alert(e.message) }
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;inset:0;z-index:150;overflow:auto;background:var(--bg,Canvas);color:var(--tx,CanvasText);padding:20px 16px 110px';
  box.id = 'adm';
  const button = (text, fn) => {
    const b = document.createElement('button');
    b.className = 'btn'; b.textContent = text; b.style.margin = '4px'; b.onclick = fn;
    return b;
  };
  const act = async body => {
    try { await api(body); box.remove(); students() } catch (e) { alert(e.message) }
  };
  box.append(button('Закрыть', () => box.remove()));
  const stats = [['Учеников на сайте', users.filter(u => !u.none).length + ' из ' + users.length], ['Постов', news.length], ['Заданий', homework.length],
    ['Сообщений в общих чатах', inbox.filter(i => !i.to).length], ['Забанено', users.filter(u => u.banned).length]];
  box.insertAdjacentHTML('beforeend', `<h2>Админ-меню</h2><div class="stats">${stats.map(([t, n]) => `<div><b>${n}</b>${t}</div>`).join('')}</div><h3>Пользователи</h3>`);
  users.filter(u => u.name !== me.name).sort((x, y) => x.none ? 1 : y.none ? -1 : x.name.localeCompare(y.name, 'ru')).forEach(u => {
    const row = document.createElement('p');
    const ban = () => button(u.banned ? 'Разбанить' : 'Забанить', () => {
      if (u.banned || confirm('Забанить ' + u.name + '?')) act({ a: 'ban', name: u.name, on: !u.banned });
    });
    if (u.role === 'teacher') {
      row.textContent = u.name + ' — админ ';
      row.append(button('Снять админку', () => act({ a: 'promote', name: u.name, on: false })));
      box.append(row);
      return;
    }
    if (u.none) { row.textContent = u.name + (u.banned ? ' — ЗАБАНЕН ' : ' — не зарегистрирован '); row.append(ban()); box.append(row); return; }
    row.textContent = u.name + (shown(u.name) !== u.name ? ' (ник: ' + shown(u.name) + ')' : '') + (u.ok ? ' — зарегистрирован ' : ' (ждёт подтверждения) ');
    if (!u.ok) row.append(button('Принять', () => act({ a: 'approve', name: u.name })));
    if (u.banned) row.prepend('ЗАБАНЕН: ');
    row.append(ban());
    if (u.role === 'helper') row.prepend('Помощник по ДЗ: ');
    row.append(button(u.role === 'helper' ? 'Убрать помощника' : 'Помощник по ДЗ', () => act({ a: 'helper', name: u.name, on: u.role !== 'helper' })));
    row.append(button('Сделать админом', () => { if (confirm('Дать админку аккаунту ' + u.name + '? Он сможет удалять записи и аккаунты')) act({ a: 'promote', name: u.name, on: true }) }));
    row.append(button('Новый пароль', () => { const pass = prompt('Новый пароль для ' + u.name); if (pass) act({ a: 'reset', name: u.name, pass }) }),
      button('Удалить', () => { if (confirm('Удалить аккаунт ' + u.name + '?')) act({ a: 'remove', name: u.name }) }));
    const count = news.filter(n => n.who === u.name).length;
    row.firstChild.after(Object.assign(document.createElement('small'), { textContent: '· постов: ' + count + ' ' }));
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
  const fresh = button('Новое сообщение', messages);
  fresh.style.margin = '8px 16px';
  fresh.dataset.fresh = '1';
  $('cl').before(fresh);
  const set = document.createElement('div');
  set.className = 'set';
  set.append(button('Изменить имя', () => { const nick = prompt('Как вас показывать (пусто — настоящее имя)', shown(me.name)); if (nick !== null) setProfile({ nick }); }),
    button('Юзернейм @', () => { const username = prompt('Юзернейм латиницей', (folks[me.name] || {}).username || ''); if (username) setProfile({ username }); }),
    button('Фото профиля', () => upload('av', 256, true)), button('Фон профиля', () => upload('cover', 1200, false)));
  window.setAv = () => upload('av', 256, true);
  document.querySelector('.cover').onclick = () => upload('cover', 1200, false);
  set.append(button('Сменить пароль', async () => {
    const old = prompt('Старый пароль'), pass = old && prompt('Новый пароль (от 6 символов)');
    if (!pass) return;
    try { me = await api({ a: 'passwd', old, pass }); localStorage.setItem('me', JSON.stringify(me)); alert('Пароль изменён'); }
    catch (e) { alert(e.message) }
  }));
  if (me.role === 'teacher') {
    chats['Входы'] = [['Atlas', 'Загрузка…', '']]; rc();
    pr.append(button('Админ-меню', students));
    $('hw').insertBefore(add, $('hl'));
  }
  if (me.role === 'helper') $('hw').insertBefore(add, $('hl'));
  $('settings').append(set);
  $('av').firstChild.textContent = me.name[0].toUpperCase();
  load().catch(e => alert(e.message));
  setInterval(() => { if (!document.hidden) load().catch(() => {}) }, 10000);
}
if (me) return start();

const box = document.createElement('div');
box.style.cssText = 'position:fixed;inset:0;z-index:150;overflow:auto;display:flex;background:#0a0a0a;color:#fff;--tx:#fff;--bg:#000;padding:24px';
box.innerHTML = `<style>
#lw,#lf{margin:auto;width:100%;max-width:340px;display:grid;gap:14px;animation:lin .4s}#lf[hidden]{display:none}
#lw{text-align:center}#lw h2{margin:0;font-size:28px}#lw p{margin:0;opacity:.6}
#lw button{border:1px solid #444;border-radius:99px;padding:16px;font:700 16px sans-serif;background:#161616;color:#fff}
#lw #lreg{background:#fff;color:#000}
.logo{width:180px;height:72px;object-fit:contain;justify-self:center;mix-blend-mode:lighten}.hero{width:100%;-webkit-mask-image:radial-gradient(closest-side,#000 70%,transparent);mask-image:radial-gradient(closest-side,#000 70%,transparent)}
#lf h2{margin:0;font-size:30px}#lf p{margin:0;opacity:.6}
#lf label{display:grid;gap:6px;font-size:13px;font-weight:600}
#lf input{box-sizing:border-box;width:100%;padding:15px;border-radius:14px;border:1.5px solid #8884;background:#8881;color:inherit;font-size:16px;outline:none}
#lf input:focus{border-color:var(--tx,CanvasText)}
#lf button{border:0;border-radius:99px;padding:16px;font:700 16px sans-serif;background:var(--tx,CanvasText);color:var(--bg,Canvas)}
#lf button:disabled{opacity:.5}
#le{color:#ff4d63;font-size:14px;min-height:18px}
@keyframes lin{from{opacity:0;transform:translateY(12px)}}
</style>
<div id="lw"><img class="logo" alt="Atlas"><img class="hero" alt="Атли"><h2>Создайте аккаунт<br>в Atlas</h2><p>Соцсеть нашего класса: новости, чаты и домашка.</p>
<button type="button" id="lreg">Зарегистрироваться →</button><button type="button" id="lgo">Войти в аккаунт</button></div>
<form id="lf" hidden><img class="logo" alt="Atlas"><h2 id="lt">Вход</h2>
<label>Номерок<input id="lc" autocomplete="username" autocapitalize="characters" required></label>
<label>Пароль<input id="lp" type="password" autocomplete="current-password" placeholder="Не меньше 6 символов" minlength="6" required></label>
<p>Входите впервые? Придумайте пароль и запомните его.</p>
<p style="font-size:12px">Входы записываются и видны учителю.</p><div id="le" role="alert"></div><button id="lin">Войти</button></form>`;
document.body.appendChild(box);
box.querySelectorAll('.logo').forEach(i => i.src = LOGO);
box.querySelector('.hero').src = HERO;
const enter = title => { $('lw').remove(); $('lt').textContent = title; $('lf').hidden = false; };
$('lreg').onclick = () => enter('Регистрация');
$('lgo').onclick = () => enter('Вход');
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
