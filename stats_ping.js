// Anonymous cross-platform player counter (no personal data).
// Once a day per device: POST {pid,platform,v} to <api>/stats/ping.
// pid = first 16 hex of sha256('dacha-vasya:'+platform+':'+userId).
// Content-Type text/plain (no CORS preflight), keepalive; on failure retries the next host (DVApi: FirstVDS → Timeweb → relay, 3 s timeout).
// Off on localhost / 127.0.0.1 unless window.STATS_CONFIG.enabled === true.
// Errors are ignored silently; the game is never blocked.
(function(root){
'use strict';
var DEFAULT_API='https://79-174-12-35.sslip.io/api';
var DEFAULT_ALT='https://tg-relay.lipetz4.workers.dev/api';
var DAY_KEY='dv_stats_day', UID_KEY='dv_stats_uid';
var PLAT={vk:1,tg:1,rustore:1,max:1,yandex:1};

function cfg(){return root.STATS_CONFIG||{}}
function platObj(){try{if(typeof Platform!=='undefined')return Platform}catch(e){}return root.Platform}
function dayKey(t){t=t==null?Date.now():t;return new Date(t+3*36e5).toISOString().slice(0,10)}
function lsGet(k){try{return localStorage.getItem(k)}catch(e){return null}}
function lsSet(k,v){try{localStorage.setItem(k,v)}catch(e){}}
function isDev(){
  var c=cfg();
  if(c.enabled===true)return false;
  if(c.enabled===false)return true;
  var h=(root.location&&location.hostname)||'';
  return !h||h==='localhost'||h==='127.0.0.1'||h==='[::1]'||/\.local$/.test(h);
}
function bases(){
  if(root.DVApi&&DVApi.bases)return DVApi.bases();
  var c=cfg(),R=root.RS_CONFIG||{},M=root.MAX_CONFIG||{},T=root.TG_CONFIG||{},Y=root.YA_CONFIG||{};
  var api=c.api||R.leaderboardApi||M.api||Y.api||T.api||DEFAULT_API;
  var alt=c.apiAlt||R.leaderboardApiAlt||M.apiAlt||Y.apiAlt||T.apiAlt||DEFAULT_ALT;
  var tw=c.apiTimeweb||R.leaderboardApiTimeweb||M.apiTimeweb||'';
  if(!tw&&[api,alt].some(function(u){return /sslip\.io|lipetz4\.workers/.test(String(u||''))}))tw='https://vasya.147-45-185-186.sslip.io/api';
  var a=[],seen={};
  [api,tw,alt].forEach(function(u){if(!u)return;u=String(u).replace(/\/$/,'');if(!seen[u]){seen[u]=1;a.push(u)}});
  return a;
}
function hex(buf){return Array.prototype.map.call(new Uint8Array(buf),function(b){return('0'+b.toString(16)).slice(-2)}).join('')}
function pid(platform,userId){
  var s='dacha-vasya:'+platform+':'+userId;
  var subtle=root.crypto&&crypto.subtle;
  if(!subtle||!root.TextEncoder)return Promise.reject(new Error('no sha'));
  return subtle.digest('SHA-256',new TextEncoder().encode(s)).then(function(h){return hex(h).slice(0,16)});
}
function isReal(id){
  id=String(id||'');
  if(!id)return false;
  if(/^(anon|local|vk_stub|ya_stub|ya_anon|tg_stub|vkid_stub)$/.test(id))return false;
  return true;
}
function uuid(){
  if(root.crypto&&crypto.randomUUID)return crypto.randomUUID();
  var a=new Uint8Array(16),i;
  if(root.crypto&&crypto.getRandomValues)crypto.getRandomValues(a);else for(i=0;i<16;i++)a[i]=Math.random()*256|0;
  a[6]=a[6]&0x0f|0x40;a[8]=a[8]&0x3f|0x80;
  var h=hex(a);
  return h.slice(0,8)+'-'+h.slice(8,12)+'-'+h.slice(12,16)+'-'+h.slice(16,20)+'-'+h.slice(20);
}
function anonId(){
  var id=lsGet(UID_KEY);
  if(id&&id.length>=8)return id;
  try{if(root.S&&S.statsUid){id=String(S.statsUid);if(id.length>=8){lsSet(UID_KEY,id);return id}}}catch(e){}
  id=uuid();lsSet(UID_KEY,id);
  try{if(root.S)S.statsUid=id}catch(e){}
  return id;
}
function plat(){
  var P=platObj(),id=(P&&P.id)||'';
  if(id==='web')return 'vk';
  return PLAT[id]?id:null;
}
function userId(p){
  if(p==='rustore')return anonId();
  var u=platObj()&&platObj().user,id=u&&u.userId;
  if(isReal(id))return String(id);
  if(p==='vk'){try{var m=/[?&]vk_user_id=(\d+)/.exec((root.location&&location.search)||'');if(m)return m[1]}catch(e){}}
  if(p==='max'){try{var wa=root.WebApp||(root.MAX&&MAX.wa);var mu=wa&&wa.initDataUnsafe&&wa.initDataUnsafe.user;if(mu&&mu.id)return 'max'+mu.id}catch(e){}}
  return anonId();
}
function ver(){
  var c=cfg(),v=c.v||root.BUILD_VERSION||root.APP_VERSION||'1.0.4';
  v=String(v);if(v.length>20)v=v.slice(0,20);return v;
}
function already(day){return lsGet(DAY_KEY)===(day||dayKey())}
function mark(day){lsSet(DAY_KEY,day||dayKey())}
function post(base,body){
  var ctrl=new AbortController(),t=setTimeout(function(){try{ctrl.abort()}catch(e){}},(root.DVApi&&DVApi.TIMEOUT)||3000);
  return fetch(base+'/stats/ping',{method:'POST',headers:{'Content-Type':'text/plain'},body:body,keepalive:true,signal:ctrl.signal}).then(function(r){clearTimeout(t);if(!r.ok)throw 0;if(root.DVApi)DVApi.remember(base);return r},function(e){clearTimeout(t);throw e});
}
function send(payload){
  var list=bases(),body=JSON.stringify(payload);
  if(!list.length)return Promise.reject(new Error('no api'));
  var i=0;
  var run=function(){return post(list[i],body).catch(function(){if(root.DVApi)DVApi.forget(list[i]);i++;if(i<list.length)return run();throw 0})};
  return run();
}
function ping(opts){
  opts=opts||{};
  if(!opts.force&&isDev())return Promise.resolve({ok:false,skipped:'dev'});
  var p=opts.platform||plat();if(!p)return Promise.resolve({ok:false,skipped:'platform'});
  var day=dayKey(opts.now);
  if(!opts.force&&already(day))return Promise.resolve({ok:false,skipped:'today'});
  var uid=opts.userId||userId(p);
  return pid(p,uid).then(function(h){
    var body={pid:h,platform:p,v:opts.v!=null?String(opts.v).slice(0,20):ver()};
    return send(body).then(function(){mark(day);return{ok:true,pid:h,platform:p,v:body.v,day:day,userId:uid}}).catch(function(){return{ok:false,skipped:'net',pid:h,platform:p}});
  }).catch(function(){return{ok:false,skipped:'hash'}});
}
var started=false,timer=null;
function start(){
  if(started)return;started=true;
  if(isDev())return;
  var delay=cfg().delayMs;if(delay==null)delay=4000;
  var t0=Date.now();
  var tryGo=function(){
    var ready=platObj()&&platObj().user;
    if(!ready&&Date.now()-t0<15000){timer=setTimeout(tryGo,400);return}
    timer=setTimeout(function(){ping({})},Math.max(0,+delay||0));
  };
  tryGo();
}
var api={pid:pid,dayKey:dayKey,isDev:isDev,bases:bases,plat:plat,userId:userId,anonId:anonId,ver:ver,already:already,mark:mark,ping:ping,start:start,isReal:isReal};
if(typeof module==='object'&&module.exports)module.exports=api;
root.DVStats=api;
if(typeof document!=='undefined'&&!root.DV_STATS_NOAUTO){
  if(document.readyState==='complete'||document.readyState==='interactive')setTimeout(start,0);
  else document.addEventListener('DOMContentLoaded',start);
}
})(typeof window!=='undefined'?window:globalThis);
