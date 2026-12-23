/* Doplnky pre staršie Android WebView (Chrome 69+) – stránka aj worker. */
(function(){
var G=typeof globalThis!=='undefined'?globalThis:typeof self!=='undefined'?self:this;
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
d(TA,'toSorted',function(c){return this.slice().sort(c)});d(TA,'toReversed',function(){return this.slice().reverse()});
d(Array.prototype,'flat',function(n){n=n===undefined?1:n;var r=[];(function f(a,k){for(var i=0;i<a.length;i++){if(Array.isArray(a[i])&&k>0)f(a[i],k-1);else r.push(a[i])}})(this,n);return r});
d(Array.prototype,'flatMap',function(f,t){return this.map(f,t).flat()});
d(Object,'hasOwn',function(o,k){return Object.prototype.hasOwnProperty.call(o,k)});
d(Object,'fromEntries',function(it){var o={};for(var p of it)o[p[0]]=p[1];return o});
d(String.prototype,'replaceAll',function(s,r){if(s instanceof RegExp)return this.replace(s,r);return this.split(s).join(typeof r==='function'?r(s):r)});
d(String.prototype,'trimStart',String.prototype.trimLeft);d(String.prototype,'trimEnd',String.prototype.trimRight);
d(Promise,'withResolvers',function(){var a,b,p=new this(function(x,y){a=x;b=y});return{promise:p,resolve:a,reject:b}});
d(Promise,'allSettled',function(ps){return Promise.all(Array.from(ps,function(p){return Promise.resolve(p).then(function(v){return{status:'fulfilled',value:v}},function(e){return{status:'rejected',reason:e}})}))});
d(Object,'groupBy',function(it,f){var o=Object.create(null),i=0;for(var x of it){var k=f(x,i++);(o[k]=o[k]||[]).push(x)}return o});
d(G,'structuredClone',function(v){if(v===undefined||v===null||typeof v!=='object')return v;if(ArrayBuffer.isView(v))return v.slice();if(v instanceof ArrayBuffer)return v.slice(0);if(v instanceof Map)return new Map(Array.from(v,function(e){return[G.structuredClone(e[0]),G.structuredClone(e[1])]}));if(v instanceof Set)return new Set(Array.from(v,G.structuredClone));if(Array.isArray(v))return v.map(G.structuredClone);var o={};for(var k in v)if(Object.prototype.hasOwnProperty.call(v,k))o[k]=G.structuredClone(v[k]);return o});
d(G,'globalThis',G);
})();
