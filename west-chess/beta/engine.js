// 2027-01-01 新增：大熊、魔術師、炸藥桶、雪山／礦坑／火車站、龍捲風、斗篷、通緝犯
// 3D 第二版新增：箱子開出強化、放倒人可以再動一次、每兩回合一個預告過的大事件
// 西部棋规则引擎（第二版：一人一个角色，有视野迷雾）。没有骰子。页面和自动对打共用这一份。
(function (root) {
const N=15, ROCK=1, TREE=2, WALL=3, KEG=4, ICE=5, HOLE=6, MID=7, SIGHT=6, HP=3, MAXHP=4;
const ORTH=[[1,0],[-1,0],[0,1],[0,-1]], DIAG=[[1,1],[1,-1],[-1,1],[-1,-1]], ALL=ORTH.concat(DIAG);
// 格子：ROCK 岩石、TREE 樹、WALL 牆、KEG 炸藥桶（擋路擋子彈，中槍就炸）、ICE 冰面（踩上去會一路滑）、HOLE 礦道口（走進去從對面出來）
const hard=v=>v===ROCK||v===KEG, free=v=>v===0||v===TREE, flat=v=>v===0||v===ICE||v===HOLE; // hard：擋路；free：可以放箱子；flat：不擋視線
const L=[[1,2],[2,1],[-1,2],[-2,1],[1,-2],[2,-1],[-1,-2],[-2,-1]];
// 平衡用的數字都在這裡（回合模式）。名字和說明在 lang.js；時間模式的秒數在 rt.js
const CHARS={ // cd：技能冷卻幾回合
  gun:{cd:5,go:3}, rider:{cd:4,fwd:0}, hunter:{cd:3,go:6,orth:4}, lasso:{cd:4,go:5,diag:2,rope:5}, miner:{cd:4,go:4}, doc:{cd:3,go:2},
  bear:{cd:5,go:3,diag:1,run:4,push:3}, magic:{cd:4,hop:[1,2,3],far:6} };
const WEAPONS={
  colt:   {dirs:ALL,range:6,rest:0,dmg:()=>1},
  rifle:  {dirs:ORTH,range:9,rest:1,dmg:()=>2},
  shotgun:{dirs:ALL,range:2,rest:1,dmg:d=>d===1?2:1},
  bow:    {ring:3,range:4,rest:0,dmg:()=>1},
  // 2027-01 新增。這三把一槍可能打中好幾個人，打中誰都由 fire() 算
  gatling:{dirs:ORTH,range:4,rest:1,multi:'fan',mid:2,dmg:()=>1},        // 掃射：往前三排全掃，中間那排扣 mid，樹會被打爛
  ricochet:{dirs:ALL,range:5,rest:0,multi:'bend',bend:3,dmg:()=>1},      // 跳彈：撞到岩石、牆或場邊，往左右兩邊各彈 bend 格
  axe:    {dirs:ALL,range:4,rest:0,multi:'hop',hop:3,more:2,dmg:()=>1}   // 飛斧：打中後再飛向 hop 格內的下一個人，最多再打 more 個
};
/* ---- 地圖 ---- 格子一律 15 欄，列數每張地圖不同。WALL（峭壁、房子）當成棋盤外：走不進去，子彈和炸藥都打不穿，只有弓箭能飛過房子（山谷的峭壁太高，箭也過不去）。
   ext(s)：風沙剩第 s 圈時，安全區左右、上下各幾格。同時只會有一局，所以用一份 MP 記目前的地圖 */
// soft：電腦打中真人的機會再打幾折（回合模式六人局）。這兩張圖掩體多、路窄，不打折的話新手會比沙漠難贏
const MAPS={ desert:{H:15,ext:s=>[s,s]}, canyon:{H:29,ext:s=>[Math.min(7,s*2+1),s*2],high:1,soft:{1:.7,2:.7}}, town:{H:15,ext:s=>[s,s],soft:{1:.4,2:.7}}, snow:{H:15,ext:s=>[s,s]}, mine:{H:15,ext:s=>[s,s],sight:5}, yard:{H:15,ext:s=>[s,s]} };
const TRACKS=[3,7,11]; // 火車站固定的三條鐵軌（橫的）
const RAIL=4; // 火車離正中央最多幾格：靠中間才有人
const over=(a,b,x,y)=>{ if(!MP.high) return true; const n=cheb(a,b,x,y); for(let k=1;k<n;k++) if(MP.wall[Math.round(b+(y-b)*k/n)*N+Math.round(a+(x-a)*k/n)]) return false; return true; }; // 山谷的峭壁太高，箭也飛不過去
let MP={id:'desert',H:15,MY:7,sight:SIGHT,wall:null,far:null,ext:MAPS.desert.ext};
function use(id,g){ id=MAPS[id]?id:'desert'; const m=MAPS[id]; MP={id,sight:m.sight||SIGHT,high:m.high&&g,soft:m.soft,H:m.H,MY:m.H>>1,ext:m.ext,wall:null,far:null}; if(g&&id!=='desert'){ MP.wall=g.map(v=>v===WALL?1:0); const d=MP.far=new Array(N*m.H).fill(99), q=[MP.MY*N+MID]; d[q[0]]=0; while(q.length){ const c=q.shift(),x=c%N,y=c/N|0; for(const [dx,dy] of ALL) if(inb(x+dx,y+dy)&&d[(y+dy)*N+x+dx]===99){ d[(y+dy)*N+x+dx]=d[c]+1; q.push((y+dy)*N+x+dx); } } } return MP; }
const inb=(x,y)=>x>=0&&y>=0&&x<N&&y<MP.H&&!(MP.wall&&MP.wall[y*N+x]), away=(x,y)=>MP.far?MP.far[y*N+x]:cheb(x,y,MID,MP.MY); // away：走到正中央多遠（會繞過峭壁和房子）
const cheb=(a,b,x,y)=>Math.max(Math.abs(a-x),Math.abs(b-y));
function rng(seed){ let a=seed>>>0; return ()=>{ a=(a+0x6D2B79F5)|0; let t=Math.imul(a^(a>>>15),1|a); t=(t+Math.imul(t^(t>>>7),61|t))^t; return ((t^(t>>>14))>>>0)/4294967296; }; }

/* ---- 2 對 2 ---- 四個人就是組隊：0、2 一隊，1、3 一隊。隊友共用視野、打不到自己人；倒下後隊友撐過 BACK 回合就回來 */
const BACK=2, LASTBACK=9, HEAL=4;
const pal=(S,i,j)=>!!S.team&&i!==j&&S.P[i].t===S.P[j].t, crew=(S,i)=>S.team?S.P.map((_,k)=>k).filter(k=>S.P[k].on&&S.P[k].t===S.P[i].t):S.P[i].on?[i]:[];
const lits=(S,i,x,y)=>crew(S,i).some(k=>S.P[k].eagle||canSee(S.g,S.P[k].x,S.P[k].y,x,y)); // 這一隊看不看得到這一格
const SPOTS={ yard:{4:[[5,13],[9,1],[9,13],[5,1]],2:[[7,13],[7,1]],6:[[1,12],[13,2],[7,13],[7,1],[13,12],[1,2]]}, desert:{4:[[5,13],[9,1],[9,13],[5,1]],2:[[7,13],[7,1]],6:[[2,12],[12,2],[7,13],[7,1],[12,12],[2,2]]}, town:{4:[[5,14],[9,0],[9,14],[5,0]],2:[[7,14],[7,0]],6:[[1,13],[13,1],[7,14],[7,0],[13,13],[1,1]]} };
// 山谷和小鎮共用：轉 180 度一樣、每一格都走得到、直線太長就補一個掩體（長步槍才不會一路打到底）
const flip=k=>N*MP.H-1-k;
function finish(r,g,spots,lim,trees){ const H=MP.H, C=MP.MY*N+MID, near=k=>spots.some(s=>cheb(s[0],s[1],k%N,k/N|0)<2||cheb(N-1-s[0],H-1-s[1],k%N,k/N|0)<2), put=(k,t)=>{ if(g[k]===WALL||near(k)||k===C) return 0; g[k]=t; g[flip(k)]=t; return 1; };
  const whole=()=>{ const seen=new Set([C]), q=[C]; while(q.length){ const c=q.pop(),x=c%N,y=c/N|0; for(const [dx,dy] of ORTH){ const a=x+dx,b=y+dy,k=b*N+a; if(a>=0&&b>=0&&a<N&&b<H&&g[k]!==ROCK&&g[k]!==WALL&&!seen.has(k)){ seen.add(k); q.push(k); } } } return seen.size===g.filter(v=>v!==ROCK&&v!==WALL).length; };
  for(let i=0;i<trees;i++){ let x=r()*N|0,y=r()*(H>>1)|0; for(let k=0;k<4;k++){ if(x>=0&&y>=0&&x<N&&y<H&&!g[y*N+x]) put(y*N+x,TREE); const d=ORTH[r()*4|0]; x+=d[0]; y+=d[1]; } }
  for(let t=0;t<400;t++){ let run=null; const scan=(n,f)=>{ let L=[]; for(let i=0;i<=n;i++){ const k=i<n?f(i):-1; if(k>=0&&g[k]!==ROCK&&g[k]!==WALL) L.push(k); else { if(L.length>lim&&(!run||L.length>run.length)) run=L; L=[]; } } }; for(let x=0;x<N;x++) scan(H,i=>i*N+x); for(let y=0;y<H;y++) scan(N,i=>y*N+i); if(!run) return whole();
    const L=run.slice(2,-2).filter(k=>!near(k)&&k!==C); if(!L.length) return false; const k=L[L.length*(.25+r()*.5)|0]; const o=g[k], q=g[flip(k)]; put(k,ROCK); if(!whole()){ g[k]=o; g[flip(k)]=q; if(t>200) return false; } } return false; }
const apart=(g,sp)=>sp.every((a,i)=>sp.every((b,j)=>j<=i||(sp.length===4&&i%2===j%2)||!canSee(g,a[0],a[1],b[0],b[1]))); // 出生時誰也看不到誰
// 單挑：相隔 8 列（6 格外看不見），中間那段彎道開打。太遠的話，射得遠又看得到全場的人會一路白打
function duelSpots(g){ const y=MP.MY-4, ok=(x,y)=>inb(x,y)&&g[y*N+x]!==WALL&&g[y*N+x]!==ROCK; let b=MID,bv=-1; for(let x=0;x<N;x++) if(g[y*N+x]===0){ const v=ALL.filter(([a,c])=>ok(x+a,y+c)).length*2-Math.abs(x-MID)*.1; if(v>bv){ bv=v; b=x; } } return [[b,y],[N-1-b,MP.H-1-y]]; }
function teamSpots(g){ const y=MP.MY-5, L=[]; for(let v=y-1;v<=y+1;v++) for(let x=0;x<N;x++) if(g[v*N+x]===0) L.push([x,v]); let b=null,bv=1e9; for(const p of L) for(const q of L){ const d=cheb(p[0],p[1],q[0],q[1]); if(d<2) continue; const v=Math.abs(d-3)*3+Math.abs(p[0]+q[0]-14)*.2+Math.abs(p[1]-y)+Math.abs(q[1]-y); if(v<bv){ bv=v; b=[p,q]; } } const f=([x,v])=>[N-1-x,MP.H-1-v]; return [f(b[0]),b[0],f(b[1]),b[1]]; }
function makeCanyon(r){ for(;;){ const H=MP.H, g=new Array(N*H).fill(WALL), A=(r()<.5?-1:1)*(2.9+r()*.7), w=17+r()*5, mid=y=>MID+A*Math.sin((y-MP.MY)*2*Math.PI/w);
    for(let y=0;y<=MP.MY;y++) for(let x=0;x<N;x++) if(Math.abs(x-mid(y))<=3.7){ g[y*N+x]=0; g[flip(y*N+x)]=0; }
    const at=(y,o)=>[Math.max(1,Math.min(N-2,Math.round(mid(y)+o))),y], s=r()<.5?1:-1, A3=[at(1,0),at(6,1.5*s),at(11,-2*s)], sp=[]; for(const [x,y] of A3) sp.push([x,y],[N-1-x,H-1-y]);
    for(let i=0;i<9;i++){ const y=2+(i*1.4+r()*1.4|0), x=Math.round(mid(y)+(r()-.5)*7); if(x<0||x>=N) continue; const k=y*N+x; if(g[k]===0&&!sp.some(q=>cheb(q[0],q[1],x,y)<2)&&k!==MP.MY*N+MID){ g[k]=ROCK; g[flip(k)]=ROCK; } }
    if(sp.every(([x,y])=>g[y*N+x]===0)&&finish(r,g,sp,8,5)&&apart(g,sp)) return {g,sp}; } }
// 房子一律兩格深（畫面上後面的人才不會被擋住）。[x,y,寬]
const BLOCKS=[[[3,2,3],[9,2,3],[2,5,2],[11,5,2]],[[2,2,3],[9,3,3],[1,6,3],[11,5,3]],[[3,3,2],[9,2,4],[1,5,3],[12,6,2]]];
function makeTown(r,n){ const sp=SPOTS.town[n]; for(;;){ const H=MP.H, g=new Array(N*H).fill(0), mir=r()<.5; for(const [x0,y0,w] of BLOCKS[r()*BLOCKS.length|0]) for(let y=y0;y<y0+2;y++) for(let i=0;i<w;i++){ const x=mir?N-1-x0-i:x0+i; g[y*N+x]=WALL; g[flip(y*N+x)]=WALL; }
    if(n===2&&g[7]===WALL) continue; for(let i=0;i<5;i++){ const k=r()*N*7|0; if(!g[k]&&!sp.some(q=>cheb(q[0],q[1],k%N,k/N|0)<2)){ g[k]=ROCK; g[flip(k)]=ROCK; } } if(finish(r,g,sp,8,3)&&apart(g,sp)) return {g,sp}; } }
/* ---- 雪山 ---- 中間是一塊雪地，旁邊兩片結冰的湖。踩上冰面會一路滑到底 */
function makeSnow(r,n){ const sp=SPOTS.desert[n]; for(;;){ const H=MP.H, g=new Array(N*H).fill(0), a=r()*Math.PI, cx=MID+Math.cos(a)*4.3, cy=MID+Math.sin(a)*4.3, rx=3.0+r()*.9, ry=2.3+r()*.8, t=r()*3;
    for(let y=0;y<H;y++) for(let x=0;x<N;x++){ const u=(x-cx)*Math.cos(t)+(y-cy)*Math.sin(t), v=-(x-cx)*Math.sin(t)+(y-cy)*Math.cos(t), k=y*N+x; if(u*u/rx/rx+v*v/ry/ry<1+(r()-.5)*.3&&cheb(x,y,MID,MID)>1){ g[k]=ICE; g[flip(k)]=ICE; } }
    for(const [x,y] of sp) for(let v=y-1;v<=y+1;v++) for(let u=x-1;u<=x+1;u++) if(u>=0&&v>=0&&u<N&&v<H){ g[v*N+u]=0; g[flip(v*N+u)]=0; }
    if(g.filter(v=>v===ICE).length<42) continue;
    for(let i=0;i<11;i++){ const k=r()*N*8|0; if((g[k]===0||g[k]===ICE&&r()<.15)&&k!==MID*N+MID&&!sp.some(q=>cheb(q[0],q[1],k%N,k/N|0)<2||cheb(N-1-q[0],H-1-q[1],k%N,k/N|0)<2)){ g[k]=ROCK; g[flip(k)]=ROCK; } }
    if(finish(r,g,sp,9,5)&&apart(g,sp)) return {g,sp}; } }
/* ---- 礦坑 ---- 石柱隔出來的坑道，四個礦道口兩兩相通（通到正對面那個） */
function makeMine(r,n){ const sp=SPOTS.desert[n], B=[[[0,0],[1,0],[0,1]],[[0,0],[1,0],[2,0]],[[0,0],[0,1],[0,2]],[[0,0],[1,0],[0,1],[1,1]],[[0,0],[1,0],[1,1]],[[0,0],[1,0]]]; for(;;){ const H=MP.H, g=new Array(N*H).fill(0), near=(x,y,d)=>sp.some(q=>cheb(q[0],q[1],x,y)<d||cheb(N-1-q[0],H-1-q[1],x,y)<d)||cheb(x,y,MID,MID)<2; let m=0;
    const touch=(x,y)=>{ for(let b=y-1;b<=y+1;b++) for(let a=x-1;a<=x+1;a++) if(a>=0&&b>=0&&a<N&&b<H&&g[b*N+a]===WALL) return 1; return 0; };
    for(let i=0;i<70&&m<6;i++){ const x=r()*N|0,y=r()*8|0,c=B[r()*B.length|0].map(([a,b])=>[x+a,y+b]); if(c.some(([a,b])=>a>=N||b>=H||near(a,b,2)||touch(a,b)||touch(N-1-a,H-1-b))) continue; const f=c.map(([a,b])=>b*N+a); if(f.some(k=>f.includes(flip(k)))||c.some(([a,b])=>c.some(([u,v])=>cheb(a,b,N-1-u,H-1-v)<2))) continue; for(const k of f){ g[k]=WALL; g[flip(k)]=WALL; } m++; }
    if(m<5) continue; const Z=[]; for(let t=0;t<200&&Z.length<2;t++){ const x=1+(r()*13|0),y=1+(r()*6|0),k=y*N+x,d=cheb(x,y,MID,MID); if(d<3||d>5||g[k]||near(x,y,3)||Z.some(q=>cheb(q%N,q/N|0,x,y)<5||cheb(flip(q)%N,flip(q)/N|0,x,y)<4)||ORTH.filter(([a,b])=>g[(y+b)*N+x+a]!==0).length>1) continue; Z.push(k); } if(Z.length<2) continue; for(const k of Z){ g[k]=HOLE; g[flip(k)]=HOLE; }
    for(let i=0;i<5;i++){ const k=r()*N*7|0; if(!g[k]&&!near(k%N,k/N|0,2)&&!Z.some(q=>cheb(q%N,q/N|0,k%N,k/N|0)<2)){ g[k]=ROCK; g[flip(k)]=ROCK; } }
    if(finish(r,g,sp,8,2)&&apart(g,sp)) return {g,sp}; } }
/* ---- 火車站 ---- 三條鐵軌橫過全場，中間停著貨車廂。事件幾乎都是火車 */
function makeYard(r,n){ const sp=SPOTS.yard[n]; for(;;){ const H=MP.H, g=new Array(N*H).fill(0), row=y=>{ let x=r()*3|0; for(;;){ const w=2+(r()<.45?1:0); if(x+w>N) break; if(r()<.72&&!sp.some(q=>q[1]===y&&q[0]>=x-1&&q[0]<=x+w||H-1-q[1]===y&&N-1-q[0]>=x-1&&N-1-q[0]<=x+w)) for(let i=0;i<w;i++){ g[y*N+x+i]=WALL; g[flip(y*N+x+i)]=WALL; } x+=w+1+(r()*2.4|0); } }; row(1+(r()*2|0)); row(5);
    if(!g.includes(WALL)) continue; for(let i=0;i<8;i++){ const k=r()*N*7|0; if(!g[k]&&!TRACKS.includes(k/N|0)&&!sp.some(q=>cheb(q[0],q[1],k%N,k/N|0)<2)){ g[k]=ROCK; g[flip(k)]=ROCK; } }
    if(finish(r,g,sp,15,3)&&apart(g,sp)) return {g,sp}; } }
// 炸藥桶：把幾顆岩石換成桶子，所以地形的公平性不變。離出生點至少 3 格
function kegs(r,g,sp,n){ const A=shuf(g.map((v,k)=>k).filter(k=>g[k]===ROCK&&k<flip(k)&&!sp.some(q=>cheb(q[0],q[1],k%N,k/N|0)<3||cheb(q[0],q[1],flip(k)%N,flip(k)/N|0)<3)),r); for(const k of A.slice(0,n)){ g[k]=KEG; g[flip(k)]=KEG; } return g; }
function makeMap(r,spots){ // 转 180 度完全一样
  for(;;){ const g=new Array(N*N).fill(0), put=(x,y,t)=>{ if(inb(x,y)&&!spots.some(s=>cheb(s[0],s[1],x,y)<2||cheb(N-1-s[0],N-1-s[1],x,y)<2)){ g[y*N+x]=t; g[(N-1-y)*N+N-1-x]=t; } };
    for(let i=0;i<9;i++){ const x=r()*N|0,y=r()*8|0; put(x,y,ROCK); if(r()<.6) put(x+(r()<.5?1:0),y+(r()<.5?1:0),ROCK); }
    for(let i=0;i<5;i++){ let x=r()*N|0,y=r()*8|0; for(let k=0;k<5;k++){ put(x,y,TREE); const d=ORTH[r()*4|0]; x+=d[0]; y+=d[1]; } } // 树林成片
    g[MID*N+MID]=0; const st=spots[0][1]*N+spots[0][0], seen=new Set([st]), q=[st];
    while(q.length){ const c=q.pop(),x=c%N,y=c/N|0; for(const [dx,dy] of ORTH){ const a=x+dx,b=y+dy,k=b*N+a; if(inb(a,b)&&g[k]!==ROCK&&!seen.has(k)){ seen.add(k); q.push(k); } } }
    if(seen.size===g.filter(v=>v!==ROCK).length) return g; } }
// units: [{c,w}]，2 人或 6 人
const shuf=(a,r)=>{ for(let i=a.length-1;i>0;i--){ const j=r()*(i+1)|0; [a[i],a[j]]=[a[j],a[i]]; } return a; };
function newGame(units,seed,map){
  use(map); const r=rng(seed), n6=units.length>2, team=units.length===4, nn=team?4:n6?6:2, mk=MP.id==='canyon'?makeCanyon(r):MP.id==='desert'?null:{town:makeTown,snow:makeSnow,mine:makeMine,yard:makeYard}[MP.id](r,nn), sp=mk?(MP.id==='canyon'?team?teamSpots(mk.g):!n6?duelSpots(mk.g):mk.sp:mk.sp):SPOTS.desert[units.length], g=mk?mk.g:makeMap(r,sp), H=MP.H, order=sp.map((_,i)=>i);
  if(sp.length>2&&!team) for(let i=order.length-1;i>0;i--){ const j=r()*(i+1)|0; [order[i],order[j]]=[order[j],order[i]]; }
  kegs(r,g,sp,MP.id==='canyon'?3:2); use(map,g); const box=[MP.MY*N+MID]; for(let n=0,t=0;n<(sp.length>2?3:2)&&t<500;t++){ const x=r()*N|0,y=r()*H|0,k=y*N+x,m=N*H-1-k; if(!free(g[k])||MP.id==='yard'&&TRACKS.includes(y)||box.includes(k)||k===m||sp.some(s=>cheb(s[0],s[1],x,y)<3||cheb(N-1-s[0],H-1-s[1],x,y)<3)) continue; box.push(k,m); n++; }
  const P=units.map((u,i)=>({c:u.c,w:u.w,x:sp[order[i]][0],y:sp[order[i]][1],hp:CHARS[u.c].hp||HP,on:1,wcd:0,scd:0,tie:0,shown:0,eagle:0,mv:1,ac:1,place:0,vest:0,heavy:0,cloak:0,dz:0,pk:null,ko:0,...(team?{t:i%2,back:0}:{})}));
  const S={map:MP.id,team:team?1:0,g,box,P,cur:0,round:1,win:-1,gold:-1,noon:0,next:null,rs:r()*2**31|0,evq:MP.id==='yard'?['train','train',r()<.5?'drop':'twist','train','train','train','train']:sp.length>2?[...shuf(['train','drop'],r),...shuf(['train',['noon','rush','twist'][r()*3|0]],r),...shuf(['train',r()<.5?'drop':'twist'],r)]:[...shuf(['train','drop'],r),...shuf(['train',r()<.5?'rush':'twist'],r)],mem:P.map(()=>P.map(()=>null)),kb:P.map(()=>box.slice())}; remember(S); return S; }
function clone(S){ return {map:S.map,team:S.team,g:S.g,box:S.box,P:S.P.map(p=>({c:p.c,w:p.w,x:p.x,y:p.y,hp:p.hp,on:p.on,wcd:p.wcd,scd:p.scd,tie:p.tie,shown:p.shown,eagle:p.eagle,mv:p.mv,ac:p.ac,place:p.place,st:p.st,sn:p.sn,vest:p.vest,heavy:p.heavy,cloak:p.cloak,dz:p.dz,pk:p.pk,ko:p.ko,t:p.t,back:p.back,jam:p.jam,by:p.by})),gold:S.gold,noon:S.noon,next:S.next,rs:S.rs,evq:S.evq,cur:S.cur,round:S.round,win:S.win,mem:S.mem,kb:S.kb,sim:S.sim,hr:S.hr}; }
function at(S,x,y){ for(let i=0;i<S.P.length;i++){ const p=S.P[i]; if(p.on&&p.x===x&&p.y===y) return i; } return -1; }

/* ---- 视野 ---- */
function ray(g,a,b,x,y){ const n=cheb(a,b,x,y); for(let k=1;k<n;k++){ const u=Math.round(a+(x-a)*k/n),v=Math.round(b+(y-b)*k/n); if(!flat(g[v*N+u])) return false; } return true; }
const canSee=(g,a,b,x,y)=>cheb(a,b,x,y)<=MP.sight&&(ray(g,a,b,x,y)||ray(g,x,y,a,b)); // 看得到这个格子
function sees(S,i,j){ if(!S.team) return sees1(S,i,j); return i===j||S.P[i].t===S.P[j].t||S.noon===S.round||crew(S,i).some(k=>sees1(S,k,j)); }
function sees1(S,i,j){ const p=S.P[i],q=S.P[j]; if(i===j||S.noon===S.round) return true; if(p.eagle) return true; if(q.cloak&&cheb(p.x,p.y,q.x,q.y)>1) return false; if(q.shown&&(q.st===i||cheb(p.x,p.y,q.x,q.y)<=MP.sight)) return true; // 开枪只暴露给 6 格内的人和被打中的人
  if(S.g[q.y*N+q.x]===TREE&&cheb(p.x,p.y,q.x,q.y)>2) return false; return canSee(S.g,p.x,p.y,q.x,q.y); }
function remember(S){ if(S.sim) return; S.kb=S.kb.map((m,i)=>{ if(!crew(S,i).length) return m; const v=k=>lits(S,i,k%N,k/N|0); return m.filter(k=>!v(k)).concat(S.box.filter(v)); }); S.mem=S.mem.map((m,i)=>crew(S,i).length?m.map((o,j)=>{ const q=S.P[j]; if(i===j||!q.on) return null; if(sees(S,i,j)) return [q.x,q.y,S.round]; if(o&&crew(S,i).some(k=>canSee(S.g,S.P[k].x,S.P[k].y,o[0],o[1])&&(S.g[o[1]*N+o[0]]!==TREE||cheb(S.P[k].x,S.P[k].y,o[0],o[1])<=2))) return null; return o; }):m); }
// 某个玩家眼里的局面：看不见的人直接拿掉。电脑只拿得到这个。
function view(S,i){ const V=clone(S); V.sim=true; V.rs=0; V.evq=[]; V.P.forEach((q,j)=>{ if(q.on&&!sees(S,i,j)){ q.on=0; q.hid=1; q.x=q.y=-1; q.hp=0; q.wcd=q.scd=q.tie=q.shown=q.mv=q.ac=q.eagle=q.vest=q.heavy=q.jam=q.cloak=q.dz=0; q.pk=null; q.by=-1; } });
  V.box=S.kb[i]; if(!V.box.includes(V.gold)) V.gold=-1; V.kb=[]; V.mem=S.mem.map((m,k)=>k===i?m:[]); return V; }

const safeR=r=>r<4?7:Math.max(0,7-((r-2)>>1));
const inStorm=(x,y,r)=>{ if(r>21) return true; const e=MP.ext(safeR(r)); return Math.abs(x-MID)>e[0]||Math.abs(y-MP.MY)>e[1]; };

/* ---- 走 ---- 每个走法带路径；路上撞到看不见的人会停在他前面 */
function moves(S,i){ const p=S.P[i],g=S.g,out=[]; if(p.tie) return out; const smash=p.c==='bear';
  const land=(x,y)=>{ if(!inb(x,y)||hard(g[y*N+x])&&!(smash&&g[y*N+x]===ROCK)) return 0; const j=at(S,x,y); return j<0?1:j!==i&&S.P[j].hp===1&&!pal(S,i,j)?2:0; };
  const icy=(x,y)=>g[y*N+x]===ICE&&!S.box.includes(y*N+x); // 滑到箱子會停
  const glide=(x,y,dx,dy)=>{ const o=[]; while(icy(x,y)){ x+=dx; y+=dy; if(land(x,y)!==1) break; o.push([x,y]); } return o; }; // 冰面：照原方向滑到出去或撞到東西為止
  const slide=(dirs,n,dig)=>{ for(const [dx,dy] of dirs){ const path=[]; for(let d=1;d<=n;d++){ const x=p.x+dx*d,y=p.y+dy*d; if(!inb(x,y)) break; if(dig&&hard(g[y*N+x])) continue; const k=land(x,y); if(!k) break; path.push([x,y]); if(k===1&&icy(x,y)){ path.push(...glide(x,y,dx,dy)); const e=path[path.length-1]; out.push({t:'m',x:e[0],y:e[1],path:path.slice()}); break; } out.push({t:'m',x,y,path:path.slice(),...(k===2?{j:at(S,x,y)}:{})}); if(k===2) break; } } };
  if(p.c==='gun') slide(ALL,CHARS.gun.go); else if(p.c==='hunter'){ slide(DIAG,CHARS.hunter.go); slide(ORTH,CHARS.hunter.orth); } else if(p.c==='lasso') { slide(ORTH,CHARS.lasso.go); slide(DIAG,CHARS.lasso.diag); } else if(p.c==='miner') slide(ORTH,CHARS.miner.go,true); else if(p.c==='doc') slide(ALL,CHARS.doc.go); else if(p.c==='bear'){ slide(ORTH,CHARS.bear.go); slide(DIAG,CHARS.bear.diag); }
  else if(p.c==='magic'){ for(const [dx,dy] of ALL) for(const d of CHARS.magic.hop){ const x=p.x+dx*d,y=p.y+dy*d,k=land(x,y); if(!k) continue; const path=[[x,y],...(k===1?glide(x,y,dx,dy):[])], e=path[path.length-1]; out.push({t:'m',x:e[0],y:e[1],path,hop:1,...(k===2?{j:at(S,x,y)}:{})}); } } // 瞬移：中間有什麼都跳過去
  else { const seen=new Set([p.y*N+p.x]), add=(x,y,path)=>{ const k=land(x,y); if(k===1&&icy(x,y)){ const q=path.length?path[path.length-1]:[p.x,p.y], ax=x-q[0], ay=y-q[1], G=glide(x,y,Math.abs(ax)>Math.abs(ay)?Math.sign(ax):0,Math.abs(ay)>Math.abs(ax)?Math.sign(ay):0), e=G.length?G[G.length-1]:[x,y]; if(!seen.has(e[1]*N+e[0])){ seen.add(e[1]*N+e[0]); out.push({t:'m',x:e[0],y:e[1],path:[...path,[x,y],...G]}); } return 0; }
      if(k&&!seen.has(y*N+x)){ seen.add(y*N+x); out.push({t:'m',x,y,path:[...path,[x,y]],...(k===2?{j:at(S,x,y)}:{})}); } return k; };
    const first=L.filter(([a,b])=>add(p.x+a,p.y+b,[])===1); for(const [a,b] of first) for(const [c,d] of L) if(a*c+b*d>=CHARS.rider.fwd) add(p.x+a+c,p.y+b+d,[[p.x+a,p.y+b]]); }
  return out; }
/* ---- 一槍打很多人的武器 ---- 子彈怎麼飛只看地形（lanes），不看人，所以不會洩漏誰躲在哪 */
const sideOf=(dx,dy)=>dx&&dy?[[dx,-dy],[-dx,dy]]:[[dy,dx],[-dy,-dx]];
// 從 (x,y) 朝 (dx,dy) 打：每條彈道一串格子 [x,y,傷害]。碰到炸藥桶就停在桶子那格
function lanes(g,x,y,wp,eagle,dx,dy){ const w=WEAPONS[wp],R=eagle?w.range*2:w.range, go=(a,b,u,v,n,d)=>{ const L=[]; for(let k=0;k<n;k++,a+=u,b+=v){ if(!inb(a,b)||!eagle&&g[b*N+a]===ROCK) return [L,1]; L.push([a,b,d]); if(g[b*N+a]===KEG) return [L,0]; } return [L,0]; };
  if(w.multi==='fan'){ const [u,v]=[dy,dx], out=[go(x+dx,y+dy,dx,dy,R,w.mid)[0]]; if(out[0].length&&g[(y+dy)*N+x+dx]!==KEG) for(const s of [1,-1]) out.push(go(x+dx*2+u*s,y+dy*2+v*s,dx,dy,R-1,1)[0]); return out; }
  const [L,stop]=go(x+dx,y+dy,dx,dy,R,1); if(w.multi!=='bend'||!stop||!L.length) return [L]; const e=L[L.length-1]; return [L,...sideOf(dx,dy).map(([u,v])=>go(e[0]+u,e[1]+v,u,v,w.bend,1)[0])]; }
// 點 (tx,ty) 是朝哪個方向打：直的先算，再算彈過去的，近的優先
function aimDir(g,x,y,wp,eagle,tx,ty){ const w=WEAPONS[wp], a=tx-x, b=ty-y; if(w.multi==='fan') return Math.abs(a)>=Math.abs(b)?[Math.sign(a),0]:[0,Math.sign(b)]; const s=[Math.sign(a),Math.sign(b)]; if(w.multi!=='bend'||!a||!b||Math.abs(a)===Math.abs(b)){ if(w.multi!=='bend'||lanes(g,x,y,wp,eagle,...s)[0].some(c=>c[0]===tx&&c[1]===ty)) return s; }
  let best=null,bv=99; for(const [dx,dy] of ALL){ const L=lanes(g,x,y,wp,eagle,dx,dy); for(let k=1;k<L.length;k++){ const n=L[k].findIndex(c=>c[0]===tx&&c[1]===ty); if(n>=0&&L[0].length+n<bv){ bv=L[0].length+n; best=[dx,dy]; } } } return best||s; }
// 這一槍真的會打中誰：hits [[編號,傷害]]、kegs 引爆的桶子、cut 打爛的樹、segs 子彈飛過的線段（給畫面用）
function fire(S,i,tx,ty){ const p=S.P[i],w=WEAPONS[p.w],D=aimDir(S.g,p.x,p.y,p.w,p.eagle,tx,ty),L=lanes(S.g,p.x,p.y,p.w,p.eagle,...D),hits=[],kegs=[],cut=[],segs=[], dm=d=>(p.dbl&&p.ac===1?1:d)+(p.heavy?1:0), foe=(x,y)=>{ const j=at(S,x,y); return j>=0&&j!==i&&!pal(S,i,j)?j:-1; };
  let end=null; for(let k=0;k<L.length;k++){ if(k&&w.multi==='bend'&&(hits.length||kegs.length)&&end) break; const C=L[k]; if(!C.length) continue; let e=C[C.length-1]; for(const c of C){ const v=S.g[c[1]*N+c[0]], j=foe(c[0],c[1]); if(v===KEG){ kegs.push([c[0],c[1]]); e=c; break; } if(j>=0){ hits.push([j,dm(c[2])]); if(w.multi!=='fan'){ e=c; break; } } if(v===TREE&&w.multi==='fan') cut.push([c[0],c[1]]); }
    const o=k&&w.multi==='bend'?L[0][L[0].length-1]:k?[C[0][0]-D[0],C[0][1]-D[1]]:[p.x,p.y]; segs.push([o[0],o[1],e[0],e[1]]); if(!k) end=hits.length||kegs.length?e:null; }
  if(w.multi==='hop'&&hits.length){ const d=hits[0][1], seen=[i,hits[0][0]]; let c=S.P[hits[0][0]]; for(let n=0;n<w.more;n++){ let b=-1,bv=99; S.P.forEach((q,j)=>{ if(!q.on||seen.includes(j)||pal(S,i,j)) return; const v=cheb(c.x,c.y,q.x,q.y); if(v<=w.hop&&v<bv&&(ray(S.g,c.x,c.y,q.x,q.y)||ray(S.g,q.x,q.y,c.x,c.y))){ bv=v; b=j; } }); if(b<0) break; seen.push(b); hits.push([b,d]); segs.push([c.x,c.y,S.P[b].x,S.P[b].y]); c=S.P[b]; } }
  return {hits,kegs,cut,segs}; }
const victims=(S,i,x,y)=>{ if(WEAPONS[S.P[i].w].multi) return fire(S,i,x,y).hits; const h=hitOf(S,i,x,y); return h?[h]:[]; };
/* ---- 枪 ---- 从 (x,y) 能覆盖的格子 [x,y,伤害] */
function cover(g,x,y,wp,eagle){ const w=WEAPONS[wp],R=eagle?w.range*2:w.range,out=[];
  if(w.ring){ for(let b=y-R;b<=y+R;b++) for(let a=x-R;a<=x+R;a++) if(inb(a,b)&&cheb(a,b,x,y)>=w.ring&&over(x,y,a,b)) out.push([a,b,1]); return out; }
  if(w.multi){ const m=new Map(); for(const [dx,dy] of w.dirs) lanes(g,x,y,wp,eagle,dx,dy).forEach((L,k)=>{ for(const c of L){ if(c[0]===x&&c[1]===y) continue; const q=c[1]*N+c[0], o=m.get(q); if(!o||o[2]<c[2]) m.set(q,c); } }); return [...m.values()]; }
  for(const [dx,dy] of w.dirs) for(let d=1;d<=R;d++){ const a=x+dx*d,b=y+dy*d; if(!inb(a,b)||(!eagle&&g[b*N+a]===ROCK)) break; out.push([a,b,w.dmg(d)]); if(g[b*N+a]===KEG) break; }
  return out; }
function hitOf(S,i,x,y){ // 朝 (x,y) 开枪会打中谁：[编号,伤害] 或 null
  const p=S.P[i],w=WEAPONS[p.w]; if(w.multi){ const H=fire(S,i,x,y).hits; return H.find(h=>S.P[h[0]].x===x&&S.P[h[0]].y===y)||H[0]||null; } if(w.ring){ const j=at(S,x,y); return j<0||j===i||pal(S,i,j)||!over(p.x,p.y,x,y)?null:[j,1+(p.heavy?1:0)]; }
  const sx=Math.sign(x-p.x),sy=Math.sign(y-p.y),R=p.eagle?w.range*2:w.range;
  for(let d=1;d<=R;d++){ const a=p.x+sx*d,b=p.y+sy*d; if(!inb(a,b)||S.g[b*N+a]===KEG||(!p.eagle&&S.g[b*N+a]===ROCK)) return null; const j=at(S,a,b); if(j>=0&&!pal(S,i,j)) return [j,(p.dbl&&p.ac===1?1:w.dmg(d))+(p.heavy?1:0)]; } return null; }
// 朝 (x,y) 開槍會不會先打到炸藥桶
function kegOf(S,i,x,y){ const p=S.P[i],w=WEAPONS[p.w]; if(w.multi){ const K=fire(S,i,x,y).kegs; return K.find(k=>k[0]===x&&k[1]===y)||K[0]||null; } if(w.ring) return S.g[y*N+x]===KEG&&over(p.x,p.y,x,y)?[x,y]:null; const sx=Math.sign(x-p.x),sy=Math.sign(y-p.y),R=p.eagle?w.range*2:w.range; for(let d=1;d<=R;d++){ const a=p.x+sx*d,b=p.y+sy*d; if(!inb(a,b)) return null; const v=S.g[b*N+a]; if(v===KEG) return [a,b]; if(v===ROCK&&!p.eagle) return null; const j=at(S,a,b); if(j>=0&&!pal(S,i,j)) return null; } return null; }
// 爆炸會波及哪些格子：九宮格，碰到別的桶子就連環爆。回傳 [爆點...] 和 Map(格子→扣血)
const KEGDMG=2;
function blastMap(g,x,y,n){ const C=[[x,y,n]], seen=new Set([y*N+x]), m=new Map(); for(let q=0;q<C.length;q++){ const [cx,cy,d]=C[q]; for(let b=cy-1;b<=cy+1;b++) for(let a=cx-1;a<=cx+1;a++) if(inb(a,b)){ const k=b*N+a; if((m.get(k)||0)<d) m.set(k,d); if(g[k]===KEG&&!seen.has(k)){ seen.add(k); C.push([a,b,KEGDMG]); } } } return [C,m]; }
// 真的炸：岩石、樹、桶子清掉，範圍裡的人扣血（一次爆炸每人只算一次，不傷隊友）。by：誰引爆的，-1 是火車
function blast(S,x,y,n,by,ev){ const [C,m]=blastMap(S.g,x,y,n), hit=[]; S.g=S.g.slice(); for(const [a,b,d] of C) ev&&ev.push({e:'boom',x:a,y:b,...(d===KEGDMG?{keg:1}:{})}); for(const k of m.keys()) if(S.g[k]===ROCK||S.g[k]===TREE||S.g[k]===KEG) S.g[k]=0;
  for(const [k,d] of m){ const j=at(S,k%N,k/N|0); if(j>=0&&!(by>=0&&pal(S,by,j))){ hit.push([j,S.P[j].hp]); hurt(S,j,d,ev,'boom',by>=0&&by!==j?by:undefined); } } for(const [j,n0] of hit) if(j!==by) knock(S,j,by,n0,ev); }
const canShoot=p=>p.ac>0&&(!p.wcd||p.dbl);
const hurtPal=(S,i)=>S.team?crew(S,i).filter(k=>k!==i&&S.P[k].hp<HP&&cheb(S.P[k].x,S.P[k].y,S.P[i].x,S.P[i].y)<=HEAL):[]; // 醫生順便幫 4 格內的隊友補血（補到 3 滴）
function skills(S,i){ const p=S.P[i],out=[]; if(p.scd) return out;
  if(p.c==='gun'||p.c==='hunter'||p.c==='rider') out.push({t:'k'}); if(p.c==='doc'&&(p.hp<MAXHP||hurtPal(S,i).length)) out.push({t:'k'});
  if(p.c==='bear'&&!p.jam) for(const [dx,dy] of ALL) for(let d=1;d<=CHARS.bear.run;d++){ const x=p.x+dx*d,y=p.y+dy*d; if(!inb(x,y)||S.g[y*N+x]===KEG) break; const j=at(S,x,y); if(j>=0){ if(!pal(S,i,j)) out.push({t:'k',x,y,j}); break; } } // 衝撞：岩石擋不住
  if(p.c==='magic') S.P.forEach((q,j)=>{ if(j!==i&&q.on&&cheb(p.x,p.y,q.x,q.y)<=CHARS.magic.far) out.push({t:'k',x:q.x,y:q.y,j}); });
  if(p.c==='lasso') for(const [dx,dy] of ALL) for(let d=1;d<=CHARS.lasso.rope;d++){ const x=p.x+dx*d,y=p.y+dy*d; if(!inb(x,y)||hard(S.g[y*N+x])) break; const j=at(S,x,y); if(j>=0){ if(!(d===1&&pal(S,i,j))) out.push({t:'k',x,y,j,px:p.x+dx,py:p.y+dy}); break; } }
  if(p.c==='miner') for(let y=p.y-4;y<=p.y+4;y++) for(let x=p.x-4;x<=p.x+4;x++) if(inb(x,y)&&(x!==p.x||y!==p.y)) out.push({t:'k',x,y});
  return out; }

function die(S,j,ev){ const q=S.P[j], k0=q.y*N+q.x, star=q.ko>=WANTED; q.on=0; q.hp=0; q.place=S.P.filter(o=>o.on).length+1; if(S.team) q.back=S.round<=LASTBACK-BACK?S.round+BACK:0; if(S.g[k0]!==ROCK&&S.g[k0]!==HOLE){ if(!S.box.includes(k0)) S.box=S.box.concat(k0); if(star) S.gold=k0; } ev&&ev.push({e:'down',j,x:q.x,y:q.y,...(star?{star:1}:{})}); }
const WANTED=2; // 放倒這麼多人就變成通緝犯，倒下會掉金箱子
function hurt(S,j,n,ev,why,by){ const q=S.P[j]; if(!q.on) return; if(q.vest&&why!=='storm'){ q.vest=0; S.hr={...S.hr,[j]:S.round}; ev&&ev.push({e:'block',j,why}); return; } q.hp=Math.max(0,q.hp-n); if(why!=='storm') S.hr={...S.hr,[j]:S.round}; ev&&ev.push({e:'hurt',j,n,hp:q.hp,why,...(by>=0?{by}:{})}); if(!q.hp) die(S,j,ev); }
/* ---- 摔上鐵軌 ---- 火車預告之後，離鐵軌 EDGE 格以內的人中槍（或被炸）就會摔在鐵軌上，走不動，直到火車開過。
   還能開槍和用技能；放倒人、快靴、騎手技能多出來的那一步可以爬走，隊友也能用套索拉開。鐵背心擋下的那一下不會摔。by：誰害的，火車撞倒人時功勞算他的 */
const EDGE=2; // 離鐵軌幾格以內中槍會摔上去
const offTrack=(S,x,y)=>S.next&&S.next.k==='train'?Math.abs((S.next.v?x:y)-S.next.at):99;
function knock(S,j,by,n0,ev){ const q=S.P[j]; if(!q.on||q.hp>=n0) return; const d=offTrack(S,q.x,q.y); if(d>EDGE) return; const n=S.next; if(d){ let to=null; for(const o of [0,1,-1]){ const x=n.v?n.at:q.x+o,y=n.v?q.y+o:n.at; if(inb(x,y)&&!hard(S.g[y*N+x])&&at(S,x,y)<0){ to=[x,y]; break; } } if(!to) return; [q.x,q.y]=to; } q.jam=1; q.mv=0; q.by=by; ev&&ev.push({e:'fall',j,x:q.x,y:q.y,by}); }
/* ---- 箱子 ---- 開到兩張挑一張（空投是三張）。模擬時不抽，免得電腦偷看結果 */
const BOOST=['heart','vest','heavy','boots','quick','cloak'];
const roll=S=>{ const a=S.rs=(S.rs+0x6D2B79F5)|0; let t=Math.imul(a^(a>>>15),1|a); t=(t+Math.imul(t^(t>>>7),61|t))^t; return ((t^(t>>>14))>>>0)/4294967296; };
function loot(S,i,ev){ const p=S.P[i],k=p.y*N+p.x; if(!p.on||!S.box.includes(k)) return; S.box=S.box.filter(b=>b!==k); const gold=S.gold===k; if(gold) S.gold=-1;
  if(S.sim){ if(p.hp<MAXHP) p.hp++; else p.vest=1; return; }
  const L=shuf(BOOST.filter(b=>!(b==='heart'&&p.hp>=MAXHP)&&!(b==='vest'&&p.vest)&&!(b==='heavy'&&p.heavy)&&!((b==='boots'||b==='quick')&&p.tie)),()=>roll(S)); p.pk=L.slice(0,gold?3:2); ev&&ev.push({e:'loot',i,gold}); }
function take(S,i,b,ev){ const p=S.P[i]; p.pk=null; if(b==='heart') p.hp=Math.min(MAXHP,p.hp+1); else if(b==='vest') p.vest=1; else if(b==='heavy') p.heavy=1; else if(b==='boots') p.mv++; else if(b==='cloak') p.cloak=1; else { p.ac++; p.wcd=0; p.scd=0; } ev&&ev.push({e:'boost',i,b}); }
function check(S){ if(S.team){ const T=[0,1].map(t=>S.P.some(p=>p.on&&p.t===t)); if(T[0]&&T[1]) return; S.win=T[0]?0:T[1]?1:-2; if(S.win>=0) S.P.forEach(p=>{ p.place=p.t===S.win?1:2; }); return; } const a=S.P.map((p,i)=>i).filter(i=>S.P[i].on); if(a.length===1){ S.win=a[0]; S.P[a[0]].place=1; } else if(!a.length) S.win=-2; }
// 动作：m 走 / s 开枪 / k 技能 / end 结束回合。一回合可以走一次、开一枪，技能不占动作
function apply(S0,a,ev){ const S=clone(S0),i=S.cur,p=S.P[i],alive=S.P.filter(q=>q.on).length; if(a.t==='pick'){ take(S,i,p.pk[a.n]||p.pk[0],ev); return S; }
  if(S0.P[i].dbl) p.dbl=1;
  if(a.t==='m'){ p.mv--; p.jam=0; p.by=-1; let to=null,bump=-1; for(const [x,y] of a.path){ if(p.c==='bear'&&S.g[y*N+x]===ROCK){ S.g=S.g.slice(); S.g[y*N+x]=0; ev&&ev.push({e:'smash',i,x,y}); } const j=at(S,x,y); if(j>=0){ if(a.j===j&&S.P[j].hp===1){ S.P[j].on=1; to=[x,y]; const q=S.P[j]; ev&&ev.push({e:'move',i,x,y,eat:1}); p.x=x; p.y=y; ev&&ev.push({e:'eat',j}); q.hp=0; die(S,j,ev); break; } bump=j; break; } to=[x,y]; }
    if(to&&(p.x!==to[0]||p.y!==to[1])){ p.x=to[0]; p.y=to[1]; ev&&ev.push({e:'move',i,x:p.x,y:p.y,...(a.hop?{hop:1}:{})}); if(S.g[p.y*N+p.x]===HOLE){ const k=flip(p.y*N+p.x),x=k%N,y=k/N|0; if(S.g[k]===HOLE){ const j=at(S,x,y); if(j>=0) bump=j; else { p.x=x; p.y=y; ev&&ev.push({e:'move',i,x,y,tp:1}); } } } } if(bump>=0){ S.P[bump].shown=1; p.shown=1; ev&&ev.push({e:'bump',i,j:bump}); } loot(S,i,ev); }
  else if(a.t==='s'&&WEAPONS[p.w].multi){ const w=WEAPONS[p.w], F=fire(S,i,a.x,a.y), h=hitOf(S,i,a.x,a.y), e=h?[S.P[h[0]].x,S.P[h[0]].y]:F.segs.length?F.segs[0].slice(2):[a.x,a.y], n0=F.hits.map(q=>S.P[q[0]].hp); p.ac--; p.wcd=w.rest&&!p.dbl?w.rest+1:0; p.shown=1; p.st=h?h[0]:-1; if(h||F.kegs.length) p.heavy=0;
    if(F.cut.length){ S.g=S.g.slice(); for(const [x,y] of F.cut) S.g[y*N+x]=0; } ev&&ev.push({e:'shot',i,j:h?h[0]:-1,x:e[0],y:e[1],segs:F.segs,...(F.cut.length?{cut:F.cut}:{}),...(F.kegs.length?{keg:1}:{})});
    F.hits.forEach(([j,d],k)=>{ hurt(S,j,d,ev,i); knock(S,j,i,n0[k],ev); }); for(const [x,y] of F.kegs) if(S.g[y*N+x]===KEG) blast(S,x,y,KEGDMG,i,ev); }
  else if(a.t==='s'){ const h=hitOf(S,i,a.x,a.y),w=WEAPONS[p.w],kg=h?null:kegOf(S,i,a.x,a.y); p.ac--; p.wcd=w.rest&&!p.dbl?w.rest+1:0; if(!w.ring){ p.shown=1; p.st=h?h[0]:-1; } let e=[a.x,a.y];
    if(!w.ring&&!h){ const sx=Math.sign(a.x-p.x),sy=Math.sign(a.y-p.y),R=p.eagle?w.range*2:w.range; for(let d=1;d<=R;d++){ const x=p.x+sx*d,y=p.y+sy*d; if(!inb(x,y)||(!p.eagle&&S.g[y*N+x]===ROCK)) break; e=[x,y]; if(S.g[y*N+x]===KEG) break; } }
    ev&&ev.push({e:'shot',i,j:h?h[0]:-1,x:h?S.P[h[0]].x:e[0],y:h?S.P[h[0]].y:e[1],...(kg?{keg:1}:{})}); if(kg){ p.heavy=0; blast(S,kg[0],kg[1],KEGDMG,i,ev); } if(h){ const n0=S.P[h[0]].hp; p.heavy=0; hurt(S,h[0],h[1],ev,i); knock(S,h[0],i,n0,ev); } }
  else if(a.t==='k'){ p.scd=CHARS[p.c].cd+1; ev&&ev.push({e:'skill',i});
    if(p.c==='gun'){ p.ac++; p.dbl=1; p.wcd=0; } else if(p.c==='rider') p.mv++; else if(p.c==='hunter') p.eagle=1; else if(p.c==='doc'){ const L=hurtPal(S,i); if(p.hp<MAXHP){ p.hp++; ev&&ev.push({e:'heal',i}); } for(const k of L){ S.P[k].hp++; ev&&ev.push({e:'heal',i:k}); } }
    else if(p.c==='lasso'){ const q=S.P[a.j]; ev&&ev.push({e:'rope',i,j:a.j}); q.x=a.px; q.y=a.py; q.jam=0; q.by=-1; if(!pal(S,i,a.j)){ q.tie=1; if(onTrack(S,q.x,q.y)) q.by=i; } // 拉隊友是救人，不會綁住他
      ev&&ev.push({e:'move',i:a.j,x:q.x,y:q.y,pulled:1}); }
    else if(p.c==='miner'){ ev&&ev.push({e:'bomb',i,x:a.x,y:a.y}); blast(S,a.x,a.y,S.g[a.y*N+a.x]===KEG?KEGDMG:1,i,ev); }
    else if(p.c==='bear') ram(S,i,Math.sign(a.x-p.x),Math.sign(a.y-p.y),ev);
    else if(p.c==='magic'){ const q=S.P[a.j], w=[p.x,p.y], foe=!pal(S,i,a.j); ev&&ev.push({e:'swap',i,j:a.j}); [p.x,p.y]=[q.x,q.y]; [q.x,q.y]=w; p.jam=0; p.by=-1; if(p.mv<=0&&!p.ac) p.mv=0; q.jam=0; q.by=-1; if(foe){ q.dz=1; if(onTrack(S,q.x,q.y)){ q.jam=1; q.by=i; } } // 換位：自己站在鐵軌上就換別人去站
      ev&&ev.push({e:'move',i,x:p.x,y:p.y,tp:1},{e:'move',i:a.j,x:q.x,y:q.y,tp:1}); if(q.jam) ev&&ev.push({e:'fall',j:a.j,x:q.x,y:q.y,by:i}); } }
  else { if(inStorm(p.x,p.y,S.round)) hurt(S,i,1,ev,'storm'); p.tie=0; p.dz=0; p.eagle=0; check(S); if(S.win===-1&&!S.sim) nextTurn(S,ev); remember(S); return S; }
  check(S); const ko=alive-S.P.filter(q=>q.on).length; if(ko&&p.on){ p.ko+=ko; p.mv=Math.max(p.mv,1); p.ac=Math.max(p.ac,1); p.wcd=0; if(S.win===-1) ev&&ev.push({e:'again',i}); } // 放倒人：再走一次、再開一槍
  if(S.win===-1&&!p.on) nextTurn(S,ev); remember(S); return S; }
// 大熊衝撞：沿直線衝到第一個人面前（岩石撞碎），扣 1 血、撞飛最多 3 格；撞到牆、岩石或別人再扣 1，撞到炸藥桶就爆
function ram(S,i,dx,dy,ev){ const p=S.P[i]; let j=-1,x=p.x,y=p.y; S.g=S.g.slice(); for(let d=1;d<=CHARS.bear.run+1;d++){ const a=p.x+dx*d,b=p.y+dy*d; if(!inb(a,b)||S.g[b*N+a]===KEG) break; j=at(S,a,b); if(j>=0) break; if(S.g[b*N+a]===ROCK){ S.g[b*N+a]=0; ev&&ev.push({e:'smash',i,x:a,y:b}); } x=a; y=b; }
  if(x!==p.x||y!==p.y){ p.x=x; p.y=y; ev&&ev.push({e:'move',i,x,y,ram:1}); } if(j<0||pal(S,i,j)) return; const q=S.P[j], n0=q.hp; ev&&ev.push({e:'ram',i,j});
  let n=0,slam=null,k=-1; x=q.x; y=q.y; for(let c=0;c<20;c++){ const a=x+dx,b=y+dy; if(!inb(a,b)||hard(S.g[b*N+a])){ slam=[a,b]; break; } k=at(S,a,b); if(k>=0){ slam=[a,b]; break; } x=a; y=b; if(S.g[b*N+a]===ICE) continue; if(++n>=CHARS.bear.push) break; } // 在冰上會一路滑到底
  if(x!==q.x||y!==q.y){ q.x=x; q.y=y; q.jam=0; ev&&ev.push({e:'move',i:j,x,y,pulled:1,fly:1}); }
  const keg=slam&&inb(...slam)&&S.g[slam[1]*N+slam[0]]===KEG; if(slam&&!keg) ev&&ev.push({e:'slam',j,x:slam[0],y:slam[1]}); hurt(S,j,slam&&!keg?2:1,ev,'ram',i); if(slam&&k>=0&&!pal(S,i,k)&&k!==i) hurt(S,k,1,ev,'ram',i); if(keg) blast(S,slam[0],slam[1],KEGDMG,i,ev); if(q.on) knock(S,j,i,Math.max(n0,q.hp+1),ev); }
function nextTurn(S,ev){ for(;;){ S.cur++; if(S.cur>=S.P.length){ S.cur=0; S.round++; if(!S.sim){ newRound(S,ev); check(S); if(S.win!==-1) return; } }
    const p=S.P[S.cur]; if(!p.on) continue; if(p.wcd) p.wcd--; if(p.scd) p.scd--; p.cloak=0; p.mv=p.tie||p.jam||p.dz?0:1; p.ac=p.tie?0:1; p.dbl=0; p.shown=0; p.st=-1; p.sn=S.P.map((q,j)=>j!==S.cur&&q.on&&sees(S,j,S.cur)?1:0); ev&&ev.push({e:'turn',i:S.cur}); loot(S,S.cur,ev); return; } }
/* ---- 大事件 ---- 偶數回合預告，下一回合發生。地點隨機抽，不看誰在哪裡 */
// 龍捲風：把範圍裡的人捲到別的地方（不扣血，被套住、摔在鐵軌上也會被捲走）
const TWIST=2;
function twist(S,n,ev){ const c=n.c[0],cx=c%N,cy=c/N|0,E=MP.ext(safeR(S.round+1)),A=[]; for(let y=0;y<MP.H;y++) for(let x=0;x<N;x++) if(inb(x,y)&&S.g[y*N+x]===0&&!S.box.includes(y*N+x)&&cheb(x,y,cx,cy)>TWIST&&Math.abs(x-MID)<=Math.max(3,E[0])&&Math.abs(y-MP.MY)<=Math.max(3,E[1])) A.push([x,y]); shuf(A,()=>roll(S)); S.P.forEach((q,j)=>{ if(!q.on||cheb(q.x,q.y,cx,cy)>TWIST) return; while(A.length){ const [x,y]=A.pop(); if(at(S,x,y)>=0) continue; q.x=x; q.y=y; q.jam=0; q.by=-1; ev&&ev.push({e:'move',i:j,x,y,tp:2}); break; } }); }
function newRound(S,ev){ const n=S.next, r=S.round; if(safeR(r)<safeR(r-1)) ev&&ev.push({e:'close'});
  if(n&&n.r===r){ S.next=null; ev&&ev.push({e:'event',n});
    if(n.k==='train'){ S.g=S.g.slice(); const kg=[]; for(let t=0;t<(n.v?MP.H:N);t++){ const c=n.v?t*N+n.at:n.at*N+t; if(S.g[c]===KEG) kg.push(c); else if(S.g[c]===ROCK||S.g[c]===TREE) S.g[c]=0; } if(n.b){ S.box=S.box.filter(k=>!n.b.includes(k)); S.kb=S.kb.map(m=>m.filter(k=>!n.b.includes(k))); } S.P.forEach((q,j)=>{ const by=q.by>=0&&S.P[q.by]&&!pal(S,q.by,j)&&q.by!==j?q.by:-1, on=q.on&&(n.v?q.x:q.y)===n.at; q.jam=0; q.by=-1; if(!on) return; hurt(S,j,2,ev,'train',by); if(!q.on&&by>=0) S.P[by].ko++; }); for(const c of kg) if(S.g[c]===KEG) blast(S,c%N,c/N|0,KEGDMG,-1,ev); } // 沒撿走的餌會被撞爛；鐵軌上的炸藥桶會爆
    else if(n.k==='twist') twist(S,n,ev);
    else if(n.k==='noon') S.noon=r; else { S.box=S.box.concat(n.c.filter(k=>!S.box.includes(k))); S.kb=S.kb.map(m=>m.concat(n.c.filter(k=>!m.includes(k)))); if(n.k==='drop') S.gold=n.c[0]; } }
  if(S.team&&!S.sim) S.P.forEach((p,i)=>{ if(p.on||p.back!==r) return; p.back=0; const m=S.P.find((q,k)=>q.on&&q.t===p.t); if(!m) return; let b=null,bv=1e9; for(let y=0;y<MP.H;y++) for(let x=0;x<N;x++){ const g=S.g[y*N+x]; if(!inb(x,y)||g!==0||at(S,x,y)>=0||inStorm(x,y,r+1)||onTrack(S,x,y)) continue; const v=cheb(x,y,m.x,m.y)*2+S.P.reduce((a,q)=>a+(q.on&&q.t!==p.t&&cheb(x,y,q.x,q.y)<4?3:0),0)+(S.box.includes(y*N+x)?4:0); if(v<bv){ bv=v; b=[x,y]; } } if(!b) return;
    Object.assign(p,{on:1,hp:2,jam:0,by:-1,x:b[0],y:b[1],place:0,tie:0,wcd:0,scd:0,shown:0,eagle:0,vest:0,heavy:0,cloak:0,dz:0,pk:null,mv:1,ac:1,dbl:0,st:-1}); ev&&ev.push({e:'back',i,x:p.x,y:p.y}); });
  if(!(r%2)&&S.evq.length){ const k=S.evq[0], E=MP.ext(Math.max(1,safeR(r+1))), pick=(m,R)=>m-R+(roll(S)*(2*R+1)|0), any=()=>pick(MP.MY,E[1])*N+pick(MID,E[0]); S.evq=S.evq.slice(1); const o={k,r:r+1};
    if(k==='train'){ o.v=MP.id!=='canyon'&&roll(S)<.5?1:0; o.at=o.v?pick(MID,Math.min(RAIL,E[0])):pick(MP.MY,Math.min(RAIL,E[1])); // 山谷的火車從峭壁隧道橫著穿過去；小鎮的火車只走沒有房子的路
      if(MP.id==='town'){ const ok=[]; for(const v of [0,1]) for(let a=MID-E[v?0:1];a<=MID+E[v?0:1];a++){ let f=1; for(let t=0;t<N;t++) if(S.g[v?t*N+a:a*N+t]===WALL) f=0; if(f) ok.push([v,a]); } [o.v,o.at]=ok[roll(S)*ok.length|0]; } if(MP.id==='yard'){ const T=TRACKS.filter(t=>Math.abs(t-MP.MY)<=E[1]); o.v=0; o.at=T[roll(S)*T.length|0]; } o.d=roll(S)<.5?1:-1; o.b=bait(S,o,E); S.box=S.box.concat(o.b); S.kb=S.kb.map(m=>m.concat(o.b.filter(k=>!m.includes(k)))); } else if(k!=='noon'){ o.c=[]; for(let t=0;o.c.length<(k==='rush'?4:1)&&t<300;t++){ const c=any(); if(free(S.g[c])&&!S.box.includes(c)&&!o.c.includes(c)&&(k!=='rush'||t>150||!o.c.some(e=>cheb(e%N,e/N|0,c%N,c/N|0)<3))) o.c.push(c); } if(!o.c.length) return; }
    S.next=o; ev&&ev.push({e:'soon',n:o}); } }
// 火車掉的貨：預告時就在鐵軌上放兩箱，火車一到就撞爛。停上去撿，這回合的路就走完了，要靠箱子裡的鐵背心、快靴或其他辦法脫身
function bait(S,o,E){ const e=E[o.v?1:0], m=o.v?MP.MY:MID, A=[]; for(let t=m-e;t<=m+e;t++){ const x=o.v?o.at:t,y=o.v?t:o.at,k=y*N+x; if(inb(x,y)&&S.g[k]===0&&!S.box.includes(k)) A.push(k); } shuf(A,()=>roll(S)); const B=A.slice(0,1), far=A.find(k=>cheb(k%N,k/N|0,B[0]%N,B[0]/N|0)>=3); if(far!==undefined) B.push(far); return B; }
const onTrack=(S,x,y)=>S.next&&S.next.k==='train'&&(S.next.v?x:y)===S.next.at;

/* ---- 对手下回合能打到哪些格子 ---- */
function danger(V,e){ const q=V.P[e],m=new Map(),kd=new Set(); if(q.tie||q.wcd>1&&!(q.c==='gun'&&q.scd<=1)) return m; const from=[[q.x,q.y]]; if(!q.tie) for(const a of moves(V,e)) if(a.j===undefined) from.push([a.x,a.y]);
  for(const [x,y] of from) for(const [a,b,d] of cover(V.g,x,y,q.w,q.c==='hunter'&&q.scd<=1)){ const k=b*N+a; const z=d+(q.heavy?1:0); if((m.get(k)||0)<z) m.set(k,z); if(V.g[k]===KEG&&!kd.has(k)){ kd.add(k); for(const [c,v] of blastMap(V.g,a,b,KEGDMG)[1]) if((m.get(c)||0)<v) m.set(c,v); } }
  if(q.c==='bear'&&q.scd<=1&&!q.jam) for(const a of skills({...V,P:V.P.map((o,k)=>k===e?{...o,scd:0}:o)},e)) if(a.j===V.cur){ const k=a.y*N+a.x; if((m.get(k)||0)<1) m.set(k,1); } return m; }

/* ---- 电脑 ---- 只收到 view()，看不见的人它也不知道 */
function think(V,lvl,rand){ rand=rand||Math.random; const i=V.cur,me=V.P[i],foes=V.P.map((q,j)=>j).filter(j=>j!==i&&V.P[j].on&&!pal(V,i,j)), mate=V.team?V.P.findIndex((q,j)=>j!==i&&q.on&&pal(V,i,j)):-1, hp0=V.P.map(q=>q.hp);
  const D=lvl===1?[]:foes.map(j=>[j,danger(V,j)]), ghosts=V.mem[i].map((m,j)=>m&&V.P[j].hid?m:null).filter(Boolean), noise=[0,45,9,2][lvl];
  if(me.c==='hunter'&&!me.scd&&!me.eagle&&me.ac&&!me.wcd&&lvl>1&&V.round>2&&!foes.length) return {t:'k'};
  function val(S){ const p=S.P[i]; if(!p.on) return -500; let v=p.hp*34+(p.vest?22:0)+(p.heavy?10:0)+(p.ko-me.ko)*8;
    for(const j of foes){ const q=S.P[j]; v+=(hp0[j]-q.hp)*30+(V.P[j].vest&&!q.vest&&q.on?20:0)+(q.on?0:45)+(q.on&&q.tie?16:0)+(q.on&&q.dz?8:0); if(q.on) v-=Math.abs(cheb(p.x,p.y,q.x,q.y)-(p.hp>1?{colt:3,rifle:5,shotgun:1,bow:3,gatling:2,ricochet:3,axe:3}[p.w]:7))*(lvl===1?1:2); }
    if(mate>=0){ const q=S.P[mate]; v+=q.hp*(q.hp<=HP?22:0); const d=cheb(p.x,p.y,q.x,q.y); if(d>4) v-=(d-4)*(lvl===1?1.5:3); if(d<2) v-=3; } // 組隊：顧隊友的血，別走散
    let t=0; const hid=S.g[p.y*N+p.x]===TREE&&!p.shown; for(const [j,m] of D){ if(!S.P[j].on) continue; const d=m.get(p.y*N+p.x)||0; if(d) t+=(d>=p.hp?50:d*17)*(hid&&cheb(p.x,p.y,S.P[j].x,S.P[j].y)>2?.35:1); } v-=Math.min(t,70);
    if(hid) v+=6; if(p.shown) v-=3;
    if(inStorm(p.x,p.y,S.round)) v-=lvl===1?25:48; else if(inStorm(p.x,p.y,S.round+2)) v-=10;
    { const d=offTrack(S,p.x,p.y); if(!d) v-=p.vest?14:lvl===1?30:V.box.includes(p.y*N+p.x)&&!S.box.includes(p.y*N+p.x)&&p.hp>2?34:70; else if(d<=EDGE&&lvl>1&&foes.length) v-=p.hp>1?12:6; } // 餌：七成機會開得到脫身的東西，血夠才賭
    if(S.next&&S.next.k==='train'){ for(const j of foes){ const q=S.P[j]; if(q.on&&(q.jam||q.tie)&&onTrack(S,q.x,q.y)) v+=lvl===1?45:q.hp<=2?105:65; } if(mate>=0){ const q=S.P[mate]; if((q.jam||q.tie)&&onTrack(S,q.x,q.y)) v-=60; } } { let b=99; const soon=S.next&&S.next.c||[]; for(const k of S.box.concat(soon)) if(!inStorm(k%N,k/N|0,S.round+1)) b=Math.min(b,cheb(p.x,p.y,k%N,k/N|0)); if(b<99) v-=b*(p.hp<MAXHP?2.4:1.5); }
    if(!foes.length) for(const m of ghosts) v-=cheb(p.x,p.y,m[0],m[1])*(p.hp>1?.9:-.5);
    v-=away(p.x,p.y)*(MP.far&&inStorm(p.x,p.y,S.round+1)?2.5:.7);
    if(p.scd&&!me.scd) v-=me.c==='doc'?6:13; if(p.x===me.x&&p.y===me.y&&me.mv) v-=2; return v; }
  let best={v:val(V)+rand()*noise,a:{t:'end'}}; let n=0;
  const walk=(S,first,blind)=>{ if(++n>6000) return; const p=S.P[i]; if(!p.on) return; const go=(a,bonus)=>{ const T=apply(S,a), f=first||a, v=val(T)+blind+bonus+rand()*noise; if(v>best.v) best={v,a:f}; walk(T,f,blind+bonus); };
    if(canShoot(p)){ const done=new Set(); for(const j of foes){ const q=S.P[j]; if(!q.on) continue; const d=[q.x-p.x,q.y-p.y]; if(WEAPONS[p.w].ring||WEAPONS[p.w].multi||!d[0]||!d[1]||Math.abs(d[0])===Math.abs(d[1])) if(cover(S.g,p.x,p.y,p.w,p.eagle).some(c=>c[0]===q.x&&c[1]===q.y)){ const h=hitOf(S,i,q.x,q.y); if(h&&!done.has(h[0])){ done.add(h[0]); go({t:'s',x:q.x,y:q.y},0); } } }
      for(const c of cover(S.g,p.x,p.y,p.w,p.eagle)) if(S.g[c[1]*N+c[0]]===KEG&&kegOf(S,i,c[0],c[1])){ const m=blastMap(S.g,c[0],c[1],KEGDMG)[1]; if(foes.some(j=>S.P[j].on&&m.has(S.P[j].y*N+S.P[j].x))) go({t:'s',x:c[0],y:c[1]},0); }
      if(!foes.length&&lvl>1) for(const m of ghosts) if(V.round-m[2]<=1&&cover(S.g,p.x,p.y,p.w,p.eagle).some(c=>c[0]===m[0]&&c[1]===m[1])) go({t:'s',x:m[0],y:m[1]},7); }
    if(foes.length||me.c==='doc') for(const a of skills(S,i)){ if(a.j!==undefined&&pal(S,i,a.j)) continue; if(p.c==='miner'&&!foes.some(j=>S.P[j].on&&cheb(S.P[j].x,S.P[j].y,a.x,a.y)<=1&&cheb(p.x,p.y,a.x,a.y)>1)) continue; if(p.c==='gun'&&p.ac) continue; if(p.c==='rider'&&p.mv) continue; go(a,0); }
    if(p.mv>0) for(const a of moves(S,i)) go(a,0); };
  walk(V,null,0); return best.a; }

/* ---- 三档难度 ---- 电脑先照常想，再按档位“犯错”。只用自己看得见的局面。
   hit：打人时真的打中真人的机会；last：真人只剩 1 滴血时的机会；foe：打其他电脑的机会；
   grace：前几回合不打真人；one：同一回合内真人最多挨一个电脑打；wander：乱走的机会；dizzy：没躲好风沙的机会；
   公平：电脑这回合开始时，真人得已经看得见它，它才可以打真人（不会从看不见的地方冒出来直接开枪）。高手档只允许原地埋伏 */
const LEVEL={1:{hit:.24,last:.08,foe:.85,grace:2,one:1,wander:.65,dizzy:.45},2:{hit:.58,last:.40,foe:.90,grace:1,one:1,wander:.30,dizzy:.12},3:null};
// 組隊時：隊友電腦的打法（三檔難度）；TEAMHIT 是對手打中真人的機會再乘多少
const ALLY={1:{hit:1,last:1,foe:.45,grace:0,one:0,wander:.45,dizzy:.1,ambush:1},2:{hit:1,last:1,foe:.75,grace:0,one:0,wander:.15,dizzy:.05,ambush:1},3:{hit:1,last:1,foe:1,grace:0,one:0,wander:0,dizzy:0,ambush:1}}, TEAMHIT={1:1.5,2:1,3:.75};
function bot(V,lvl,rand,humans,custom){ rand=rand||Math.random; const L=custom||LEVEL[lvl]||{hit:1,last:1,foe:1,grace:0,one:0,wander:0,dizzy:0,ambush:1};
  const i=V.cur,p=V.P[i]; if(p.pk){ const w=onTrack(V,p.x,p.y)&&!p.vest?{heart:3,vest:8,heavy:1,quick:p.c==='rider'?6:1,boots:8,cloak:0}:{heart:p.hp<3?5:2,vest:4,heavy:3,quick:2,boots:1,cloak:p.hp<2?4.5:2}; let n=0; p.pk.forEach((b,k)=>{ if((w[b]+rand()*2)>(w[p.pk[n]]+.5)) n=k; }); return {t:'pick',n}; } const hum=j=>humans.includes(j), fair=j=>!p.sn||p.sn[j]||(L.ambush&&p.mv>0), effect=a=>{ const ev=[]; apply(V,a,ev); let h=0,f=0,u=0; for(const e of ev) if((e.e==='hurt'&&e.why!=='storm'&&e.j!==i)||e.e==='block'||e.e==='rope'||e.e==='swap'||e.e==='eat'){ if(hum(e.j)){ h=Math.max(h,V.P[e.j].hp===1?2:1); if(!fair(e.j)) u=1; } else f=1; } return [h,f,u]; };
  const lost=rand()<L.dizzy, stroll=()=>{ const A=p.mv>0?moves(V,i).filter(a=>a.j===undefined&&(lost||!inStorm(a.x,a.y,V.round+1)&&!onTrack(V,a.x,a.y))):[]; return A.length?A[rand()*A.length|0]:null; };
  let a=think(V,lvl===3?2:lvl,rand); const hot=a.t==='s'||a.t==='k'||a.j!==undefined;
  if(!hot) return a.t==='m'&&(lost||rand()<L.wander&&!inStorm(p.x,p.y,V.round+1))?stroll()||a:a;
  const [h,f,u]=effect(a); let ok=true; if(u) ok=false; else if(h) ok=V.round>L.grace&&!(L.one&&humans.some(j=>V.hr&&V.hr[j]===V.round))&&rand()<(h===2?L.last:L.hit)*(custom||V.P.length<3?1:V.team?TEAMHIT[lvl]:MP.soft?.[lvl]??1); else if(f) ok=rand()<L.foe;
  if(ok) return a;
  if(a.t==='s'&&!u){ const M=cover(V.g,p.x,p.y,p.w,p.eagle).filter(c=>cheb(c[0],c[1],a.x,a.y)<=2&&!hitOf(V,i,c[0],c[1])&&!kegOf(V,i,c[0],c[1])); if(M.length&&V.round>L.grace){ const c=M[rand()*M.length|0]; return {t:'s',x:c[0],y:c[1]}; } } // 打偏
  return stroll()||{t:'end'}; }
root.WC={lanes,aimDir,fire,victims,pal,crew,lits,BACK,HEAL,ALLY,TEAMHIT,KEG,ICE,HOLE,KEGDMG,TWIST,WANTED,TRACKS,hard,flip,kegOf,blastMap,_:{blast,knock,hurt,loot,take,newRound,check,remember},MAPS,WALL,use,mp:()=>MP,away,onTrack,offTrack,EDGE,BOOST,bot,LEVEL,N,ROCK,TREE,MID,SIGHT,HP,MAXHP,CHARS,WEAPONS,rng,newGame,clone,at,sees,canSee,view,safeR,inStorm,moves,cover,hitOf,canShoot,skills,apply,danger,think,cheb,inb};
})(typeof window==='undefined'?globalThis:window);
