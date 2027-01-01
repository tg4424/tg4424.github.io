// 時間模式（即時制）的規則。沿用 engine.js 的走法、射程、視野和傷害，把回合換成秒。網頁和模擬測試共用
(function(root){
const W=root.WC, {blast,knock,hurt,loot,take,newRound,check,remember}=W._, BEAT=6; // 一拍 6 秒＝回合制的一回合（縮圈、事件用）
const GUN={colt:1.1,rifle:2.6,shotgun:1.9,bow:1.5,gatling:2.5,ricochet:1.3,axe:1.3}, SKILL={gun:8,rider:10,hunter:10,lasso:8,miner:7,doc:20,bear:8,magic:8}, SHOWN=1.6, SET={tie:2.5,jam:3.5,dizzy:1.4,cloak:4}, SLOW={gun:.8,rider:1.15,hunter:1,lasso:1,miner:.8,doc:1.4,bear:1,magic:1.1}, LOAD={gun:.7}, FIRST={doc:20}, EAGLE=3, FAST=3.5, FUSE=.95, STORM=3;
const moveT=d=>.42+.09*d; // 走一步要停多久
// think：隔多久想一次；aim：開槍前瞄多久，這段時間看得到紅線、來得及閃；see：電腦要被真人看見這麼久，才可以打真人
const PALSLOW={1:2.2,2:2,3:1.6}, FOEFAST={1:.8,2:.75,3:.8}; // 組隊：隊友想得慢一點、對手快一點，勝負才會看玩家自己
const BOT={
  1:{think:[1.1,1.8],aim:1.0,see:.9,k:{hit:.62,last:.40,foe:.85,grace:1,one:1,wander:.45,dizzy:.25}},
  2:{think:[.8,1.35],aim:.72,see:.6,k:{hit:.85,last:.7,foe:.9,grace:1,one:1,wander:.2,dizzy:.08}},
  3:{think:[.6,1.0],aim:.55,see:.4,k:{hit:1,last:1,foe:1,grace:0,one:1,wander:0,dizzy:0}}};
function create(units,seed,lvl,rand,map){ const S=W.newGame(units,seed,map); S.rt=1; S.evq=['train',...S.evq.filter((k,j)=>j!==S.evq.indexOf('train'))]; /* 一局只有半分鐘，火車排第一個 */ rand=rand||Math.random; const T=S.P.map((_,i)=>({mv:-9,gun:-9,gunL:1,sk:FIRST[S.P[i].c]||-9,shown:-9,tie:-9,jam:-9,eagle:-9,cloak:-9,fast:-9,free:0,storm:0,seen:0,next:i?.4+rand()*1.2:0,aim:null})); const R={S,t:0,lvl,rand,T,bombs:[],out:[],over:false}; flags(R); return R; }
// 介面和電腦看的旗標：現在能不能走、能不能開槍、技能好了沒
function flags(R){ const {S,T,t}=R; S.P.forEach((p,i)=>{ if(!p.on) return; const q=T[i]; p.tie=t<q.tie?1:0; p.jam=t<q.jam?1:0; p.mv=p.tie||p.jam?0:1; p.ac=p.tie?0:1; p.wcd=0; p.dbl=0; p.scd=t>=q.sk?0:Math.max(1,Math.ceil(q.sk-t)); p.eagle=t<q.eagle?1:0; p.cloak=t<q.cloak?1:0; p.dz=0; p.shown=t<q.shown?1:0; if(!p.shown) p.st=-1; }); S.cur=0; }
const ready=(R,i,k)=>R.S.P[i].on&&R.t>=R.T[i].tie&&R.t>=(k==='m'?Math.max(R.T[i].mv,R.T[i].jam):k==='s'?R.T[i].gun:R.T[i].sk);
function emit(R,B,i,ev){ if(ev.length){ const b=W.clone(B); b.cur=i; R.out.push({ev,B:b,Z:R.S}); } }
function chest(R,i,ev){ const S=R.S,p=S.P[i],T=R.T[i],t=R.t; if(!p.on||!S.box.includes(p.y*W.N+p.x)) return; const gold=S.gold===p.y*W.N+p.x; loot(S,i,ev); const L=p.pk||[]; p.pk=null; if(!L.length) return; if(p.hp<3&&L.includes('heart')) L.sort((a,b)=>(b==='heart')-(a==='heart')); // 撿到就生效，不用停下來選
  for(const b of L.slice(0,gold?2:1)){ take(S,i,b,ev); if(b==='boots'){ T.fast=t+FAST+1; T.mv=t; T.jam=-9; } else if(b==='quick'){ T.gun=T.sk=t; } else if(b==='cloak') T.cloak=t+SET.cloak; } }
function act(R,i,a){ if(R.over||R.t<0||!'msk'.includes(a.t)||R.S.win!==-1||!ready(R,i,a.t)) return false; const B=R.S,t=R.t,T=R.T[i],Q=W.clone(B),p=Q.P[i],w=p.w,ev=[]; Q.cur=i; p.mv=p.ac=1; p.wcd=p.scd=0;
  if(a.t==='m'){ const m=W.moves(Q,i).find(m=>m.x===a.x&&m.y===a.y); if(!m) return false; a=m; }
  if(a.t==='k'&&p.c==='miner'){ T.sk=t+SKILL[p.c]; R.bombs.push({i,x:a.x,y:a.y,at:t+FUSE}); emit(R,B,i,[{e:'skill',i},{e:'bomb',i,x:a.x,y:a.y}]); return true; }
  if(a.t==='k'){ const k=W.skills(Q,i).find(k=>k.j===a.j); if(!k) return false; a=k; }
  const ox=p.x,oy=p.y,S=R.S=W.apply(Q,a,ev), q=S.P[i]; q.pk=null;
  if(a.t==='m'){ const d=q.c==='rider'||q.c==='magic'?3:Math.min(6,W.cheb(ox,oy,q.x,q.y)); T.mv=t+moveT(d)*SLOW[q.c]*(t<T.fast?.45:1); }
  else if(a.t==='s'){ if(T.free>0) T.free--; else { T.gunL=GUN[w]*(LOAD[q.c]||1); T.gun=t+T.gunL; } if(!W.WEAPONS[w].ring) T.shown=t+SHOWN; }
  else { T.sk=t+SKILL[p.c]; if(q.c==='gun'){ T.gun=t; T.free=1; q.heavy=1; } else if(q.c==='rider'){ T.mv=t; T.jam=-9; T.fast=t+FAST; } else if(q.c==='hunter') T.eagle=t+EAGLE; else if(q.c==='lasso'){ const o=R.T[a.j]; if(!W.pal(R.S,i,a.j)) o.tie=t+SET.tie; o.aim=null; o.jam=-9; } else if(q.c==='bear'){ for(const e of ev) if(e.e==='ram') R.T[e.j].aim=null; } else if(q.c==='magic'){ const o=R.T[a.j]; T.jam=-9; if(!W.pal(R.S,i,a.j)) o.mv=Math.max(o.mv,t+SET.dizzy); o.aim=null; o.jam=-9; } }
  for(const e of ev){ if(e.e==='bump') R.T[e.i].shown=R.T[e.j].shown=t+SHOWN; if(e.e==='again'){ T.mv=T.gun=t; T.jam=-9; } } down(R,ev); // 放倒人：馬上換好彈
  if(ev.some(e=>e.e==='loot')){ const z=ev.findIndex(e=>e.e==='loot'); const g=ev[z].gold; ev.splice(z,1); S.box=S.box.concat(q.y*W.N+q.x); if(g) S.gold=q.y*W.N+q.x; chest(R,i,ev); }
  flags(R); remember(S); emit(R,B,i,ev); return true; }
const down=(R,ev)=>{ for(const e of ev) if(e.e==='fall') R.T[e.j].jam=Math.min(R.t+SET.jam,(R.S.next.r-1)*BEAT+.02); };
function boom(R,b){ const B=R.S,S=R.S=W.clone(B),ev=[],al=S.P.filter(q=>q.on).length; blast(S,b.x,b.y,S.g[b.y*W.N+b.x]===W.KEG?W.KEGDMG:1,b.i,ev); down(R,ev);
  const ko=al-S.P.filter(q=>q.on).length; if(ko&&S.P[b.i].on){ S.P[b.i].ko+=ko; R.T[b.i].mv=R.T[b.i].gun=R.t; R.T[b.i].jam=-9; } check(S); remember(S); emit(R,B,b.i,ev); }
// 這一招會不會傷到真人（直接打中，或引爆旁邊的炸藥桶）
const onMe=(V,i,a)=>{ const p=V.P[0]; if(!p.on||a.t!=='s') return false; if(W.victims(V,i,a.x,a.y).some(h=>h[0]===0)) return true; const K=W.WEAPONS[V.P[i].w].multi?W.fire(V,i,a.x,a.y).kegs:[W.kegOf(V,i,a.x,a.y)].filter(Boolean); return K.some(k=>W.blastMap(V.g,k[0],k[1],W.KEGDMG)[1].has(p.y*W.N+p.x)); };
function brain(R,i){ const ally=!R.auto&&W.pal(R.S,0,i), S=R.S,T=R.T[i],L=BOT[R.lvl],t=R.t; if(T.aim){ if(t<T.aim.at) return; const a=T.aim.a; T.aim=null; T.next=t+.25+R.rand()*.3;
    if(!R.auto&&!ally&&(T.me||onMe(S,i,a))&&!W.sees(S,0,i)) return; // 真人看不到它了，就不能打真人
    if(a.j!==undefined){ const q=S.P[a.j]; if(!q.on||q.x!==T.fx||q.y!==T.fy) return; } act(R,i,a); return; } // 目標閃開了，套索和衝撞就落空；槍還是朝原方向打
  if(t<T.next||t<T.tie) return; T.next=t+(L.think[0]+R.rand()*(L.think[1]-L.think[0]))*(ally?PALSLOW[R.lvl]:!R.auto&&S.team?FOEFAST[R.lvl]:1); const V=W.view(S,i),p=V.P[i]; V.cur=i; p.mv=t>=Math.max(T.mv,T.jam)?1:0; p.ac=t>=T.gun?1:0; p.wcd=0; p.scd=t>=T.sk?0:1; p.sn=S.P.map((q,j)=>j?1:R.T[i].seen>=L.see?1:0);
  const a=W.bot(V,Math.min(2,R.lvl),R.rand,R.auto||ally?[]:[0],ally?W.ALLY[R.lvl]:L.k); if(a.t==='end'||a.t==='pick') return; const hot=a.t==='s'||a.j!==undefined||(a.t==='k'&&p.c==='miner'); if(!hot){ act(R,i,a); return; }
  if(a.j!==undefined){ T.fx=S.P[a.j].x; T.fy=S.P[a.j].y; } T.me=!R.auto&&!ally&&S.P[0].on&&(a.j===0||onMe(V,i,a)||(a.t==='k'&&p.c==='miner'&&V.P[0].on&&W.cheb(V.P[0].x,V.P[0].y,a.x,a.y)<=1)); T.aim={a,at:t+(a.t==='k'&&p.c==='miner'?.2:L.aim),t0:t}; }
function tick(R,dt){ const S0=R.S; if(S0.win!==-1){ R.over=true; return; } R.t+=dt; const t=R.t; flags(R);
  for(let i=1;i<R.S.P.length;i++) R.T[i].seen=R.S.P[i].on&&R.S.P[0].on&&W.sees(R.S,0,i)?R.T[i].seen+dt:0;
  if(t>=R.S.round*BEAT){ const B=R.S,S=R.S=W.clone(B),ev=[]; S.cur=0; S.round++; newRound(S,ev); for(const e of ev) if(e.e==='move'&&e.tp===2) Object.assign(R.T[e.i],{jam:-9,tie:-9,aim:null}); else if(e.e==='back') Object.assign(R.T[e.i],{mv:t,gun:t,gunL:1,sk:t,tie:-9,jam:-9,shown:-9,eagle:-9,cloak:-9,fast:-9,free:0,storm:0,aim:null,next:t+1}); check(S); remember(S); emit(R,B,-1,ev); }
  R.bombs=R.bombs.filter(b=>{ if(t<b.at) return true; if(R.S.win===-1) boom(R,b); return false; });
  for(let i=0;i<R.S.P.length&&R.S.win===-1;i++){ const p=R.S.P[i],T=R.T[i]; if(!p.on) continue; if(W.inStorm(p.x,p.y,R.S.round)) T.storm+=dt; else T.storm=Math.max(0,T.storm-dt*2);
    if(T.storm>=STORM){ T.storm=0; const B=R.S,S=R.S=W.clone(B),ev=[]; hurt(S,i,1,ev,'storm'); check(S); remember(S); emit(R,B,i,ev); }
    else if(R.S.box.includes(p.y*W.N+p.x)){ const B=R.S; R.S=W.clone(B); const ev=[]; chest(R,i,ev); remember(R.S); emit(R,B,i,ev); } }
  let n=0; for(let i=R.auto?0:1;i<R.S.P.length&&R.S.win===-1;i++) if(R.S.P[i].on){ const T=R.T[i], due=!T.aim&&t>=T.next; if(due&&n++) { T.next=t+.02; continue; } brain(R,i); } // 一格最多一個電腦思考，手機不會卡
  flags(R); remember(R.S); }
root.RT={PALSLOW,FOEFAST,create,tick,act,ready,flags,BEAT,GUN,SKILL,SET,SLOW,LOAD,FIRST,STORM,FUSE,BOT};
})(typeof window==='undefined'?globalThis:window);
