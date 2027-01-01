const crypto = require('crypto');
const tls = require('tls');
const FROM = 'atlas.team@mail.ru';
const isMail = e => /^[a-z0-9._%+-]{1,60}@[a-z0-9.-]{1,60}\.[a-z]{2,}$/.test(e);
// письмо уходит напрямую через SMTP Mail.ru, без сторонних библиотек
const sendMail = (to, subject, text) => new Promise((ok, no) => {
  const b64 = s => Buffer.from(s).toString('base64');
  const steps = [[220, 'EHLO atlas'], [250, 'AUTH PLAIN ' + b64('\0' + FROM + '\0' + process.env.MAIL_PASS)], [235, `MAIL FROM:<${FROM}>`], [250, `RCPT TO:<${to}>`], [250, 'DATA'],
    [354, [`From: Atlas <${FROM}>`, `To: <${to}>`, `Subject: =?UTF-8?B?${b64(subject)}?=`, `Date: ${new Date().toUTCString()}`, 'MIME-Version: 1.0', 'Content-Type: text/plain; charset=utf-8', 'Content-Transfer-Encoding: base64', '', b64(text), '.'].join('\r\n')], [250, 'QUIT']];
  const sock = tls.connect(465, 'smtp.mail.ru', { servername: 'smtp.mail.ru' });
  let buf = '';
  const fail = e => { sock.destroy(); no(e); };
  sock.setTimeout(8000, () => fail(new Error('SMTP timeout')));
  sock.on('error', fail);
  sock.on('close', () => no(new Error('SMTP closed')));
  sock.on('data', d => {
    buf += d;
    const m = buf.match(/(?:^|\n)(\d{3}) [^\n]*\n$/);
    if (!m || !steps.length) return;
    const [want, cmd] = steps.shift();
    if (+m[1] !== want) return fail(new Error('SMTP ' + buf.trim()));
    buf = '';
    sock.write(cmd + '\r\n');
    if (!steps.length) { ok(); sock.end(); }
  });
});
const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const KEY = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const CHATS = ['Весь класс', 'Староста', 'Физика'];

async function db(...cmd) {
  const r = await fetch(URL_, { method: 'POST', headers: { Authorization: 'Bearer ' + KEY }, body: JSON.stringify(cmd) });
  const j = await r.json();
  if (j.error) throw new Error(j.error);
  return j.result;
}
const sign = s => crypto.createHmac('sha256', KEY).update(s).digest('hex');
const hash = (p, salt) => crypto.scryptSync(p, salt, 32).toString('hex');
const id = () => Date.now() + '-' + crypto.randomBytes(6).toString('hex');
const str = (v, n) => String(v || '').trim().slice(0, n);

module.exports = async (req, res) => {
  const fail = (code, error) => res.status(code).json({ error });
  try {
    if (!URL_ || !KEY || !process.env.TEACHER_CODE || !process.env.STUDENTS) return fail(500, 'Сервер не настроен: нужны Redis, TEACHER_CODE и STUDENTS');
    if (req.method === 'GET' && req.query.img) {
      const d = await db('GET', 'img:' + str(req.query.img, 60));
      if (!d) return fail(404, 'нет фото');
      res.setHeader('Content-Type', 'image/jpeg');
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      return res.end(Buffer.from(d.split(',')[1], 'base64'));
    }
    if (req.method === 'GET' && req.query.file) {
      const raw = await db('GET', 'file:' + str(req.query.file, 60));
      if (!raw) return fail(404, 'нет файла');
      const f = JSON.parse(raw);
      const safe = /^image\/(jpeg|png|gif|webp)$/.test(f.type);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Type', safe ? f.type : 'application/octet-stream');
      res.setHeader('Content-Disposition', (safe ? 'inline' : 'attachment') + "; filename*=UTF-8''" + encodeURIComponent(f.name.toWellFormed()).replace(/['()*]/g, '_'));
      return res.end(Buffer.from(f.data, 'base64'));
    }
    if (req.method !== 'POST') return fail(405, 'POST');
    const b = req.body || {};

    const getUser = async n => JSON.parse(await db('HGET', 'users', n.toLowerCase()) || 'null');
    const saveUser = u => db('HSET', 'users', u.name.toLowerCase(), JSON.stringify(u));
    const setPass = (u, p) => { u.salt = crypto.randomBytes(16).toString('hex'); u.hash = hash(p, u.salt); };
    const session = u => {
      const data = Buffer.from(u.name).toString('base64url');
      return { name: u.name, role: u.role || 'student', token: data + '.' + sign(data + u.salt) };
    };

    // номерки: { "01А": "Имя Фамилия", ... } в переменной STUDENTS; латинские двойники букв приравниваются к русским
    const norm = c => String(c || '').toUpperCase().replace(/\s+/g, '').replace(/[АВЕКМНОРСТХ]/g, x => 'ABEKMHOPCTX'['АВЕКМНОРСТХ'.indexOf(x)]);
    const roster = new Map(Object.entries(JSON.parse(process.env.STUDENTS)).map(([c, n]) => [norm(c), n]));

    const low = v => str(v, 120).toLowerCase();
    // коды из писем: живут 15 минут, не больше 5 попыток и 3 писем за это время
    const limit = async (k, max, sec) => { const n = await db('INCR', k); if (n === 1) await db('EXPIRE', k, sec); return n <= max; };
    const sendCode = async (key, email) => {
      if (!process.env.MAIL_PASS) { fail(500, 'Почта не настроена: нет MAIL_PASS'); return false; }
      if (!await limit('ms:' + email, 3, 900) || !await limit('mailday', 200, 86400)) { fail(429, 'Слишком много писем, попробуй позже'); return false; }
      const code = String(crypto.randomInt(100000, 1000000));
      await db('SET', 'mc:' + key, JSON.stringify({ email, code }), 'EX', 900);
      try { await sendMail(email, 'Код Atlas: ' + code, `Твой код для Atlas: ${code}\nОн действует 15 минут. Если код просил не ты, ничего не делай.`); }
      catch (e) { console.error(e); fail(502, 'Письмо не отправилось'); return false; }
      return true;
    };
    const checkCode = async (key, code) => {
      if (!await limit('mt:' + key, 5, 900)) return null;
      const c = JSON.parse(await db('GET', 'mc:' + key) || 'null');
      if (!c || c.code !== str(code, 6)) return null;
      await db('DEL', 'mc:' + key); await db('DEL', 'mt:' + key);
      return c.email;
    };
    const byMail = async email => { const n = await db('HGET', 'emails', email), u = n && await getUser(n); return u && u.email === email ? u : null; };

    if (b.a === 'forgot' || b.a === 'newpass') {
      if (!await limit('mip:' + str(req.headers['x-forwarded-for'], 60).split(',')[0], 30, 900)) return fail(429, 'Слишком много попыток');
      const email = low(b.email), u = isMail(email) && await byMail(email);
      // ответ одинаковый, чтобы нельзя было проверить, чья почта привязана
      if (b.a === 'forgot') { if (u && !await sendCode('reset:' + email, email)) return; return res.json({ ok: true }); }
      if (String(b.pass || '').length < 6) return fail(400, 'Пароль от 6 символов');
      if (!u || !await checkCode('reset:' + email, b.code)) return fail(403, 'Код неверный или устарел');
      if (await db('HGET', 'banned', u.name)) return fail(403, 'Аккаунт заблокирован');
      setPass(u, String(b.pass)); await saveUser(u);
      return res.json(session(u));
    }

    if (b.a === 'login') {
      const pass = String(b.pass || ''), byEmail = String(b.code || '').includes('@') ? await byMail(low(b.code)) : null;
      const code = norm(b.code), name = byEmail ? byEmail.name : roster.get(code);
      const ip = 'try:' + str(req.headers['x-forwarded-for'], 60).split(',')[0];
      const tries = await db('INCR', ip);
      if (tries === 1) await db('EXPIRE', ip, 600);
      if (tries > 100) return fail(429, 'Слишком много попыток, подожди 10 минут');
      if (!name) return fail(403, 'Такого номерка или почты нет');
      if (pass.length < 6) return fail(400, 'Пароль от 6 символов');
      if (await db('HGET', 'banned', name)) return fail(403, 'Аккаунт заблокирован');
      let u = await getUser(name);
      // журнал входов: личные сообщения от «Входы», их получает только админ
      const note = async text => {
        const admin = roster.get(norm('000AD'));
        if (!admin || name === admin) return;
        await db('HSET', 'feed', id(), JSON.stringify({ type: 'msg', who: 'Входы', to: admin, log: true, text, at: Date.now() }));
        await db('INCR', 'ver');
      };
      if (!u) {
        const teacher = code === norm('000AD');
        if (teacher && pass !== process.env.TEACHER_CODE) return fail(403, 'Для первого входа админа паролем нужен код учителя');
        u = { name, ok: true, role: teacher ? 'teacher' : 'student' };
        setPass(u, pass);
        await db('HSETNX', 'users', name.toLowerCase(), JSON.stringify(u));
        u = await getUser(name);
      }
      if (u.hash !== hash(pass, u.salt)) {
        // не чаще одной записи за 10 минут на человека, чтобы журнал не заспамили
        const n = await db('INCR', 'bad:' + name);
        if (n === 1) { await db('EXPIRE', 'bad:' + name, 600); await note(name + ': неверный пароль'); }
        return fail(401, 'Неверный пароль');
      }
      await note(name + ': вход');
      return res.json(session(u));
    }

    const [data, sig] = String(b.token || '').split('.');
    const user = data && await getUser(Buffer.from(data, 'base64url').toString());
    if (!user || sig !== sign(data + user.salt)) return fail(401, 'Войди заново');
    const me = user.name, boss = user.role === 'teacher';
    if (await db('HGET', 'banned', me)) return fail(401, 'Аккаунт заблокирован');

    if (b.a === 'mail') {
      const email = low(b.email);
      if (!isMail(email)) return fail(400, 'Проверь адрес почты');
      const owner = await byMail(email);
      if (owner && owner.name !== me) return fail(409, 'Эта почта уже привязана');
      if (await sendCode('link:' + me, email)) res.json({ ok: true });
      return;
    }
    if (b.a === 'mailok') {
      const email = await checkCode('link:' + me, b.code);
      if (!email) return fail(403, 'Код неверный или устарел');
      const owner = await byMail(email);
      if (owner && owner.name !== me) return fail(409, 'Эта почта уже привязана');
      if (user.email) await db('HDEL', 'emails', user.email);
      user.email = email; await saveUser(user); await db('HSET', 'emails', email, me);
      return res.json({ ok: true });
    }
    if (b.a === 'passwd') {
      if (hash(String(b.old || ''), user.salt) !== user.hash) return fail(403, 'Старый пароль неверный');
      if (String(b.pass || '').length < 6) return fail(400, 'Пароль от 6 символов');
      setPass(user, String(b.pass)); await saveUser(user);
      return res.json(session(user));
    }
    // помощник по ДЗ: может только добавлять домашку
    if (b.a === 'helper') {
      if (me !== roster.get(norm('000AD'))) return fail(403, 'Только главный админ');
      const u = await getUser(str(b.name, 30));
      if (!u || u.name === me) return fail(400, 'Сначала этот аккаунт должен войти на сайт');
      u.role = b.on ? 'helper' : 'student';
      await saveUser(u);
      return res.json({ ok: true });
    }
    // админов назначает и снимает только главный админ (номерок 000AD)
    if (b.a === 'promote') {
      if (me !== roster.get(norm('000AD'))) return fail(403, 'Только главный админ');
      const u = await getUser(str(b.name, 30));
      if (!u || u.name === me) return fail(400, 'Сначала этот аккаунт должен войти на сайт');
      u.role = b.on ? 'teacher' : 'student';
      await saveUser(u);
      return res.json({ ok: true });
    }
    if (b.a === 'ban') {
      if (!boss) return fail(403, 'Только для учителя');
      const name = str(b.name, 30), u = await getUser(name);
      if (![...roster.values()].includes(name) && !u) return fail(404, 'Нет такого аккаунта');
      if (name === me || name === roster.get(norm('000AD')) || (u && u.role === 'teacher')) return fail(400, 'Админа забанить нельзя, сначала снимите админку');
      if (b.on) await db('HSET', 'banned', name, '1'); else await db('HDEL', 'banned', name);
      return res.json({ ok: true });
    }
    if (['users', 'approve', 'remove', 'reset'].includes(b.a)) {
      if (!boss) return fail(403, 'Только для учителя');
      if (b.a === 'users') {
        const reg = (await db('HVALS', 'users')).map(x => JSON.parse(x)), have = new Set(reg.map(u => u.name));
        const banned = new Set((await db('HGETALL', 'banned')).filter((x, i) => i % 2 === 0));
        return res.json({ users: [
          ...reg.map(u => ({ name: u.name, ok: true, role: u.role || 'student' })),
          ...[...roster].filter(([c, n]) => c !== norm('000AD') && !have.has(n)).map(([, n]) => ({ name: n, ok: true, none: true }))
        ].map(u => ({ ...u, banned: banned.has(u.name) })) });
      }
      const u = await getUser(str(b.name, 30));
      if (!u || u.role === 'teacher') return fail(400, 'Нельзя');
      if (b.a === 'remove') { if (u.email) await db('HDEL', 'emails', u.email); if (u.username) await db('HDEL', 'usernames', u.username); await db('HDEL', 'users', u.name.toLowerCase()); await db('INCR', 'ver'); }
      else if (b.a === 'approve') { u.ok = true; await saveUser(u); }
      else {
        if (String(b.pass || '').length < 6) return fail(400, 'Пароль от 6 символов');
        setPass(u, String(b.pass)); await saveUser(u);
      }
      return res.json({ ok: true });
    }
    // реакции, комментарии, редактирование и репост
    if (['vote', 'pin', 'report', 'react', 'comment', 'delcomment', 'edit', 'repost'].includes(b.a)) {
      const key = str(b.id, 60), it = JSON.parse(await db('HGET', 'feed', key) || 'null');
      if (!it || it.log || (it.to && it.who !== me && it.to !== me)) return fail(404, 'Записи нет');
      if (b.a === 'vote') {
        const n = Number(b.n), f = key + '|' + me;
        if (!it.poll || !Number.isInteger(n) || !it.poll[n]) return fail(400, 'Нет такого варианта');
        if (await db('HGET', 'vote', f) === String(n)) await db('HDEL', 'vote', f); else await db('HSET', 'vote', f, String(n));
      } else if (b.a === 'pin') {
        if (!boss || it.type !== 'post') return fail(403, 'Закрепляет только админ');
        it.pin = !it.pin; await db('HSET', 'feed', key, JSON.stringify(it));
      } else if (b.a === 'report') {
        const admin = roster.get(norm('000AD'));
        if (admin && await db('HSETNX', 'reported', key + '|' + me, '1')) await db('HSET', 'feed', id(), JSON.stringify({ type: 'msg', who: 'Входы', to: admin, log: true, at: Date.now(),
          text: `🚩 ${me} жалуется на ${it.who} (${it.to ? 'личка' : it.chat || 'лента'}): «${String(it.text || 'фото, файл или запись').slice(0, 300)}»` }));
      } else if (b.a === 'react') {
        if (!['👍', '❤️', '😂', '😮', '😢', '🔥'].includes(b.emoji)) return fail(400, 'Нет такой реакции');
        const f = key + '|' + me;
        if (await db('HGET', 'react', f) === b.emoji) await db('HDEL', 'react', f); else await db('HSET', 'react', f, b.emoji);
      } else if (b.a === 'comment') {
        const text = str(b.text, 500);
        if (it.type !== 'post' || !text) return fail(400, 'Пустой комментарий');
        await db('HSET', 'com', key + '|' + id(), JSON.stringify({ who: me, text, at: Date.now() }));
      } else if (b.a === 'delcomment') {
        const f = key + '|' + str(b.cid, 60), c = JSON.parse(await db('HGET', 'com', f) || 'null');
        if (!c) return fail(404, 'Уже удалено');
        if (!boss && c.who !== me && it.who !== me) return fail(403, 'Можно удалять только своё');
        await db('HDEL', 'com', f);
      } else if (b.a === 'edit') {
        const text = str(b.text, 2000);
        if (it.who !== me || !['post', 'hw'].includes(it.type)) return fail(403, 'Редактировать можно только своё');
        if (!text && !it.img && !it.file && !it.poll && !it.place) return fail(400, 'Пустой пост');
        it.text = text; it.edited = true;
        await db('HSET', 'feed', key, JSON.stringify(it));
      } else {
        if (it.type !== 'post') return fail(400, 'Репостить можно только посты');
        const copy = { type: 'post', who: me, at: Date.now(), text: it.text, repost: it.repost || it.who, poll: it.poll, place: it.place };
        // копии фото и файла, чтобы репост не сломался после удаления оригинала
        if (it.img) { const d = await db('GET', 'img:' + it.img); if (d) { copy.img = id(); await db('SET', 'img:' + copy.img, d); } }
        if (it.file) {
          const raw = await db('GET', 'file:' + it.file.id);
          if (raw) {
            const size = JSON.parse(raw).data.length;
            if (await db('INCRBY', 'bytes', size) > 150e6) { await db('DECRBY', 'bytes', size); return fail(507, 'Место для файлов кончилось'); }
            copy.file = { ...it.file, id: id() }; await db('SET', 'file:' + copy.file.id, raw);
          }
        }
        await db('HSET', 'feed', id(), JSON.stringify(copy));
      }
      await db('INCR', 'ver');
      return res.json({ ok: true });
    }
    if (b.a === 'delete') {
      const key = str(b.id, 60), it = JSON.parse(await db('HGET', 'feed', key) || 'null');
      if (!it) return fail(404, 'Уже удалено');
      if (it.who !== me && !(it.log && it.to === me) && (it.to || !boss)) return fail(403, 'Можно удалять только своё');
      await db('HDEL', 'feed', key);
      for (const h of ['react', 'com', 'vote']) {
        const all = await db('HGETALL', h);
        for (let n = 0; n < all.length; n += 2) if (all[n].startsWith(key + '|')) await db('HDEL', h, all[n]);
      }
      if (it.img) await db('DEL', 'img:' + it.img);
      if (it.file) {
        const raw = await db('GET', 'file:' + it.file.id);
        if (raw) await db('DECRBY', 'bytes', JSON.parse(raw).data.length);
        await db('DEL', 'file:' + it.file.id);
      }
      await db('INCR', 'ver');
      return res.json({ ok: true });
    }

    if (b.a === 'profile') {
      const u = await getUser(str(b.name, 30));
      if (!u) return fail(404, 'Профиля пока нет');
      return res.json({ name: u.name, nick: u.nick || '', username: u.username || '', av: u.av || '', cover: u.cover || '', role: u.role || 'student' });
    }
    if (b.a === 'bio') { user.bio = str(b.bio, 200); await saveUser(user); return res.json({ ok: true }); }
    // оценки видят только сам ученик и учитель
    if (b.a === 'grade') {
      if (!boss) return fail(403, 'Оценки ставит учитель');
      const u = await getUser(str(b.name, 30)), it = JSON.parse(await db('HGET', 'feed', str(b.id, 60)) || 'null');
      const mark = Number(b.mark);
      if (!u || !it || it.type !== 'hw' || ![2, 3, 4, 5].includes(mark)) return fail(400, 'Оценка от 2 до 5');
      await db('HSET', 'grades:' + u.name, str(b.id, 60), JSON.stringify({ mark, subject: it.subject, text: it.text }));
      return res.json({ ok: true });
    }
    if (b.a === 'grades') {
      const name = boss && b.name ? str(b.name, 30) : me;
      const all = await db('HGETALL', 'grades:' + name), list = [];
      for (let i = 0; i < all.length; i += 2) list.push({ ...JSON.parse(all[i + 1]), id: all[i] });
      return res.json({ list, points: list.reduce((s, g) => s + g.mark * 10, 0) });
    }
    // ник, @юзернейм, аватарка и фон; настоящее имя из списка класса остаётся ключом аккаунта
    if (b.a === 'setprofile') {
      if (b.nick !== undefined) {
        const nick = str(b.nick, 30).replace(/\s+/g, ' '), low = nick.toLowerCase();
        const taken = [...roster.values()].concat('Atlas', 'Входы', 'Админ', (await db('HVALS', 'users')).map(x => JSON.parse(x)).filter(u => u.name !== me).map(u => u.nick || ''));
        if (nick && nick !== me && (nick.length < 2 || taken.some(t => t.toLowerCase() === low))) return fail(409, 'Это имя занято или слишком короткое');
        user.nick = nick === me ? '' : nick;
      }
      if (b.username !== undefined) {
        const un = str(b.username, 21).replace(/^@/, '').toLowerCase();
        if (!/^[a-z0-9_]{3,20}$/.test(un)) return fail(400, 'Юзернейм: 3–20 латинских букв, цифр или _');
        if (un !== user.username) {
          if (!await db('HSETNX', 'usernames', un, me)) return fail(409, 'Такой юзернейм занят');
          if (user.username) await db('HDEL', 'usernames', user.username);
          user.username = un;
        }
      }
      for (const k of ['av', 'cover']) {
        if (b[k] === undefined) continue;
        const d = String(b[k]);
        if (!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(d) || d.length > 900000) return fail(400, 'Фото не подошло');
        const key = id();
        await db('SET', 'img:' + key, d);
        if (user[k]) await db('DEL', 'img:' + user[k]);
        user[k] = key;
      }
      await saveUser(user); await db('INCR', 'ver');
      return res.json({ ok: true });
    }
    if (b.a === 'members') return res.json({ names: (await db('HVALS', 'users')).map(x => JSON.parse(x)).map(u => u.name) });
    if (b.a === 'feed') {
      const v = String(await db('GET', 'ver') || 0);
      if (b.v === v) return res.json({ v });
      const all = await db('HGETALL', 'feed'), items = [];
      for (let i = 0; i < all.length; i += 2) items.push({ ...JSON.parse(all[i + 1]), id: all[i] });
      const people = {};
      (await db('HVALS', 'users')).map(x => JSON.parse(x)).forEach(u => { people[u.name] = { nick: u.nick || '', username: u.username || '', av: u.av || '', cover: u.cover || '' }; });
      // личные сообщения получают только отправитель и адресат
      const map = Object.fromEntries(items.map(i => [i.id, i]));
      items.forEach(i => { if (i.poll) i.votes = i.poll.map(() => 0); });
      for (const h of ['react', 'com', 'vote']) {
        const all = await db('HGETALL', h);
        for (let n = 0; n < all.length; n += 2) {
          const [key, sub] = all[n].split('|'), it = map[key];
          if (!it) continue;
          // голоса отдаём только числами: кто за что голосовал, не видно
          if (h === 'vote') { if (it.votes) { it.votes[all[n + 1]]++; if (sub === me) it.my = Number(all[n + 1]); } }
          else if (h === 'react') (it.reactions ||= {})[sub] = all[n + 1];
          else (it.comments ||= []).push({ id: sub, ...JSON.parse(all[n + 1]) });
        }
      }
      items.forEach(i => i.comments && i.comments.sort((x, y) => x.at - y.at));
      return res.json({ v, people, items: items.filter(i => !i.to || i.who === me || i.to === me).sort((x, y) => x.at - y.at) });
    }
    const item = { type: b.a, who: me, at: Date.now(), text: str(b.text, 2000) };
    if (b.a === 'msg' && b.to) {
      const to = await getUser(str(b.to, 30));
      if (!to || to.name === me) return fail(400, 'Некому писать');
      item.to = to.name;
    }
    else if (b.a === 'msg') { if (!CHATS.includes(b.chat)) return fail(400, 'нет чата'); item.chat = b.chat; }
    else if (b.a === 'hw') { if (!boss && user.role !== 'helper') return fail(403, 'ДЗ добавляет учитель или помощник'); item.subject = str(b.subject, 40); item.due = str(b.due, 40); }
    else if (b.a === 'ev') {
      if (!boss && user.role !== 'helper') return fail(403, 'События добавляет учитель или помощник');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(b.date) || !item.text) return fail(400, 'Нужны название и дата');
      item.date = b.date; item.time = str(b.time, 5);
    }
    else if (b.a !== 'post') return fail(400, 'неизвестно');
    if (b.poll) {
      const opts = Array.isArray(b.poll) ? b.poll.map(o => str(o, 80)).filter(Boolean) : [];
      if (!item.text || opts.length < 2 || opts.length > 6) return fail(400, 'Нужен вопрос и от 2 до 6 вариантов');
      item.poll = opts;
    }
    if (b.place) {
      const lat = Number(b.place.lat), lon = Number(b.place.lon);
      if (!(Math.abs(lat) <= 85 && Math.abs(lon) <= 180)) return fail(400, 'Место не подошло');
      item.place = { name: str(b.place.name, 120) || 'Место', lat, lon };
    }
    if (b.img) {
      if (b.img.length > 900000 || !/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(b.img)) return fail(400, 'Фото не подходит');
      item.img = id();
      await db('SET', 'img:' + item.img, b.img);
    }
    if (b.file) {
      const data = String(b.file.data || '');
      if (data.length > 4000000 || !/^[A-Za-z0-9+/]*={0,2}$/.test(data)) return fail(400, 'Файл больше 3 МБ или повреждён');
      if (await db('INCRBY', 'bytes', data.length) > 150e6) { await db('DECRBY', 'bytes', data.length); return fail(507, 'Место для файлов кончилось'); }
      item.file = { id: id(), name: str(b.file.name, 120) || 'файл', type: str(b.file.type, 100) };
      await db('SET', 'file:' + item.file.id, JSON.stringify({ name: item.file.name, type: item.file.type, data }));
    }
    if (!item.text && !item.img && !item.file && !item.poll && !item.place) return fail(400, 'пусто');
    await db('HSET', 'feed', id(), JSON.stringify(item));
    await db('INCR', 'ver');
    res.json({ ok: true });
  } catch (e) { console.error(e); fail(500, 'Ошибка сервера'); }
};
