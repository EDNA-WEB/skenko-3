import { Asset } from 'expo-asset';
import { Directory, File, Paths } from 'expo-file-system';
import { EDITORS } from './web/editors';

type Kind = keyof typeof EDITORS;
const cache: Partial<Record<Kind, string>> = {};
const files: Partial<Record<Kind, Promise<string>>> = {};

/** Načíta HTML webového editora zo súborov appky (raz, potom z pamäte). Len pre malé editory (skener). */
export async function editorHtml(kind: Kind): Promise<string> {
  if (cache[kind]) return cache[kind]!;
  const a = Asset.fromModule(EDITORS[kind]);
  await a.downloadAsync();
  const html = await new File(a.localUri ?? a.uri).text();
  cache[kind] = html;
  return html;
}

/**
 * Adresa (file://) súboru s editorom. Veľké editory (Sheets, PDF…) majú 1–3 MB – keby sa do WebView
 * posielali ako text, Android ich pri niektorých verziách WebView ticho zahodí (biela obrazovka).
 * Zo súboru sa načítajú vždy a rýchlejšie.
 */
export function editorUri(kind: Kind): Promise<string> {
  if (!files[kind])
    files[kind] = (async () => {
      const a = Asset.fromModule(EDITORS[kind]);
      await a.downloadAsync();
      const dir = new Directory(Paths.cache, 'skenko-editors');
      if (!dir.exists) dir.create({ intermediates: true });
      const dst = new File(dir, `${kind}-${a.hash ?? 'x'}.html`);
      if (!dst.exists || !dst.size) {
        // staré verzie preč
        for (const f of dir.list()) if (f instanceof File && f.name.startsWith(kind + '-')) f.delete();
        new File(a.localUri ?? a.uri).copySync(dst);
      }
      return dst.uri;
    })().catch((e) => {
      delete files[kind];
      throw e;
    });
  return files[kind]!;
}

/** Pripraví editory vopred, aby sa otvárali okamžite. */
export function preloadEditors() {
  (['text', 'sheets', 'slides', 'pdf'] as const).forEach((k) => editorUri(k).catch(() => {}));
  editorHtml('scan').catch(() => {});
}

/**
 * Skript vložený do editora pred načítaním: chyby JavaScriptu pošle appke (namiesto bielej obrazovky)
 * a doplní funkcie, ktoré staršie WebView nepoznajú.
 */
export const EDITOR_GUARD = `(function(){
var post=function(m){try{m.ua=String(navigator.userAgent).replace(/^.*?(Android [^;)]*).*?(Chrome\/[0-9.]+).*$/,'$1 $2');window.ReactNativeWebView.postMessage(JSON.stringify(m))}catch(e){}};
window.addEventListener('error',function(e){post({type:'jsError',msg:String(e.message||e),src:(e.filename||'')+':'+(e.lineno||0),stack:e.error&&e.error.stack?String(e.error.stack).slice(0,1500):''})});
window.addEventListener('unhandledrejection',function(e){var r=e.reason;post({type:'jsError',msg:'Promise: '+String(r&&r.message||r),stack:r&&r.stack?String(r.stack).slice(0,1500):''})});
var d=function(o,k,v){if(o&&!o[k])try{Object.defineProperty(o,k,{value:v,writable:true,configurable:true})}catch(e){}};
var at=function(i){i=Math.trunc(i)||0;if(i<0)i+=this.length;return i<0||i>=this.length?undefined:this[i]};
d(Array.prototype,'at',at);d(String.prototype,'at',at);
var TA=Object.getPrototypeOf(Int8Array.prototype);d(TA,'at',at);
var fl=function(f,t){for(var i=this.length-1;i>=0;i--)if(f.call(t,this[i],i,this))return this[i]};
var fli=function(f,t){for(var i=this.length-1;i>=0;i--)if(f.call(t,this[i],i,this))return i;return -1};
d(Array.prototype,'findLast',fl);d(Array.prototype,'findLastIndex',fli);d(TA,'findLast',fl);d(TA,'findLastIndex',fli);
d(Array.prototype,'toSorted',function(c){return this.slice().sort(c)});
d(Array.prototype,'toReversed',function(){return this.slice().reverse()});
d(Array.prototype,'toSpliced',function(){var a=this.slice();a.splice.apply(a,arguments);return a});
d(Array.prototype,'with',function(i,v){var a=this.slice();if(i<0)i+=a.length;a[i]=v;return a});
d(Object,'hasOwn',function(o,k){return Object.prototype.hasOwnProperty.call(o,k)});
d(String.prototype,'replaceAll',function(s,r){if(s instanceof RegExp)return this.replace(s,r);return this.split(s).join(typeof r==='function'?r(s):r)});
d(Promise,'withResolvers',function(){var a,b,p=new this(function(x,y){a=x;b=y});return{promise:p,resolve:a,reject:b}});
d(Object,'groupBy',function(it,f){var o=Object.create(null),i=0;for(var x of it){var k=f(x,i++);(o[k]=o[k]||[]).push(x)}return o});
d(window,'structuredClone',function(v){return v===undefined?v:JSON.parse(JSON.stringify(v))});
})();true;`;
