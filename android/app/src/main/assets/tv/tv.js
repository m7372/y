/* Alameeere TV — أدوات التلفزيون: تنقل بالريموت، مشغل خفيف، مؤشر، رجوع. مكتوب ES5 ليعمل على متصفحات الرسيفرات القديمة. */
(function(){
'use strict';
if(window.TVJ)return;
var CFG=window.__TVCFG||{};var B=window.TV||null;
var CLICK_EV={click:1,mousedown:1,mouseup:1,pointerdown:1,pointerup:1,touchstart:1,touchend:1};

/* 1) تعليم العناصر القابلة للنقر (الصفحة تربط النقر بالجافاسكربت على عناصر div) */
function mark(el){try{if(el&&el.nodeType===1&&el!==document.body&&el!==document.documentElement&&!el.hasAttribute('data-tvc'))el.setAttribute('data-tvc','');}catch(e){}}
[window.EventTarget&&EventTarget.prototype,window.Node&&Node.prototype,window.Element&&Element.prototype].forEach(function(p){
  if(!p||!Object.prototype.hasOwnProperty.call(p,'addEventListener'))return;
  var orig=p.addEventListener;
  p.addEventListener=function(t,f,o){if(CLICK_EV[t])mark(this);return orig.call(this,t,f,o);};
});
try{var od=Object.getOwnPropertyDescriptor(HTMLElement.prototype,'onclick');
  if(od&&od.set)Object.defineProperty(HTMLElement.prototype,'onclick',{configurable:true,enumerable:true,get:od.get,set:function(v){if(v)mark(this);od.set.call(this,v);}});}catch(e){}

/* 2) المشغل الخفيف: نلتقط روابط البث ونشغلها بمشغل الجهاز (فك ترميز بالعتاد) */
var last=null,bypass={},lastText='',lastAt=0;
function isStream(u){return typeof u==='string'&&!/^(blob:|data:)/.test(u)&&/\.m3u8|\.mp4|\.mkv|\.ts(\?|$)|\/live\/|\/movie\/|\/series\/|\/hls\//i.test(u);}
function abs(u){try{return new URL(u,location.href).href;}catch(e){return u;}}
function guessTitle(){var t=(lastText||'').replace(/\s+/g,' ').trim();if(t.length>70)t=t.slice(0,70)+'…';return t||document.title||'';}
function nativePlay(url,ctx){
  if(!B||!B.play||CFG['native']===false)return false;
  url=abs(url);if(bypass[url])return false;
  var now=Date.now();if(last&&last.url===url&&now-lastAt<1500)return true;
  var vod=/\/(movie|series)\//i.test(url)||/\.(mp4|mkv|avi)(\?|$)/i.test(url);
  // نشغّل الرابط الأصلي مباشرة (أخف وأسرع)، والبروكسي احتياط إذا فشل
  var direct=url,m=url.match(/^https?:\/\/[^\/]+\/(?:relay\/)?\?url=(.+)$/);
  if(m){try{direct=decodeURIComponent(m[1]);}catch(e){}}
  var ok=false;try{ok=B.play(JSON.stringify({url:direct,alt:direct===url?'':url,referer:location.protocol+'//'+location.host+'/',title:guessTitle(),server:'',live:!vod,fallback:true,ua:navigator.userAgent}));}catch(e){}
  if(ok){last={url:url,ctx:ctx};lastAt=now;}
  return ok;
}
function wrapHls(H){
  if(!H||H.__tv||!H.prototype||!H.prototype.loadSource)return H;
  var ls=H.prototype.loadSource;H.__tvls=ls;
  H.prototype.loadSource=function(u){if(nativePlay(u,{hls:this,ls:ls}))return;return ls.call(this,u);};
  H.__tv=1;return H;
}
try{var _H=window.Hls;Object.defineProperty(window,'Hls',{configurable:true,enumerable:true,get:function(){return _H;},set:function(v){_H=wrapHls(v);}});if(_H)_H=wrapHls(_H);}catch(e){}
try{var mp=HTMLMediaElement.prototype,sd=Object.getOwnPropertyDescriptor(mp,'src');
  if(sd&&sd.set)Object.defineProperty(mp,'src',{configurable:true,enumerable:true,get:sd.get,set:function(v){if(isStream(v)&&nativePlay(v,{el:this,set:sd.set}))return;sd.set.call(this,v);}});
  var sa=Element.prototype.setAttribute;
  Element.prototype.setAttribute=function(n,v){if(n==='src'&&(this.tagName==='VIDEO'||this.tagName==='AUDIO')&&isStream(v)&&nativePlay(v,{el:this,set:sd&&sd.set}))return;return sa.call(this,n,v);};
}catch(e){}

/* 3) تنسيق: إطار تركيز واضح، وإلغاء المؤثرات الثقيلة على الأجهزة الضعيفة */
var css='.tv-f{outline:3px solid #facc15!important;outline-offset:2px!important;box-shadow:0 0 0 6px rgba(250,204,21,.35)!important}'+
 'html.tv-mouse .tv-f,html.tv-cur .tv-f{outline:none!important;box-shadow:none!important}'+
 '*{-webkit-backdrop-filter:none!important;backdrop-filter:none!important;scroll-behavior:auto!important}'+
 '::-webkit-scrollbar{width:6px;height:6px}::-webkit-scrollbar-thumb{background:rgba(255,255,255,.25);border-radius:3px}'+
 '.tv-kbtn{cursor:pointer}';
function addCss(){var s=document.createElement('style');s.textContent=css;(document.head||document.documentElement).appendChild(s);}
addCss();

/* 4) التنقل بالأسهم */
var SEL='a[href],button,input:not([type=hidden]),select,textarea,iframe,[tabindex]:not([tabindex="-1"]),[onclick],[role=button],[role=tab],[role=link],[role=option],[role=menuitem],[data-tvc],summary,label[for]';
var cur=null;
function vw(){return window.innerWidth||document.documentElement.clientWidth;}
function vh(){return window.innerHeight||document.documentElement.clientHeight;}
function rect(el){var r=el.getBoundingClientRect();return {l:r.left,t:r.top,r:r.right,b:r.bottom,w:r.width,h:r.height,x:r.left+r.width/2,y:r.top+r.height/2};}
function okEl(el,r){
  if(r.w<3||r.h<3)return false;
  if(el.disabled)return false;
  if(r.w*r.h>vw()*vh()*0.55&&!/^(INPUT|TEXTAREA|SELECT|IFRAME|VIDEO)$/.test(el.tagName))return false;
  var cs=window.getComputedStyle(el);if(cs.visibility==='hidden'||cs.pointerEvents==='none'||+cs.opacity===0)return false;
  return true;
}
function layer(){
  var x=vw()/2,y=vh()/2,el=document.elementFromPoint(x,y),best=null;
  while(el&&el!==document.body&&el!==document.documentElement){
    var cs=window.getComputedStyle(el);
    if(cs.position==='fixed'){var r=el.getBoundingClientRect();if(r.width*r.height>=vw()*vh()*0.35)best=el;}
    el=el.parentElement;
  }
  return best;
}
function gather(){
  var L=layer(),scope=L||document,list=scope.querySelectorAll(SEL),out=[];
  for(var i=0;i<list.length;i++){var el=list[i],r=rect(el);if(r.b<-3000||r.t>vh()+3000)continue;if(okEl(el,r))out.push({el:el,r:r});}
  return {L:L,items:out};
}
function setFocus(el,noScroll){
  if(cur&&cur!==el)cur.classList.remove('tv-f');
  cur=el;if(!el)return;el.classList.add('tv-f');
  if(!noScroll)scrollToEl(el);
}
function scrollToEl(el){
  var r=el.getBoundingClientRect(),m=40;
  if(r.top>=m&&r.bottom<=vh()-m&&r.left>=0&&r.right<=vw())return;
  if(el.scrollIntoViewIfNeeded)el.scrollIntoViewIfNeeded(true);else el.scrollIntoView(r.top<0);
}
function valid(el,L){if(!el||!document.documentElement.contains(el))return false;if(L&&!L.contains(el))return false;var r=rect(el);return okEl(el,r);}
function first(g){
  var best=null,bs=1e18;
  for(var i=0;i<g.items.length;i++){var r=g.items[i].r;if(r.b<0||r.t>vh())continue;var s=Math.max(0,r.t)*3+Math.max(0,vw()-r.r)*1+(document.dir==='ltr'?r.l:0);if(s<bs){bs=s;best=g.items[i].el;}}
  if(!best&&g.items.length)best=g.items[0].el;
  return best;
}
function score(dir,c,r){
  var main,cross,ovl;
  if(dir==='r'){if(r.l<c.r-6&&r.x<=c.x+2)return -1;main=Math.max(0,r.l-c.r);ovl=Math.min(c.b,r.b)-Math.max(c.t,r.t);cross=ovl>0?0:Math.abs(r.y-c.y);}
  else if(dir==='l'){if(r.r>c.l+6&&r.x>=c.x-2)return -1;main=Math.max(0,c.l-r.r);ovl=Math.min(c.b,r.b)-Math.max(c.t,r.t);cross=ovl>0?0:Math.abs(r.y-c.y);}
  else if(dir==='d'){if(r.t<c.b-6&&r.y<=c.y+2)return -1;main=Math.max(0,r.t-c.b);ovl=Math.min(c.r,r.r)-Math.max(c.l,r.l);cross=ovl>0?0:Math.abs(r.x-c.x);}
  else {if(r.b>c.t+6&&r.y>=c.y-2)return -1;main=Math.max(0,c.t-r.b);ovl=Math.min(c.r,r.r)-Math.max(c.l,r.l);cross=ovl>0?0:Math.abs(r.x-c.x);}
  return main+cross*2.5+(Math.abs(r.x-c.x)+Math.abs(r.y-c.y))*0.02;
}
function move(dir,retry){
  var g=gather();
  if(!valid(cur,g.L)){var f=first(g);if(f)setFocus(f);return;}
  var c=rect(cur),best=null,bs=1e18;
  for(var i=0;i<g.items.length;i++){var it=g.items[i];if(it.el===cur||cur.contains(it.el)&&it.r.w*it.r.h>c.w*c.h*0.8)continue;var s=score(dir,c,it.r);if(s>=0&&s<bs){bs=s;best=it.el;}}
  if(best){setFocus(best);return;}
  if(retry)return;
  // لا يوجد عنصر في هذا الاتجاه: نمرر الصفحة لتحميل المزيد
  var dy=dir==='d'?1:dir==='u'?-1:0,dx=dir==='r'?1:dir==='l'?-1:0;
  scrollNear(cur,dx,dy);setTimeout(function(){move(dir,true);},160);
}
function scrollable(el,v){
  while(el&&el!==document.body&&el!==document.documentElement){
    var cs=window.getComputedStyle(el);
    if(v&&el.scrollHeight>el.clientHeight+4&&/(auto|scroll)/.test(cs.overflowY))return el;
    if(!v&&el.scrollWidth>el.clientWidth+4&&/(auto|scroll)/.test(cs.overflowX))return el;
    el=el.parentElement;
  }
  return null;
}
function scrollNear(el,dx,dy){
  var s=el?scrollable(el,!!dy):null,amt=dy?vh()*0.6:vw()*0.5;
  if(s){if(dy)s.scrollTop+=dy*amt;else s.scrollLeft+=dx*amt;}else window.scrollBy(dx*amt,dy*amt);
}
function isText(el){return el&&(el.tagName==='TEXTAREA'||el.tagName==='SELECT'||el.tagName==='INPUT'&&!/^(button|submit|checkbox|radio|range|color|file|image|reset)$/i.test(el.type||''));}
function fire(el,type){var e=document.createEvent('Event');e.initEvent(type,true,true);e.key='Enter';e.code='Enter';e.keyCode=13;e.which=13;el.dispatchEvent(e);}

window.addEventListener('keydown',function(e){
  var k=e.keyCode,dir=k===37?'l':k===38?'u':k===39?'r':k===40?'d':null;
  if(!dir)return;
  document.documentElement.classList.remove('tv-mouse');
  var a=document.activeElement;
  if(isText(a)&&a.tagName!=='SELECT'&&(dir==='l'||dir==='r'))return; // تحريك المؤشر داخل خانة الكتابة
  if(a&&a!==document.body&&(dir==='u'||dir==='d')&&isText(a))a.blur();
  e.preventDefault();e.stopPropagation();
  move(dir);
},true);
document.addEventListener('mousemove',function(){document.documentElement.classList.add('tv-mouse');},true);
document.addEventListener('click',function(e){var t=e.target;if(t&&t.closest){var c=t.closest(SEL);if(c){lastText=(c.getAttribute('title')||c.innerText||c.textContent||'');if(e.isTrusted!==false&&c!==cur&&document.documentElement.classList.contains('tv-mouse'))setFocus(c,true);}}},true);

function nearest(g,pt){
  var best=null,bs=1e18;
  for(var i=0;i<g.items.length;i++){var r=g.items[i].r;if(r.b<0||r.t>vh())continue;var d=Math.abs(r.x-pt.x)+Math.abs(r.y-pt.y)*1.2;if(d<bs){bs=d;best=g.items[i].el;}}
  return best||first(g);
}
function refocusSoon(prev,pt){
  var tries=0;
  (function chk(){setTimeout(function(){var g=gather();
    if(!valid(cur,g.L)||(g.L&&!g.L.contains(cur))||(!g.L&&prev&&prev!==g.L)){
      var f=g.L?first(g):nearest(g,pt||{x:vw()/2,y:vh()/3});if(f)setFocus(f);
    }else if(++tries<3)chk();
  },tries?600:400);})();
}

/* 5) إضافة زر قرمزي داخل الموقع */
function addKrmzi(){
  if(!B||!B.krmzi||document.querySelector('[data-tvk]')||/__tv\/krmzi/.test(location.pathname))return;
  var tabs=document.getElementById('tabs'),btn;
  if(tabs){btn=document.createElement('button');btn.className='nav tv-kbtn';btn.innerHTML='<span class="ico">📺</span>قرمزي';}
  else{var ref=document.querySelector('[onclick^="switchMainTab"]');if(!ref)return;tabs=ref.parentNode;btn=ref.cloneNode(false);btn.removeAttribute('onclick');btn.className=ref.className.replace(/\bactive\b/g,'')+' tv-kbtn';btn.textContent='📺 قرمزي';}
  btn.setAttribute('data-tvk','');btn.setAttribute('type','button');
  btn.addEventListener('click',function(ev){ev.preventDefault();ev.stopPropagation();B.krmzi();});
  tabs.appendChild(btn);
}

function ready(){
  addKrmzi();
  setTimeout(function(){if(!valid(cur,null)){var f=first(gather());if(f)setFocus(f,true);}},700);
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',ready);else ready();

/* 6) واجهة يستدعيها التطبيق */
window.TVJ={
  ok:function(){
    var g=gather();
    if(!valid(cur,g.L)){var f=first(g);if(f)setFocus(f);return;}
    var el=cur,prevL=g.L,pt=rect(cur);lastText=(el.getAttribute('title')||el.innerText||el.textContent||'');
    if(isText(el)){
      if(document.activeElement!==el){el.focus();if(B)B.keyboard();}
      else{fire(el,'keydown');fire(el,'keypress');fire(el,'keyup');fire(el,'change');
        var fm=el.form;if(fm){var sb=fm.querySelector('[type=submit],button:not([type=button])');if(sb)sb.click();else fire(fm,'submit');}}
      return;
    }
    if(el.tagName==='IFRAME'||el.tagName==='VIDEO'){if(B)B.cursor(true);return;}
    if(el.tagName==='INPUT'||el.tagName==='LABEL')el.focus();
    el.click();
    refocusSoon(prevL,{x:pt.x,y:pt.y});
  },
  back:function(){
    try{if(window.kBack&&window.kBack())return true;}catch(e){}
    var g=gather(),L=g.L;
    if(L){
      var cands=L.querySelectorAll('button,[onclick],[data-tvc],a,[role=button]');
      for(var i=0;i<cands.length;i++){var c=cands[i],t=((c.getAttribute('aria-label')||'')+' '+(c.getAttribute('title')||'')+' '+(c.className||'')+' '+(c.textContent||'')).toLowerCase();
        if(/✕|×|✖|إغلاق|اغلاق|close|رجوع|back/.test(t)&&(c.textContent||'').length<25&&okEl(c,rect(c))){c.click();refocusSoon(L);return true;}}
      var ev=document.createEvent('Event');ev.initEvent('keydown',true,true);ev.key='Escape';ev.keyCode=27;ev.which=27;document.dispatchEvent(ev);
      setTimeout(function(){if(layer()===L){try{L.click();}catch(e){}}refocusSoon(L);},80);
      return true;
    }
    var vs=document.querySelector('.view.active');
    if(vs&&vs.id!=='view-home'&&typeof window.navigate==='function'){try{window.navigate('home');setTimeout(function(){var f=first(gather());if(f)setFocus(f);},300);return true;}catch(e){}}
    return false;
  },
  zap:function(d,fromKey){
    if(typeof window.zap==='function'){try{window.zap(d);return;}catch(e){}}
    if(fromKey)window.scrollBy(0,-d*vh()*0.8);
  },
  fallback:function(){
    if(!last)return;var u=last.url,c=last.ctx;bypass[u]=1;
    try{if(c.hls)c.ls.call(c.hls,u);else if(c.el){if(c.set)c.set.call(c.el,u);else c.el.src=u;var p=c.el.play();if(p&&p['catch'])p['catch'](function(){});}}catch(e){}
    if(B)B.toast('يتم التشغيل بمشغل الصفحة');
  },
  afterNative:function(){
    var v=document.querySelectorAll('video');for(var i=0;i<v.length;i++){try{v[i].pause();}catch(e){}}
    try{var d=document.getElementById('playerDock');if(d&&d.classList.contains('open')&&typeof window.closePlayer==='function')window.closePlayer();}catch(e){}
    refocusSoon(null);
  },
  playPause:function(){
    var v=document.querySelectorAll('video');for(var i=0;i<v.length;i++){var r=v[i].getBoundingClientRect();if(r.width>10){if(v[i].paused){var p=v[i].play();if(p&&p['catch'])p['catch'](function(){});}else v[i].pause();return;}}
  },
  search:function(){
    if(typeof window.navigate==='function'){try{window.navigate('search');}catch(e){}}
    setTimeout(function(){var i=document.querySelector('input[type=search],input[type=text],input:not([type])');if(i){setFocus(i);i.focus();if(B)B.keyboard();}},250);
  },
  scrollAt:function(fx,fy,dx,dy){
    var el=document.elementFromPoint(fx*vw(),fy*vh());var s=scrollable(el,!!dy),a=120;
    if(s){if(dy)s.scrollTop+=dy*a;else s.scrollLeft+=dx*a;}else window.scrollBy(dx*a,dy*a);
  },
  cursorMode:function(on){document.documentElement.classList[on?'add':'remove']('tv-cur');}
};
})();
