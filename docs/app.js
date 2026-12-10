(() => {
'use strict';
const $ = id => document.getElementById(id);
const storedBase = localStorage.getItem('alameeere_api_base') || '';
const configuredBase = (window.ALAMEEERE_API_BASE || '').trim();
const sameOriginAllowed = location.hostname !== 'github.io' && !location.hostname.endsWith('.github.io');
let API_BASE = (storedBase || configuredBase || (sameOriginAllowed ? location.origin : '')).replace(/\/$/, '');
let hls = null;
const routes = {topcinma:'/topcinma',dramalive:'/dramalive',floratv:'/floratv',xtream:'/xtream',sham:'/sham',sports:'/sports',sportsWeb:'/sports-web',youtube:'/youtube'};
const text = (v, fallback='') => v == null ? fallback : String(v);
const esc = s => text(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const toast = msg => { const el=$('toast'); el.textContent=msg; el.classList.add('show'); setTimeout(()=>el.classList.remove('show'),2600); };
const setResults = (id, html) => { $(id).innerHTML = html; };
const asArray = d => Array.isArray(d) ? d : (Array.isArray(d?.data) ? d.data : (Array.isArray(d?.results) ? d.results : []));
function endpoint(prefix, path='') { return `${API_BASE}${prefix}${path}`; }
const toHex = s => Array.from(new TextEncoder().encode(String(s))).map(b=>b.toString(16).padStart(2,'0')).join('');
async function api(path, options={}) {
  if (!API_BASE) throw new Error('رابط API غير مضبوط. افتح إعداد الاتصال وأدخل رابط خادم Node.js.');
  const res = await fetch(`${API_BASE}${path}`, { ...options, headers:{'Accept':'application/json',...(options.headers||{})} });
  const raw = await res.text();
  let data; try { data = raw ? JSON.parse(raw) : null; } catch { data = raw; }
  if (!res.ok) throw new Error((data && (data.message || data.error)) || `HTTP ${res.status}`);
  return data;
}
function showError(id, err) { setResults(id, `<div class="error">تعذر تحميل البيانات: ${esc(err.message || err)}<br><small>تحقق من اتصال الخادم وإعدادات المصدر.</small></div>`); }
function normalizeItem(item) {
  if (typeof item === 'string') return {title:item,url:item};
  const title = item.title || item.name || item.category_name || item.stream_display_name || item.name_topic || item.channel_name || item.video_title || item.id || 'عنصر بدون اسم';
  const url = item.url || item.URl || item.stream_url || item.video_url || item.link || item.play_url || '';
  const image = item.image || item.img_url || item.cover || item.stream_icon || item.thumbnail || item.poster || item.logo || '';
  return {title,url,image,raw:item};
}
function renderItems(id, data, onChoose) {
  const items = asArray(data).filter(x => x && (typeof x !== 'object' || Object.keys(x).length) && (typeof x !== 'object' || x.title || x.name || x.url || x.id || x.stream_id || x.category_id || x.series_id));
  if (!items.length) { setResults(id,'<div class="empty">لا توجد نتائج لعرضها. قد يكون المصدر فارغاً أو يتطلب إعدادات اتصال.</div>'); return; }
  setResults(id, items.map((raw,i)=>{
    const it=normalizeItem(raw); const action=it.url ? `data-url="${esc(it.url)}"` : `data-index="${i}"`;
    return `<article class="item">${it.image?`<img loading="lazy" src="${esc(it.image)}" alt="" onerror="this.style.display='none'">`:''}<div class="item-body"><h3>${esc(it.title)}</h3><small>${esc(raw.quality || raw.eclip_Num || raw.published_at || '')}</small><button class="secondary choose-item" ${action} data-kind="${esc(raw.type || '')}">عرض / تشغيل</button></div></article>`;
  }).join(''));
  $(id).querySelectorAll('.choose-item').forEach((btn,i)=>btn.addEventListener('click',()=>onChoose(items[i],i)));
}
function findPlayable(obj, depth=0) {
  if (depth>5 || obj==null) return '';
  if (typeof obj==='string') return /^(https?:)?\/\//i.test(obj) && /\.(m3u8|mp4|mpd|ts)(\?|$)/i.test(obj) ? obj : '';
  if (Array.isArray(obj)) { for(const x of obj){const u=findPlayable(x,depth+1);if(u)return u;} return ''; }
  if (typeof obj==='object') {
    for(const k of ['url','stream_url','streamUrl','file','src','link','play_url','direct_source']) if(typeof obj[k]==='string' && /^(https?:)?\/\//i.test(obj[k].trim())) return obj[k].trim();
    for(const v of Object.values(obj)){const u=findPlayable(v,depth+1);if(u)return u;}
  }
  return '';
}
function youtubeEmbed(url){const m=String(url).match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([\w-]{11})/i);return m?`https://www.youtube.com/embed/${m[1]}?autoplay=1&rel=0`:'';}
function play(url,title='المحتوى') {
  const yt=url?youtubeEmbed(url):''; if(yt) url=yt;
  if(!url){toast('لم يرجع المصدر رابط تشغيل مباشر لهذا العنصر.');return;}
  $('playerDock').classList.add('open'); $('playerTitle').textContent=title; $('playerMessage').textContent='جارٍ تحميل الفيديو…';
  const video=$('video'), frame=$('playerFrame'); if(hls){hls.destroy();hls=null;} video.pause(); video.removeAttribute('src'); video.load(); frame.hidden=true;frame.referrerPolicy='no-referrer';frame.src='';video.hidden=false;
  if(/\.m3u8(\?|$)/i.test(url) && window.Hls && Hls.isSupported()) { hls=new Hls({enableWorker:true,lowLatencyMode:true});hls.loadSource(url);hls.attachMedia(video);hls.on(Hls.Events.MANIFEST_PARSED,()=>{video.play().catch(()=>{});$('playerMessage').textContent='إذا لم يبدأ التشغيل اضغط زر التشغيل.';});hls.on(Hls.Events.ERROR,(_,d)=>{if(d.fatal)$('playerMessage').textContent='تعذر تشغيل البث من هذا المصدر.';}); }
  else if(/\.(mp4|webm|ogg|m4v|mpd)(\?|$)/i.test(url)){video.src=url;video.play().then(()=>$('playerMessage').textContent='').catch(()=>$('playerMessage').textContent='اضغط تشغيل لبدء المشاهدة.');}
  else {video.hidden=true;frame.hidden=false;frame.src=url;$('playerMessage').textContent='يتم فتح مشغل المصدر داخل الإطار.';}
}
async function resolveAndPlay(path,title,id) { try { const data=await api(path); const url=findPlayable(data); if(url) play(url,title); else { const raw=typeof data==='string'?data:JSON.stringify(data); if(/^https?:\/\//.test(raw)) play(raw,title); else toast('تم جلب البيانات، لكن لم يظهر رابط تشغيل مباشر.'); } } catch(e){toast(e.message);} }
function setApiBase(v){API_BASE=v.trim().replace(/\/$/,'');localStorage.setItem('alameeere_api_base',API_BASE);$('apiHostLabel').textContent=API_BASE?new URL(API_BASE).host:'غير مضبوط';}
async function health(){ if(!API_BASE){$('healthStatus').textContent='غير مضبوط';$('healthText').textContent='أدخل رابط API للبدء';$('apiDot').classList.remove('online');return;} try{const d=await api('/health');$('healthStatus').textContent='متصل ✓';$('healthText').textContent=`${(d.modules||[]).length} وحدات متاحة`;$('apiDot').classList.add('online');$('apiHostLabel').textContent=new URL(API_BASE).host;}catch(e){$('healthStatus').textContent='غير متصل';$('healthText').textContent=e.message;$('apiDot').classList.remove('online');} }
function navigate(view){document.querySelectorAll('.view').forEach(x=>x.classList.toggle('active',x.id===`view-${view}`));document.querySelectorAll('.nav').forEach(x=>x.classList.toggle('active',x.dataset.view===view));window.scrollTo({top:0,behavior:'smooth'});}
document.querySelectorAll('.nav').forEach(b=>b.addEventListener('click',()=>navigate(b.dataset.view)));
document.querySelectorAll('[data-jump]').forEach(b=>b.addEventListener('click',()=>navigate(b.dataset.jump)));
$('apiSettingsBtn').onclick=()=>{$('apiBaseInput').value=API_BASE;$('apiTestResult').textContent='';$('apiModal').classList.add('open');};
$('closeApiModal').onclick=()=>$('apiModal').classList.remove('open');
$('saveApi').onclick=()=>{try{if($('apiBaseInput').value.trim())new URL($('apiBaseInput').value.trim());setApiBase($('apiBaseInput').value);$('apiModal').classList.remove('open');health();toast('تم حفظ عنوان API على هذا الجهاز.');}catch{ $('apiTestResult').textContent='الرابط غير صحيح؛ أدخل رابطاً يبدأ بـ https:// أو http://';}};
$('testApi').onclick=async()=>{const v=$('apiBaseInput').value.trim().replace(/\/$/,'');try{new URL(v);const r=await fetch(v+'/health');const d=await r.json();$('apiTestResult').textContent=r.ok?`الاتصال ناجح ✓ — ${d.modules?.length||0} وحدات`:'استجابة الخادم غير سليمة';}catch(e){$('apiTestResult').textContent='فشل الاتصال: '+e.message+' — تأكد من نشر الخادم والسماح بطلبات CORS.';}};
$('refreshHealth').onclick=health;
$('closePlayer').onclick=()=>{$('video').pause();$('video').removeAttribute('src');$('video').load();$('video').hidden=false;$('playerFrame').src='';$('playerFrame').hidden=true;if(hls){hls.destroy();hls=null;}$('playerDock').classList.remove('open');};

// DramaLive
$('loadDrama').onclick=async()=>{setResults('dramaResults','<div class="empty">جارٍ تحميل القنوات…</div>');try{const topic=encodeURIComponent($('dramaTopic').value);const d=await api(`/dramalive/channels?topic=${topic}`);renderItems('dramaResults',d,async item=>{const id=item.id_live||item.id;if(!id){toast('معرّف القناة غير متوفر.');return;}play(endpoint('/sports',`/play/${toHex(id)}`),item.name||item.title||'قناة مباشرة');});}catch(e){showError('dramaResults',e);}};
// Sports
$('loadMatches').onclick=()=>loadSports('/sports/api/matches','sportsResults');
$('loadWebMatches').onclick=()=>loadSports('/sports-web/api/matches','sportsResults');
$('loadSportsChannels').onclick=()=>loadSports('/sports/api/channels','sportsResults');
async function loadSports(path,id){setResults(id,'<div class="empty">جارٍ التحميل…</div>');try{const d=await api(path);renderItems(id,d,item=>{if(item.URl)play(item.URl,item.name||item.title||'بث رياضي');else toast('لا يوجد رابط تشغيل في بيانات هذا العنصر.');});}catch(e){showError(id,e);}}
// Sham
$('loadShamCategories').onclick=async()=>{const type=$('shamType').value;const p=type==='tv'?'/api/tv/categories':`/api/${type}/categories`;try{const d=await api('/sham'+p);const arr=asArray(d);$('shamCategory').innerHTML='<option value="">اختر تصنيفاً</option>'+arr.map(x=>`<option value="${esc(x.category_id||x.id||'')}">${esc(x.category_name||x.name||'تصنيف')}</option>`).join('');setResults('shamResults',`<div class="empty">تم تحميل ${arr.length} تصنيفاً. اختر تصنيفاً من القائمة.</div>`);}catch(e){showError('shamResults',e);}};
$('shamCategory').onchange=async()=>{const type=$('shamType').value,id=encodeURIComponent($('shamCategory').value);if(!id)return;const p=type==='tv'?`/api/tv/categories/${id}`:`/api/${type}/category/${id}`;try{const d=await api('/sham'+p);renderItems('shamResults',d,async item=>{const itemId=item.stream_id||item.series_id||item.id||item.id_stream;if(!itemId){toast('معرّف العنصر غير متوفر.');return;}if(type==='series'){try{const seasons=await api(`/sham/api/series/sezon/${encodeURIComponent(itemId)}`);renderItems('shamResults',seasons,async season=>{const sn=season.season_number??season.id??season.name;if(sn==null){toast('رقم الموسم غير متوفر.');return;}const eps=await api(`/sham/api/series/eclips/${encodeURIComponent(itemId)}/${encodeURIComponent(sn)}`);renderItems('shamResults',eps,ep=>{const epId=ep.id||ep.episode_id||ep.stream_id;if(epId)resolveAndPlay(`/sham/api/series/stream/${encodeURIComponent(epId)}?ext=${encodeURIComponent(ep.container_extension||'mp4')}`,ep.title||ep.name||'حلقة');else toast('معرّف الحلقة غير متوفر.');});});}catch(e){showError('shamResults',e);}return;}const streamPath=type==='tv'?`/api/tv/stream/${itemId}`:`/api/movies/stream/${itemId}`;resolveAndPlay('/sham'+streamPath,item.name||item.title,itemId);});}catch(e){showError('shamResults',e);}};
// Xtream API
async function runXtreamAction(action, extra={}){const u=$('xtUser').value.trim(),p=$('xtPass').value.trim();if(!u||!p){setResults('xtreamResults','<div class="error">أدخل بيانات Xtream التي يقرأها الخادم.</div>');return;}
if(['get_vod_categories','get_series_categories','get_vod_streams','get_series'].includes(action)){setResults('xtreamResults','<div class="empty">خادم Xtream هذا يوفّر القنوات ومباريات اليوم فقط، وما فيه أفلام أو مسلسلات. للأفلام والمسلسلات استخدم قسم "الأفلام والمسلسلات".</div>');return;}
setResults('xtreamResults','<div class="empty">جاري التحميل...</div>');
try{const qs=new URLSearchParams({username:u,password:p,action,...extra});const d=await api('/xtream/player_api.php?'+qs);
if(action==='get_live_streams'&&Array.isArray(d)){d.forEach(x=>{if(x&&!x.stream_id&&x.name&&!/لم يُحدد/.test(x.name))x.name=x.name+' (لم يُحدد البث بعد)';});}
renderItems('xtreamResults',d,item=>{
if(item.category_id&&item.category_name&&!item.stream_type){$('xtAction').value='get_live_streams';runXtreamAction('get_live_streams',{category_id:item.category_id});return;}
const id=item.stream_id||item.series_id||item.id;
if(item.stream_type&&!id){toast('ما فيه قناة بث محددة لهذي المباراة حتى الآن، جرّب قرب وقت المباراة.');return;}
if(id){const ch=String(id).startsWith('live_tv_')||String(id).startsWith('sat_')?String(id):'live_tv_'+id;play(endpoint('/sports',`/play/${toHex(ch)}`),item.name||item.title||'Xtream');}else toast('تم عرض بيانات Xtream.');});}catch(e){showError('xtreamResults',e);}}
$('runXtream').onclick=()=>runXtreamAction($('xtAction').value);
// Topcinma / FloraTV
const MOVIE_CATS={
 topcinma:[['أحدث الإضافات','https://ww.topcinema.cam/recent/'],['أفلام','https://ww.topcinema.cam/movies/'],['مسلسلات','https://ww.topcinema.cam/series/'],['أفلام نتفليكس','https://ww.topcinema.cam/netflix-movies/'],['أنمي','https://ww.topcinema.cam/category/anime-series/'],['الأعلى تقييماً','https://ww.topcinema.cam/top-rating-imdb/']],
 floratv:[['أحدث الحلقات','https://w.laroza.now/newvideos.php'],['أفلام عربي','https://w.laroza.now/category.php?cat=arabic-movies35'],['مسلسلات عربية','https://w.laroza.now/category.php?cat=arabic-series46'],['مسلسلات تركية','https://w.laroza.now/category.php?cat=turkish-3isk-seriess48'],['أفلام أجنبية','https://w.laroza.now/category.php?cat=all_movies_13'],['مسلسلات أجنبية','https://w.laroza.now/category.php?cat=english-series10'],['أفلام هندية','https://w.laroza.now/category.php?cat=indian-movies9'],['برامج تلفزيون','https://w.laroza.now/category.php?cat=tv-programs12']]};
let movieCatUrl='';
function renderMovieCats(){const src=$('movieSource').value;$('movieCats').innerHTML=MOVIE_CATS[src].map(([n,u])=>`<button class="${u===movieCatUrl?'primary':'secondary'} movie-cat" data-url="${esc(u)}">${esc(n)}</button>`).join('');$('movieCats').querySelectorAll('.movie-cat').forEach(b=>b.onclick=()=>loadMovieList(b.dataset.url));}
function hideServers(){$('movieServers').style.display='none';$('movieServers').innerHTML='';}
async function watchMovie(source,url,title){hideServers();toast('جارٍ جلب سيرفرات المشاهدة…');try{const d=await api(`${routes[source]}/api/watch?url=${encodeURIComponent(url)}`);let list=asArray(d).map(x=>typeof x==='string'?x:(x&&x.url)).filter(u=>/^https?:\/\//.test(u||''));
 if(source==='floratv'&&list.length>1)list=list.filter(u=>!/play\.php\?vid=/.test(u));
 if(!list.length){toast('ما لقينا سيرفر مشاهدة لهذا العنصر، جرّب عنصر ثاني.');return;}
 const box=$('movieServers');box.innerHTML='<span class="hint" style="width:100%">إذا ما اشتغل السيرفر جرّب غيره:</span>'+list.map((u,i)=>`<button class="${i?'secondary':'primary'} srv-btn" data-i="${i}">سيرفر ${i+1}</button>`).join('');box.style.display='flex';
 box.querySelectorAll('.srv-btn').forEach(b=>b.onclick=()=>{box.querySelectorAll('.srv-btn').forEach(x=>x.className='secondary srv-btn');b.className='primary srv-btn';play(list[+b.dataset.i],title);});
 play(list[0],title);}catch(e){toast(e.message);}}
function showEpisodes(source,eps){renderItems('movieResults',eps,ep=>{const u=ep.url||ep.raw?.url;if(u)watchMovie(source,u,ep.title||'الحلقة');});}
async function openMovieItem(source,item){const u=item.url||item.raw?.url;if(!u){toast('رابط العنصر غير موجود.');return;}
 if(source==='floratv'||/\/(film|movie)|فيلم|%d9%81%d9%8a%d9%84%d9%85/i.test(u)&&!/series/i.test(u)){return watchMovie(source,u,item.title||item.name);}
 try{setResults('movieResults','<div class="empty">جارٍ التحميل…</div>');const seasons=asArray(await api(`${routes[source]}/api/seasons?url=${encodeURIComponent(u)}`)).filter(x=>x.title||x.url);
 if(seasons.length){renderItems('movieResults',seasons,async s=>{setResults('movieResults','<div class="empty">جارٍ جلب الحلقات…</div>');const eps=asArray(await api(`${routes[source]}/api/episodes?url=${encodeURIComponent(s.url||s.raw?.url)}`)).filter(x=>x.title||x.url);if(eps.length)showEpisodes(source,eps);else setResults('movieResults','<div class="empty">ما فيه حلقات في هذا الموسم.</div>');});return;}
 const eps=asArray(await api(`${routes[source]}/api/episodes?url=${encodeURIComponent(u)}`)).filter(x=>x.title||x.url);
 if(eps.length){showEpisodes(source,eps);return;}
 watchMovie(source,u,item.title||item.name);}catch(e){showError('movieResults',e);}}
async function loadMovieList(url){const source=$('movieSource').value;movieCatUrl=url;renderMovieCats();hideServers();
 try{setResults('movieResults','<div class="empty">جارٍ جلب القائمة… (أول مرة قد تاخذ دقيقة إذا كان الخادم نايم)</div>');const d=asArray(await api(`${routes[source]}/api/page?url=${encodeURIComponent(url)}`)).filter(x=>x.title||x.url);
 if(!d.length){setResults('movieResults','<div class="empty">ما رجع المصدر نتائج لهذا القسم، جرّب قسم ثاني.</div>');return;}
 renderItems('movieResults',d,item=>openMovieItem(source,item));}catch(e){showError('movieResults',e);}}
$('movieSource').onchange=()=>{movieCatUrl=MOVIE_CATS[$('movieSource').value][0][1];loadMovieList(movieCatUrl);};
$('loadMoviePage').onclick=()=>loadMovieList(movieCatUrl||MOVIE_CATS[$('movieSource').value][0][1]);
$('loadMovieUrl').onclick=()=>{const u=$('moviePageUrl').value.trim();try{new URL(u);loadMovieList(u);}catch{toast('الرابط غير صحيح.');}};
let moviesLoaded=false;function ensureMovies(){if(!moviesLoaded){moviesLoaded=true;movieCatUrl=MOVIE_CATS.topcinma[0][1];loadMovieList(movieCatUrl);}}
document.querySelectorAll('[data-view="movies"],[data-jump="movies"]').forEach(b=>b.addEventListener('click',ensureMovies));
renderMovieCats();
// YouTube
$('youtubeSearch').onclick=async()=>{const q=$('youtubeQuery').value.trim();if(!q)return;try{setResults('youtubeResults','<div class="empty">جارٍ البحث…</div>');const d=await api('/youtube/api/search?q='+encodeURIComponent(q));renderItems('youtubeResults',d,item=>{const u=item.video_url||item.url;if(u){$('youtubeUrl').value=u;play(u,item.title||'YouTube');}else toast('رابط الفيديو غير متوفر.');});}catch(e){showError('youtubeResults',e);}};
$('youtubeExtract').onclick=async()=>{const u=$('youtubeUrl').value.trim();if(!u)return;try{const d=await api('/youtube/api/extract?url='+encodeURIComponent(u));const info=asArray(d)[0]||d||{};const stream=info.quality_720P||info.quality_360P||info.quality_1080P||info.quality_144P||'';if(stream){$('playerDock').classList.add('open');$('playerTitle').textContent=info.title||'YouTube';const v=$('video'),f=$('playerFrame');if(hls){hls.destroy();hls=null;}f.hidden=true;f.src='';v.hidden=false;v.src=stream;v.play().catch(()=>{});$('playerMessage').textContent='';}else if(youtubeEmbed(u)){play(u,info.title||'YouTube');}else toast('لم يرجع المصدر رابط تشغيل لهذا الفيديو.');}catch(e){showError('youtubeResults',e);}};
setApiBase(API_BASE);health();
})();
