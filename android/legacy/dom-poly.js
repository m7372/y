/* إضافات DOM ناقصة في متصفحات الرسيفرات القديمة */
(function(){
var EP=Element.prototype,NP=Node.prototype;
if(!EP.matches)EP.matches=EP.webkitMatchesSelector||EP.msMatchesSelector;
if(!EP.closest)EP.closest=function(s){var e=this;while(e&&e.nodeType===1){if(e.matches(s))return e;e=e.parentElement||e.parentNode;}return null;};
function conv(nodes){var f=document.createDocumentFragment();for(var i=0;i<nodes.length;i++){var n=nodes[i];f.appendChild(n instanceof Node?n:document.createTextNode(String(n)));}return f;}
[EP,window.DocumentFragment&&DocumentFragment.prototype,window.Document&&Document.prototype].forEach(function(p){if(!p)return;
 if(!p.append)p.append=function(){this.appendChild(conv(arguments));};
 if(!p.prepend)p.prepend=function(){this.insertBefore(conv(arguments),this.firstChild);};
 if(!p.replaceChildren)p.replaceChildren=function(){while(this.firstChild)this.removeChild(this.firstChild);this.appendChild(conv(arguments));};
});
[EP,window.CharacterData&&CharacterData.prototype,window.DocumentType&&DocumentType.prototype].forEach(function(p){if(!p)return;
 if(!p.remove)p.remove=function(){if(this.parentNode)this.parentNode.removeChild(this);};
 if(!p.before)p.before=function(){if(this.parentNode)this.parentNode.insertBefore(conv(arguments),this);};
 if(!p.after)p.after=function(){if(this.parentNode)this.parentNode.insertBefore(conv(arguments),this.nextSibling);};
 if(!p.replaceWith)p.replaceWith=function(){if(this.parentNode)this.parentNode.replaceChild(conv(arguments),this);};
});
if(!EP.toggleAttribute)EP.toggleAttribute=function(n,f){if(f===undefined)f=!this.hasAttribute(n);if(f)this.setAttribute(n,'');else this.removeAttribute(n);return f;};
if(window.NodeList&&!NodeList.prototype.forEach)NodeList.prototype.forEach=Array.prototype.forEach;
if(window.HTMLCollection&&!HTMLCollection.prototype.forEach)HTMLCollection.prototype.forEach=Array.prototype.forEach;
if(!('isConnected' in NP)){try{Object.defineProperty(NP,'isConnected',{get:function(){return document.documentElement.contains(this);}});}catch(e){}}
if(!window.CSS)window.CSS={};
if(!CSS.escape)CSS.escape=function(s){return String(s).replace(/[^a-zA-Z0-9_\u00A0-\uFFFF-]/g,'\\$&');};
if(!CSS.supports)CSS.supports=function(){return false;};
if(!window.requestIdleCallback)window.requestIdleCallback=function(f){return setTimeout(function(){f({timeRemaining:function(){return 10;},didTimeout:false});},1);};
if(!window.cancelIdleCallback)window.cancelIdleCallback=clearTimeout;
if(!window.queueMicrotask)window.queueMicrotask=function(f){Promise.resolve().then(f);};
if(!window.structuredClone)window.structuredClone=function(v){return JSON.parse(JSON.stringify(v));};
if(!window.globalThis)window.globalThis=window;
if(!window.ResizeObserver)window.ResizeObserver=function(cb){this.observe=function(el){var self=this;setTimeout(function(){cb([{target:el,contentRect:el.getBoundingClientRect()}],self);},0);};this.unobserve=function(){};this.disconnect=function(){};};
try{new Event('x');}catch(e){window.Event=function(t,o){o=o||{};var ev=document.createEvent('Event');ev.initEvent(t,!!o.bubbles,!!o.cancelable);return ev;};}
try{new CustomEvent('x');}catch(e){window.CustomEvent=function(t,o){o=o||{};var ev=document.createEvent('CustomEvent');ev.initCustomEvent(t,!!o.bubbles,!!o.cancelable,o.detail);return ev;};}
var ws=window.scrollTo;window.scrollTo=function(a,b){if(a&&typeof a==='object')return ws.call(window,a.left!=null?a.left:window.pageXOffset,a.top!=null?a.top:window.pageYOffset);return ws.apply(window,arguments);};
var wb=window.scrollBy;window.scrollBy=function(a,b){if(a&&typeof a==='object')return wb.call(window,a.left||0,a.top||0);return wb.apply(window,arguments);};
})();
