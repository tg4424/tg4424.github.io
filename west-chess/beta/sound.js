/* 聲音：音樂和音效都是自己用程式合成的（沒有外部錄音、沒有取樣），存成 audio/ 裡的檔案。
   iPhone 要先碰一下螢幕才准出聲，所以第一次點之後才開始。音樂和音效各走一條線，可以分開關。 */
const CUE={"tap":[0.254,0.0739],"go":[0.4179,0.6062],"coin":[1.1141,0.368],"cash":[1.5721,0.5633],"count":[2.2254,0.12],"colt":[2.4354,0.751],"rifle":[3.2764,1.1952],"shotgun":[4.5616,0.9107],"bow":[5.5623,0.2488],"thunk":[5.9012,0.0866],"miss":[6.0777,0.44],"dodge":[6.6077,0.2573],"cock":[6.955,0.14],"load":[7.185,0.3599],"empty":[7.6349,0.0564],"hit":[7.7813,0.16],"hurt":[8.0313,0.508],"block":[8.6293,0.3829],"down":[9.1022,0.547],"eat":[9.7392,0.4758],"boom":[10.305,1.4974],"fuse":[11.8924,0.75],"gunS":[12.7324,0.7185],"rideS":[13.5408,0.8438],"huntS":[14.4747,1.2946],"ropeS":[15.8592,0.5007],"digS":[16.45,0.5496],"docS":[17.0896,0.9964],"heal":[18.1761,0.9195],"boost":[19.1856,0.7533],"chest":[20.0288,0.6611],"bump":[20.7799,0.2],"turn":[21.0699,0.491],"tick":[21.651,0.0794],"tock":[21.8204,0.3193],"draw":[22.2297,0.9964],"aim":[23.3161,0.12],"ko1":[23.5261,1.1902],"ko2":[24.8063,1.167],"ko3":[26.0633,1.2302],"ko4":[27.3835,1.5051],"train":[28.9786,1.9161],"rail":[30.9847,1.78],"bell":[32.8547,2.3922],"storm":[35.3369,1.6804],"drop":[37.1073,0.4999],"land":[37.6971,0.4],"back":[38.1871,1.2126],"join":[39.4898,0.5517],"step0":[40.1314,0.1559],"step1":[40.3773,0.158],"step2":[40.6253,0.1445],"step3":[40.8598,0.1574],"hoof0":[41.1072,0.12],"hoof1":[41.3172,0.12]};
const LOOP={home:38.4,match:64*60/108,final:64*60/138}, VOL={home:.42,match:.34,final:.42,win:.6,lose:.55}, PRE=.25, MARK=.1;
let A=null, sfxB=null, musB=null, duckG=null, main=null, spr=null, off=0, on={snd:true,mus:true}, hush=false, cur=null, want=null, until=0, lastAt={};
const raw={}, buf={};
const load=n=>raw[n]=raw[n]||fetch('audio/'+n+'.mp3').then(r=>{ if(!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).catch(e=>{ delete raw[n]; throw e; });
const get=n=>buf[n]=buf[n]||load(n).then(b=>new Promise((ok,no)=>{ const p=A.decodeAudioData(b.slice(0),ok,no); p&&p.catch&&p.catch(()=>{}); })).catch(e=>{ delete buf[n]; throw e; });
const lim=()=>{ const c=A.createDynamicsCompressor(); c.threshold.value=-9; c.knee.value=6; c.ratio.value=8; c.attack.value=.002; c.release.value=.12; return c; }; // 很多聲音疊在一起時壓住，不會破音
export const ctx=()=>{ if(!A){ A=new (window.AudioContext||window.webkitAudioContext)({latencyHint:'interactive'}); const c=lim(); main=A.createGain(); main.gain.value=.85; sfxB=A.createGain(); musB=A.createGain(); duckG=A.createGain(); sfxB.connect(c); musB.connect(duckG).connect(c); c.connect(main); main.connect(A.destination); apply();
    get('sfx').then(b=>{ const d=b.getChannelData(0), n=Math.min(d.length,b.sampleRate*.24|0); let i=0; while(i<n&&Math.abs(d[i])<.35) i++; off=i<n?i/b.sampleRate-MARK-.0002:0; spr=b; }).catch(()=>{}); } return A; }; // 不同瀏覽器解出來的開頭長短不同，用檔案開頭的一個短聲對時
const apply=()=>{ if(!A) return; const t=A.currentTime; sfxB.gain.setTargetAtTime(on.snd?1:0,t,.02); musB.gain.setTargetAtTime(on.mus&&!hush?1:0,t,.08); };
export function set(o){ on={...on,...o}; apply(); if(on.mus) sync(); else stop(.2); }
export const quiet=h=>{ hush=h; apply(); };                     // 重播和看影片時先收掉音樂
export const preload=()=>{ for(const n of ['sfx','home']) load(n).catch(()=>{}); };
export function unlock(){ if(!on.snd&&!on.mus) return; try{ const a=ctx(); if(a.state!=='running'&&!document.hidden) a.resume(); sync(); }catch(e){} }
/* 音效：v 音量、r 高低、far 聽起來在遠處、at 幾毫秒後。同一個聲音太密會自動略過 */
export function sfx(n,{v=1,r=1,far=0,at=0,gap=28}={}){ if(!A||!spr||!CUE[n]||A.state!=='running'||(!on.snd&&!main.tap)) return; const now=performance.now()+at; if(Math.abs(now-(lastAt[n]||-1e9))<gap) return; lastAt[n]=now;
  const s=A.createBufferSource(), g=A.createGain(), t=A.currentTime+at/1000, [a,d]=CUE[n]; s.buffer=spr; s.playbackRate.value=r; g.gain.value=v; if(far){ const f=A.createBiquadFilter(); f.type='lowpass'; f.frequency.value=700; g.gain.value=v*.4; s.connect(f).connect(g); } else s.connect(g); g.connect(main.tap||sfxB); s.start(t,Math.max(0,a+off),d+.03); }
export const some=(n,k,o={})=>sfx(n+(Math.random()*k|0),{r:.93+Math.random()*.14,...o});
export function duck(ms=600,to=.35){ if(!A) return; const g=duckG.gain,t=A.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(to,t,.03); g.setTargetAtTime(1,t+ms/1000,.25); }
function stop(f=.6){ if(!cur) return; const c=cur; cur=null; const t=A.currentTime; c.g.gain.cancelScheduledValues(t); c.g.gain.setTargetAtTime(0,t,f/3); try{ c.s.stop(t+f*1.6); }catch(e){} }
async function start(n,dest){ const b=await get(n), s=A.createBufferSource(), g=A.createGain(); s.buffer=b; if(LOOP[n]){ s.loop=true; s.loopStart=PRE; s.loopEnd=PRE+LOOP[n]; } s.connect(g).connect(dest); return {n,s,g}; }
let busy='';
async function sync(){ if(!A||!on.mus) return; const n=performance.now()<until?null:want; if(cur&&cur.n===n) return; if(!n){ if(cur&&LOOP[cur.n]) stop(.35); return; } if(busy===n) return; busy=n;
  try{ const c=await start(n,musB); if(busy!==n||want!==n||!on.mus||performance.now()<until) return; stop(n==='final'?.35:.9); const t=A.currentTime; c.g.gain.setValueAtTime(0,t); c.g.gain.linearRampToValueAtTime(VOL[n],t+(n==='home'?.8:.25)); c.s.start(t+.02,LOOP[n]?PRE:0); cur=c; }catch(e){} finally{ if(busy===n) busy=''; } }
export function music(n){ want=n; sync(); }
export async function sting(n){ if(!A||!on.mus) return; until=performance.now()+6300; stop(.25); busy=''; try{ const c=await start(n,musB); if(performance.now()>until) return; c.g.gain.value=VOL[n]; c.s.start(); cur=c; c.s.onended=()=>{ if(cur===c) cur=null; }; }catch(e){} }
export const cut=()=>{ until=0; if(cur&&!LOOP[cur.n]) stop(.4); };
/* 短片：畫面錄影時，音樂和音效都另外送一份給影片；手機關了聲音，影片裡還是有聲音 */
export async function filmStart(){ const a=ctx(), d=a.createMediaStreamDestination(), m=a.createGain(), L=lim(), o=a.createGain(), spk=a.createGain(); o.gain.value=.85; m.connect(L).connect(o); spk.gain.value=on.snd?1:0; o.connect(d); o.connect(spk).connect(a.destination); quiet(true); main.tap=m; let c=null; try{ c=await Promise.race([start('final',m),new Promise(r=>setTimeout(()=>r(null),4000))]); }catch(e){} return {stream:d.stream,go(){ if(c){ c.g.gain.value=.5; c.s.start(a.currentTime,PRE); } },end(){ if(c) c.g.gain.setTargetAtTime(.16,a.currentTime,.25); },close(){ main.tap=null; try{ c&&c.s.stop(); }catch(e){} try{ m.disconnect(); o.disconnect(); }catch(e){} quiet(false); }}; }
document.addEventListener('visibilitychange',()=>{ if(!A) return; if(document.hidden) A.suspend(); else A.resume().catch(()=>{}); }); // 切出去就安靜
for(const e of ['pointerdown','pointerup','touchend','click','keydown']) addEventListener(e,unlock,{passive:true,capture:true});
export const state=()=>({ctx:A&&A.state,cur:cur&&cur.n,want,off,ready:!!spr});
