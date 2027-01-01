// 画面风格：明亮卡通光 + 边缘光 + 深色描边 + 迷雾/风沙
import * as THREE from 'three';
export const INK=0x1d1030;
export const FOG={tex:{value:null},on:{value:0},N:{value:new THREE.Vector2(15,15)},time:{value:0},st:{value:new THREE.Color(.93,.50,.16)}}; // st：風沙的顏色，雪山是暴風雪、礦坑是毒氣
const LIGHT=`
  vec3 nn=normalize(vN); float up=nn.y*.5+.5;
  float d=dot(nn,uSun); float key=smoothstep(-.06,.24,d)*.62+smoothstep(.55,.90,d)*.16;
  #ifdef SHADOW
    key*=getSh();
  #endif
  vec3 V=normalize(cameraPosition-vW); float rim=pow(1.-max(dot(nn,V),0.),3.)*smoothstep(-.2,.6,nn.y+.25);
  vec3 lit=base*(mix(vec3(.60,.50,.72),vec3(.78,.78,.84),up)+vec3(1.02,.94,.78)*key);
  lit+=rim*vec3(.42,.38,.34)*(.35+base);
  float sp=pow(max(dot(nn,normalize(uSun+V)),0.),uGl.x)*uGl.y; lit+=sp;
  if(vM.x+vM.y>.02){ vec3 rr=reflect(-V,nn); float hz=rr.y+rr.x*.18; // 金屬：天空亮、地平線暗、地面暖
    vec3 mt=base*mix(vec3(.62,.50,.52),vec3(.42,.42,.60),smoothstep(-.5,-.05,hz)); mt=mix(mt,base*vec3(1.10,1.10,1.16),smoothstep(.02,.16,hz)); mt=mix(mt,base*1.25+.22,smoothstep(.52,.66,hz)*(1.-smoothstep(.84,.95,hz)*.7)); lit=mix(lit,mt*(.74+.30*key/.78)+rim*.25,vM.x);
    float hs=max(dot(nn,normalize(uSun+V)),0.); lit+=smoothstep(.930,.965,hs)*vM.y*.62+pow(hs,9.)*vM.y*.12; }
  if(vM.z>.02) lit=mix(lit,base*(1.22+.22*sin(uT*2.4+vW.y*5.)),vM.z*.85); // 會發光的地方（爐火、水晶、眼睛）
  lit=mix(lit,uFlash.rgb,uFlash.a);
`;
const FOGF=`
  if(uFog>.5){ vec4 f=texture2D(tFog,(vW.xz+.5+vec2(0.,uLift))/uN); vec2 od=max(abs(vW.xz-uN*.5+.5)-uN*.5,0.); f.r*=1.-smoothstep(.0,1.8,max(od.x,od.y))*.85; vec3 dk=lit*vec3(.27,.30,.52)+vec3(.012,.016,.055); lit=mix(dk,lit,smoothstep(.05,.95,f.r));
    if(f.g>.01){ float s=.5+.5*sin(vW.x*3.1+vW.z*1.7+uT*2.6+sin(vW.z*2.3-uT*1.7)*1.6); lit=mix(lit,uSt*(.55+.45*s)*(.62+.38*f.r),f.g*.68); } }
`;
export const SUN=new THREE.Vector3(-.45,.80,.42).normalize();
export function toon({skin=false,shadow=false,gloss=0,shin=24,color=0xffffff,vc=true,map=null,fog=true,lift=0,transparent=false,opacity=1}={}){
  const U=THREE.UniformsUtils.merge([THREE.UniformsLib.lights,{uCol:{value:new THREE.Color(color)},uSun:{value:SUN},uGl:{value:new THREE.Vector2(shin,gloss)},uFlash:{value:new THREE.Vector4(1,1,1,0)},uOp:{value:opacity},uLift:{value:lift},map:{value:null}}]); U.uT=FOG.time;
  if(map) U.map.value=map; if(fog){ U.tFog=FOG.tex; U.uFog=FOG.on; U.uN=FOG.N; U.uSt=FOG.st; }
  return new THREE.ShaderMaterial({uniforms:U,lights:true,vertexColors:vc,transparent,defines:{...(shadow?{SHADOW:1}:{}),...(map?{MAP:1}:{})},
    vertexShader:`#include <common>
#include <skinning_pars_vertex>
#include <morphtarget_pars_vertex>
#include <shadowmap_pars_vertex>
varying vec3 vN,vW,vC; varying vec2 vU; varying vec3 vM; attribute vec4 _mtl;
void main(){ vU=uv; vM=_mtl.xyz; vC=vec3(1.);
#ifdef USE_COLOR_ALPHA
 vC=color.rgb;
#elif defined(USE_COLOR)
 vC=color;
#endif
 #include <beginnormal_vertex>
 #include <skinbase_vertex>
 #include <skinnormal_vertex>
 #include <begin_vertex>
 #include <morphtarget_vertex>
 #include <skinning_vertex>
 mat4 mm=modelMatrix;
 #ifdef USE_INSTANCING
  mm=mm*instanceMatrix;
 #endif
 vec4 worldPosition=mm*vec4(transformed,1.); vN=normalize(mat3(mm)*objectNormal); vW=worldPosition.xyz; gl_Position=projectionMatrix*viewMatrix*worldPosition;
 vec3 transformedNormal=normalize((viewMatrix*vec4(vN,0.)).xyz);
 #include <shadowmap_vertex>
}`,
    fragmentShader:`#include <common>
#include <packing>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
uniform vec3 uCol,uSun,uSt; uniform vec2 uGl; uniform vec4 uFlash; uniform float uOp,uFog,uT,uLift; uniform vec2 uN; uniform sampler2D tFog,map;
varying vec3 vN,vW,vC; varying vec2 vU; varying vec3 vM;
float getSh(){ float s=1.;
#if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
 s=getShadow(directionalShadowMap[0],directionalLightShadows[0].shadowMapSize,directionalLightShadows[0].shadowIntensity,directionalLightShadows[0].shadowBias,directionalLightShadows[0].shadowRadius,vDirectionalShadowCoord[0]);
#endif
 return s; }
void main(){ vec3 base=vC*uCol;
#ifdef MAP
 base*=texture2D(map,vU).rgb;
#endif
${LIGHT}${fog?FOGF:''} gl_FragColor=vec4(lit,uOp);
 #include <colorspace_fragment>
}`});
}
export function ink({w=.02,vc=true,fog=true,color=INK}={}){ // 描边：把模型沿法线撑大一圈，只画背面
  const U={w:{value:w},uCol:{value:new THREE.Color(color)},uOp:{value:1}}; if(fog){ U.tFog=FOG.tex; U.uFog=FOG.on; U.uN=FOG.N; }
  return new THREE.ShaderMaterial({uniforms:U,side:THREE.BackSide,shadowSide:THREE.BackSide,vertexColors:vc,vertexShader:`#include <common>
#include <skinning_pars_vertex>
#include <morphtarget_pars_vertex>
uniform float w; varying vec3 vW;
#ifdef USE_COLOR_ALPHA
#define OLW color.a
#else
#define OLW 1.
#endif
void main(){
 #include <beginnormal_vertex>
 #include <skinbase_vertex>
 #include <skinnormal_vertex>
 #include <begin_vertex>
 #include <morphtarget_vertex>
 #include <skinning_vertex>
 mat4 mm=modelMatrix;
 #ifdef USE_INSTANCING
  mm=mm*instanceMatrix;
 #endif
 vec4 p=mm*vec4(transformed,1.); vec3 n=normalize(mat3(mm)*objectNormal); p.xyz+=n*(w*OLW-.004*(1.-OLW)); vW=p.xyz; gl_Position=projectionMatrix*viewMatrix*p; }`,
  fragmentShader:`uniform vec3 uCol; uniform float uFog; uniform vec2 uN; uniform sampler2D tFog; varying vec3 vW; void main(){ vec3 c=uCol; ${fog?'if(uFog>.5){ c*=mix(.45,1.,texture2D(tFog,(vW.xz+.5)/uN).r); }':''} gl_FragColor=vec4(c,1.);
 #include <colorspace_fragment>
 }`});
}
