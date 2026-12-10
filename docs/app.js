(() => {
'use strict';
const $ = id => document.getElementById(id);
const storedBase = localStorage.getItem('alameeere_api_base') || '';
const configuredBase = (window.ALAMEEERE_API_BASE || '').trim();
const onPages = location.hostname.endsWith('.github.io');
let API_BASE = (storedBase || configuredBase || (onPages ? '' : location.origin)).replace(/\/$/, '');
let hls = null;

/* ---------- helpers ---------- */
const text = (v, f = '') => v == null ? f : String(v);
const esc = s => text(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const toHex = s => Array.from(new TextEncoder().encode(String(s))).map(b => b.toString(16).padStart(2, '0')).join('');
const asArray = d => Array.isArray(d) ? d : (Array.isArray(d?.data) ? d.data : (Array.isArray(d?.results) ? d.results : []));
let toastT; const toast = m => { const el = $('toast'); el.textContent = m; el.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('show'), 2800); };
const imgUrl = u => { u = text(u).trim(); if (!u) return ''; if (u.startsWith('//')) u = 'https:' + u; if (location.protocol === 'https:' && u.startsWith('http://')) return 'https://images.weserv.nl/?url=' + encodeURIComponent(u); return u; };
const initial = s => esc((text(s).replace(/[^\p{L}\p{N}]/gu, '')[0] || '•').toUpperCase());
const imgTag = (src, alt = '') => src ? `<img loading="lazy" referrerpolicy="no-referrer" src="${esc(imgUrl(src))}" alt="${esc(alt)}" onerror="this.remove()">` : '';
const skeleton = (n = 12) => Array.from({length: n}, () => '<div class="skel"></div>').join('');
const stateBox = (msg, cls = '', retry = '') => `<div class="state ${cls}">${msg}${retry ? `<br><button class="primary" data-retry="${retry}">إعادة المحاولة</button>` : ''}</div>`;
const set = (id, html) => { $(id).innerHTML = html; };
const isOwnApi = u => API_BASE && text(u).startsWith(API_BASE);
const retryFns = {};
document.addEventListener('click', e => { const b = e.target.closest('[data-retry]'); if (b && retryFns[b.dataset.retry]) retryFns[b.dataset.retry](); });

async function api(path) {
  if (!API_BASE) throw new Error('رابط الخادم غير مضبوط. اضغط زر «الاتصال» بالأعلى.');
  const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 90000);
  try {
    const res = await fetch(API_BASE + path, { headers: { Accept: 'application/json' }, signal: ctrl.signal });
    const raw = await res.text(); let data; try { data = raw ? JSON.parse(raw) : null; } catch { data = raw; }
    if (!res.ok) throw new Error((data && (data.message || data.error)) || `HTTP ${res.status}`);
    return data;
  } catch (e) { if (e.name === 'AbortError') throw new Error('الخادم تأخر بالرد، حاول مرة ثانية.'); throw e; }
  finally { clearTimeout(t); }
}
const errMsg = e => `تعذّر التحميل: ${esc(e.message || e)}<br><small>إذا كان الخادم نائماً قد يحتاج دقيقة ليستيقظ.</small>`;

/* ---------- player ---------- */
let current = null; // {sources, index, title}
function youtubeId(u) { const m = text(u).match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([\w-]{11})/i); return m ? m[1] : ''; }
function resetMedia() {
  const v = $('video'), f = $('playerFrame');
  if (hls) { hls.destroy(); hls = null; }
  v.pause(); v.removeAttribute('src'); v.load(); f.src = 'about:blank'; f.hidden = true; v.hidden = true;
}
function openPlayer(title, sources, index = 0) {
  sources = sources.filter(s => s && s.url);
  if (!sources.length) { toast('ما فيه رابط تشغيل لهذا العنصر.'); return; }
  current = { title, sources, index };
  $('playerTitle').textContent = title || 'المشغل';
  $('playerDock').classList.add('open'); $('playerDock').setAttribute('aria-hidden', 'false');
  document.body.style.overflow = 'hidden';
  $('playerServers').innerHTML = sources.length > 1 ? sources.map((s, i) => `<button data-i="${i}">${esc(s.label || 'سيرفر ' + (i + 1))}</button>`).join('') : '';
  $('playerServers').querySelectorAll('button').forEach(b => b.onclick = () => loadSource(+b.dataset.i));
  loadSource(index);
}
function loadSource(i) {
  if (!current) return; current.index = i;
  const url = current.sources[i].url;
  $('playerServers').querySelectorAll('button').forEach(b => b.classList.toggle('on', +b.dataset.i === i));
  resetMedia();
  const v = $('video'), f = $('playerFrame'), msg = $('playerMessage'), ext = $('openExternal');
  ext.hidden = false; ext.href = url;
  const yt = youtubeId(url);
  if (yt) {
    $('shieldWrap').hidden = true; f.removeAttribute('sandbox');
    f.referrerPolicy = 'strict-origin-when-cross-origin';
    f.src = `https://www.youtube.com/embed/${yt}?autoplay=1&rel=0&playsinline=1&modestbranding=1`;
    f.hidden = false; ext.href = 'https://www.youtube.com/watch?v=' + yt; msg.textContent = ''; return;
  }
  if (/\.m3u8(\?|$)/i.test(url)) {
    $('shieldWrap').hidden = true; v.hidden = false; msg.textContent = 'جارٍ تحميل البث…';
    if (window.Hls && Hls.isSupported()) {
      hls = new Hls({ enableWorker: true, lowLatencyMode: true }); hls.loadSource(url); hls.attachMedia(v);
      hls.on(Hls.Events.MANIFEST_PARSED, () => { v.play().catch(() => {}); msg.textContent = ''; });
      hls.on(Hls.Events.ERROR, (_, d) => { if (d.fatal) msg.textContent = 'تعذّر تشغيل هذا البث، جرّب سيرفر آخر.'; });
    } else { v.src = url; v.play().catch(() => {}); }
    return;
  }
  if (/\.(mp4|webm|m4v|ogg)(\?|$)/i.test(url)) {
    $('shieldWrap').hidden = true; v.hidden = false; v.src = url; msg.textContent = '';
    v.play().catch(() => { msg.textContent = 'اضغط تشغيل لبدء المشاهدة.'; }); return;
  }
  // embedded page
  const own = isOwnApi(url);
  $('shieldWrap').hidden = own;
  if (!own && $('shield').checked) f.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-presentation allow-forms');
  else f.removeAttribute('sandbox');
  f.referrerPolicy = own ? 'strict-origin-when-cross-origin' : 'no-referrer';
  f.hidden = false; f.src = url;
  msg.textContent = own ? '' : ($('shield').checked ? 'مانع الإعلانات مفعّل. إذا ما اشتغل السيرفر أوقفه أو جرّب سيرفر آخر.' : 'مانع الإعلانات متوقف — قد تظهر نوافذ منبثقة.');
}
function closePlayer() { resetMedia(); current = null; $('playerDock').classList.remove('open'); $('playerDock').setAttribute('aria-hidden', 'true'); document.body.style.overflow = ''; }
$('closePlayer').onclick = closePlayer;
$('playerDock').addEventListener('click', e => { if (e.target.id === 'playerDock') closePlayer(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') closePlayer(); });
$('shield').checked = localStorage.getItem('alameeere_shield') !== 'off';
$('shield').onchange = () => { localStorage.setItem('alameeere_shield', $('shield').checked ? 'on' : 'off'); if (current) loadSource(current.index); };
const play = (url, title) => openPlayer(title, [{ url }]);

/* ---------- cards ---------- */
function card(it, i, kind) {
  const badge = it.badge ? `<span class="badge">${esc(it.badge)}</span>` : '';
  const badgeL = it.badgeL ? `<span class="badge l">${esc(it.badgeL)}</span>` : '';
  return `<button class="card" data-i="${i}"><div class="thumb"><span class="ph">${initial(it.title)}</span>${imgTag(it.image, it.title)}${badge}${badgeL}<span class="play">▶</span></div><div class="meta"><h3>${esc(it.title)}</h3>${it.sub ? `<small>${esc(it.sub)}</small>` : ''}</div></button>`;
}
function renderCards(id, items, onChoose, emptyMsg = 'لا توجد نتائج.') {
  if (!items.length) { set(id, stateBox(emptyMsg)); return; }
  set(id, items.map((it, i) => card(it, i)).join(''));
  $(id).querySelectorAll('.card').forEach(b => b.onclick = () => onChoose(items[+b.dataset.i]));
}

/* ---------- navigation ---------- */
const loaders = {};
const loaded = new Set();
function navigate(view) {
  document.querySelectorAll('.view').forEach(x => x.classList.toggle('active', x.id === 'view-' + view));
  document.querySelectorAll('.nav').forEach(x => { const on = x.dataset.view === view; x.classList.toggle('active', on); if (on) x.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }); });
  window.scrollTo({ top: 0, behavior: 'smooth' });
  if (history.replaceState) history.replaceState(null, '', '#' + view);
  if (loaders[view] && !loaded.has(view)) { loaded.add(view); loaders[view](); }
}
document.querySelectorAll('.nav').forEach(b => b.addEventListener('click', () => navigate(b.dataset.view)));
document.querySelectorAll('[data-jump]').forEach(b => b.addEventListener('click', e => { e.preventDefault(); navigate(b.dataset.jump); }));
function seg(id, cb) { const el = $(id); el.querySelectorAll('button').forEach(b => b.onclick = () => { el.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); cb(b); }); }

/* ---------- connection ---------- */
function setApiBase(v) { API_BASE = v.trim().replace(/\/$/, ''); localStorage.setItem('alameeere_api_base', API_BASE); }
async function health() {
  const s = $('healthStatus');
  if (!API_BASE) { s.textContent = 'الخادم غير مضبوط — اضغط «الاتصال»'; $('apiDot').classList.remove('online'); return; }
  s.textContent = 'جارٍ فحص الخادم…';
  try { const d = await api('/health'); s.textContent = `الخادم متصل ✓ · ${(d.modules || []).length} مصادر`; $('apiDot').classList.add('online'); }
  catch (e) { s.textContent = 'الخادم غير متصل: ' + e.message; $('apiDot').classList.remove('online'); }
}
$('apiSettingsBtn').onclick = () => { $('apiBaseInput').value = API_BASE; $('apiTestResult').textContent = ''; $('apiModal').classList.add('open'); };
$('closeApiModal').onclick = () => $('apiModal').classList.remove('open');
$('saveApi').onclick = () => { const v = $('apiBaseInput').value.trim(); try { if (v) new URL(v); setApiBase(v); $('apiModal').classList.remove('open'); loaded.clear(); health(); toast('تم حفظ الاتصال.'); } catch { $('apiTestResult').textContent = 'الرابط غير صحيح.'; } };
$('testApi').onclick = async () => { const v = $('apiBaseInput').value.trim().replace(/\/$/, ''); $('apiTestResult').textContent = 'جارٍ الاختبار…'; try { new URL(v); const r = await fetch(v + '/health'); const d = await r.json(); $('apiTestResult').textContent = r.ok ? `الاتصال ناجح ✓ — ${d.modules?.length || 0} مصادر` : 'استجابة غير سليمة'; } catch (e) { $('apiTestResult').textContent = 'فشل الاتصال: ' + e.message; } };
$('refreshHealth').onclick = health;

/* ---------- matches ---------- */
function matchState(m) {
  const t = text(m.time) + ' ' + text(m.status) + ' ' + text(m.date);
  if (/انته|نهاية|ended|finished|FT/i.test(t)) return 'done';
  if (/جارية|مباشر|live|الشوط|استراحة/i.test(t)) return 'live';
  return 'soon';
}
const timeOf = m => (text(m.time).match(/\d{1,2}:\d{2}/) || [''])[0];
function teamHtml(name, logo) { return `<div class="team"><div class="logo"><span>${initial(name)}</span>${logo ? `<img loading="lazy" referrerpolicy="no-referrer" src="${esc(imgUrl(logo))}" alt="" onerror="this.remove()" onload="this.previousElementSibling.remove()">` : ''}</div><b>${esc(name || '—')}</b></div>`; }
function splitTitle(t) { const p = text(t).split(/\s+(?:x|vs|×|-)\s+/i); return p.length === 2 ? p : [t, '']; }
function matchCard(m, i) {
  const st = matchState(m); const [a, b] = splitTitle(m.title);
  const t1 = m.team1 || a, t2 = m.team2 || b;
  const score = text(m.score).trim();
  const mid = st === 'live'
    ? `${score ? `<div class="m-score">${esc(score)}</div>` : ''}<span class="pill live">مباشر الآن</span>`
    : st === 'done' ? `<div class="m-score">${esc(score || '-')}</div><span class="pill done">انتهت</span>`
    : `<div class="m-time">${esc(timeOf(m) || '--:--')}</div><span class="pill">لم تبدأ</span>`;
  const btn = m.playUrl ? `<button class="watch" data-i="${i}">${st === 'live' ? '● شاهد البث المباشر' : '▶ مشاهدة'}</button>` : `<button class="na" disabled>البث لم يُحدَّد بعد</button>`;
  return `<article class="match ${st === 'live' ? 'is-live' : ''}">${m.league ? `<div class="m-league">🏆 ${esc(m.league)}</div>` : ''}<div class="m-body">${teamHtml(t1, m.team1_logo)}<div class="m-mid">${mid}</div>${teamHtml(t2, m.team2_logo)}</div><div class="m-foot">${btn}</div></article>`;
}
function renderMatches(id, list) {
  const lv = list.filter(m => matchState(m) === 'live').map(m => text(m.score).trim()); if (lv.length > 1 && lv.every(x => x === lv[0])) list = list.map(m => matchState(m) === 'live' ? { ...m, score: '' } : m);
  if (!list.length) { set(id, stateBox('لا توجد مباريات اليوم حالياً.')); return; }
  const groups = { live: [], soon: [], done: [] };
  list.forEach(m => groups[matchState(m)].push(m));
  groups.soon.sort((x, y) => timeOf(x).localeCompare(timeOf(y)));
  const all = [...groups.live, ...groups.soon, ...groups.done];
  const block = (key, title, icon) => groups[key].length ? `<section class="m-group"><div class="m-head">${icon}<span>${title}</span><span class="cnt">${groups[key].length}</span></div><div class="matches">${groups[key].map(m => matchCard(m, all.indexOf(m))).join('')}</div></section>` : '';
  set(id, block('live', 'جارية الآن', '<span class="dot"></span>') + block('soon', 'القادمة', '🕒') + block('done', 'انتهت', '✔'));
  $(id).querySelectorAll('.watch').forEach(b => b.onclick = () => { const m = all[+b.dataset.i]; play(m.playUrl, m.team1 && m.team2 ? `${m.team1} × ${m.team2}` : m.title); });
}
async function loadSports(src) {
  const id = 'sportsResults'; retryFns.sports = () => loadSports(src);
  if (src === 'channels') {
    $(id).className = 'grid channels'; set(id, skeleton(12));
    try { const d = asArray(await api('/sports/api/channels')).filter(x => x.URl);
      renderCards(id, d.map(x => ({ title: x.name, image: x.logo || x.img || '', url: x.URl })), x => play(x.url, x.title), 'لا توجد قنوات.');
    } catch (e) { set(id, stateBox(errMsg(e), 'err', 'sports')); }
    return;
  }
  $(id).className = ''; set(id, `<div class="matches">${skeleton(6).replaceAll('skel"', 'skel" style="height:190px"')}</div>`);
  try { const d = asArray(await api(src === 'web' ? '/sports-web/api/matches' : '/sports/api/matches')).map(m => ({ ...m, playUrl: m.URl || '' }));
    renderMatches(id, d);
  } catch (e) { set(id, stateBox(errMsg(e), 'err', 'sports')); }
}
seg('sportsSeg', b => loadSports(b.dataset.src));
loaders.sports = () => loadSports('matches');

/* ---------- Xtream ---------- */
$('xtUser').value = localStorage.getItem('alameeere_xt_user') || '2026';
$('xtPass').value = localStorage.getItem('alameeere_xt_pass') || '2026';
function xtInfo(u, p) {
  const host = API_BASE + '/xtream';
  const rows = [['السيرفر', host], ['المستخدم', u], ['كلمة المرور', p]];
  $('xtInfo').innerHTML = rows.map(([k, v]) => `<div class="kv"><span>${k}</span><code>${esc(v)}</code><button data-copy="${esc(v)}">نسخ</button></div>`).join('');
  $('xtInfo').querySelectorAll('[data-copy]').forEach(b => b.onclick = () => navigator.clipboard?.writeText(b.dataset.copy).then(() => toast('تم النسخ')));
}
async function runXtream() {
  const u = $('xtUser').value.trim(), p = $('xtPass').value.trim(), id = 'xtreamResults';
  retryFns.xtream = runXtream;
  if (!u || !p) { set(id, stateBox('أدخل اسم المستخدم وكلمة المرور.', 'err')); return; }
  localStorage.setItem('alameeere_xt_user', u); localStorage.setItem('alameeere_xt_pass', p);
  set(id, `<div class="matches">${skeleton(6).replaceAll('skel"', 'skel" style="height:190px"')}</div>`);
  try {
    const qs = new URLSearchParams({ username: u, password: p });
    const auth = await api('/xtream/player_api.php?' + qs);
    if (!auth?.user_info || +auth.user_info.auth !== 1) { $('xtInfo').innerHTML = ''; set(id, stateBox('بيانات الدخول غير صحيحة.', 'err')); return; }
    xtInfo(u, p);
    qs.set('action', 'get_live_streams');
    const [streams, details] = await Promise.all([api('/xtream/player_api.php?' + qs), api('/sports/api/matches').catch(() => [])]);
    const det = asArray(details);
    const list = asArray(streams).map((s, i) => {
      const title = text(s.name).replace(/^[^|]*\|\s*/, '').trim();
      const m = det.find(d => d.title === title) || det[i] || {};
      const same = m.title === title;
      const sid = text(s.stream_id);
      const ch = sid ? (/^(live_tv_|sat_)/.test(sid) ? sid : 'live_tv_' + sid) : '';
      return { ...(same ? m : {}), title, time: same ? m.time : text(s.name).split('|')[0].trim(), playUrl: ch ? `${API_BASE}/sports/play/${toHex(ch)}` : '' };
    });
    renderMatches(id, list);
  } catch (e) { set(id, stateBox(errMsg(e), 'err', 'xtream')); }
}
$('runXtream').onclick = runXtream;
loaders.xtream = runXtream;

/* ---------- DramaLive ---------- */
const DRAMA_FEATURED = ['ar_7', 'netflix', 'osn', 'mbc', 'shahid', 'rotana', 'art', 'weyyak', 'alwan', 'bein_entir', 'hot_now', 'arabic_sport', 'bein_sport'];
let dramaItems = [], dramaTopic = 'ar_7';
async function loadDramaTopics() {
  let topics = [];
  try { topics = asArray(await api('/dramalive/get-all-topics')); } catch { topics = [{ id_topic: 'ar_7', name_topic: 'أفلام' }, { id_topic: 'netflix', name_topic: 'NETFLIX' }, { id_topic: 'osn', name_topic: 'OSN' }, { id_topic: 'mbc', name_topic: 'MBC' }, { id_topic: 'shahid', name_topic: 'شاهد' }, { id_topic: 'hot_now', name_topic: 'الأكثر مشاهدة' }]; }
  const feat = DRAMA_FEATURED.map(k => topics.find(t => t.id_topic === k)).filter(Boolean);
  const rest = topics.filter(t => !DRAMA_FEATURED.includes(t.id_topic));
  const chip = t => `<button class="chip ${t.id_topic === dramaTopic ? 'on' : ''}" data-t="${esc(t.id_topic)}">${imgTag(t.img_url_topic)}${esc(t.name_topic)}</button>`;
  $('dramaTopics').innerHTML = `<span class="chip-sep">أفلام ومسلسلات</span>` + feat.slice(0, 10).map(chip).join('') + `<span class="chip-sep">رياضة</span>` + feat.slice(10).map(chip).join('') + (rest.length ? `<span class="chip-sep">المزيد</span>` + rest.map(chip).join('') : '');
  $('dramaTopics').querySelectorAll('.chip').forEach(b => b.onclick = () => { dramaTopic = b.dataset.t; $('dramaTopics').querySelectorAll('.chip').forEach(x => x.classList.toggle('on', x === b)); loadDrama(); });
  loadDrama();
}
function drawDrama() {
  const q = $('dramaFilter').value.trim().toLowerCase();
  const items = dramaItems.filter(x => !q || x.title.toLowerCase().includes(q));
  renderCards('dramaResults', items, x => { if (!x.id) { toast('معرّف القناة غير متوفر.'); return; } play(`${API_BASE}/sports/play/${toHex(x.id)}`, x.title); }, q ? 'لا توجد قناة بهذا الاسم.' : 'لا توجد قنوات في هذا القسم حالياً.');
}
async function loadDrama() {
  retryFns.drama = loadDrama; set('dramaResults', skeleton(15)); $('dramaFilter').value = '';
  try { const d = asArray(await api('/dramalive/channels?topic=' + encodeURIComponent(dramaTopic)));
    const seen = new Set();
    dramaItems = d.filter(x => x.id_live && !seen.has(x.id_live) && seen.add(x.id_live)).map(x => ({ title: text(x.name).trim() || 'قناة', image: x.img_url, id: x.id_live }));
    drawDrama();
  } catch (e) { set('dramaResults', stateBox(errMsg(e), 'err', 'drama')); }
}
$('dramaFilter').oninput = drawDrama;
loaders.drama = loadDramaTopics;

/* ---------- Movies (Topcinma / Laroza) ---------- */
const MOVIE_CATS = {
  topcinma: [['أحدث الإضافات', 'https://ww.topcinema.cam/recent/'], ['أفلام', 'https://ww.topcinema.cam/movies/'], ['مسلسلات', 'https://ww.topcinema.cam/series/'], ['نتفليكس', 'https://ww.topcinema.cam/netflix-movies/'], ['أنمي', 'https://ww.topcinema.cam/category/anime-series/'], ['الأعلى تقييماً', 'https://ww.topcinema.cam/top-rating-imdb/']],
  floratv: [['أحدث الحلقات', 'https://w.laroza.now/newvideos.php'], ['أفلام عربي', 'https://w.laroza.now/category.php?cat=arabic-movies35'], ['مسلسلات عربية', 'https://w.laroza.now/category.php?cat=arabic-series46'], ['مسلسلات تركية', 'https://w.laroza.now/category.php?cat=turkish-3isk-seriess48'], ['أفلام أجنبية', 'https://w.laroza.now/category.php?cat=all_movies_13'], ['مسلسلات أجنبية', 'https://w.laroza.now/category.php?cat=english-series10'], ['أفلام هندية', 'https://w.laroza.now/category.php?cat=indian-movies9'], ['برامج', 'https://w.laroza.now/category.php?cat=tv-programs12']]
};
let movieSrc = 'topcinma', movieCat = MOVIE_CATS.topcinma[0][1], movieStack = [];
const toCard = x => ({ title: x.title || x.name || '', image: x.image || x.img || '', url: x.url, badge: x.quality || '', badgeL: x.eclip_Num || '', sub: [x.genres, x.imdb && '⭐ ' + x.imdb].filter(Boolean).join(' · ') });
function renderMovieCats() {
  $('movieCats').innerHTML = MOVIE_CATS[movieSrc].map(([n, u]) => `<button class="chip ${u === movieCat ? 'on' : ''}" data-u="${esc(u)}">${esc(n)}</button>`).join('');
  $('movieCats').querySelectorAll('.chip').forEach(b => b.onclick = () => loadMovieList(b.dataset.u));
}
function crumbs() {
  $('movieCrumbs').innerHTML = movieStack.length ? `<button class="secondary" id="movieBack">→ رجوع</button><b>${esc(movieStack[movieStack.length - 1].title)}</b>` : '';
  if (movieStack.length) $('movieBack').onclick = () => { movieStack.pop(); const prev = movieStack.pop(); if (prev) prev.render(); else loadMovieList(movieCat); };
}
function pushView(title, render) { movieStack.push({ title, render }); crumbs(); render(); }
async function loadMovieList(url) {
  movieCat = url; movieStack = []; crumbs(); renderMovieCats(); retryFns.movies = () => loadMovieList(url);
  set('movieResults', skeleton(12));
  try { const d = asArray(await api(`/${movieSrc}/api/page?url=${encodeURIComponent(url)}`)).filter(x => x.title || x.url);
    renderCards('movieResults', d.map(toCard), it => openMovieItem(it), 'ما رجع المصدر نتائج لهذا القسم، جرّب قسماً آخر.');
  } catch (e) { set('movieResults', stateBox(errMsg(e), 'err', 'movies')); }
}
async function watchMovie(url, title) {
  toast('جارٍ جلب سيرفرات المشاهدة…');
  try { let list = asArray(await api(`/${movieSrc}/api/watch?url=${encodeURIComponent(url)}`)).map(x => typeof x === 'string' ? { url: x } : { url: x?.url, label: x?.name || x?.server || x?.title }).filter(x => /^https?:\/\//.test(x.url || ''));
    if (movieSrc === 'floratv' && list.length > 1) list = list.filter(x => !/play\.php\?vid=/.test(x.url));
    if (!list.length) { toast('ما لقينا سيرفر مشاهدة لهذا العنصر.'); return; }
    openPlayer(title, list.map((x, i) => ({ url: x.url, label: x.label && x.label.length < 22 ? x.label : 'سيرفر ' + (i + 1) })));
  } catch (e) { toast(e.message); }
}
async function openMovieItem(item) {
  const u = item.url; if (!u) { toast('رابط العنصر غير موجود.'); return; }
  if (movieSrc === 'floratv' || (/\/(film|movie)|فيلم|%d9%81%d9%8a%d9%84%d9%85/i.test(u) && !/series|%d9%85%d8%b3%d9%84%d8%b3%d9%84/i.test(u))) return watchMovie(u, item.title);
  set('movieResults', skeleton(8)); window.scrollTo({ top: 0, behavior: 'smooth' });
  try {
    const seasons = asArray(await api(`/${movieSrc}/api/seasons?url=${encodeURIComponent(u)}`)).filter(x => x.title || x.url);
    const showEps = (title, eps) => pushView(title, () => renderCards('movieResults', eps.map(e => ({ ...toCard(e), image: e.image || item.image })), e => watchMovie(e.url, `${item.title} — ${e.title}`), 'لا توجد حلقات.'));
    if (seasons.length > 1 || (seasons.length === 1 && seasons[0].url && seasons[0].url !== u)) {
      pushView(item.title, () => renderCards('movieResults', seasons.map(s => ({ ...toCard(s), image: s.image || item.image })), async s => {
        set('movieResults', skeleton(8));
        try { const eps = asArray(await api(`/${movieSrc}/api/episodes?url=${encodeURIComponent(s.url)}`)).filter(x => x.title || x.url); showEps(s.title, eps); } catch (e) { set('movieResults', stateBox(errMsg(e), 'err')); }
      }));
      return;
    }
    const eps = asArray(await api(`/${movieSrc}/api/episodes?url=${encodeURIComponent(u)}`)).filter(x => x.title || x.url);
    if (eps.length) { showEps(item.title, eps); return; }
    loadMovieList(movieCat); watchMovie(u, item.title);
  } catch (e) { set('movieResults', stateBox(errMsg(e), 'err', 'movies')); }
}
seg('movieSeg', b => { movieSrc = b.dataset.src; loadMovieList(MOVIE_CATS[movieSrc][0][1]); });
$('loadMovieUrl').onclick = () => { const u = $('moviePageUrl').value.trim(); try { new URL(u); loadMovieList(u); } catch { toast('الرابط غير صحيح.'); } };
renderMovieCats();
loaders.movies = () => loadMovieList(movieCat);

/* ---------- Sham ---------- */
let shamType = 'tv';
async function loadShamCats() {
  retryFns.sham = loadShamCats; $('shamCats').innerHTML = ''; set('shamResults', skeleton(12));
  try { const arr = asArray(await api('/sham' + (shamType === 'tv' ? '/api/tv/categories' : `/api/${shamType}/categories`)));
    if (!arr.length) { set('shamResults', stateBox('لا توجد تصنيفات. تأكد من بيانات اشتراك Sham على الخادم.')); return; }
    $('shamCats').innerHTML = arr.map(x => `<button class="chip" data-id="${esc(x.category_id || x.id || '')}">${esc(x.category_name || x.name || 'تصنيف')}</button>`).join('');
    $('shamCats').querySelectorAll('.chip').forEach(b => b.onclick = () => { $('shamCats').querySelectorAll('.chip').forEach(x => x.classList.toggle('on', x === b)); loadShamCat(b.dataset.id); });
    $('shamCats').querySelector('.chip')?.click();
  } catch (e) { set('shamResults', stateBox(errMsg(e), 'err', 'sham')); }
}
async function resolveAndPlay(path, title) {
  try { const d = await api(path); const find = o => { if (!o) return ''; if (typeof o === 'string') return /^https?:\/\//.test(o) ? o : ''; for (const k of ['url', 'stream_url', 'link', 'src', 'file']) if (typeof o[k] === 'string' && /^https?:\/\//.test(o[k])) return o[k]; for (const v of Object.values(o)) if (typeof v === 'object') { const r = find(v); if (r) return r; } return ''; };
    const u = find(d); if (u) play(u, title); else toast('لم يرجع المصدر رابط تشغيل.'); } catch (e) { toast(e.message); }
}
async function loadShamCat(cid) {
  const id = 'shamResults'; set(id, skeleton(12)); $(id).className = 'grid ' + (shamType === 'tv' ? 'channels' : 'posters');
  try { const d = asArray(await api('/sham' + (shamType === 'tv' ? `/api/tv/categories/${encodeURIComponent(cid)}` : `/api/${shamType}/category/${encodeURIComponent(cid)}`)));
    renderCards(id, d.map(x => ({ title: x.name || x.title, image: x.stream_icon || x.cover || x.image, badge: x.rating ? '⭐ ' + x.rating : '', raw: x })), async it => {
      const x = it.raw, iid = x.stream_id || x.series_id || x.id;
      if (!iid) { toast('معرّف العنصر غير متوفر.'); return; }
      if (shamType === 'series') {
        set(id, skeleton(8)); $(id).className = 'grid posters';
        try { const seasons = asArray(await api(`/sham/api/series/sezon/${encodeURIComponent(iid)}`));
          renderCards(id, seasons.map(s => ({ title: s.name || 'الموسم ' + (s.season_number ?? ''), image: s.cover || it.image, raw: s })), async s => {
            const sn = s.raw.season_number ?? s.raw.id ?? s.raw.name; set(id, skeleton(8));
            const eps = asArray(await api(`/sham/api/series/eclips/${encodeURIComponent(iid)}/${encodeURIComponent(sn)}`));
            renderCards(id, eps.map(e => ({ title: e.title || e.name, image: e.info?.movie_image || it.image, raw: e })), e => { const eid = e.raw.id || e.raw.episode_id || e.raw.stream_id; if (eid) resolveAndPlay(`/sham/api/series/stream/${encodeURIComponent(eid)}?ext=${encodeURIComponent(e.raw.container_extension || 'mp4')}`, e.title); });
          });
        } catch (e) { set(id, stateBox(errMsg(e), 'err')); }
        return;
      }
      resolveAndPlay('/sham' + (shamType === 'tv' ? `/api/tv/stream/${iid}` : `/api/movies/stream/${iid}`), it.title);
    });
  } catch (e) { set(id, stateBox(errMsg(e), 'err')); }
}
seg('shamSeg', b => { shamType = b.dataset.type; loadShamCats(); });
loaders.sham = loadShamCats;

/* ---------- YouTube ---------- */
$('ytForm').onsubmit = async e => {
  e.preventDefault(); const q = $('youtubeQuery').value.trim(); if (!q) return;
  if (youtubeId(q)) { play(q, 'YouTube'); return; }
  retryFns.yt = () => $('ytForm').requestSubmit();
  set('youtubeResults', skeleton(6));
  try { const d = asArray(await api('/youtube/api/search?q=' + encodeURIComponent(q))).filter(x => x.video_url || x.id);
    renderCards('youtubeResults', d.map(x => ({ title: x.title, image: x.thumbnail, url: x.video_url || ('https://www.youtube.com/watch?v=' + x.id), badge: x.duration || '', sub: [x.channel_name, x.views, x.published_at].filter(Boolean).join(' · ') })), x => play(x.url, x.title), 'لا توجد نتائج.');
  } catch (err) { set('youtubeResults', stateBox(errMsg(err), 'err', 'yt')); }
};

/* ---------- start ---------- */
health();
const start = location.hash.slice(1);
if (start && $('view-' + start)) navigate(start);
window.addEventListener('hashchange', () => { const h = location.hash.slice(1); if (h && $('view-' + h)) navigate(h); });
})();
