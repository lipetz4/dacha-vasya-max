// trailer.js — launch trailer (1.0.4): full-screen video assets/trailer/trailer.mp4 (540x960 H.264+AAC, ~85 s, 7.7 MB, captions baked in)
// shown at EVERY launch BEFORE the game starts loading (main.js waits for DVTrailer.gate before new Phaser.Game).
// - tries to start WITH sound; if the browser/WebView blocks autoplay with sound -> muted autoplay + big pulsing
//   «Включить звук» button (top-left); a tap anywhere on the video also turns the sound on.
// - «Пропустить ›» (game-style green button, bottom-right) is there from the very first second.
// - while the video plays (once it is buffered) the main game images are pre-fetched into the HTTP cache
//   (window.DV_PREFETCH() from main.js), so the normal loading screen after the trailer is shorter.
// - end / skip -> 0.35 s fade into the usual loading screen. No playback within 4 s / error / stall > 4 s /
//   page can't play mp4 -> straight to the game. Page hidden or window blurred -> video paused, resumes on return.
// - flags: window.DV_TRAILER=false or ?notrailer -> off; automated browsers (navigator.webdriver) -> off unless
//   window.__TRAILER_FORCE or ?trailer; builds whose BUILD_VERSION starts with 'tg-' -> off unless window.DV_TRAILER===true;
//   prefers-reduced-motion -> off.
(function(){
 const SRC='assets/trailer/trailer.mp4?v=1',LS_SEEN='dv_trailer_seen',WAIT=4000;
 const q=location.search||'';
 const ls={get(k){try{return localStorage.getItem(k)}catch(e){return null}},set(k,v){try{localStorage.setItem(k,v)}catch(e){}}};
 let res;const gate=new Promise(r=>res=r);
 const api={gate,state:'init',how:null,played:0,src:SRC,force:false,t0:Date.now(),tEnd:0,soundStart:null,prefetched:0};window.DVTrailer=api;
 function off(how){api.state='off';api.how=how;api.tEnd=Date.now();res(how)}
 const force=!!window.__TRAILER_FORCE||/[?&]trailer(=|&|$)/.test(q);api.force=force;
 if(window.DV_TRAILER===false||/[?&]notrailer(=|&|$)/.test(q))return off('flag');
 if(/^tg-/.test(String(window.BUILD_VERSION||''))&&window.DV_TRAILER!==true)return off('build');
 if(navigator.webdriver&&!force)return off('automation');
 try{if(matchMedia('(prefers-reduced-motion: reduce)').matches&&!force)return off('reduced_motion')}catch(e){}
 try{if(!document.createElement('video').canPlayType('video/mp4; codecs="avc1.4D401F, mp4a.40.2"'))return off('no_mp4')}catch(e){return off('no_video')}
 const seen=+(ls.get(LS_SEEN)||0)||0;
 let native=false;try{const C=window.Capacitor;native=!!(C&&C.isNativePlatform&&C.isNativePlatform())}catch(e){}
 const CSS=`#dvtr{position:fixed;inset:0;z-index:2147483000;background:#000;opacity:1;transition:opacity .35s ease;touch-action:none;-webkit-user-select:none;user-select:none;font-family:Nunito,Arial,sans-serif;overflow:hidden}
#dvtr.out{opacity:0;pointer-events:none}
#dvtr canvas{position:absolute;inset:-6%;width:112%;height:112%;object-fit:cover;filter:blur(22px) brightness(.5) saturate(1.2);opacity:.9;pointer-events:none}
#dvtr video{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;background:transparent;pointer-events:none}
#dvtr .tb{position:absolute;min-height:58px;min-width:58px;padding:0 24px 2px;border-radius:32px;border:3px solid #fff3cf;color:#fff;font:900 21px/1 Nunito,Arial,sans-serif;letter-spacing:.3px;display:flex;align-items:center;justify-content:center;gap:8px;cursor:pointer;-webkit-tap-highlight-color:transparent;transition:opacity .3s ease,transform .12s ease,filter .2s;outline:none;white-space:nowrap}
#dvtr .tb:active{transform:scale(.94)}#dvtr .tb:focus-visible{box-shadow:0 0 0 4px #ffd36b}
#dvtr .skip{right:16px;bottom:calc(env(safe-area-inset-bottom,0px) + 22px);background:linear-gradient(180deg,#a6e45c 0%,#6cbf2c 48%,#4f9a1c 52%,#3f8414 100%);text-shadow:0 2px 0 #2c5e0c,0 0 2px #2c5e0c;box-shadow:0 5px 0 #2d630e,0 8px 18px rgba(0,0,0,.55),inset 0 2px 0 rgba(255,255,255,.55)}
#dvtr .skip b{font-size:30px;line-height:0;margin-top:-3px}
#dvtr .snd{left:16px;top:calc(env(safe-area-inset-top,0px) + 16px);background:linear-gradient(180deg,#ffc36b 0%,#ff9a2e 48%,#f07d14 52%,#d8650a 100%);text-shadow:0 2px 0 #8a3c00,0 0 2px #8a3c00;box-shadow:0 5px 0 #9a4700,0 8px 18px rgba(0,0,0,.55),inset 0 2px 0 rgba(255,255,255,.55);animation:dvtrp 1.6s ease-in-out infinite}
#dvtr .snd.lit{animation:none;background:rgba(20,14,8,.62);border-color:rgba(255,243,207,.7);box-shadow:0 4px 14px rgba(0,0,0,.45);text-shadow:none;font-size:18px;min-height:50px;padding:0 18px 2px}
@keyframes dvtrp{0%,100%{transform:scale(1)}50%{transform:scale(1.06)}}
@media (max-width:360px){#dvtr .tb{font-size:18px;padding:0 18px 2px}}
@media (min-width:900px){#dvtr .tb{font-size:24px;min-height:64px}#dvtr .skip{right:28px;bottom:28px}#dvtr .snd{left:28px;top:28px}}
#dvtr .tb.snd{font-size:14px;min-height:36px;padding:0 12px 1px;border-radius:18px;border-width:2px;box-shadow:0 3px 0 #9a4700,0 5px 12px rgba(0,0,0,.45),inset 0 1px 0 rgba(255,255,255,.5);animation:dvtrp 2.4s ease-in-out infinite}
#dvtr .tb.snd.lit{font-size:13px;min-height:34px;padding:0 11px 1px;animation:none;box-shadow:0 3px 10px rgba(0,0,0,.4)}
@media (min-width:900px){#dvtr .tb.snd{font-size:16px;min-height:40px}}`;
 let el,v,bgc,bgT=0,skipB,sndB,done=false,started=false,tWait=0,wd=0,lastT=-1,lastC=Date.now(),visMs=0,blurPaused=false,pfOn=false;
 function track(n,p){try{(window.__DVTR_LOG=window.__DVTR_LOG||[]).push([n,p||{},Date.now()])}catch(e){}}
 function prefetch(){if(pfOn||done||native||window.__NOWEBP||!/^https?:$/.test(location.protocol))return;pfOn=true;
  let list=[];try{list=(window.DV_PREFETCH&&window.DV_PREFETCH())||[]}catch(e){}
  if(!list.length||!window.fetch)return;let i=0;
  const next=()=>{if(done||i>=list.length)return;const u=list[i++];fetch(u,{credentials:'same-origin'}).then(r=>r.ok&&r.blob()).then(()=>{api.prefetched++},()=>{}).finally(next)};
  next();next()}                              // 2 parallel requests: the video keeps most of the bandwidth
 function finish(how){if(done)return;done=true;api.how=how;api.state='done';api.tEnd=Date.now();api.played=v?+(v.currentTime||0).toFixed(2):0;
  clearTimeout(tWait);clearInterval(wd);clearInterval(bgT);ls.set(LS_SEEN,String(seen+1));
  if(api.played>=8)window.__NOSPLASH=true;   // the full trailer was seen -> no short in-game splash montage (the comic still plays)
  track('trailer_'+how,{t:api.played});
  document.removeEventListener('visibilitychange',onVis);window.removeEventListener('blur',onBlur);window.removeEventListener('focus',onFocus);document.removeEventListener('keydown',onKey,true);
  try{v.pause()}catch(e){}
  res(how);                                 // the game starts loading now
  if(el){el.classList.add('out');setTimeout(()=>{try{v.removeAttribute('src');v.load()}catch(e){}el&&el.remove();el=null},380)}}
 api.skip=()=>finish('skip');
 function setSnd(){if(!sndB)return;const on=!v.muted;sndB.textContent=on?'🔈 Звук включён':'🔊 Включить звук';sndB.classList.toggle('lit',on);sndB.setAttribute('aria-pressed',on?'true':'false')}
 function soundOn(){v.muted=false;try{v.volume=1}catch(e){}setSnd();tryPlay();track('trailer_sound',{on:!v.muted})}
 function tryPlay(){try{const p=v.play();if(p&&p.catch)return p.catch(e=>{if(!v.muted&&!done){v.muted=true;setSnd();return v.play().catch(()=>{})}});}catch(e){}return Promise.resolve()}
 function onVis(){if(done)return;if(document.hidden){try{v.pause()}catch(e){}}else if(!blurPaused){lastC=Date.now();tryPlay()}}
 function onBlur(){if(done||v.paused)return;blurPaused=true;try{v.pause()}catch(e){}}
 function onFocus(){if(done||!blurPaused)return;blurPaused=false;lastC=Date.now();if(!document.hidden)tryPlay()}
 function onKey(e){if(done)return;if(e.key==='Escape'||e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();finish('skip')}}
 function mk(){
  const st=document.createElement('style');st.textContent=CSS;(document.head||document.documentElement).appendChild(st);
  el=document.createElement('div');el.id='dvtr';el.setAttribute('role','dialog');el.setAttribute('aria-label','Трейлер игры');
  v=document.createElement('video');v.playsInline=true;v.autoplay=false;v.preload='auto';v.loop=false;v.controls=false;
  ['playsinline','webkit-playsinline','disablepictureinpicture','disableremoteplayback','x-webkit-airplay'].forEach(a=>v.setAttribute(a,a==='x-webkit-airplay'?'deny':''));
  try{v.setAttribute('controlslist','nodownload nofullscreen noremoteplayback');v.disablePictureInPicture=true}catch(e){}
  v.muted=false;v.defaultMuted=false;          // first try: with sound (allowed in the app WebView and where the site has autoplay rights)
  v.addEventListener('contextmenu',e=>e.preventDefault());el.addEventListener('contextmenu',e=>e.preventDefault());
  skipB=document.createElement('button');skipB.type='button';skipB.className='tb skip';skipB.innerHTML='Пропустить <b>›</b>';skipB.setAttribute('aria-label','Пропустить трейлер');
  sndB=document.createElement('button');sndB.type='button';sndB.className='tb snd';
  // wide screens (tablet / PC): blurred, dimmed copy of the picture fills the side bars instead of plain black
  if(innerWidth/Math.max(1,innerHeight)>0.7){try{bgc=document.createElement('canvas');bgc.width=36;bgc.height=64;el.appendChild(bgc);const cx=bgc.getContext('2d');
   bgT=setInterval(()=>{if(v.readyState>=2&&!document.hidden)try{cx.drawImage(v,0,0,36,64)}catch(e){}},200)}catch(e){}}
  el.appendChild(v);el.appendChild(sndB);el.appendChild(skipB);
  const stop=e=>e.stopPropagation();['pointerdown','pointerup','touchstart','touchend','mousedown','mouseup','wheel'].forEach(t=>el.addEventListener(t,stop,{passive:true}));
  el.addEventListener('click',e=>{e.stopPropagation();if(e.target===skipB||skipB.contains(e.target)){finish('skip');return}
   if(e.target===sndB){if(v.muted)soundOn();else{v.muted=true;setSnd();track('trailer_sound',{on:false})}return}
   if(v.muted)soundOn()});                    // tap anywhere on the video: sound on (never skips by accident)
  setSnd();
  v.addEventListener('playing',()=>{if(!started){started=true;api.state='playing';api.soundStart=!v.muted;track('trailer_start',{muted:v.muted})}clearTimeout(tWait)});
  v.addEventListener('timeupdate',()=>{if(v.currentTime>0&&!started){started=true;api.state='playing';api.soundStart=!v.muted;clearTimeout(tWait)}
   if(started&&!pfOn&&v.currentTime>6)prefetch()});
  v.addEventListener('canplaythrough',()=>{if(started)prefetch()});
  v.addEventListener('volumechange',setSnd);
  v.addEventListener('ended',()=>finish('done'));
  v.addEventListener('error',()=>finish('error'));
  v.src=SRC;
  (document.body||document.documentElement).appendChild(el);
  tWait=setTimeout(()=>{if(!started)finish('timeout')},WAIT);
  wd=setInterval(()=>{if(done)return;if(document.hidden||blurPaused){lastC=Date.now();return}visMs+=500;
   if(v.currentTime!==lastT){lastT=v.currentTime;lastC=Date.now()}
   else if(started&&!v.ended&&Date.now()-lastC>WAIT)finish('stall');
   if(started&&v.paused&&!v.ended&&!document.hidden&&!blurPaused)tryPlay();
   const dur=isFinite(v.duration)&&v.duration>0?v.duration:90;if(visMs>(dur+15)*1000)finish('long')},500);
  document.addEventListener('visibilitychange',onVis);window.addEventListener('blur',onBlur);window.addEventListener('focus',onFocus);document.addEventListener('keydown',onKey,true);
  if(document.hidden){try{v.pause()}catch(e){}}else tryPlay();
  api.state='loading';api.el=el;api.video=v}
 if(document.body)mk();else document.addEventListener('DOMContentLoaded',mk,{once:true});
})();
