// 地圖的 3D 佈景：峽谷峭壁、小鎮房子和街上的雜物。全部用程式捏，沒有外部素材。規則（哪一格能走）在 engine.js
import * as THREE from 'three';
const C=new THREE.Color();
/* ---- 小工具：把很多零件併成一個模型 ---- */
export class Kit{ constructor(){ this.p=[]; this.n=[]; this.c=[]; this.i=[]; }
  add(g,col,x=0,y=0,z=0,rx=0,ry=0,rz=0){ const m=new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx,ry,rz)).setPosition(x,y,z); g=g.clone().applyMatrix4(m); const o=this.p.length/3, P=g.attributes.position, N=g.attributes.normal; C.set(col); for(let k=0;k<P.count;k++){ this.p.push(P.getX(k),P.getY(k),P.getZ(k)); this.n.push(N.getX(k),N.getY(k),N.getZ(k)); this.c.push(C.r,C.g,C.b); } if(g.index) for(const v of g.index.array) this.i.push(o+v); else for(let k=0;k<P.count;k++) this.i.push(o+k); return this; }
  box(w,h,d,col,x,y,z,r=.03,rx=0,ry=0,rz=0){ return this.add(rbox(w,h,d,r),col,x,y,z,rx,ry,rz); }
  cyl(r0,r1,h,col,x,y,z,rx=0,rz=0,s=12){ return this.add(new THREE.CylinderGeometry(r0,r1,h,s),col,x,y,z,rx,0,rz); }
  geo(){ const g=new THREE.BufferGeometry(); g.setAttribute('position',new THREE.Float32BufferAttribute(this.p,3)); g.setAttribute('normal',new THREE.Float32BufferAttribute(this.n,3)); g.setAttribute('color',new THREE.Float32BufferAttribute(this.c,3)); g.setIndex(this.i); return g; } }
function rbox(w,h,d,r){ r=Math.min(r,w/2.01,h/2.01,d/2.01); const g=new THREE.BoxGeometry(1,1,1,3,3,3), P=g.attributes.position, N=g.attributes.normal, S=[w/2,h/2,d/2]; for(let i=0;i<P.count;i++){ const v=[P.getX(i),P.getY(i),P.getZ(i)], q=v.map((a,k)=>Math.sign(a)*(Math.abs(a)>.4?S[k]:S[k]-r)), e=v.map((a,k)=>Math.sign(a)*(S[k]-r)), n=q.map((a,k)=>a-e[k]), l=Math.hypot(...n)||1; P.setXYZ(i,e[0]+n[0]/l*r,e[1]+n[1]/l*r,e[2]+n[2]/l*r); N.setXYZ(i,n[0]/l,n[1]/l,n[2]/l); } return g; }

/* ---- 峭壁 ---- 照每一點離最近的路多遠決定高度，一階一階往上；靠路的那階最矮，才不會擋住人 */
const hash=(x,y)=>{ const s=Math.sin(x*127.1+y*311.7)*43758.5; return s-Math.floor(s); }, sm=(a,b,v)=>{ v=Math.max(0,Math.min(1,(v-a)/(b-a))); return v*v*(3-2*v); };
const vn=(x,y)=>{ const i=Math.floor(x),j=Math.floor(y),u=x-i,v=y-j,a=u*u*(3-2*u),b=v*v*(3-2*v); return (hash(i,j)*(1-a)+hash(i+1,j)*a)*(1-b)+(hash(i,j+1)*(1-a)+hash(i+1,j+1)*a)*b; };
const STEP=[[.03,.62],[1.0,1.24],[2.05,2.05],[3.4,2.95],[5.1,4.0]]; // 每一階：離路多遠開始、多高
export function cliffs(g,N,H,WALL){ const Q=3, X0=-8,X1=22,Z0=-9,Z1=H+7, nx=(X1-X0)*Q+1, nz=(Z1-Z0)*Q+1, D=new Float32Array(nx*nz), F=new Float32Array(nx*nz), rows=new Map(); g.forEach((v,k)=>{ if(v===WALL) return; const x=k%N,y=k/N|0; if(!rows.has(y)) rows.set(y,[x,x]); const r=rows.get(y); r[0]=Math.min(r[0],x); r[1]=Math.max(r[1],x); });
  for(let j=0;j<nz;j++) for(let i=0;i<nx;i++){ const x=X0+i/Q,z=Z0+j/Q; let d=1e9; rows.forEach(([a,b],y)=>{ const dx=Math.max(a-.5-x,x-b-.5), dz=Math.abs(z-y)-.5; d=Math.min(d,dx>0||dz>0?Math.hypot(Math.max(dx,0),Math.max(dz,0)):Math.max(dx,dz)); }); D[j*nx+i]=d; F[j*nx+i]=d+(vn(x*.9+9,z*.9)-.5)*.9*sm(.3,1.1,d); }
  const P=[],Nn=[],K=[], top=['#f7b063','#f3a457','#ee9850','#e88d48','#e08342'].map(c=>new THREE.Color(c)), band=[['#9c3a1c',0,.34],['#d2602c',.34,.66],['#ee8a44',.66,.90],['#ffc27a',.90,1]].map(([c,u,v])=>[new THREE.Color(c),u,v]), dark=new THREE.Color('#3a1426');
  const v=(x,y,z,n,c)=>{ P.push(x,y,z); Nn.push(...n); K.push(c.r,c.g,c.b); }, tri=(a,b,c,n,col)=>{ v(...a,n,col); v(...b,n,col); v(...c,n,col); }, UP=[0,1,0], DN=[0,.7,.7];
  const grad=(x,z)=>{ const i=Math.max(1,Math.min(nx-2,Math.round((x-X0)*Q))), j=Math.max(1,Math.min(nz-2,Math.round((z-Z0)*Q))), a=F[j*nx+i-1]-F[j*nx+i+1], b=F[(j-1)*nx+i]-F[(j+1)*nx+i], l=Math.hypot(a,b)||1; return [a/l*.95,.3,b/l*.95]; };
  STEP.forEach(([o,h],l)=>{ const h0=l?STEP[l-1][1]:-.05, nxt=STEP[l+1]?.[0]??1e9;
    for(let j=0;j<nz-1;j++) for(let i=0;i<nx-1;i++){ const q=[[i,j],[i,j+1],[i+1,j+1],[i+1,j]].map(([a,b])=>[X0+a/Q,Z0+b/Q,F[b*nx+a]-o]); if(q.every(p=>p[2]<=0)||q.every(p=>p[2]+o>nxt)) continue; const tint=top[l].clone().lerp(top[Math.min(4,l+1)],vn(q[0][0]*1.1,q[0][1]*1.1)*.9);
      for(const T of [[q[0],q[1],q[2]],[q[0],q[2],q[3]]]){ const out=[], cut=[]; for(let k=0;k<3;k++){ const a=T[k],b=T[(k+1)%3]; if(a[2]>0) out.push(a); if((a[2]>0)!==(b[2]>0)){ const t=a[2]/(a[2]-b[2]), m=[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,0]; out.push(m); cut.push(m); } }
        for(let k=1;k<out.length-1;k++) tri([out[0][0],h,out[0][1]],[out[k][0],h,out[k][1]],[out[k+1][0],h,out[k+1][1]],UP,tint);
        if(cut.length===2){ let [a,b]=cut; const g0=grad(a[0],a[1]), g1=grad(b[0],b[1]); if((b[0]-a[0])*(g0[2]+g1[2])-(b[1]-a[1])*(g0[0]+g1[0])<0) [a,b]=[b,a]; const ga=grad(a[0],a[1]), gb=grad(b[0],b[1]), at=(p,n,y,e)=>[p[0]+n[0]*e,y,p[1]+n[2]*e], quad=(y0,y1,c,e0,e1)=>{ const L=c===dark, na=L?DN:ga, nb=L?DN:gb; const A=at(a,ga,y0,e0),B=at(b,gb,y0,e0),Ct=at(b,gb,y1,e1),Dd=at(a,ga,y1,e1); v(...A,na,c); v(...Dd,na,c); v(...Ct,nb,c); v(...A,na,c); v(...Ct,nb,c); v(...B,nb,c); };
          for(const [c,u,w] of band) quad(h0+(h-h0)*u,h0+(h-h0)*w,c,u>.8?.05:.015*(1-u),u>.8?.05:0); quad(h-.004,h+.004,dark,.075,-.0); quad(h0+(h-h0)*.88,h0+(h-h0)*.905,dark,.055,.055); if(!l) quad(-.02,.035,dark,.03,.03); } } } });
  const G=new THREE.BufferGeometry(); G.setAttribute('position',new THREE.Float32BufferAttribute(P,3)); G.setAttribute('normal',new THREE.Float32BufferAttribute(Nn,3)); G.setAttribute('color',new THREE.Float32BufferAttribute(K,3));
  const cell=(x,z)=>F[Math.round((z-Z0)*Q)*nx+Math.round((x-X0)*Q)]; return {geo:G,height:(x,z)=>{ const f=cell(x,z); let h=0; for(const [o,y] of STEP) if(f>o) h=y; return h; },dist:cell,edge:f=>Math.min(...STEP.map(([o])=>Math.abs(f-o)))}; }

/* ---- 房子 ---- 兩格深；正面朝鏡頭最高，後面屋頂往下斜，站在屋後的人才看得見 */
export const SHOPS=['saloon','sheriff','bank','store','hotel','stable'];
const LOOK={saloon:['#d8452e','#ffe2a0','#7c1f1a','SALOON'],sheriff:['#3f7fc4','#f4f0e2','#1f3f74','SHERIFF'],bank:['#efdcae','#3f9b6c','#8a6a3c','BANK'],store:['#f2b130','#fff3d0','#9a4f16','STORE'],hotel:['#a85fc0','#ffe9c8','#57286c','HOTEL'],stable:['#b5532a','#f7d9a4','#5e2712','STABLE']};
export function house(kind,w){ const [wall,trim,dark]=LOOK[kind], k=new Kit(), W=w-.20, f=.52; // f：正面牆的位置
  k.box(W,.98,1.42,wall,0,.49,f-.71,.04);
  { const s=new THREE.Shape(); s.moveTo(f-.02,0); s.lineTo(f-.02,.66); s.lineTo(-.93,.0); s.closePath(); const g=new THREE.ExtrudeGeometry(s,{depth:W,bevelEnabled:false}); g.rotateY(-Math.PI/2); g.translate(W/2,0,0); k.add(g,wall,0,.96,0); } // 斜屋頂下的山牆
  { const L=Math.hypot(1.50,.70), a=Math.atan2(.68,1.46); k.box(W+.14,.09,L+.10,dark,0,.96+.33,f-.02-.74,.03,-a); for(let i=1;i<5;i++) k.box(W+.17,.05,.045,trim,0,.96+.33+.05+(.5-i/5)*-.66,f-.76+(.5-i/5)*-1.46,.015,-a); }
  k.box(W+.06,1.92,.14,wall,0,.96,f,.03); // 假門面
  const top=1.92; if(kind==='saloon'||kind==='hotel'){ k.box(W*.62,.34,.14,wall,0,top+.12,f,.03); k.box(W*.66,.08,.22,trim,0,top+.30,f,.03); for(const s of [-1,1]) k.box(W*.22,.08,.22,trim,s*W*.42,top+.0,f,.03); }
  else if(kind==='bank'){ const s=new THREE.Shape(); s.moveTo(-W/2-.06,0); s.lineTo(W/2+.06,0); s.lineTo(0,.42); s.closePath(); k.add(new THREE.ExtrudeGeometry(s,{depth:.18,bevelEnabled:true,bevelSize:.02,bevelThickness:.02,bevelSegments:1}),trim,0,top-.02,f-.09); k.box(W+.14,.09,.24,trim,0,top,f,.03); }
  else if(kind==='stable'){ const s=new THREE.Shape(); s.moveTo(-W/2,0); s.lineTo(W/2,0); s.lineTo(W*.28,.30); s.lineTo(-W*.28,.30); s.closePath(); k.add(new THREE.ExtrudeGeometry(s,{depth:.14,bevelEnabled:false}),wall,0,top-.03,f-.07); k.box(W*.60,.08,.22,trim,0,top+.28,f,.03); }
  else k.box(W+.16,.10,.24,trim,0,top+.02,f,.03);
  for(const s of [-1,1]) k.box(.10,1.90,.18,trim,s*(W/2-.0),.95,f+.01,.025); // 角柱
  for(let i=1;i<8;i++) k.box(W-.1,.016,.02,dark,0,i*.23,f+.072,.004); // 木板縫
  k.box(W+.08,.10,.50,'#c98a4a',0,.05,f+.27,.03); for(let i=0;i<w*3;i++) k.box(.014,.012,.48,'#7a4620',-W/2+(i+.5)*W/(w*3),.102,f+.27,.004); // 木走道
  const z=f+.075, win=(x,y,a,b)=>{ k.box(a+.12,b+.12,.05,trim,x,y,z,.02); k.box(a,b,.05,'#ffe27a',x,y,z+.012,.01); k.box(a,.028,.05,dark,x,y,z+.02,.006); k.box(.028,b,.05,dark,x,y,z+.02,.006); };
  if(kind==='stable'){ k.box(.92,.86,.05,trim,0,.52,z,.02); for(const s of [-1,1]){ k.box(.40,.76,.05,'#8a3a1c',s*.215,.49,z+.015,.012); k.box(.05,.80,.03,trim,s*.215,.49,z+.045,.008,0,0,s*.47); } }
  else if(kind==='saloon'){ k.box(.62,.88,.05,trim,0,.53,z,.02); k.box(.50,.80,.05,'#3a1210',0,.49,z+.01,.01); for(const s of [-1,1]){ k.box(.225,.40,.05,'#c2703a',s*.122,.48,z+.04,.03); for(let i=0;i<3;i++) k.box(.16,.025,.02,'#7c3a16',s*.122,.38+i*.10,z+.07,.006); } }
  else { k.box(.50,.88,.05,trim,0,.53,z,.02); k.box(.38,.78,.05,dark,0,.48,z+.015,.02); k.box(.26,.24,.04,'#ffe27a',0,.66,z+.03,.01); k.add(new THREE.SphereGeometry(.03,8,6),'#ffd23f',.13,.44,z+.05); }
  const side=(W/2-.25+ .31)/2+.02; if(w>2) for(const s of [-1,1]) win(s*side,.60,.40,.40); else for(const s of [-1,1]) win(s*.60,.62,.24,.34);
  const n=w>2?4:3; for(let i=0;i<n;i++) k.box(.07,.98,.07,trim,-W/2+.06+i*(W-.12)/(n-1),.58,f+.47,.02); // 門廊柱
  const cv=kind==='store'?['#e0402e','#fff3d0']:kind==='bank'?['#3f9b6c','#fff3d0']:[dark,dark], m=Math.round(W/.24); for(let i=0;i<m;i++) k.box(W/m+.004,.055,.60,cv[i%2],-W/2+(i+.5)*W/m,1.10,f+.29,.012,.26);
  return k.geo(); }
export function sign(kind,w){ const [,tr,dark,t]=LOOK[kind], trim=kind==='bank'?'#fff3d0':tr, c=document.createElement('canvas'); c.width=w>2?512:384; c.height=128; const g=c.getContext('2d'), W=c.width; g.fillStyle='#1d1030'; g.fillRect(0,0,W,128); g.fillStyle=trim; g.fillRect(8,8,W-16,112); g.strokeStyle=dark; g.lineWidth=5; g.strokeRect(17,17,W-34,94); let s=94; g.font=`900 ${s}px Rockwell,"Roboto Slab",Georgia,serif`; while(g.measureText(t).width>W-56){ s-=3; g.font=`900 ${s}px Rockwell,"Roboto Slab",Georgia,serif`; } g.textAlign='center'; g.textBaseline='middle'; g.fillStyle=dark; g.fillText(t,W/2,69);
  const x=new THREE.CanvasTexture(c); x.colorSpace=THREE.SRGBColorSpace; x.anisotropy=4; const q=(w>2?1.95:1.50), p=new THREE.BoxGeometry(q,q*128/W,.06); return {tex:x,geo:p,y:1.56,z:.64}; }

/* ---- 街上的雜物 ---- 一格一個，都是能炸掉的掩體 */
export function props(){ const o={}; let k=new Kit(); k.box(.92,.36,.50,'#a35d2a',0,.30,0,.04).box(.80,.06,.38,'#6f9c98',0,.47,0,.02); for(const s of [-1,1]) k.box(.09,.52,.56,'#6e3a16',s*.40,.26,0,.02); k.box(.95,.05,.54,'#d98f4a',0,.20,0,.015); o.trough=k.geo();
  k=new Kit(); k.cyl(.40,.40,.80,'#f0c040',0,.41,0,0,Math.PI/2,20); for(const s of [-1,1]){ k.cyl(.33,.33,.02,'#d79a28',s*.405,.41,0,0,Math.PI/2,16); k.cyl(.17,.17,.02,'#f7d35c',s*.415,.41,0,0,Math.PI/2,14); k.cyl(.412,.412,.06,'#b06a24',s*.20,.41,0,0,Math.PI/2,20); } o.hay=k.geo();
  k=new Kit(); k.box(.46,.46,.46,'#c98a4a',-.20,.23,.12,.03).box(.40,.40,.40,'#b5733a',.25,.20,-.12,.03,0,.35).box(.36,.36,.36,'#d99b58',-.08,.63,.02,.03,0,-.3); for(const [x,y,z,s,r] of [[-.20,.23,.12,.46,0],[.25,.20,-.12,.40,.35],[-.08,.63,.02,.36,-.3]]) for(const q of [-1,1]) k.box(s+.03,.06,s+.03,'#7a4620',x,y+q*s*.36,z,.01,0,r,0); o.boxes=k.geo();
  k=new Kit(); const B=(x,z,s=1)=>{ k.cyl(.20*s,.20*s,.56*s,'#b5642c',x,.28*s,z,0,0,14); k.cyl(.235*s,.235*s,.26*s,'#c97a3a',x,.28*s,z,0,0,14); for(const y of [.10,.46]) k.cyl(.232*s,.232*s,.05*s,'#8fa0b8',x,y*s,z,0,0,14); k.cyl(.17*s,.17*s,.02,'#7a3f18',x,.565*s,z,0,0,14); }; B(-.22,.16); B(.24,.10,1.06); B(.0,-.24,1.14); o.barrels=k.geo(); return o; }
export function tower(){ const k=new Kit(); for(const x of [-1,1]) for(const z of [-1,1]) k.box(.13,2.0,.13,'#8a4a1e',x*.55,1.0,z*.55,.02,z*.08,0,-x*.08); k.box(1.25,.10,1.25,'#a35d2a',0,1.98,0,.03); k.cyl(.62,.66,1.15,'#c97a3a',0,2.6,0,0,0,18); for(const y of [2.2,2.6,3.0]) k.cyl(.665,.665,.06,'#6e7f98',0,y,0,0,0,18); k.cyl(.02,.80,.50,'#d8452e',0,3.42,0,0,0,18); return k.geo(); }
