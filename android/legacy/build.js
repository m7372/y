// يبني نسخة متوافقة من صفحات docs/ للرسيفرات القديمة (أندرويد 5/6) ويضعها في assets داخل التطبيق.
const fs=require('fs'),path=require('path'),https=require('https');
const babel=require('@babel/core'),acorn=require('acorn');
const DOCS=path.resolve(__dirname,'../../docs');
const OUT=path.resolve(__dirname,'../app/src/main/assets/legacy');
const TV=path.resolve(__dirname,'../app/src/main/assets/tv');
const opts={babelrc:false,configFile:false,sourceType:'script',compact:false,comments:false,
  presets:[[require.resolve('@babel/preset-env'),{targets:{chrome:'37'},modules:false,bugfixes:true}]]};
const isES5=s=>{try{acorn.parse(s,{ecmaVersion:5});return true;}catch(e){return false;}};
const tx=(code,name)=>{if(isES5(code))return code;const r=babel.transformSync(code,{...opts,filename:name}).code;if(!isES5(r))throw new Error('لم يتحول إلى ES5: '+name);return r;};
const get=u=>new Promise((res,rej)=>https.get(u,{headers:{'User-Agent':'Mozilla/5.0'}},r=>{if(r.statusCode>=300&&r.statusCode<400&&r.headers.location)return get(new URL(r.headers.location,u).href).then(res,rej);if(r.statusCode!==200)return rej(new Error(u+' '+r.statusCode));let b=[];r.on('data',d=>b.push(d));r.on('end',()=>res(Buffer.concat(b).toString('utf8')));}).on('error',rej));
// خاصية inset غير مدعومة في المتصفحات القديمة
const fixCss=c=>c.replace(/(^|[;{\s])inset:\s*([^;}!]+)(!important)?/g,(m,p,v,imp)=>{const a=v.trim().split(/\s+/);const [t,r=t,b=t,l=r]=a;const i=imp||'';return `${p}top:${t}${i};right:${r}${i};bottom:${b}${i};left:${l}${i}`;});
(async()=>{
  fs.rmSync(OUT,{recursive:true,force:true});fs.mkdirSync(path.join(OUT,'ext'),{recursive:true});
  let n=0;
  for(const f of fs.readdirSync(DOCS)){
    const src=path.join(DOCS,f);if(fs.statSync(src).isDirectory())continue;
    let s=fs.readFileSync(src,'utf8');
    if(f.endsWith('.js')){fs.writeFileSync(path.join(OUT,f),tx(s,f));n++;}
    else if(f.endsWith('.css')){fs.writeFileSync(path.join(OUT,f),fixCss(s));n++;}
    else if(f.endsWith('.html')){
      const ext=[];s=s.replace(/<script\b([^>]*)\bsrc="(https?:[^"]+)"([^>]*)><\/script>/g,(m,a,u,b)=>{const name=path.basename(new URL(u).pathname).replace(/[^\w.@-]/g,'_')||'lib.js';const file=(name.endsWith('.js')?name:name+'.js');ext.push([u,file]);return `<script${a}src="ext/${file}"${b}></script>`;});
      for(const [u,file] of ext){const code=await get(u);fs.writeFileSync(path.join(OUT,'ext',file),tx(code,file));}
      s=s.replace(/<script\b([^>]*)>([\s\S]*?)<\/script>/g,(m,a,code)=>{if(/\bsrc=|type="(application\/json|module|text\/template)"/.test(a)||!code.trim())return m;return `<script${a}>${tx(code,f).replace(/<\/script/gi,'<\\/script')}</script>`;});
      s=s.replace(/<style\b([^>]*)>([\s\S]*?)<\/style>/g,(m,a,c)=>`<style${a}>${fixCss(c)}</style>`);
      s=s.replace(/style="([^"]*)"/g,(m,c)=>`style="${fixCss(c)}"`);
      fs.writeFileSync(path.join(OUT,f),s);n++;
    }
  }
  const nm=p=>fs.readFileSync(require.resolve(p),'utf8');
  const poly=[nm('core-js-bundle/minified.js'),nm('regenerator-runtime/runtime.js'),nm('whatwg-fetch/dist/fetch.umd.js'),nm('abortcontroller-polyfill/dist/abortcontroller-polyfill-only.js'),nm('url-search-params-polyfill/index.js'),nm('intersection-observer/intersection-observer.js'),fs.readFileSync(path.join(__dirname,'dom-poly.js'),'utf8')].join(';\n');
  fs.writeFileSync(path.join(TV,'poly.js'),tx(poly,'poly.js'));
  console.log('legacy files:',n,'+ poly.js',(fs.statSync(path.join(TV,'poly.js')).size/1024|0)+'KB');
})().catch(e=>{console.error(e);process.exit(1);});
