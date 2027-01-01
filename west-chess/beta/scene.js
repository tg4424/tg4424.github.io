// 3D 场景：棋盘、角色、镜头、特效。规则都在 engine.js，这里只负责画
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import * as SK from 'three/addons/utils/SkeletonUtils.js';
import {toon,ink,FOG,SUN} from './look.js';
import * as MK from './maps.js';
const N=15, TEAM=[0x2ec4ff,0xff4b4b,0x35d96a], V3=THREE.Vector3, D=Math.PI/180;
export const calm=matchMedia('(prefers-reduced-motion:reduce)').matches;
const lib={}, clips={};
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)), lerp=(a,b,k)=>a+(b-a)*k;
export const ease=k=>k<.5?2*k*k:1-((2-2*k)**2)/2;

/* ---------- 载入 ---------- */
export async function load(prog){
  const r=await fetch('models.json'), total=+document.documentElement.dataset.bytes||3.6e6; let txt='';
  if(r.body&&r.body.getReader){ const rd=r.body.getReader(), dec=new TextDecoder(); let n=0; for(;;){ const {done,value}=await rd.read(); if(done) break; n+=value.length; txt+=dec.decode(value,{stream:true}); prog(Math.min(.9,n/total*.9)); } } else txt=await r.text();
  const J=JSON.parse(txt), L=new GLTFLoader(), names=Object.keys(J); let k=0;
  await Promise.all(names.map(async n=>{ const b=atob(J[n]), u=new Uint8Array(b.length); for(let i=0;i<b.length;i++) u[i]=b.charCodeAt(i); lib[n]=await L.parseAsync(u.buffer,''); prog(.9+.1*(++k/names.length)); }));
  for(const n of names) lib[n].scene.traverse(m=>{ if(!m.isMesh) return; const g=m.geometry, N=g.attributes.position.count; for(const k of Object.keys(g.attributes)) if(g.attributes[k].count!==N){ console.error('bad attribute',n,k); g.deleteAttribute(k); } }); // 資料長度不對的屬性不能留：Safari 會整個模型不畫
  clips.std=lib.gun.animations; clips.rider=lib.rider.animations; for(const [n,g] of Object.entries(MK.props())) lib[n]={scene:new THREE.Group().add(new THREE.Mesh(g))}; buildLobby(); setMap('desert',[],15);
}
/* 描邊和影子用的精簡版：貼在表面的小細節（縫線、鈕扣、眼睛）不描邊，也就不用再畫一次 */
const slims=new WeakMap(); function slim(g){ let q=slims.get(g); if(q) return q; const c=g.attributes.color, ix=g.index; if(!c||c.itemSize<4||!ix){ slims.set(g,g); return g; } const out=[]; for(let i=0;i<ix.count;i+=3){ const a=ix.getX(i),b=ix.getX(i+1),d=ix.getX(i+2); if(c.getW(a)+c.getW(b)+c.getW(d)>.5) out.push(a,b,d); }
  q=new THREE.BufferGeometry(); for(const k in g.attributes) q.setAttribute(k,g.attributes[k]); for(const k in g.morphAttributes) q.morphAttributes[k]=g.morphAttributes[k]; q.morphTargetsRelative=g.morphTargetsRelative; q.setIndex(new THREE.BufferAttribute(new Uint16Array(out),1)); q.boundingSphere=g.boundingSphere; q.boundingBox=g.boundingBox; slims.set(g,q); return q; }
/* 武器造型：每把武器一個檔，用到才載（lib 裡的名字是 武器+編號，例如 rifle3） */
const skJ={}; export const hasSkins=w=>!!lib[w+'1'];
export function loadSkins(w){ return skJ[w]??=(async()=>{ const r=await fetch(`skins-${w}.json`); if(!r.ok) throw new Error('skins '+r.status); const J=await r.json(), L=new GLTFLoader(); await Promise.all(Object.keys(J).map(async k=>{ const b=atob(J[k]), u=new Uint8Array(b.length); for(let i=0;i<b.length;i++) u[i]=b.charCodeAt(i); lib[w+k]=await L.parseAsync(u.buffer,''); })); })().catch(e=>{ delete skJ[w]; throw e; }); }
const geo=(n,i=0)=>{ const a=[]; lib[n].scene.traverse(m=>m.isMesh&&a.push(m)); return a[i].geometry; };

/* ---------- 画布 ---------- */
let R,canvas,scene,lobby,cam,lcam,sun,W=1,H=1,padB=0,padT=0,padR=46,dpr=1,slow=0;
export let mode3='lobby';
export function init(cv){
  canvas=cv; R=new THREE.WebGLRenderer({canvas,antialias:true,alpha:true,powerPreference:'high-performance'}); R.setClearColor(0,0);
  R.shadowMap.enabled=true; R.shadowMap.type=THREE.PCFShadowMap; dpr=Math.min(2,devicePixelRatio||1);
  scene=new THREE.Scene(); cam=new THREE.PerspectiveCamera(22,1,1,120); lobby=new THREE.Scene(); lcam=new THREE.PerspectiveCamera(26,1,.5,60);
  sun=new THREE.DirectionalLight(0xffffff,1); sun.castShadow=true; const c=sun.shadow.camera; c.left=c.bottom=-9; c.right=c.top=9; c.near=1; c.far=40; sun.shadow.mapSize.set(1024,1024); sun.shadow.bias=-.002; sun.shadow.normalBias=.02; sun.shadow.radius=2; scene.add(sun,sun.target);
}
let filmOn=false, after=null; export const setAfter=f=>after=f; export function setFilm(on){ filmOn=on; if(on){ W=405; H=720; padR=20; padT=110; padB=40; R.setPixelRatio(720/405); R.setSize(W,H,false); } } // 錄短片時改成直式畫面
export function size(w,h,top=0,bottom=0,right=46){ if(filmOn) return; W=w; H=h; padR=right; padT=top; padB=bottom; R.setPixelRatio(dpr); R.setSize(w,h,false); canvas.style.width=w+'px'; canvas.style.height=h+'px'; }

/* ---------- 贴图 ---------- */
function cv(w,h,f){ const c=document.createElement('canvas'); c.width=w; c.height=h; f(c.getContext('2d'),w,h); const t=new THREE.CanvasTexture(c); t.colorSpace=THREE.SRGBColorSpace; t.anisotropy=4; return t; }
const rr=(g,x,y,w,h,r)=>{ g.beginPath(); g.roundRect?g.roundRect(x,y,w,h,r):g.rect(x,y,w,h); };
const seedR=s=>()=>{ s=(s*16807)%2147483647; return s/2147483647; };
const M=4, G=N+M*2; // 棋盘外多铺 4 格沙地
const PAL={ desert:{bg:'#e8a04a',lo:'#f2b45e66',hi:'#d98a3a55',rim:'#b9642f',a:'#f3ae4e',b:'#ffcd73',la:'#ffc26a',lb:'#ffdf98',ln:'#b8682c',far:0xe8a04a}, canyon:{bg:'#d9793c',lo:'#e8944e66',hi:'#c2602a55',rim:'#9a4420',a:'#e8925a',b:'#f7b67c',la:'#f5aa74',lb:'#ffd0a0',ln:'#a04a22',far:0xe08a48}, town:{bg:'#d9a869',lo:'#e6bd8266',hi:'#c28d4d55',rim:'#8f5a2c',a:'#dcae74',b:'#ecc995',la:'#ebc490',lb:'#f8dfb6',ln:'#9a6a38',far:0xdcaa6a},
  snow:{bg:'#dfe9fb',lo:'#ffffff66',hi:'#b9cdf055',rim:'#8fa6d6',a:'#d3e1f8',b:'#f2f7ff',la:'#ffffff',lb:'#ffffff',ln:'#8fa9da',far:0xdbe6fa,sp:['#ffffff','#b4c8ee']}, mine:{bg:'#4b3d63',lo:'#5d4d7866',hi:'#34284a55',rim:'#2a1f3d',a:'#655477',b:'#7a688c',la:'#8b7a9e',lb:'#9c8bb0',ln:'#33264a',far:0x3a2e50,sp:['#a890c4','#3a2c52']}, yard:{bg:'#c9a27a',lo:'#dcb89066',hi:'#a8805a55',rim:'#7a5636',a:'#cfa67a',b:'#e2c096',la:'#e0bd94',lb:'#f2d9b4',ln:'#86603c',far:0xc9a27a} };
const STORM={snow:[.80,.90,1.0],mine:[.42,.78,.24]}, DUSTC={snow:0xffffff,mine:0xa8f06a}; // 暴風雪、毒氣；其他地圖是風沙
function buildGround(par,id,open,BH,cell=()=>0){ const q=BH>15?64:88, r=seedR(77), c=PAL[id], sp=c.sp||['#fff0b8','#c97a34'], GH=BH+M*2, cy=(BH-1)/2;
  const t=cv(G*q,GH*q,(g,w,h)=>{ g.fillStyle=c.bg; g.fillRect(0,0,w,h);
    for(let i=0;i<260*GH/G;i++){ const x=r()*w,y=r()*h,s=30+r()*120,gr=g.createRadialGradient(x,y,0,x,y,s); gr.addColorStop(0,r()<.5?c.lo:c.hi); gr.addColorStop(1,c.bg+'00'); g.fillStyle=gr; g.fillRect(x-s,y-s,s*2,s*2); }
    g.save(); g.translate(M*q,M*q); if(id!=='canyon'){ g.fillStyle=c.rim; rr(g,-10,-10,N*q+20,BH*q+20,16); g.fill(); }
    for(let y=0;y<BH;y++) for(let x=0;x<N;x++){ if(!open(x,y)) continue; if(cell(x,y)===5){ iceTile(g,x,y,q,r,cell); continue; } const e=(x+y)%2, X=x*q,Y=y*q; g.fillStyle=e?c.a:c.b; g.fillRect(X,Y,q+.5,q+.5);
      g.fillStyle=e?c.la:c.lb; g.globalAlpha=.55; g.fillRect(X,Y,q,3); g.fillRect(X,Y,3,q); g.fillStyle=c.ln; g.globalAlpha=.22; g.fillRect(X,Y+q-3,q,3); g.fillRect(X+q-3,Y,3,q); g.globalAlpha=1;
      for(let k=0;k<3;k++){ g.fillStyle=sp[r()<.5?0:1]; g.globalAlpha=.10+r()*.10; g.beginPath(); g.ellipse(X+r()*q,Y+r()*q,8+r()*22,3+r()*9,r()*3,0,7); g.fill(); } g.globalAlpha=1;
      const h=r(); if(h<.13&&id!=='snow'){ g.strokeStyle=c.ln; g.lineWidth=2.5; g.globalAlpha=.55; g.lineCap='round'; g.beginPath(); let a=X+18+r()*20,b=Y+20+r()*30; g.moveTo(a,b); for(let k=0;k<4;k++) g.lineTo(a+=8+r()*7,b+=(r()-.5)*20); g.stroke(); g.globalAlpha=1; }
      else if(h<.30&&id!=='snow') for(let k=0;k<3;k++){ const a=X+15+r()*(q-30),b=Y+15+r()*(q-30),s=3+r()*5; g.fillStyle=id==='mine'?'#2c2044':'#a8562a'; g.beginPath(); g.ellipse(a,b+2,s*1.2,s*.85,0,0,7); g.fill(); g.fillStyle=id==='mine'?'#a794c0':'#ffe3ab'; g.beginPath(); g.ellipse(a-1,b,s,s*.65,0,0,7); g.fill(); }
      if(id==='town'&&r()<.16){ g.strokeStyle=c.ln; g.globalAlpha=.28; g.lineWidth=5; for(const o of [q*.3,q*.62]){ g.beginPath(); g.moveTo(X+o,Y+4); g.quadraticCurveTo(X+o+6,Y+q/2,X+o,Y+q-4); g.stroke(); } g.globalAlpha=1; } } // 車輪印
    g.restore(); });
  const m=new THREE.Mesh(new THREE.PlaneGeometry(G,GH).rotateX(-Math.PI/2),toon({map:t,vc:false,shadow:true,color:0xf2ebe6})); m.position.set(7,0,cy); m.receiveShadow=true; par.add(m); par.tex=t;
  const far=new THREE.Mesh(new THREE.PlaneGeometry(90,110).rotateX(-Math.PI/2),toon({color:c.far,vc:false})); far.position.set(7,-.02,cy); par.add(far);
}
/* 冰面：整片湖畫成一塊，邊緣一圈白雪，裡面有亮紋。滑到哪裡停一眼就看得出來 */
function iceTile(g,x,y,q,r,cell){ const X=x*q,Y=y*q, L=g.createLinearGradient(X,Y,X+q,Y+q); L.addColorStop(0,(x+y)%2?'#6fc8f2':'#83d4f8'); L.addColorStop(1,(x+y)%2?'#58b6ea':'#6cc6f2'); g.fillStyle=L; g.fillRect(X,Y,q+.5,q+.5); g.strokeStyle='#ffffff'; g.lineCap='round'; for(let k=0;k<3;k++){ const a=X+12+r()*(q-50),b=Y+24+r()*(q-44),l=14+r()*26; g.globalAlpha=.35+r()*.4; g.lineWidth=2+r()*4; g.beginPath(); g.moveTo(a,b); g.lineTo(a+l,b-l*.62); g.stroke(); } g.globalAlpha=.5; g.lineWidth=2; g.strokeStyle='#3f97d2'; if(r()<.35){ g.beginPath(); let a=X+10+r()*20,b=Y+20+r()*30; g.moveTo(a,b); for(let k=0;k<4;k++) g.lineTo(a+=6+r()*10,b+=(r()-.4)*22); g.stroke(); } g.globalAlpha=1;
  for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]) if(cell(x+dx,y+dy)!==5){ const a=dx>0?X+q:X,b=dy>0?Y+q:Y; for(const [w,c] of [[16,'#3f97d2'],[11,'#ffffff']]){ g.strokeStyle=c; g.lineWidth=w; g.lineCap='round'; g.beginPath(); dx?(g.moveTo(a,Y),g.lineTo(a,Y+q)):(g.moveTo(X,b),g.lineTo(X+q,b)); g.stroke(); } } }
const I=new THREE.Matrix4(), Q=new THREE.Quaternion(), UPV=new V3(0,1,0);
const put=(x,y,z,ry,s,sy=s)=>new THREE.Matrix4().compose(new V3(x,y,z),new THREE.Quaternion().setFromAxisAngle(UPV,ry),new V3(s,sy,s));
function inst(g,mats,n,cast=true,o=.018,opt={}){ const a=[new THREE.InstancedMesh(g,mats,n)]; if(o) a.push(new THREE.InstancedMesh(slim(g),ink({w:o}),n)); a[a.length-1].castShadow=cast; a.forEach(m=>m.frustumCulled=false); return a; }
function scatter(par,name,L,o=.02,cast=true){ const k=[]; lib[name].scene.traverse(m=>m.isMesh&&k.push(m.geometry)); for(const g of k) for(const m of inst(g,toon({}),L.length,cast,o)){ L.forEach((x,i)=>m.setMatrixAt(i,x)); par.add(m); } }
function buildEdge(par,town){ const r=seedR(5), F=[],C=[],B=[],K=[],R0=[],R1=[],ME=[],ME1=[];
  for(let i=0;i<15;i++){ if(i%5===3) continue; F.push(put(i+.0,0,-1.0,0,1),put(-1.0,0,i,Math.PI/2,1),put(15.0,0,i,Math.PI/2,1)); if(i%5!==1) F.push(put(i,0,15.0,0,1)); }
  for(let i=0;i<46;i++){ const s=i%4, t=-2.4+r()*19, d=1.9+r()*2.0, [x,z]=town&&s===0?[t,-d-4]:s===0?[t,-d]:s===1?[t,14+d]:s===2?[-d,t]:[14+d,t], k=r(); if(k<.30) C.push(put(x,0,z,r()*6,.75+r()*.35)); else if(k<.42) B.push(put(x,0,z,r()*6,.9)); else if(k<.5) K.push(put(x,0,z,r()*6,1.1)); else (k<.75?R0:R1).push(put(x,0,z,r()*6,.7+r()*.7)); }
  for(let i=0;i<18;i++){ const a=i/18*Math.PI*2+r()*.1, d=13.6+r()*1.8; (i%2?ME:ME1).push(put(7+Math.cos(a)*d*1.02,-.1,7+Math.sin(a)*d,r()*6,2.0+r()*.8,1.5+r()*1.0)); }
  scatter(par,'fence',F,.016); scatter(par,'cactus',C); scatter(par,'barrel',B); scatter(par,'skull',K,.014); scatter(par,'rock0',R0); scatter(par,'rock2',R1); scatter(par,'mesa0',ME,.035,false); scatter(par,'mesa1',ME1,.035,false); }

const mesh2=(par,g,o=.022,shadow=false)=>(x,y,z,ry=0,s=1)=>{ for(const mt of [toon({shadow}),ink({w:o,vc:false})]){ const m=new THREE.Mesh(g,mt); if(mt.side===THREE.BackSide) m.castShadow=true; m.position.set(x,y,z); m.rotation.y=ry; m.scale.setScalar(s); par.add(m); } };
const kitG={}, kg=(k,f)=>kitG[k]??=f(); // 做過的小模型留著重用
function buildSnow(par){ const r=seedR(9), F=[],P=[],S=[],R1=[],M0=[]; for(let i=0;i<15;i++){ if(i%4===2) continue; F.push(put(i,0,-1,0,1),put(-1,0,i,Math.PI/2,1),put(15,0,i,Math.PI/2,1)); if(i%5!==1) F.push(put(i,0,15,0,1)); }
  for(let i=0;i<52;i++){ const s=i%4, t=-2.6+r()*19.4, d=2+r()*2.6, [x,z]=s===0?[t,-d]:s===1?[t,14+d]:s===2?[-d,t]:[14+d,t], k=r(); if(s===0&&x>1&&x<6.4) continue; if(k<.62) P.push(put(x,0,z,r()*6,.85+r()*.55)); else (k<.82?S:R1).push(put(x,0,z,r()*6,.7+r()*.6)); } for(let i=0;i<20;i++){ const a=i/20*6.28, d=14.2+r()*2; M0.push(put(7+Math.cos(a)*d,-.1,7+Math.sin(a)*d,r()*6,2.4+r(),2.6+r()*1.8)); }
  scatter(par,'fence',F,.016); scatter(par,'pine',P); scatter(par,'snowr0',S); if(R1.length) scatter(par,'snowr1',R1); for(const m of inst(kg('peak',MK.peak),toon({}),M0.length,false,.035)){ M0.forEach((x,i)=>m.setMatrixAt(i,x)); par.add(m); }
  mesh2(par,kg('cabin',MK.cabin))(3.6,0,-3.0,.12,1.25); const sm=mesh2(par,kg('snowman',MK.snowman),.018); sm(-2.1,0,4.2,.7); sm(16.2,0,9.4,-.6,.9); }
function buildMine(par,g,H){ const r=seedR(21), L=[[],[],[]], W=[[],[],[]], K=[], h=k=>{ const s=Math.sin(k*91.7+1.3)*43758.5; return s-Math.floor(s); }; g.forEach((v,k)=>{ if(v===3) W[h(k)<.2?1:h(k)<.6?0:2].push(put(k%N,0,k/N|0,Math.floor(h(k+5)*4)*Math.PI/2,1,.92+h(k+2)*.16)); });
  for(let x=-4;x<19;x++) for(let y=-5;y<H+4;y++){ const d=Math.max(-x,x-14,-y,y-H+1); if(d<1||d>3) continue; const s=y>=H, top=s?.34+.10*d:.75+d*.34; L[(t=>t<.07?1:t<.5?0:2)(r())].push(put(x,0,y,Math.floor(r()*4)*Math.PI/2,1.02,top*(.9+r()*.25))); if(!s&&d===1&&r()<.13) K.push([x,1.1*top,y]); }
  for(let i=0;i<3;i++){ if(L[i].length) scatter(par,'pillar'+i,L[i],.02,false); if(W[i].length) scatter(par,'pillar'+i,W[i],.022); }
  const P=[]; g.forEach((v,k)=>{ if(v===6) P.push(k); }); P.forEach((k,i)=>{ const a=Math.min(k,N*H-1-k), n=[...new Set(P.map(q=>Math.min(q,N*H-1-q)))].indexOf(a), c=n?'#ffb52e':'#39e0ff'; mesh2(par,kg('shaft'+n,()=>MK.shaft(c)),.016,true)(k%N,0,k/N|0); const m=new THREE.Mesh(flat,new THREE.MeshBasicMaterial({map:T.glow(),color:c,transparent:true,opacity:.75,depthWrite:false,blending:THREE.AdditiveBlending})); m.position.set(k%N,.03,k/N|0); m.scale.setScalar(2.1); m.renderOrder=1; par.add(m); });
  const la=mesh2(par,kg('lantern',MK.lantern),.016); for(const [x,z,ry] of [[-.75,2.5,0],[-.75,8.5,0],[14.75,5.5,Math.PI],[14.75,11.5,Math.PI],[4.5,-.75,0],[10.5,-.75,0]]){ la(x,0,z,ry); const s=new THREE.Sprite(new THREE.SpriteMaterial({map:T.glow(),color:0xffc050,transparent:true,opacity:.8,depthWrite:false,blending:THREE.AdditiveBlending})); s.position.set(x+.3*Math.cos(ry),.84,z); s.scale.setScalar(1.7); s.renderOrder=12; par.add(s); }
  const ct=mesh2(par,kg('cart',MK.cart),.018); ct(7.4,.95,-1.6,1.57,1.1); ct(5.9,.95,-1.6,1.57,1.1); }
function buildYard(par,g,H){ const r=seedR(31), tie=new THREE.InstancedMesh(new THREE.BoxGeometry(.18,.05,.96),toon({color:0x8f5a34,vc:false,shadow:true}),3*66); let n=0; for(const y of WC.TRACKS){ for(let i=0;i<66;i++) tie.setMatrixAt(n++,put(-9.2+i*.5,.022,y,0,1)); for(const z of [-.30,.30]) for(const [mt,o] of [[toon({color:0xb9c6da,vc:false,gloss:.5,shadow:true}),0],[ink({w:.012,vc:false}),1]]){ const m=new THREE.Mesh(kg('rail',()=>new THREE.BoxGeometry(33,.07,.075)),mt); m.position.set(7,.08,y+z); par.add(m); } } tie.frustumCulled=false; tie.receiveShadow=true; par.add(tie);
  const seen=new Set(); let c=g.reduce((a,v,i)=>a+(v===3?i:0),0)%4; g.forEach((v,k)=>{ if(v!==3||seen.has(k)) return; const x=k%N,y=k/N|0; let w=0; while(x+w<N&&g[k+w]===3) seen.add(k+w++); const q=c++%4; mesh2(par,kg('car'+w+q,()=>MK.boxcar(w,q)),.022,true)(x+(w-1)/2,0,y); });
  const F=[],C=[],B=[],X=[]; for(let i=0;i<15;i++) if(i%5!==3) F.push(put(i,0,15,0,1)); for(let i=0;i<40;i++){ const s=i%4, t=-2.4+r()*19, d=2+r()*2, [x,z]=s===0?[t,-d-3.4]:s===1?[t,14+d]:s===2?[-d,t]:[14+d,t], k=r(); if(WC.TRACKS.some(y=>Math.abs(z-y)<1.1)) continue; (k<.35?C:k<.7?B:X).push(put(x,0,z,r()*6,k<.35?.9:.95)); }
  scatter(par,'fence',F,.016); if(C.length) scatter(par,'cactus',C); if(B.length) scatter(par,'barrel',B); if(X.length) scatter(par,'boxes',X);
  shop('station',4,6.8,-2.6,1.15); shop('store',3,2.0,-2.9); shop('bank',3,11.8,-2.9); const t=MK.tower(); for(const [x,z] of [[-3.0,5],[17.2,9]]) mesh2(par,t,.03)(x,0,z); }

/* ---------- 換地圖 ---------- 佈景跟著這一局的地形重做；換掉的舊佈景要清乾淨 */
let env=null, envK='', BH=15, mapId='desert'; const shopG={}, signG={};
export function setMap(id,g,H){ const key=id==='desert'?id:id+H+g.map(v=>v===3||v>4?v:0).join(''); if(key===envK) return; envK=key; BH=H; mapId=id; allocFog(H); lastG=null; setRing(null); setSight(null);
  if(env){ scene.remove(env); env.tex.dispose(); env.traverse(m=>{ if(m.isInstancedMesh) m.dispose(); if(m.own) m.geometry.dispose(); }); } env=new THREE.Group(); FOG.st.value.setRGB(...(STORM[id]||[.93,.50,.16])); const wall=(x,y)=>x>=0&&y>=0&&x<N&&y<H&&g[y*N+x]===3; buildGround(env,id,(x,y)=>!wall(x,y),H,(x,y)=>x<0||y<0||x>=N||y>=H?0:g[y*N+x]);
  if(id==='canyon'){ const c=MK.cliffs(g,N,H,3), r=seedR(11), K=[],S=[],R1=[]; { const mt=toon({shadow:true}); mt.side=THREE.DoubleSide; const m=new THREE.Mesh(c.geo,mt); m.own=true; m.frustumCulled=false; m.castShadow=m.receiveShadow=true; env.add(m); }
    for(let i=0;i<260;i++){ const x=-3+r()*20,z=-3+r()*(H+5),d=c.dist(x,z),t=r(); if(d<.4||c.edge(d)<.3) continue; const y=c.height(x,z)-.03; if(d<1&&t<.16) S.push(put(x,y,z,r()*6,.8)); else if(d>1.3&&t<.20) K.push(put(x,y,z,r()*6,.6+r()*.3)); else if(d>1.3&&t<.34) R1.push(put(x,y,z,r()*6,.4+r()*.5)); }
    if(K.length) scatter(env,'cactus',K); if(S.length) scatter(env,'skull',S,.014); if(R1.length) scatter(env,'rock1',R1); }
  else if(id==='snow') buildSnow(env); else if(id==='mine') buildMine(env,g,H); else if(id==='yard') buildYard(env,g,H);
  else { buildEdge(env,id==='town'); if(id==='town') buildTown(g,H); }
  ambient(id); scene.add(env); }
function shop(kind,w,x,z,s=1,ry=0){ const k=kind+w, g=shopG[k]??=MK.house(kind,w), q=signG[k]??=MK.sign(kind,w), o=new THREE.Group(); for(const mt of [toon({shadow:true}),ink({w:.022,vc:false})]){ const m=new THREE.Mesh(g,mt); if(mt.side===THREE.FrontSide) m.receiveShadow=true; else m.castShadow=true; o.add(m); } const b=new THREE.Mesh(q.geo,toon({map:q.tex,vc:false})); b.position.set(0,q.y,q.z); o.add(b); o.position.set(x,0,z); o.rotation.y=ry; o.scale.setScalar(s); env.add(o); }
function buildTown(g,H){ const seen=new Set(), L=[]; g.forEach((v,k)=>{ if(v!==3||seen.has(k)) return; const x=k%N,y=k/N|0; let w=0; while(x+w<N&&g[k+w]===3) w++; for(let i=0;i<w;i++){ seen.add(k+i); seen.add(k+i+N); } L.push([x,y,w]); }); const S=MK.SHOPS, o=(g.reduce((a,v,i)=>a+(v===3?i:0),0))%6; L.forEach(([x,y,w],i)=>shop(S[(i+o)%6],w,x+(w-1)/2,y+.5));
  [['hotel',3],['store',4],['stable',3],['bank',3]].forEach(([k,w],i)=>shop(k,w,[.2,4.6,9.4,13.6][i],-2.9)); const t=MK.tower(); for(const mt of [toon({}),ink({w:.03,vc:false})]) for(const [x,z] of [[-3.2,1.5],[17.2,8]]){ const m=new THREE.Mesh(t,mt); m.position.set(x,0,z); env.add(m); } }

/* ---------- 岩石、树、箱子 ---------- */
let land=null, crates=new Map(), ghosts=new Map(), lastG=null, lastOpen='';
let halo=null; const goldM=()=>{ if(!halo){ halo=new THREE.Group(); const a=new THREE.Sprite(new THREE.SpriteMaterial({map:T.star(),transparent:true,depthWrite:false})); a.position.y=1.15; a.scale.setScalar(.7); a.renderOrder=13; halo.add(a); halo.a=a; } return halo; };
export function setLand(g,box,open,gold=-1){ // open：树里有看得见的人的格子，树变透明
  const key=g.join('')+'|'+open.join(); if(key!==lastG){ lastG=key;
    if(land){ scene.remove(land); land.traverse(m=>{ if(m.isInstancedMesh) m.dispose(); }); } land=new THREE.Group(); const TN=mapId==='town'||mapId==='yard', SN=mapId==='snow', MN=mapId==='mine', PR=['barrels','trough','hay','boxes'], Lk={rock0:[],rock1:[],rock2:[],tree0:[],tree1:[],barrels:[],trough:[],hay:[],boxes:[],keg:[],pine:[],shroom0:[],shroom1:[],snowr0:[],snowr1:[],miner0:[],miner1:[]}, h=k=>{ const s=Math.sin(k*127.1+3.7)*43758.5; return s-Math.floor(s); };
    g.forEach((v,k)=>{ if(!v||v===3||v>4||(v===2&&open.includes(k))) return; const x=k%N,y=k/N|0,a=h(k); if(v===4) Lk.keg.push(put(x,0,y,(a-.5)*.8,1.04)); else if(v===1&&TN) Lk[PR[a*4|0]].push(put(x,0,y,(h(k+9)<.5?0:Math.PI/2)+(h(k+5)-.5)*.3,1)); else if(v===1) Lk[SN?'snowr'+(a*2|0):MN?'miner'+(a*2|0):'rock'+(a*3|0)].push(put(x,0,y,Math.floor(h(k+9)*8)*.785,1.02,.90+h(k+5)*.22)); else Lk[SN?'pine':(MN?'shroom':'tree')+(a*2|0)].push(put(x+(h(k+3)-.5)*.12,0,y+(h(k+4)-.5)*.12,h(k+9)*6.28,SN||MN?.95:.80,.74+h(k+5)*.16)); });
    for(const n in Lk) if(Lk[n].length) scatter(land,n,Lk[n],.018); scene.add(land);
    ghosts.forEach(m=>scene.remove(m)); ghosts.clear(); for(const k of open){ const m=new THREE.Group(); lib[SN?'pine':(MN?'shroom':'tree')+(h(k)*2|0)].scene.traverse(o=>{ if(o.isMesh){ const e=new THREE.Mesh(o.geometry,toon({transparent:true,opacity:.30})); e.renderOrder=5; m.add(e); } }); m.position.set(k%N,0,k/N|0); m.scale.set(.86,.78,.86); m.rotation.y=h(k+9)*6.28; ghosts.set(k,m); scene.add(m); } }
  crates.forEach((m,k)=>{ if(!box.includes(k)){ scene.remove(m); crates.delete(k); } });
  for(const k of box) if(!crates.has(k)){ const m=solid('crate',.018); m.position.set(k%N,0,k/N|0); m.scale.setScalar(.86); m.rotation.y=.25; crates.set(k,m); scene.add(m); }
  crates.forEach((m,k)=>m.scale.setScalar(k===gold?1.12:.86)); if(gold>=0&&box.includes(gold)){ const h=goldM(); h.position.set(gold%N,0,gold/N|0); scene.add(h); } else if(halo) scene.remove(halo);
}
function solid(n,o=.014,opt={}){ const g=new THREE.Group(); lib[n].scene.traverse(m=>{ if(m.isMesh){ const a=new THREE.Mesh(m.geometry,toon(opt)); a.name=m.name; a.castShadow=!o; g.add(a); if(o){ const b=new THREE.Mesh(slim(m.geometry),ink({w:o,fog:opt.fog!==false})); b.name=m.name; b.castShadow=true; g.add(b); if(m.morphTargetInfluences){ a.morphTargetInfluences=[0]; b.morphTargetInfluences=a.morphTargetInfluences; } } } }); return g; }

/* ---------- 迷雾 ---------- */
let fogD,fogT,fogC,fogTex; function allocFog(H){ if(fogTex) fogTex.dispose(); fogD=new Uint8Array(N*H*4); fogT=new Float32Array(N*H*2); fogC=new Float32Array(N*H*2); fogTex=new THREE.DataTexture(fogD,N,H,THREE.RGBAFormat); fogTex.magFilter=fogTex.minFilter=THREE.LinearFilter; fogTex.needsUpdate=true; FOG.tex.value=fogTex; FOG.on.value=1; FOG.N.value.set(N,H); }
export function setFog(lit,storm){ for(let k=0;k<N*BH;k++){ fogT[k*2]=lit(k%N,k/N|0)?1:0; fogT[k*2+1]=storm(k%N,k/N|0)?1:0; } }
function stepFog(dt){ const a=1-Math.exp(-dt*9); let ch=false; for(let i=0;i<fogC.length;i++){ const d=fogT[i]-fogC[i]; if(Math.abs(d)>.002){ fogC[i]+=d*a; ch=true; } } if(ch){ for(let k=0;k<N*BH;k++){ fogD[k*4]=fogC[k*2]*255; fogD[k*4+1]=fogC[k*2+1]*255; } fogTex.needsUpdate=true; } }

/* ---------- 角色 ---------- */
export class Unit{
  constructor(c,w,{team=0,par=scene,fog=true,ghost=false,fin=0}={}){
    this.c=c; this.w=w; this.fin=fin; this.cls={colt:'colt',ricochet:'colt',bow:'bow',axe:'axe'}[w]||'long'; this.sp=0; this.away=0; this.g=new THREE.Group(); this.turn=new THREE.Group(); this.g.add(this.turn); this.par=par; this.mats=[];
    const o=SK.clone(lib[c].scene), k=c==='rider'?.70:.80; o.scale.setScalar(k); this.o=o; this.turn.add(o); this.k=k;
    const opt=ghost?{transparent:true,opacity:.45,fog}:{fog}, mat=this.mat=toon(opt), im=ink({w:.017,fog}), add=[]; this.mats.push(mat);
    o.traverse(m=>{ if(!m.isMesh) return; m.material=mat; m.castShadow=false; m.frustumCulled=false; if(ghost) return; const e=m.isSkinnedMesh?new THREE.SkinnedMesh(slim(m.geometry),im):new THREE.Mesh(slim(m.geometry),im); e.castShadow=true; if(m.isSkinnedMesh) e.bind(m.skeleton,m.bindMatrix); e.frustumCulled=false; add.push([m.parent,e]); }); add.forEach(([p,e])=>p.add(e));
    this.arm=()=>{ const ar=this.ar, k=fin&&lib[w+fin]?w+fin:w; if(this.wp) this.wp.removeFromParent(); this.wp=solid(k,ghost?0:.013,{...opt,gloss:w==='bow'?0:.4}); if(ghost) this.wp.traverse(m=>m.castShadow=false); this.wm=this.wp.children[0].material; if(w==='gatling'){ this.spin=this.wp.children.filter(m=>m.name==='spin'); for(const m of this.wp.children) if(m.material.uniforms.uFlash) m.material=this.wm; } o.getObjectByName('weapon').add(this.wp); if(ar) this.wp.add(ar); if(k!==w&&par===scene) this.wp.scale.setScalar(1.22); }; // 棋盤上人很小，有造型的武器畫大一點（只影響外觀）
    this.arm(); if(fin&&!lib[w+fin]) loadSkins(w).then(()=>{ if(!this.gone) this.arm(); },()=>{}); this.head=o.getObjectByName('head'); this.hat=o.getObjectByName('hat');
    if(w==='bow'){ this.ar=solid('arrow',.010,{fog}); this.ar.visible=false; this.wp.add(this.ar); }
    this.base=new THREE.Group(); const bg=geo('base'); const bm=toon({fog,color:TEAM[team]}); this.base.add(new THREE.Mesh(bg,bm)); if(!ghost) this.base.add(new THREE.Mesh(bg,ink({w:.022,fog}))); this.base.scale.set(.96,.9,.96); this.g.add(this.base); o.position.y=.075;
    this.mx=new THREE.AnimationMixer(o); this.acts={}; this.cur=null; this.yaw=this.yt=0; this.flash=0; this.set='idle'; this.play('idle'); this.mx.update(Math.random()*2); par.add(this.g); this.hatOn=true; this.y0=0;
  }
  act(n){ return this.acts[n]??=(()=>{ const a=this.mx.clipAction(THREE.AnimationClip.findByName(this.c==='rider'?clips.rider:clips.std,n+'_'+this.cls)); return a; })(); }
  play(n,once=false,fade=.12,sp=1){ if(n==='shoot') this.sp=34; const a=this.act(n); if(this.cur===a&&!once) return a; a.reset(); a.setLoop(once?THREE.LoopOnce:THREE.LoopRepeat,Infinity); a.clampWhenFinished=true; a.timeScale=sp; a.play(); if(this.cur&&this.cur!==a) a.crossFadeFrom(this.cur,fade,false); this.cur=a; this.set=n; this.once=once; return a; }
  face(dx,dz){ if(dx||dz) this.yt=Math.atan2(dx,dz); }
  rest(){ // 站定时别把背对着镜头
    let y=Math.atan2(Math.sin(this.yt),Math.cos(this.yt)); const m=.95; if(Math.abs(y)>m) this.yt=Math.sign(y||1)*m; }
  place(x,z){ this.g.position.set(x,0,z); }
  setHat(on){ this.hatOn=on; this.hat.visible=on; }
  tick(dt){ this.mx.update(dt); if(this.once&&this.cur.time>=this.cur.getClip().duration-.001&&this.set!=='die') this.play('idle',false,.18);
    let d=this.yt-this.yaw; d=Math.atan2(Math.sin(d),Math.cos(d)); this.yaw+=d*(1-Math.exp(-dt*13)); this.turn.rotation.y=this.yaw;
    if(this.par===scene&&this.set!=='die') this.head.rotateX(-.30*Math.max(0,Math.cos(this.yaw))*(this.set==='run'?.5:1)); // 抬头，帽檐下看得见脸
    if(this.spin){ this.sp*=Math.exp(-dt*1.7); this.ra=(this.ra||0)+dt*(this.sp+(this.par===scene?0:.7)); turnBarrels(this.spin,this.ra); }
    if(this.w==='axe'){ const s=this.set==='shoot'&&this.par===scene?this.cur.time/this.cur.getClip().duration:0, on=!this.away&&!(s>.33&&s<.90); if(on&&!this.wp.visible) this.grow=.01; this.wp.visible=on; if(this.grow<1){ this.grow=Math.min(1,this.grow+dt*7); this.wp.scale.setScalar(this.grow); } } // 丟出去的時候手上沒有斧頭
    if(this.w==='bow'){ const s=this.set==='shoot'?this.cur.time/this.cur.getClip().duration:0, k=s>.08&&s<.31?ease((s-.08)/.2>1?1:(s-.08)/.2):0; this.wp.children[0].morphTargetInfluences[0]=k; this.ar.visible=s>.02&&s<.31; this.ar.position.z=.34-.24*k; }
    if(this.flash>0){ this.flash=Math.max(0,this.flash-dt*5); this.mat.uniforms.uFlash.value.w=this.wm.uniforms.uFlash.value.w=this.flash; } }
  hit(c=0xffffff){ const q=new THREE.Color(c); for(const m of [this.mat,this.wm]) m.uniforms.uFlash.value.set(q.r,q.g,q.b,1); this.flash=1; }
  top(){ return new V3(this.g.position.x,this.g.position.y+({rider:1.62,bear:1.60,magic:1.66}[this.c]||1.52)*this.g.scale.y,this.g.position.z); }
  muzzle(){ this.turn.updateWorldMatrix(true,true); return this.wp.localToWorld(new V3(0,.1,{colt:.75,rifle:1.15,shotgun:.9,bow:.3,gatling:.95,ricochet:.78,axe:.3}[this.w])); }
  veil(on){ if(this.vl===on) return; this.vl=on; const k=on?.42:1; for(const m of [this.mat,this.wm]){ m.uniforms.uOp.value=k; m.transparent=on; m.needsUpdate=true; } } // 隱身斗篷：自己看到的是半透明
  drop(){ this.gone=true; this.par.remove(this.g); this.mx.stopAllAction(); this.g.traverse(m=>{ if(m.isSkinnedMesh) m.skeleton.dispose(); }); }
}

/* ---------- 地面标记 ---------- */
const TX={}; const tex=(n,f)=>TX[n]??=cv(128,128,f);
const T={
 cell:()=>tex('cell',g=>{ g.fillStyle='#ffffff88'; rr(g,7,7,114,114,22); g.fill(); g.lineWidth=7; g.strokeStyle='#fff'; g.stroke(); }),
 // 走路：實心藍磚加白邊和白點；開槍：空心紅色角框。形狀不同，疊在一起也分得出來
 walk:()=>tex('walk',g=>{ rr(g,13,13,102,102,24); g.fillStyle='#1fa2ff'; g.fill(); g.lineWidth=11; g.strokeStyle='#0b3f9a'; g.stroke(); g.lineWidth=6; g.strokeStyle='#fff'; g.stroke(); }),
 gold:()=>tex('gold',g=>{ rr(g,13,13,102,102,24); g.fillStyle='#ffc21a'; g.fill(); g.lineWidth=11; g.strokeStyle='#7a4a00'; g.stroke(); g.lineWidth=6; g.strokeStyle='#fff'; g.stroke(); }),
 pip:()=>tex('pip',g=>{ g.beginPath(); g.arc(64,64,15,0,7); g.fillStyle='#fff'; g.fill(); }),
 frame:()=>tex('frame',g=>{ g.lineCap='round'; g.lineJoin='round'; for(const [w,c] of [[19,'#4a0a18'],[10,'#ff3a3a']]){ g.lineWidth=w; g.strokeStyle=c; for(const [x,y] of [[0,0],[1,0],[0,1],[1,1]]){ const X=x?118:10,Y=y?118:10,a=x?-1:1,b=y?-1:1; g.beginPath(); g.moveTo(X+a*26,Y); g.lineTo(X,Y); g.lineTo(X,Y+b*26); g.stroke(); } } }),
 dot:()=>tex('dot',g=>{ g.beginPath(); g.arc(64,64,34,0,7); g.fillStyle='#1d1030'; g.fill(); g.beginPath(); g.arc(64,64,27,0,7); g.fillStyle='#fff'; g.fill(); g.beginPath(); g.arc(56,54,8,0,7); g.fillStyle='#ffffff'; g.fill(); }),
 bad:()=>tex('bad',g=>{ g.beginPath(); g.arc(64,64,42,0,7); g.fillStyle='#1d1030'; g.fill(); g.beginPath(); g.arc(64,64,34,0,7); g.fillStyle='#ff8a1f'; g.fill(); g.fillStyle='#1d1030'; rr(g,56,38,16,32,7); g.fill(); g.beginPath(); g.arc(64,83,8.5,0,7); g.fill(); }),
 from:()=>tex('from',g=>{ g.beginPath(); g.moveTo(14,64); g.lineTo(82,16); g.lineTo(66,64); g.lineTo(82,112); g.closePath(); g.lineJoin='round'; g.lineWidth=14; g.strokeStyle='#1d1030'; g.stroke(); g.fillStyle='#ff3a24'; g.fill(); }),
 ring:()=>tex('ring',g=>{ g.lineWidth=17; g.strokeStyle='#1d1030'; rr(g,12,12,104,104,26); g.stroke(); g.lineWidth=9; g.strokeStyle='#fff'; g.stroke(); }),
 aim:()=>tex('aim',g=>{ for(const [w,c] of [[19,'#1d1030'],[10,'#ff3a24']]){ g.lineWidth=w; g.strokeStyle=c; g.lineCap='round'; g.beginPath(); g.arc(64,64,38,0,7); g.moveTo(64,10); g.lineTo(64,40); g.moveTo(64,88); g.lineTo(64,118); g.moveTo(10,64); g.lineTo(40,64); g.moveTo(88,64); g.lineTo(118,64); g.stroke(); } }),
 q:()=>tex('q',g=>{ g.font='900 112px "Noto Sans TC",sans-serif'; g.textAlign='center'; g.textBaseline='middle'; g.lineWidth=20; g.lineJoin='round'; g.strokeStyle='#1d1030'; g.strokeText('?',64,68); g.fillStyle='#fff'; g.fillText('?',64,68); }),
 puff:()=>tex('puff',g=>{ const r=g.createRadialGradient(56,52,6,64,64,60); r.addColorStop(0,'#fff'); r.addColorStop(.72,'#fffffff0'); r.addColorStop(.9,'#ffffff40'); r.addColorStop(1,'#ffffff00'); g.fillStyle=r; g.fillRect(0,0,128,128); }),
 star:()=>tex('star',g=>{ g.translate(64,64); for(const [s,c] of [[62,'#ff8a1f'],[46,'#ffe45c'],[26,'#ffffff']]){ g.beginPath(); for(let i=0;i<16;i++){ const a=i*Math.PI/8,r=i%2?s*.42:s*(i%4?.8:1); g.lineTo(Math.cos(a)*r,Math.sin(a)*r); } g.fillStyle=c; g.fill(); } }),
 glow:()=>tex('glow',g=>{ const r=g.createRadialGradient(64,64,2,64,64,64); r.addColorStop(0,'#ffffffcc'); r.addColorStop(.35,'#ffffff55'); r.addColorStop(1,'#ffffff00'); g.fillStyle=r; g.fillRect(0,0,128,128); }),
 bird:()=>tex('bird',g=>{ g.fillStyle='#000'; g.beginPath(); g.moveTo(64,34); g.quadraticCurveTo(40,20,4,46); g.quadraticCurveTo(34,44,54,62); g.lineTo(50,92); g.lineTo(64,84); g.lineTo(78,92); g.lineTo(74,62); g.quadraticCurveTo(94,44,124,46); g.quadraticCurveTo(88,20,64,34); g.fill(); }),
 dash:()=>tex('dash',g=>{ g.fillStyle='#fff'; rr(g,16,34,96,60,24); g.fill(); }) };
let marks=new THREE.Group(), pulse=[]; const flat=new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2);
export function setMarks(L){ // L: [{x,y,k:'cell',c,o,s,up}]
  scene.remove(marks); marks.traverse(m=>{ if(m.material) m.material.dispose(); if(m.isInstancedMesh) m.dispose(); }); marks=new THREE.Group(); pulse=[]; const by={};
  for(const a of L){ if(a.up){ const s=new THREE.Sprite(new THREE.SpriteMaterial({map:T[a.k](),color:a.c??0xffffff,transparent:true,opacity:a.o??1,depthTest:false})); s.position.set(a.x,a.up,a.y); if(a.rot!==undefined) s.material.rotation=a.rot; s.scale.setScalar(a.s??1); s.renderOrder=20; marks.add(s); if(a.p) pulse.push([s,a.s??1]); continue; } (by[[a.k,a.c,a.o??1,a.z??0]]??=[]).push(a); }
  for(const q in by){ const A=by[q],a=A[0], m=new THREE.InstancedMesh(flat,new THREE.MeshBasicMaterial({map:T[a.k](),color:a.c??0xffffff,transparent:true,opacity:a.o??1,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2}),A.length); A.forEach((b,i)=>m.setMatrixAt(i,new THREE.Matrix4().compose(new V3(b.x,.015+(b.z??0)*.004,b.y),new THREE.Quaternion(),new V3(b.s??1,1,b.s??1)))); m.renderOrder=1+(a.z??0); m.frustumCulled=false; marks.add(m); }
  scene.add(marks); }
let ringG=null, ringR='';
export function setRing(e){ const key=e?e.join():''; if(key===ringR) return; ringR=key; if(ringG){ scene.remove(ringG); ringG=null; } if(!e) return; ringG=new THREE.Group(); const [ex,ez]=[e[0]+.5,e[1]+.5], cz=BH>>1, L=[]; for(let t=-ex+.25;t<ex;t+=.5) L.push([t,-ez,0],[t,ez,0]); for(let t=-ez+.25;t<ez;t+=.5) L.push([-ex,t,1],[ex,t,1]); const m=new THREE.InstancedMesh(flat,new THREE.MeshBasicMaterial({map:T.dash(),color:0xff7a1f,transparent:true,opacity:.95,depthWrite:false}),L.length); L.forEach(([x,z,a],i)=>m.setMatrixAt(i,new THREE.Matrix4().compose(new V3(7+x,.02,cz+z),new THREE.Quaternion().setFromAxisAngle(UPV,a*Math.PI/2),new V3(.46,1,.15)))); m.frustumCulled=false; m.renderOrder=2; ringG.add(m); scene.add(ringG); }

/* ---------- 時間模式：瞄準線、炸藥範圍 ---------- */
let aimG=null, aimK=''; const aimMat=[0,1].map(h=>new THREE.MeshBasicMaterial({color:h?0xff1f2f:0xff9a4a,transparent:true,opacity:.5,depthWrite:false}));
export function setAims(L){ const k=JSON.stringify(L); if(k===aimK) return; aimK=k; if(aimG) scene.remove(aimG); aimG=null; if(!L.length) return; aimG=new THREE.Group(); for(const a of L){ const m=new THREE.Mesh(flat,aimMat[a.hot?1:0]); m.renderOrder=5; if(a.box){ m.position.set(a.x1,.05,a.y1); m.scale.set(a.box,1,a.box); } else { const dx=a.x1-a.x0,dy=a.y1-a.y0,l=Math.hypot(dx,dy); m.position.set(a.x0+dx*(.5+.25/l),.05,a.y0+dy*(.5+.25/l)); m.rotation.y=Math.atan2(dx,dy); m.scale.set(a.hot?.42:.2,1,l+.5); } aimG.add(m); } scene.add(aimG); }

/* ---------- 視野外圈 ---------- 只畫最外面那一圈的淡虛線，裡面被岩石擋住的小洞不畫 */
let sightM=null, sightK='';
export function setSight(lit){ const L=[]; for(let k=0;k<N*BH;k++) L.push(lit&&lit(k%N,k/N|0)?1:0); const key=L.join(''); if(key===sightK) return; sightK=key; if(sightM){ scene.remove(sightM); sightM.material.dispose(); sightM.dispose(); sightM=null; } if(!key.includes('1')||!key.includes('0')) return;
  const A=N+2, AH=BH+2, out=new Uint8Array(A*AH), q=[0], on=(x,y)=>x>=0&&y>=0&&x<N&&y<BH&&L[y*N+x]; out[0]=1; while(q.length){ const c=q.pop(),x=c%A,y=c/A|0; for(const [a,b] of [[1,0],[-1,0],[0,1],[0,-1]]){ const u=x+a,v=y+b,k=v*A+u; if(u<0||v<0||u>=A||v>=AH||out[k]||on(u-1,v-1)) continue; out[k]=1; q.push(k); } }
  const E=[]; for(let y=0;y<BH;y++) for(let x=0;x<N;x++) if(L[y*N+x]) for(const [a,b] of [[1,0],[-1,0],[0,1],[0,-1]]) if(out[(y+b+1)*A+x+a+1]) for(const t of [-.333,0,.333]) E.push([x+a*.5+(a?0:t),y+b*.5+(b?0:t),a?1:0]);
  sightM=new THREE.InstancedMesh(flat,new THREE.MeshBasicMaterial({map:T.dash(),color:0xffffff,transparent:true,opacity:.82,depthWrite:false}),E.length); E.forEach(([x,z,v],i)=>sightM.setMatrixAt(i,new THREE.Matrix4().compose(new V3(x,.018,z),new THREE.Quaternion().setFromAxisAngle(UPV,v*Math.PI/2),new V3(.24,1,.14)))); sightM.frustumCulled=false; sightM.renderOrder=2; scene.add(sightM); }

/* ---------- 特效 ---------- */
const run=new Set(); let shake=0, hold=0, kick=0;
export function punch(ms,sh=.15,k=1){ if(calm) return; hold=Math.max(hold,ms); shake=Math.max(shake,sh); kick=Math.max(kick,k); }
export const tween=(ms,f)=>new Promise(r=>{ if(calm) ms=Math.min(ms,80); const o={t:0,ms,f,r}; run.add(o); f(0); });
const spr=(k,c,s,p,ro=22)=>{ const m=new THREE.Sprite(new THREE.SpriteMaterial({map:T[k](),color:c,transparent:true,depthWrite:false})); m.position.copy(p); m.scale.setScalar(s); m.renderOrder=ro; scene.add(m); return m; };
const kill=m=>{ scene.remove(m); m.material?.dispose?.(); };
export function puffs(p,n=6,c=0xffe2b0,s=.35,sp=.5,ms=480){ if(calm) n=Math.min(n,2); for(let i=0;i<n;i++){ const a=i/n*6.28+Math.random(), v=new V3(Math.cos(a)*sp,.25+Math.random()*.4,Math.sin(a)*sp).multiplyScalar(.6+Math.random()*.7), m=spr('puff',c,s,p); const q=p.clone(), z=s*(.6+Math.random()*.7); tween(ms*(.7+Math.random()*.5),k=>{ m.position.copy(q).addScaledVector(v,1-(1-k)**2); m.scale.setScalar(z*(.6+k*.9)); m.material.opacity=1-k**2; }).then(()=>kill(m)); } }
export function chips(p,n=8,c=0xffd23f){ if(calm) return; const mt=new THREE.MeshBasicMaterial({color:c}), g=new THREE.BoxGeometry(.07,.07,.07); for(let i=0;i<n;i++){ const m=new THREE.Mesh(g,mt); m.position.copy(p); scene.add(m); const v=new V3((Math.random()-.5)*3,1.5+Math.random()*2,(Math.random()-.5)*3); tween(520,k=>{ const t=k*.52; m.position.set(p.x+v.x*t,p.y+v.y*t-5.5*t*t,p.z+v.z*t); m.rotation.set(k*9,k*7,0); m.scale.setScalar(1-k*k); }).then(()=>scene.remove(m)); } }
export async function shotFx(from,to,w){ const f=spr('star',0xffffff,.1,from); f.material.rotation=Math.random()*6; tween(150,k=>{ f.scale.setScalar((w==='colt'?.7:1.05)*(.5+Math.sin(Math.PI*k)*.6)); f.material.opacity=1-k**3; }).then(()=>kill(f)); puffs(from,w==='shotgun'?6:3,0xf4f0ff,.26,.35,420); shake=Math.max(shake,w==='colt'?.05:.11);
  const L=w==='shotgun'?[-.16,-.05,.06,.17]:[0], d=to.clone().sub(from), len=d.length(), side=new V3(-d.z,0,d.x).normalize(), g=new THREE.CylinderGeometry(1,1,1,6).rotateX(Math.PI/2); const ms=clamp(len*30,90,260);
  await Promise.all(L.map(o=>{ const m=new THREE.Mesh(g,new THREE.MeshBasicMaterial({color:0xfff4b8})), e=to.clone().addScaledVector(side,o*len*.55); scene.add(m); const r=w==='rifle'?.045:.034; return tween(ms,k=>{ const h=Math.min(1,k*1.25),t=clamp(k*1.25-.35,0,1), a=from.clone().lerp(e,t), b=from.clone().lerp(e,h); m.position.copy(a).lerp(b,.5); m.lookAt(b); m.scale.set(r,r,Math.max(.02,a.distanceTo(b))); }).then(()=>{ scene.remove(m); m.material.dispose(); }); })); g.dispose(); }
// 加特林的槍管繞著軸心轉（軸心高度要和 tools/props.py 的 GATC × 匯出比例一樣）
const AXIS=.095*1.16; function turnBarrels(L,a){ for(const m of L){ m.rotation.z=a; m.position.set(AXIS*Math.sin(a),AXIS-AXIS*Math.cos(a),0); } }
/* 一槍打很多人的武器。segs 是子彈飛過的線段 [x0,y0,x1,y1]（格子座標），on(事件名) 用來放音效；打中的那一刻就結束等待，斧頭飛回來不用等 */
const streak=(c,r=1)=>{ const m=new THREE.Mesh(new THREE.CylinderGeometry(r,r*.35,1,6).rotateX(Math.PI/2),new THREE.MeshBasicMaterial({color:c})); scene.add(m); return m; }, lay=(m,a,b,w)=>{ m.visible=a.distanceTo(b)>.02; m.position.copy(a).lerp(b,.5); m.lookAt(b); m.scale.set(w,w,Math.max(.02,a.distanceTo(b))); }, rid=m=>{ scene.remove(m); m.geometry.dispose(); m.material.dispose(); };
export async function multiFx(w,from,segs,{on=()=>{},u=null}={}){ const P=(x,y,h=.62)=>new V3(x,h,y); if(!segs.length){ puffs(from,4,0xf4f0ff,.3,.4); return; }
  if(w==='gatling'){ on('fire'); const n=calm?3:18, gap=30, fly=110, B=Array.from({length:n},(_,i)=>{ const q=segs[[0,1,0,2][i%4]]||segs[0]; return {at:i*gap,e:P(q[2]+(Math.random()-.5)*.5,q[3]+(Math.random()-.5)*.5,.35+Math.random()*.5),m:streak(i%3?0xffe23a:0xff7a1f)}; }), f=spr('star',0xffffff,.5,from); for(const b of B) b.m.visible=false; let k0=-1; shake=Math.max(shake,.13);
    await tween(n*gap+fly,k=>{ const t=k*(n*gap+fly), i=Math.min(n-1,t/gap|0); if(i!==k0&&t<n*gap){ k0=i; f.material.rotation=Math.random()*6; f.scale.setScalar(.5+Math.random()*.6); shake=Math.max(shake,.07); if(i%3===0) puffs(from,1,0xf4f0ff,.24,.3,380); if(i%2) chips(from,1,0xffc21f); } f.visible=t<n*gap; for(const b of B){ const h=(t-b.at)/fly; if(h<0) continue; if(h>=1){ if(!b.d){ b.d=1; b.m.visible=false; puffs(b.e.clone().setY(.15),1,0xffe2b0,.3,.35,360); } continue; } lay(b.m,from.clone().lerp(b.e,clamp(h*1.3-.4,0,1)),from.clone().lerp(b.e,Math.min(1,h*1.2)),.072); } }); B.forEach(b=>rid(b.m)); kill(f); return; }
  if(w==='ricochet'){ on('fire'); const f=spr('star',0xffffff,.1,from); tween(150,k=>{ f.scale.setScalar(.9*(.5+Math.sin(Math.PI*k)*.6)); f.material.opacity=1-k**3; }).then(()=>kill(f)); puffs(from,3,0xbffff0,.26,.35,420); shake=Math.max(shake,.05);
    const ball=(a,b,c)=>{ const m=new THREE.Mesh(new THREE.SphereGeometry(.115,12,8),new THREE.MeshBasicMaterial({color:c})), h=spr('glow',c,.8,a), t=streak(c), L=a.distanceTo(b); scene.add(m); return tween(clamp(L*62,80,300),k=>{ const p=a.clone().lerp(b,k); m.position.copy(p); h.position.copy(p); lay(t,a.clone().lerp(b,Math.max(0,k-.9/Math.max(L,.5))),p,.075); }).then(()=>{ rid(m); rid(t); kill(h); puffs(b,3,c,.24,.5,360); }); };
    const [a0,b0,a1,b1]=segs[0], l=Math.max(Math.abs(a1-a0),Math.abs(b1-b0))||1, d=[(a1-a0)/l,(b1-b0)/l], more=segs.length>1, hit=more?P(a1+d[0]*.42,b1+d[1]*.42):P(a1,b1); await ball(from,hit,0xff8a2a); if(!more) return;
    on('bounce'); shake=Math.max(shake,.12); const s=spr('star',0xffffff,.1,hit); tween(200,k=>{ s.scale.setScalar(1.5*(.4+Math.sin(Math.PI*k)*.6)); s.material.opacity=1-k**3; }).then(()=>kill(s)); chips(hit,10,0xffd23f);
    await Promise.all(segs.slice(1).map((q,i)=>ball(hit,P(q[2],q[3]),i?0x35e0c0:0xffd23f))); return; }
  // 飛斧
  const g=new THREE.Group(), m=solid('axe',.014,{gloss:.4}); m.position.z=-.62; const sp=new THREE.Group(); sp.add(m); const tilt=new THREE.Group(); tilt.rotation.z=.95; tilt.add(sp); g.add(tilt); const tr=streak(0xffffff); tr.material.transparent=true; tr.material.opacity=.55; g.scale.setScalar(1.45); scene.add(g); let t0=0; if(u) u.away++; const back=()=>{ if(u) u.away--; }, go=(a,b,ms,up)=>tween(ms,k=>{ const p=a.clone().lerp(b,k); p.y+=up*4*k*(1-k); g.position.copy(p); lay(tr,a.clone().lerp(b,Math.max(0,k-.35)).setY(p.y-.05),p,.10); g.rotation.y=Math.atan2(b.x-a.x,b.z-a.z); sp.rotation.x=t0+k*ms*.026; }).then(()=>{ t0+=ms*.026; }); on('fire');
  let p=from; for(let i=0;i<segs.length;i++){ const q=P(segs[i][2],segs[i][3],.75), L=p.distanceTo(q); await go(p,q,clamp(L*68,110,320),.10+L*.03); if(i||segs.length>1){ on('hop',i); shake=Math.max(shake,.08+.05*i); } chips(q,6,0xdfe9f5); p=q; }
  (async()=>{ const L=p.distanceTo(from); await go(p,u?u.g.position.clone().setY(.8):from,clamp(L*60,120,420),.3+L*.10); rid2(g); rid(tr); back(); })(); }
const rid2=g=>{ scene.remove(g); g.traverse(m=>m.material?.dispose?.()); };
export async function arrowFx(from,to){ const m=solid('arrow',.012); m.scale.setScalar(1.15); scene.add(m); const d=from.distanceTo(to), hgt=.35+d*.22, P=k=>from.clone().lerp(to,k).setY(lerp(from.y,to.y,k)+4*hgt*k*(1-k)); await tween(clamp(d*85,220,460),k=>{ m.position.copy(P(k)); m.lookAt(P(k+.03)); }); scene.remove(m); }
export async function ropeFx(a,b,back=false){ const mt=toon({color:0xffd980,vc:false}), im=ink({w:.018,vc:false}); let m=null,n=null; const draw=k=>{ if(m){ scene.remove(m,n); m.geometry.dispose(); } const e=a.clone().lerp(b,k), mid=a.clone().lerp(e,.5); mid.y+=.7*(1-k)+.12; const pts=new THREE.QuadraticBezierCurve3(a,mid,e).getPoints(14), r=.30*(.5+k*.5), t=performance.now()/90; for(let i=0;i<=14;i++){ const q=i/14*6.28+t; pts.push(new V3(e.x+Math.cos(q)*r,e.y+.05*Math.sin(q*2),e.z+Math.sin(q)*r)); } const g=new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts),60,.032,5); m=new THREE.Mesh(g,mt); n=new THREE.Mesh(g,im); scene.add(m,n); }; await tween(330,draw); return {pull:(p,q)=>{ a=p; b=q; draw(1); },end:()=>{ scene.remove(m,n); m.geometry.dispose(); }}; }
export async function bombFx(from,to){ const m=solid('bomb',.016); m.scale.setScalar(.75); scene.add(m); const s=spr('star',0xffffff,.4,from); await tween(520,k=>{ const p=from.clone().lerp(to,k); p.y=lerp(from.y,.1,k)+6*k*(1-k); m.position.copy(p); m.rotation.set(k*9,0,k*5); s.position.set(p.x+.1,p.y+.55,p.z); s.scale.setScalar(.3+.15*Math.sin(k*60)); }); scene.remove(m); kill(s); }
export async function boomFx(p){ shake=.42; const c=p.clone().setY(.5), S=[[0xffffff,1.0],[0xffd23f,1.55],[0xff6a1f,1.95]].map(([col,r],i)=>{ const m=new THREE.Mesh(new THREE.IcosahedronGeometry(1,3),new THREE.MeshBasicMaterial({color:col,transparent:true,depthWrite:false})); m.position.copy(c); m.renderOrder=24-i; scene.add(m); return [m,r]; }); puffs(c,12,0x6b5a78,.9,1.7,900); puffs(c,10,0xffa03a,.7,1.5,560); chips(c,14,0xe8703a);
  await tween(420,k=>S.forEach(([m,r],i)=>{ m.scale.setScalar(r*(1-(1-k)**3)*(1-i*.02)); m.material.opacity=clamp(1.3-k*1.4-i*.05,0,1); })); S.forEach(([m])=>kill(m)); }
export async function hatFx(u){ if(!u.hatOn) return; u.turn.updateWorldMatrix(true,true); const h=u.hat, p=new V3(),q=new THREE.Quaternion(),s=new V3(); h.matrixWorld.decompose(p,q,s); const m=new THREE.Group(); h.children.forEach(c=>{ if(!c.isMesh&&!c.children.length) return; m.add(c.clone()); }); m.position.copy(p); m.quaternion.copy(q); m.scale.copy(s); scene.add(m); u.setHat(false); const sx=Math.random()<.5?-1:1, q0=q.clone(), ax=new V3(.4,0,-sx).normalize(); tween(900,k=>{ m.position.set(p.x+sx*1.1*k,p.y+3.4*k-4.4*k*k,p.z+.35*k); m.quaternion.copy(new THREE.Quaternion().setFromAxisAngle(ax,k*10)).multiply(q0); m.scale.copy(s).multiplyScalar(k>.8?(1-k)*5:1); }).then(()=>scene.remove(m)); }

/* ---------- 大事件 ---------- */
let soonG=null, soonK='', warnM=null; const wood=()=>toon({color:0x8f4a1c,vc:false,fog:false}), iron=()=>toon({color:0xc3d2e6,vc:false,fog:false,gloss:.4});
export function setSoon(n){ const key=n?JSON.stringify(n):''; if(key===soonK) return; soonK=key; if(soonG){ scene.remove(soonG); soonG.traverse(m=>{ m.geometry&&m.geometry!==flat&&m.geometry.dispose(); m.material?.dispose?.(); }); soonG=null; warnM=null; } twS=null; if(!n||n.k==='noon') return; const g=soonG=new THREE.Group();
  if(n.k==='twist'){ const c=n.c[0]; warnM=new THREE.MeshBasicMaterial({color:0x8a4bff,transparent:true,opacity:.4,depthWrite:false}); const m=new THREE.Mesh(flat,warnM), e=new THREE.Mesh(flat,new THREE.MeshBasicMaterial({map:T.ring(),color:0xb98aff,transparent:true,depthWrite:false})); m.scale.setScalar(WC.TWIST*2+1); e.scale.setScalar(WC.TWIST*2+1.1); m.renderOrder=e.renderOrder=3; m.position.set(c%N,.03,c/N|0); e.position.set(c%N,.035,c/N|0); twS=funnel(); twS.position.set(c%N,0,c/N|0); twS.scale.setScalar(.45); g.add(m,e,twS); }
  else if(n.k==='train'){ const L=31, rail=mapId==='yard'?0:1, tie=new THREE.InstancedMesh(new THREE.BoxGeometry(1.0,.05,.20),wood(),L*2); for(let i=0;i<L*2;i++) tie.setMatrixAt(i,put(0,.03,(i-L)*.5,0,1)); tie.frustumCulled=false; if(rail) g.add(tie); if(rail) for(const x of [-.32,.32]){ const m=new THREE.Mesh(new THREE.BoxGeometry(.08,.09,L),iron()); m.position.set(x,.09,0); g.add(m); }
    warnM=new THREE.MeshBasicMaterial({color:0xff2a1a,transparent:true,opacity:.4,depthWrite:false}); const w=new THREE.Mesh(flat,warnM); w.scale.set(1,1,N); w.position.y=.02; w.renderOrder=2; g.add(w); { const E=WC.EDGE, s=n.v?1:-1, lo=Math.max(-E-.5,...[-.5-n.at]), hi=Math.min(E+.5,(n.v?N:BH)-.5-n.at); for(const [a,b] of [[lo,-.5],[.5,hi]]) if(b-a>.1){ for(const [c,l,o] of [[(a+b)/2,b-a,.24],[b<=-.5?a+.05:b-.05,.1,.9]]){ const m=new THREE.Mesh(flat,new THREE.MeshBasicMaterial({color:0xff2a1a,transparent:true,opacity:o,depthWrite:false})); m.scale.set(l,1,n.v?BH:N); m.position.set(s*c,.018,0); m.renderOrder=2; g.add(m); } } } /* 紅色帶：在這裡中槍會摔上鐵軌 */ g.position.set(n.v?n.at:7,0,n.v?BH>>1:n.at); g.rotation.y=n.v?0:Math.PI/2; }
  else { warnM=new THREE.MeshBasicMaterial({map:T.ring(),color:0xffd23f,transparent:true,depthWrite:false}); for(const c of n.c){ const m=new THREE.Mesh(flat,warnM), s=new THREE.Sprite(new THREE.SpriteMaterial({map:T.star(),transparent:true,depthTest:false})); m.position.set(c%N,.03,c/N|0); m.scale.setScalar(1.15); m.renderOrder=4; s.position.set(c%N,.55,c/N|0); s.scale.setScalar(n.k==='drop'?.8:.5); s.renderOrder=14; g.add(m,s); } }
  scene.add(g); }
/* 龍捲風：一圈一圈往上放大的漏斗 */
let twS=null; function funnel(){ const g=new THREE.Group(), c=mapId==='snow'?['#ffffff','#b9d2ff']:mapId==='mine'?['#c8f08a','#6fae3a']:['#ffdf9e','#c98a4a']; for(let i=0;i<9;i++){ const r=.16+i*i*.016+i*.05, m=new THREE.Mesh(new THREE.TorusGeometry(r,.075+i*.014,7,18,5.2),toon({color:c[i%2],vc:false,fog:false,transparent:true,opacity:.86})), k=new THREE.Mesh(m.geometry,ink({w:.022,vc:false,fog:false})); for(const q of [m,k]){ q.rotation.set(Math.PI/2+.10*Math.sin(i),0,i*1.3); const o=new THREE.Group(); o.add(q); o.position.y=.12+i*.27; o.ph=i; g.add(o); } } return g; }
function spinF(g,t){ for(const o of g.children){ o.rotation.y=-t*(13-o.ph*.7); o.position.x=Math.sin(t*5+o.ph*.55)*.05*o.ph; o.position.z=Math.cos(t*4+o.ph*.55)*.04*o.ph; } }
export async function twistFx(c,ms=1500){ const g=funnel(), x=c%N, y=c/N|0; scene.add(g); let n=0; await tween(ms,k=>{ spinF(g,k*ms/1000*1.3); g.scale.setScalar(Math.max(.01,1.15*Math.min(1,k*5)*Math.min(1,(1-k)*5))); g.position.set(x+Math.sin(k*9)*.5,0,y+Math.cos(k*7)*.4); shake=Math.max(shake,.13); if(k*14>n){ n++; puffs(new V3(x+(Math.random()-.5)*4,.15,y+(Math.random()-.5)*4),2,0xffe2b0,.6,1.0,600); } }); scene.remove(g); g.traverse(m=>{ m.geometry?.dispose(); m.material?.dispose?.(); }); }
export async function trainFx(n,onCell){ const g=new THREE.Group(); let z=0; for(const [k,l] of [['loco',2.5],['wagon',2.05],['wagon',2.05],['wagon',2.05]]){ const m=solid(k,.026,{fog:false}); m.position.z=z; if(z===0) m.position.z=0; g.add(m); z-=l; } const len=-z, a=-13, b=15+len+4; g.rotation.y=n.v?(n.d>0?0:Math.PI):(n.d>0?Math.PI/2:-Math.PI/2); scene.add(g); let cell=-1, sm=0;
  const P=u=>{ const q=n.d>0?u:14-u; return n.v?[n.at,q]:[q,n.at]; };
  await tween(1500,k=>{ const u=a+(b-a)*k, [x,y]=P(u); g.position.set(x,.10+Math.abs(Math.sin(u*3))*.03,y); if(u>-3&&u<17+len) shake=Math.max(shake,.16); const c=Math.floor(u+1); while(cell<c&&cell<14){ cell++; if(cell>=0){ const [i,j]=P(cell); onCell(i,j); puffs(new V3(i,.2,j),3,0xffe2b0,.5,1.1,520); } } if(u-sm>1.1){ sm=u; const [i,j]=P(u+.8); puffs(new V3(i,2.1,j),2,0xf4f0ff,.8,.5,800); } }); scene.remove(g); }
export async function fallFx(cells,big){ await Promise.all(cells.map(async(c,i)=>{ const m=solid('crate',.018,{fog:false}); m.scale.setScalar(big?1.12:.86); m.rotation.y=.25; scene.add(m); const x=c%N,y=c/N|0; await tween(420+i*70,k=>m.position.set(x,9*(1-k*k),y)); scene.remove(m); puffs(new V3(x,.15,y),9,0xffe2b0,.5,1.1,560); chips(new V3(x,.5,y),big?14:6); shake=Math.max(shake,big?.22:.12); })); }

/* ---------- 风沙颗粒 ---------- */
let dust=null; const DN=90;
function stepDust(t){ if(!dust){ dust=[]; const mt=new THREE.SpriteMaterial({map:T.puff(),color:0xffd39a,transparent:true,opacity:.34,depthWrite:false}); for(let i=0;i<DN;i++){ const s=new THREE.Sprite(mt); s.renderOrder=12; s.visible=false; scene.add(s); dust.push([s,Math.random()*N,Math.random(),Math.random()]); } }
  dust[0][0].material.color.setHex(DUSTC[mapId]||0xffd39a); for(const [s,x,z,r] of dust){ const X=(x+t*(1.2+r*1.6))%N-.5, Z=z*BH-.5+Math.sin(t*1.3+r*9)*.4, k=clamp(Math.round(Z),0,BH-1)*N+clamp(Math.round(X),0,14), v=fogC[k*2+1]; s.visible=v>.4; if(s.visible){ s.position.set(X,.25+r*.7,Z); s.scale.setScalar((.35+r*.7)*v); } } }

/* ---------- 環境小細節 ---------- 滾草、禿鷹的影子、下雪、礦坑的螢光。只是好看，不影響規則 */
let amb=null; function ambient(id){ if(amb){ scene.remove(amb.g); amb.g.traverse(m=>{ m.material?.dispose?.(); if(m.isPoints) m.geometry.dispose(); }); amb=null; } if(calm) return; const g=new THREE.Group(), A={g,id,w:[],b:null,p:null};
  if(id==='desert'||id==='town'||id==='yard') for(let i=0;i<2;i++){ const o=new THREE.Group(), t=kg('tumble',MK.tumble); o.add(new THREE.Mesh(t,toon({})),new THREE.Mesh(t,ink({w:.010,vc:false}))); o.children[1].castShadow=true; o.t0=-i*9; o.z=-1.6-i*.2; g.add(o); A.w.push(o); }
  if(id==='desert'||id==='canyon'){ const m=new THREE.Mesh(flat,new THREE.MeshBasicMaterial({map:T.bird(),color:0x3a1408,transparent:true,opacity:.24,depthWrite:false})); m.renderOrder=11; m.scale.setScalar(1.7); g.add(m); A.b=m; }
  if(id==='snow'||id==='mine'){ const n=id==='snow'?220:60, q=new Float32Array(n*3), s=new Float32Array(n*3); for(let i=0;i<n;i++) s.set([Math.random()*22-4,Math.random()*6,Math.random()*(BH+8)-4],i*3); const e=new THREE.BufferGeometry(); e.setAttribute('position',new THREE.BufferAttribute(q,3)); const m=new THREE.Points(e,new THREE.PointsMaterial({map:id==='snow'?T.puff():T.glow(),color:id==='snow'?0xffffff:0x9ffcff,size:id==='snow'?.13:.34,transparent:true,opacity:id==='snow'?.95:.8,depthWrite:false,...(id==='mine'?{blending:THREE.AdditiveBlending}:{})})); m.frustumCulled=false; m.renderOrder=15; g.add(m); A.p=m; A.s=s; }
  amb=A; scene.add(g); }
function stepAmb(t){ if(!amb) return; for(const o of amb.w){ const u=((t*1.5-o.t0*2)%34+34)%34-9, h=Math.abs(Math.sin(u*1.25))*.42; if(u<o.u) o.z=Math.random()*(BH+1)-1; o.u=u; o.position.set(u,.22+h,o.z+Math.sin(u*.5)*.6); o.rotation.z=-u*2.6; } if(amb.b){ const a=t*.28; amb.b.position.set(7+Math.cos(a)*6.5,.06,(BH>>1)+Math.sin(a*1.3)*BH*.42); amb.b.rotation.y=-a-1.57+Math.sin(a)*.4; amb.b.scale.x=1.7*(1-.18*Math.max(0,Math.sin(t*5))*(Math.sin(t*.7)>.3?1:0)); }
  if(amb.p){ const p=amb.p.geometry.attributes.position, s=amb.s, sn=amb.id==='snow'; for(let i=0;i<p.count;i++){ const a=i*1.7; if(sn) p.setXYZ(i,s[i*3]+Math.sin(t*.8+a)*.5+t*.3%1,((s[i*3+1]-t*(.7+i%5*.12))%6+6)%6,s[i*3+2]+Math.cos(t*.6+a)*.3); else p.setXYZ(i,s[i*3]+Math.sin(t*.35+a)*.9,.3+s[i*3+1]*.28+Math.sin(t*.8+a)*.25,s[i*3+2]+Math.cos(t*.3+a)*.9); } p.needsUpdate=true; if(!sn) amb.p.material.opacity=.55+.3*Math.sin(t*1.6); } }

/* ---------- 镜头 ---------- */
export const view={x:7,z:7,tx:7,tz:7,zoom:1,follow:true}; let grab=null;
const PITCH=57*D, CELLS=7.9; // CELLS：直式手機預設一排看得到幾格。一格大約 48 點寬，手指點得準
/* 鏡頭範圍：依縮放和畫面大小算。跟到棋盤邊就停，但邊角的格子一定露在按鈕和面板之間 */
function frame(){ const h=Math.max(120,H-padB-padT), as=W/h, cells=(W<600?CELLS:W<900?W/50:clamp(13.5*Math.min(as,1.5),8,20))/view.zoom, t=Math.tan(cam.fov*D/2); return {h,as,t,dist:Math.min(95,cells/(2*t*as))}; }
function fence(x,z){ const {h,as,t,dist}=frame(), sn=Math.sin(PITCH), cs=Math.cos(PITCH), row=px=>{ const n=(1-2*px/h)*t; return n*dist/(n*cs-sn); }, k=Math.min(view.zoom*(W<600?1.45:1),1.9), mid=(v,a,b)=>a>b?(a+b)/2:clamp(v,a,b);
  z=mid(z,-row(Math.min(h*.42,46+44*k)),BH-1-row(h-Math.min(h*.3,62+14*k)));
  const hw=(dist-Math.min(row(h),BH-.6-z)*cs)*t*as; return [mid(x,hw*(1-(W<900?92:150)/W),14-hw*(1-2*padR/W)),z]; }
export function look(x,z,now=false){ grab=null; view.tx=x; view.tz=z; if(now) [view.x,view.z]=fence(x,z); }
const soft=(v,c)=>c+Math.sign(v-c)*1.6*(1-Math.exp(-Math.abs(v-c)/3)); // 拉過頭有彈性，放手彈回
export function drag(dx,dz){ if(!grab) grab=[view.x,view.z]; grab[0]+=dx; grab[1]+=dz; const c=fence(...grab); view.x=soft(grab[0],c[0]); view.z=soft(grab[1],c[1]); view.tx=c[0]; view.tz=c[1]; }
export function release(){ grab=null; }
export function inView(x,z){ const p=new V3(x,.4,z).project(cam); return Math.abs(p.x)<.86&&p.y<.80&&p.y>-.86; }
function aim(){ const F=frame(), {h,as}=F, dist=F.dist*(1-.09*kick); cam.aspect=as; const s=shake>0?shake:0, ox=(Math.random()-.5)*s, oy=(Math.random()-.5)*s;
  cam.position.set(view.x+ox,Math.sin(PITCH)*dist+oy,view.z+Math.cos(PITCH)*dist); cam.lookAt(view.x+ox,oy,view.z); cam.setViewOffset(W,h,0,-padT,W,H); cam.near=Math.max(1,dist-14); cam.far=dist+34; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); }
const ray=new THREE.Raycaster(), pl=new THREE.Plane(UPV,0), nd=new THREE.Vector2();
export function ground(px,py){ nd.set(px/W*2-1,1-py/H*2); ray.setFromCamera(nd,cam); const o=new V3(); return ray.ray.intersectPlane(pl,o)?[o.x,o.z]:null; }
export function screen(v){ const p=v.clone().project(cam); return [(p.x+1)/2*W,(1-p.y)/2*H]; }

/* ---------- 选人台 ---------- */
let lbox=[0,0,0,0], lnow=null; export const lobbyBox=(...b)=>{ lbox=b; }; // 主畫面上下左右各留多少給介面
let hero=null, ped, spin=0; export function spinBy(d){ spin+=d; }
function buildLobby(){ const g=new THREE.Mesh(new THREE.CylinderGeometry(40,40,.3,64),toon({color:0xf2a94e,vc:false,fog:false})); g.position.y=-.18; lobby.add(g);
  const add=(n,x,z,s,ry=0,sy=s,o=.03)=>{ const m=solid(n,o,{fog:false}); m.position.set(x,-.03,z); m.scale.set(s,sy,s); m.rotation.y=ry; lobby.add(m); };
  // 小鎮街道：兩排房子往遠處排，盡頭是岩山
  const shop=(kind,w,x,z,s,ry)=>{ const g=MK.house(kind,w), q=MK.sign(kind,w), o=new THREE.Group(); for(const mt of [toon({fog:false}),ink({w:.02,vc:false,fog:false})]) o.add(new THREE.Mesh(g,mt)); const b=new THREE.Mesh(q.geo,toon({map:q.tex,vc:false,fog:false})); b.position.set(0,q.y,q.z); o.add(b); o.position.set(x,-.03,z); o.rotation.y=ry; o.scale.setScalar(s); lobby.add(o); };
  shop('saloon',3,-3.1,-2.6,1.75,.72); shop('sheriff',2,3.0,-3.0,1.75,-.72); shop('store',3,-4.7,-7.2,1.75,.8); shop('hotel',3,4.8,-7.4,1.75,-.8); shop('bank',3,-8.6,-3.6,1.75,.5); shop('stable',3,8.4,-3.8,1.75,-.5); shop('bank',3,-5.6,-12,1.7,.7); shop('stable',3,5.8,-12,1.7,-.7);
  add('mesa0',-3.6,-20,3.4,.4,2.4,.05); add('mesa1',4.0,-21,3.6,2,3.0,.05); add('mesa1',-12,-18,3,1,2,.05); add('mesa0',13,-18,3,3,2.2,.05); add('cactus',2.0,-7.5,1.2,.3); add('barrel',-1.75,-.95,.95); add('barrel',-1.35,-1.55,.95,1); add('crate',1.75,-.55,.8,-.5,.8,.022); add('skull',-1.55,.75,.9,.7,.9,.018); add('fence',-2.9,.3,1.0,.9); add('cactus',2.7,-.3,.8,2.2);
  ped=new THREE.Group(); const b=geo('base'); const m=new THREE.Mesh(b,toon({fog:false,color:TEAM[0]})), k=new THREE.Mesh(b,ink({w:.03,fog:false})); ped.add(m,k); ped.scale.set(1.75,1.6,1.75); ped.position.y=.0; g.position.y=-.20; lobby.add(ped);
  const sh=new THREE.Mesh(flat,new THREE.MeshBasicMaterial({map:T.puff(),color:0x7a3a1a,transparent:true,opacity:.4,depthWrite:false})); sh.scale.set(2.6,1,2.3); sh.position.y=-.02; lobby.add(sh); }
export function setHero(c,w,team=0,fin=0){ if(hero&&hero.c===c&&hero.w===w&&hero.fin===fin){ hero.team!==team&&(ped.children[0].material.uniforms.uCol.value.set(TEAM[team]),hero.team=team); return; } const swap=hero&&hero.c===c; hero?.drop(); hero=new Unit(c,w,{par:lobby,fog:false,fin}); hero.team=team; ped.children[0].material.uniforms.uCol.value.set(TEAM[team]); hero.base.visible=false; hero.o.scale.setScalar(c==='rider'?.90:1.02); hero.o.position.y=.13; spin=0; hero.play(swap?'shoot':'cast',true,.05); }
/* 造型頁：武器放大擺在台上轉，看得到細節 */
let show=null; export function setShow(w,i){ const k=w?w+(i||''):''; if((show?show.k:'')===k) return; if(show){ lobby.remove(show.g); show=null; } if(hero) hero.g.visible=!w; if(!w) return; const g=new THREE.Group(), me=show={k,g}; lobby.add(g); spin=0;
  const put=n=>{ if(show!==me) return; const m=solid(n,.016,{fog:false,gloss:w==='bow'?0:.4}); m.position.z=-({colt:.25,rifle:.24,shotgun:.16,bow:-.03,gatling:.30,ricochet:.22,axe:.28}[w]); const s={colt:2.5,rifle:1.62,shotgun:1.95,bow:1.95,gatling:1.75,ricochet:2.3,axe:1.75}[w]; g.clear(); g.add(new THREE.Group().add(m)); g.scale.setScalar(s); g.position.y=w==='bow'?1.36:1.28; }; if(!i||lib[k]) put(k); else loadSkins(w).then(()=>put(k),()=>put(w)); }
export const lobbyScene=()=>lobby; // 做宣傳圖用
export function setMode(m){ mode3=m; }
/* 头像：在画布上各渲染一次 */
export function thumbs(){ const out={}, s=new THREE.Scene(), c=new THREE.PerspectiveCamera(22,1,.1,20), o=dpr; dpr=1; R.setPixelRatio(1); R.setSize(200,200,false); const shot=k=>{ R.render(s,c); out[k]=canvas.toDataURL('image/png'); };
  for(const n of ['gun','rider','hunter','lasso','miner','doc','bear','magic']){ const u=new Unit(n,'colt',{par:s,fog:false}); u.base.visible=false; u.wp.visible=false; u.yaw=u.yt=.38; u.tick(.01); const y={rider:1.24,bear:1.20,magic:1.26}[n]||1.16, d={gun:4.7,lasso:4.8,hunter:4.1,doc:4.1,rider:3.7,bear:4.5,magic:4.5}[n]||3.9, cx=n==='gun'||n==='lasso'?-.02:0; c.position.set(cx,y+.35,d); c.lookAt(cx,y,0); shot(n); u.drop(); }
  for(const w of ['colt','rifle','shotgun','bow','gatling','ricochet','axe']) gunShot(w,w,s,c,shot);
  dpr=o; return out; }
export function skinThumbs(w,q=1){ if(filmOn) return null; const out=[], s=new THREE.Scene(), c=new THREE.PerspectiveCamera(22,1.5,.1,20); R.setPixelRatio(q); R.setSize(300,200,false); for(let i=0;i<6;i++) if(lib[i?w+i:w]) gunShot(i?w+i:w,w,s,c,()=>{ R.render(s,c); out[i]=canvas.toDataURL('image/png'); },1); R.setPixelRatio(dpr); R.setSize(W,H,false); return out; } // 呼叫後畫布會回到原本大小
function gunShot(n,w,s,c,shot,wide){ const m=solid(n,.014,{fog:false,gloss:.4}); const g=new THREE.Group(); g.add(m); const z={colt:.25,rifle:.27,shotgun:.20,bow:.0,gatling:.33,ricochet:.22,axe:.30}[w]; m.position.set(0,0,-z); g.rotation.set(0,-Math.PI/2+.25,.0); const h=new THREE.Group(); h.add(g); h.rotation.z=w==='bow'?-.35:.38; s.add(h); const d={colt:2.9,rifle:4.4,shotgun:3.7,bow:3.4,gatling:3.7,ricochet:3.0,axe:3.7}[w]; if(wide){ h.rotation.z=w==='bow'?-1.25:.20; h.rotation.x=.16; g.rotation.y=-Math.PI/2+.42; } c.position.set(0,.05,d); c.lookAt(0,.03,0); if(wide){ c.rotation.set(0,0,0); h.updateMatrixWorld(true); const b=new THREE.Box3().setFromObject(h,true), q=b.getCenter(new V3()), z=b.getSize(new V3()), t=Math.tan(11*D)*.94; c.position.set(q.x,q.y,Math.max(z.y/2/t,z.x/2/t/1.5)+q.z+z.z*.25); } shot(n); s.remove(h); }

/* ---------- 主循环 ---------- */
export const units=new Set(); let onFrame=()=>{}; export const setFrame=f=>onFrame=f;
let last=0, acc=0, cnt=0, t50=0; export const stat={speed:1,pace:1,fps:0,calls:0,tris:0};
export function loop(t){ requestAnimationFrame(loop); if(document.hidden) return; let dt=Math.min(.1,(t-last)/1000||.016); last=t; dt*=stat.speed*stat.pace; if(hold>0){ hold-=dt*1000/stat.pace; dt*=.05; } kick=Math.max(0,kick-dt*4.5); if(halo) halo.a.scale.setScalar(.62+.12*Math.sin(t/140)); aimMat[0].opacity=.30+.12*Math.sin(t/70); aimMat[1].opacity=.52+.26*Math.sin(t/55); if(warnM) warnM.opacity=.34+.20*Math.sin(t/170); FOG.time.value=t/1000;
  for(const o of [...run]){ o.t+=dt*1000; const k=Math.min(1,o.t/o.ms); o.f(k); if(k>=1){ run.delete(o); o.r(); } } shake=Math.max(0,shake-dt*.9);
  acc+=dt; if(++cnt===50){ stat.fps=50/((t-t50)/1000); t50=t; acc=cnt=0; if(!filmOn&&stat.fps<34&&!navigator.webdriver){ if(++slow>=2){ slow=0; if(dpr>1.3){ dpr=Math.max(1.25,dpr-.35); R.setPixelRatio(dpr); R.setSize(W,H,false); } else if(sun.castShadow){ sun.castShadow=false; } } } else slow=0; } // 手机慢就自动降清晰度
  if(mode3==='lobby'){ if(!hero) return; hero.yt=.32+spin; hero.tick(dt); if(show){ hero.g.visible=false; show.g.rotation.set(.10,-Math.PI/2+.5+spin+.55*Math.sin(FOG.time.value/1.5),0); show.g.children[0]&&(show.g.children[0].rotation.x=show.k.startsWith('bow')?0:-.16); } const a=W/Math.max(H,1), [T,Rr,B,L]=lbox, w=Math.max(60,W-L-Rr), h=Math.max(60,H-T-B), t=2*Math.tan(13*D), z=Math.max(3.05*H/h/t,2.75*W/w/t/a), e=lnow?1-Math.exp(-dt*9):1; lnow=lnow||[0,0,0]; [z,L+w/2-W/2,T+h/2-H/2].forEach((v,i)=>{ lnow[i]+=(v-lnow[i])*e; }); lcam.aspect=a; lcam.position.set(0,1.9,lnow[0]); lcam.lookAt(0,1.12,0); lcam.setViewOffset(W,H,-lnow[1],-lnow[2],W,H); lcam.updateProjectionMatrix(); R.render(lobby,lcam); return; }
  const e=1-Math.exp(-dt*6); if(!grab){ const [fx,fz]=fence(view.tx,view.tz); view.x+=(fx-view.x)*e; view.z+=(fz-view.z)*e; } aim(); stepFog(dt); stepDust(t/1000); stepAmb(t/1000); if(twS) spinF(twS,t/1000); for(const u of units) u.tick(dt); const pz=.92+.08*Math.sin(t/160); for(const [s,b] of pulse) s.scale.setScalar(b*pz);
  sun.target.position.set(view.x,0,view.z-1); sun.position.copy(sun.target.position).addScaledVector(SUN,20); onFrame(); R.info.reset?.(); R.render(scene,cam); if(after) after(canvas); stat.calls=R.info.render.calls; stat.tris=R.info.render.triangles; }
export {V3};
