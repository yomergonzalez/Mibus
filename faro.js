/*
 * El faro de la cabecera: la Torre de Hércules con el mar rompiendo, en WebGL2 y sin librerías.
 * El haz es la superficie donde se leen los minutos; cuanto menos falta para el bus, más mar.
 *
 * Es adorno: debajo hay siempre una imagen fija (faro/*.webp) que se ve igual. Se queda la imagen, sin animar, si el móvil
 * va justo, si ahorra datos o si no hay WebGL2; con «reducir movimiento» se pinta un fotograma. Va a 30 imágenes por
 * segundo, para si no se ve, si hay un panel encima o a los 90 s sin tocar la pantalla.
 *
 * La página llama a Faro.minutos(n). Las medidas van en «px de diseño»: 390 de ancho en un móvil normal (--u en faro.css).
 */
(function () {
'use strict';
function crearEscena(cv){
const gl=cv.getContext('webgl2',{antialias:true,alpha:false,powerPreference:'low-power'}); if(!gl) return null;
const COMUN=`#version 300 es
precision highp float;
uniform float t,noche,mar,cam,F,HOR,CX; // F escala, HOR horizonte, CX centro (cambian en móviles bajos)
 uniform vec2 res; // res en px de diseño (390 x alto)
const vec3 EYE=vec3(0.,.55,9.); const vec3 ROCA=vec3(1.98,0.,0.);
const float D=9.; const float LUZ=3.42;
vec4 proj(vec3 p){ p.x-=cam; float w=EYE.z-p.z; vec2 s=vec2(CX+p.x*F*D/w, HOR-(p.y-EYE.y)*F*D/w);
  return vec4((s.x/res.x*2.-1.)*w,(1.-s.y/res.y*2.)*w,(w-1.)/(40.)*w*1.9-w*.95,w); }
float h1(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 p){return ns(p)*.6+ns(p*2.1+7.)*.3+ns(p*4.3+3.)*.1;}
const float W=2.0; // pulso de la ola grande
float fase(vec2 p){return dot(p-ROCA.xz,normalize(vec2(.80,-.60)))*2.1;}
float ola(vec2 p){ float d=length(p-ROCA.xz);
  float cerca=exp(-d*d*.32); float f=fase(p)-t*W; float a=.075+.15*mar;
  float s=sin(f); float cresta=pow(.5+.5*s,2.4)*2.-.6;
  float y=a*cresta*(1.+1.5*cerca*mar);
  y+=(.035+.05*mar)*sin(dot(p,vec2(-.7,1.5))*1.5+t*1.3)+(.02+.035*mar)*sin(dot(p,vec2(2.6,1.1))*1.7-t*1.9+ns(p*1.3)*2.);
  y+=(.012+.02*mar)*(ns(p*3.2+vec2(t*.6,-t*.4))-.5)*2.; return y; }
vec3 cielo(vec2 s){ // color del cielo y del haz en px de diseño
  float y=clamp(s.y/HOR,0.,1.);
  vec3 dia=mix(vec3(.27,.62,.85),vec3(.80,.92,.975),y), noc=mix(vec3(.010,.055,.115),vec3(.05,.215,.32),y);
  float nb=smoothstep(.52,.85,fb(vec2(s.x*.009+t*.01,s.y*.026)))*smoothstep(20.,120.,s.y);
  dia=mix(dia,vec3(1.),nb*.5); noc=mix(noc,vec3(.13,.27,.37),nb*.4);
  float st=step(.9965,h1(floor(s*.5)))*(1.-y)*.9*smoothstep(62.,84.,s.y)*(.6+.4*sin(t*2.+s.x)); noc+=st;
  vec3 c=mix(dia,noc,noche);
  vec2 L=vec2(CX+(ROCA.x-cam)*F,HOR-(LUZ-EYE.y)*F); vec2 q=s-L; float r=length(q);
  float a=atan(q.y,-q.x); // 0 = hacia la izquierda, + = abajo
  float k=smoothstep(0.,14.,-q.x);
  float polvo=.93+.07*fb(vec2(r*.012-t*.12,a*9.));
  float n1=smoothstep(-.305,-.275,a)*(1.-smoothstep(.965,.995,a));
  float n2=smoothstep(-.375,-.345,a)*(1.-smoothstep(1.03,1.06,a));
  float n3=smoothstep(-.45,-.42,a)*(1.-smoothstep(1.10,1.13,a));
  vec3 hz=mix(vec3(1.),mix(vec3(1.,.955,.78),vec3(.965,.775,.33),clamp(r/370.,0.,1.)),noche);
  c=mix(c,hz,k*(n3*.17+(n2-n1)*.0)); c=mix(c,hz,k*n2*.24); c=mix(c,hz*mix(1.,polvo,.6),k*n1*.985);
  float dd=smoothstep(0.,14.,q.x)*smoothstep(.34,.0,abs(atan(q.y,q.x)+.04)); c=mix(c,hz,dd*.45);
  c+=hz*(exp(-r*r/1500.)*.75+exp(-r/42.)*.32)*mix(.6,1.,noche); return c; }
`;
const sh=(ty,s)=>{const o=gl.createShader(ty);gl.shaderSource(o,COMUN+s);gl.compileShader(o);if(!gl.getShaderParameter(o,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(o));return o};
const prog=(v,f)=>{const p=gl.createProgram();gl.attachShader(p,sh(gl.VERTEX_SHADER,v));gl.attachShader(p,sh(gl.FRAGMENT_SHADER,f));gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(p));
 const u={};for(const n of['t','noche','mar','cam','res','dpr','F','HOR','CX'])u[n]=gl.getUniformLocation(p,n);return{p,u}};
const pC=prog(`in vec2 a;out vec2 s;void main(){s=vec2((a.x*.5+.5)*res.x,(.5-a.y*.5)*res.y);gl_Position=vec4(a,.9999,1.);}`,`in vec2 s;out vec4 o;void main(){o=vec4(cielo(s),1.);}`);
// torre y rocas
const pT=prog(`in vec3 a;in vec3 n;in float m;out vec3 P,N,Q,L;flat out float M;vec3 gi(vec3 v){float c=cos(-.42),s=sin(-.42);return vec3(c*v.x+s*v.z,v.y,-s*v.x+c*v.z);}void main(){Q=a;L=n;P=gi(a)+vec3(ROCA.x,0.,ROCA.z);N=gi(n);M=m;gl_Position=proj(P);}`,
`in vec3 P,N,Q,L;flat in float M;out vec4 o;void main(){vec3 n=normalize(N),k=normalize(L);vec3 q=Q;float luz=0.;
 vec3 sol=normalize(vec3(-.75,.55,.6)); float l=max(dot(n,sol),0.); float amb=.5+.5*n.y;
 vec3 c; float mojado=0.;
 if(M<.5){ // cuerpo de piedra con la rampa en espiral
  float cara=atan(q.x,q.z); vec3 pi=mix(vec3(.93,.85,.72),vec3(.98,.93,.83),fb(vec2(cara*6.,q.y*9.)));
  float hil=smoothstep(.03,.0,abs(fract(q.y*8.)-.5)-.455); pi*=1.-.07*hil;
  float ang=abs(k.x)>abs(k.z)?q.z*sign(k.x)*-1.:q.x*sign(k.z); float b=fract((q.y+ang*.34)*1.62);
  float ba=smoothstep(.0,.03,b)*(1.-smoothstep(.20,.23,b)); pi=mix(pi,vec3(.62,.50,.35),ba*.8);
  float vy=fract(q.y*1.62+.42); vec2 v=vec2(ang,(vy-.5)/1.62); float ve=step(abs(v.x),.055)*step(-.10,v.y)*step(length(vec2(v.x,max(v.y-.04,0.))),.055);
  luz=(q.y>.85&&q.y<2.7)?ve:0.;if(q.y>.85&&q.y<2.7)pi=mix(pi,mix(vec3(.24,.19,.14),vec3(1.,.82,.42),noche),ve); c=pi; mojado=smoothstep(1.15,.55,q.y+ns(q.xy*9.)*.35);
 }else if(M<1.5)c=vec3(.99,.95,.86);
 else if(M<2.5){ // roca
  c=mix(vec3(.23,.27,.28),vec3(.40,.41,.38),fb(q.xz*5.+q.y*4.)); c=mix(c,vec3(.27,.42,.28),smoothstep(.36,.5,q.y+ns(q.xz*7.)*.1)*step(.5,n.y)); mojado=smoothstep(.42,.05,q.y);
  c=mix(c,vec3(.95),smoothstep(.17,.02,q.y-ola(P.xz)-.03)*smoothstep(.35,.6,fb(q.xz*7.+vec2(t*.4,0.)))*.8);
 }else if(M<3.5){o=vec4(mix(vec3(1.),vec3(1.,.95,.72),noche),1.);return;}
 else c=vec3(.40,.31,.20);
 c*=1.-.35*mojado;
 vec3 ld=c*(vec3(.56,.63,.72)*(.70+.35*amb)+vec3(.80,.70,.52)*l), ln=c*(vec3(.17,.27,.36)*(.7+.5*amb)+vec3(.34,.42,.46)*l);
 ln+=c*vec3(1.,.8,.4)*.5*smoothstep(1.1,.0,abs(q.y-LUZ))*step(q.y,LUZ);
 ln=mix(ln,vec3(1.,.80,.38),luz); c=mix(ld,ln,noche); o=vec4(c,1.);}`);
// mar
const pM=prog(`in vec2 a;out vec3 P;void main(){float z=mix(7.4,-13.,pow(a.y,1.25));float w=EYE.z-z;float x=(a.x-.5)*w*.92*70./F*res.x/390.+cam;vec2 p=vec2(x,z);float d=smoothstep(-13.,-4.,z);P=vec3(x,ola(p)*mix(.3,1.,d),z);gl_Position=proj(P);}`,
`in vec3 P;out vec4 o;uniform float dpr;void main(){vec2 p=P.xz;float dist=EYE.z-P.z;float e=.03+dist*.004;
 float y0=ola(p);vec3 n=normalize(vec3(y0-ola(p+vec2(e,0.)),e*.8,y0-ola(p+vec2(0.,e))));
 vec3 v=normalize(vec3(EYE.x+cam,EYE.y,EYE.z)-P); float fr=.04+.96*pow(1.-max(dot(n,v),0.),4.);
 vec2 s=vec2(gl_FragCoord.x,res.y*dpr-gl_FragCoord.y)/dpr;
 vec3 rf=cielo(vec2(s.x+n.x*70.,clamp(HOR-(s.y-HOR)*1.1-20.-n.z*60.,0.,HOR)));
 vec3 hondo=mix(vec3(.03,.36,.55),vec3(.010,.10,.17),noche), claro=mix(vec3(.20,.72,.78),vec3(.05,.36,.42),noche);
 float cr=smoothstep(-.02,.30,P.y); vec3 c=mix(hondo,claro,cr*.85+.12*ns(p*2.));
 c=mix(c,rf,clamp(fr*.75,0.,.7));
 vec3 sol=normalize(vec3(-.55,.42,-.5)); float g=pow(max(dot(reflect(-v,n),sol),0.),70.); c+=mix(vec3(1.),vec3(1.,.82,.42),noche)*g*mix(.8,.9,noche);
 // espuma: crestas y anillo que rompe contra la roca
 float d=length((p-ROCA.xz)*vec2(1.,.95)); float f=fb(p*3.4+vec2(-t*.35,t*.22)); float f2=ns(p*13.+vec2(t*.6,0.));
 float s1=sin(fase(p)-t*W); float an=smoothstep(1.75+.35*mar,1.0,d+f*.7-.18*s1);
 float es=an*smoothstep(.28,.62,f*.75+f2*.35)+smoothstep(.10+.10*(1.-mar),.36,P.y+f*.13-.05)*smoothstep(.42,.7,f*.7+f2*.4)*(.35+.65*mar);
 float rast=smoothstep(.60,.66,fb(vec2(p.x*1.6-t*.12,p.y*4.6)))*.35*smoothstep(12.,5.,dist);
 vec3 bl=mix(vec3(1.),vec3(.62,.76,.82),noche); c=mix(c,bl,clamp(es+rast,0.,.96));
 float ni=smoothstep(12.,21.,dist); c=mix(c,cielo(vec2(s.x,HOR-2.)),ni*.7); o=vec4(c,1.);}`);
// salpicaduras: balística sin estado; cada gota nace cuando la cresta toca la roca
const NG=1700;
const pG=prog(`in vec4 a;out float A;uniform float dpr;void main(){float per=6.28318/W;float ph=(t*W-1.2)/6.28318;float id=floor(ph-a.w*.14);float u=(ph-a.w*.14-id)*per;
 vec4 r=vec4(h1(vec2(a.x,id)),h1(vec2(a.y+3.,id)),h1(vec2(a.z,id+5.)),a.w);
 float an=mix(1.9,4.9,r.x); vec3 b=vec3(cos(an+1.2)*.86,.10,abs(sin(an+1.2))*.80+.05);
 float up=(1.2+2.7*mar)*pow(r.y,.9)*(a.z>.80?.72:1.)+.55; vec3 vel=vec3(b.x*.55+(r.z-.5)*.7-.12,up,b.z*.5+(r.x-.5)*.3);
 vec3 q=ROCA+b+vel*u; q.y-=2.3*u*u; bool gr=a.z>.80; if(gr){q.y+=.5*u*u;}
 float vida=u/(up/2.3+.35); A=(q.y<ola(q.xz)-.05||vida>1.2)?0.:(gr?.15:.95)*smoothstep(0.,.05,u)*(1.-smoothstep(.55,1.15,vida))*(.35+.65*mar);
 gl_Position=proj(q); gl_PointSize=dpr*(gr?mix(16.,50.,min(u*1.3,1.)):mix(1.6,5.2,r.w*r.w)*(1.+u*.2)); if(A<=0.)gl_Position=vec4(9.,9.,9.,1.);}`,
`in float A;out vec4 o;void main(){float r=length(gl_PointCoord-.5)*2.;float k=1.-smoothstep(.35,1.,r);vec3 c=mix(vec3(.90,.965,.99),vec3(.74,.86,.90),noche);o=vec4(c*k*A,k*A);}`);
// geometría
const V=[];const tri=(a,b,c,m)=>{const u=b.map((x,i)=>x-a[i]),w=c.map((x,i)=>x-a[i]);let n=[u[1]*w[2]-u[2]*w[1],u[2]*w[0]-u[0]*w[2],u[0]*w[1]-u[1]*w[0]];const l=Math.hypot(...n)||1;n=n.map(x=>x/l);for(const q of[a,b,c])V.push(...q,...n,m)};
const prisma=(n,r0,r1,y0,y1,m,g=0)=>{for(let i=0;i<n;i++){const A=g+i/n*Math.PI*2,B=g+(i+1)/n*Math.PI*2,p=(r,y,z)=>[Math.sin(z)*r,y,Math.cos(z)*r];tri(p(r0,y0,A),p(r0,y0,B),p(r1,y1,B),m);tri(p(r0,y0,A),p(r1,y1,B),p(r1,y1,A),m);tri(p(r1,y1,A),p(r1,y1,B),[0,y1,0],m)}};
const g=Math.PI/4+.0; const body=[];
prisma(4,.70,.565,.42,2.62,0,g);prisma(4,.66,.66,2.62,2.70,1,g);prisma(4,.61,.61,2.70,2.77,1,g);
prisma(8,.36,.34,2.77,3.12,0,.39);prisma(8,.43,.43,3.12,3.19,1,.39);prisma(12,.17,.17,3.19,3.55,3);
for(let i=0;i<6;i++){const a=i/6*6.283+.3,x=Math.sin(a)*.19,z=Math.cos(a)*.19,s=V.length;prisma(4,.018,.018,3.19,3.55,4);for(let k=s;k<V.length;k+=7){V[k]+=x;V[k+2]+=z}}
prisma(12,.27,.25,3.55,3.59,4);for(let i=0;i<4;i++){const r=k=>.23*Math.cos(k/4*1.45);prisma(12,r(i),r(i+1),3.59+.17*Math.sin(i/4*1.45),3.59+.17*Math.sin((i+1)/4*1.45),4)}
{const R=26,K=7,rn=(i,k)=>{const s=Math.sin(i*127.1+k*311.7)*43758.5;return s-Math.floor(s)};const pt=(i,k)=>{i%=R;const a=i/R*6.283,f=k/K;const r=(1.22-.80*Math.pow(f,1.5))*(1+.20*(rn(i,k)-.5)),y=k==K?.47:-.35+.85*Math.pow(f,.72)+.10*(rn(i+9,k)-.5);return[Math.sin(a)*r*1.05,y,Math.cos(a)*r*.92]};
for(let k=0;k<K;k++)for(let i=0;i<R;i++){tri(pt(i,k),pt(i+1,k),pt(i+1,k+1),2);tri(pt(i,k),pt(i+1,k+1),pt(i,k+1),2)}for(let i=0;i<R;i++)tri(pt(i,K),pt(i+1,K),[0,.48,0],2);
const roca=(x,z,s,h,q)=>{for(let i=0;i<7;i++){const p=(j,l)=>{const a=(j%7)/7*6.283;const r=s*(l?.45:1)*(.8+.4*rn(j%7+q,l));return[x+Math.sin(a)*r,l?h*(.8+.3*rn(j%7,q)):-.3,z+Math.cos(a)*r]};tri(p(i,0),p(i+1,0),p(i+1,1),2);tri(p(i,0),p(i+1,1),p(i,1),2);tri(p(i,1),p(i+1,1),[x,h,z],2)}};roca(-1.75,.15,.20,.08,5);roca(.9,1.25,.34,.12,8)}
const vao=(p,arr,at,st)=>{const v=gl.createVertexArray();gl.bindVertexArray(v);const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(arr),gl.STATIC_DRAW);let o=0;for(const[n,s]of at){const l=gl.getAttribLocation(p,n);if(l>=0){gl.enableVertexAttribArray(l);gl.vertexAttribPointer(l,s,gl.FLOAT,false,st*4,o*4)}o+=s}return v};
const vC=vao(pC.p,[-1,-1,3,-1,-1,3],[['a',2]],2),vT=vao(pT.p,V,[['a',3],['n',3],['m',1]],7);
const NX=88,NZ=74,ma=[];for(let j=0;j<=NZ;j++)for(let i=0;i<=NX;i++)ma.push(i/NX,j/NZ);const vM=vao(pM.p,ma,[['a',2]],2);const ix=[];for(let j=0;j<NZ;j++)for(let i=0;i<NX;i++){const k=j*(NX+1)+i;ix.push(k,k+1,k+NX+1,k+1,k+NX+2,k+NX+1)}gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(ix),gl.STATIC_DRAW);
const go=[];for(let i=0;i<NG;i++)go.push(Math.random(),Math.random(),Math.random(),Math.random());const vG=vao(pG.p,go,[['a',4]],4);
return{pinta(e,ancho,alto,dpr){const w=Math.round(ancho*dpr),h=Math.round(alto*dpr);if(cv.width!=w||cv.height!=h){cv.width=w;cv.height=h}gl.viewport(0,0,w,h);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
 const usa=q=>{gl.useProgram(q.p);gl.uniform1f(q.u.t,e.t);gl.uniform1f(q.u.noche,e.noche);gl.uniform1f(q.u.mar,e.mar);gl.uniform1f(q.u.cam,e.cam);gl.uniform1f(q.u.F,e.corta?53:70);gl.uniform1f(q.u.HOR,e.corta?312:396);gl.uniform1f(q.u.CX,e.cx);gl.uniform2f(q.u.res,ancho,alto);gl.uniform1f(q.u.dpr,dpr)};
 gl.disable(gl.BLEND);gl.disable(gl.DEPTH_TEST);usa(pC);gl.bindVertexArray(vC);gl.drawArrays(gl.TRIANGLES,0,3);
 gl.enable(gl.DEPTH_TEST);usa(pT);gl.bindVertexArray(vT);gl.drawArrays(gl.TRIANGLES,0,V.length/7);
 usa(pM);gl.bindVertexArray(vM);gl.drawElements(gl.TRIANGLES,ix.length,gl.UNSIGNED_SHORT,0);
 gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);usa(pG);gl.bindVertexArray(vG);gl.drawArrays(gl.POINTS,0,NG);gl.depthMask(true);}}
}

const ALTO = 560;
const raiz = document.documentElement, quieto = matchMedia('(prefers-reduced-motion: reduce)'), osc = matchMedia('(prefers-color-scheme: dark)');
const red = navigator.connection || {};
const justo = red.saveData || (navigator.deviceMemory && navigator.deviceMemory <= 2) || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 2);
let cv = null, esc = null, min = 12, t = 2.6, mar = .4, noche = 0, prev = 0, lentos = 0, dpr = 1, visto = true, toque = 0, clave = '', ancho = 390, cx = 195, corta = false, pedido = 0;

// Fuerza del mar: calma a 20 min, temporal cuando llega.
const fuerza = () => Math.min(1, Math.max(.12, 1.08 - min * .055));
function mide() {
  const vw = raiz.clientWidth, mini = raiz.classList.contains('mini'), u = innerHeight <= 480 ? .82 : mini ? .8 : Math.min(1.15, Math.max(.82, vw / 390));
  corta = raiz.classList.contains('corta');
  ancho = vw / u;
  cx = Math.max(0, (vw - 640) / 2) / u + (corta ? 226 : 195) + (mini ? ancho - 390 : 0); // en .mini la torre se pega a la derecha
  clave = '';
}
function dibuja() { esc.pinta({ t: t, noche: noche, mar: mar, cam: 0, corta: corta, cx: cx }, ancho, ALTO, dpr); }
function parado() { return !visto || document.hidden || cv.parentNode.inert; }
function paso(a) {
  pedido = 0;
  if (!esc) return;
  if (quieto.matches) {
    mar = fuerza(); noche = osc.matches ? 1 : 0;
    const k = [mar, noche, ancho, corta].join();
    if (k !== clave) { clave = k; dibuja(); }
    return; // minutos(), el cambio de tema o de tamaño vuelven a pedir un fotograma
  }
  if (parado() || a - toque > 90000) return; // despierta() lo reanuda
  pedido = requestAnimationFrame(paso);
  const real = a - prev;
  if (real < 31) return;
  prev = a;
  const dt = Math.min(.06, real / 1000);
  // Si no llega a ~22 imágenes por segundo, primero baja la resolución; si ni así, se queda quieto.
  if (real > 45 && real < 250) lentos++; else lentos = Math.max(0, lentos - .5);
  if (lentos > 30) { lentos = 0; if (dpr > .8) dpr = Math.max(.8, dpr * .75); else { apaga(); return; } }
  t += dt; mar += (fuerza() - mar) * dt * .9; noche += ((osc.matches ? 1 : 0) - noche) * Math.min(1, dt * 3);
  dibuja();
}
function despierta() { if (!esc) return; toque = performance.now(); if (!pedido) { prev = toque; pedido = requestAnimationFrame(paso); } }
function apaga() { esc = null; if (cv) { cv.remove(); cv = null; } }
function arranca() {
  cv = document.getElementById('faro');
  if (!cv || justo) { apaga(); return; } // con la imagen fija basta
  try { esc = crearEscena(cv); } catch (e) { esc = null; }
  if (!esc) { apaga(); return; }
  cv.addEventListener('webglcontextlost', apaga);
  dpr = Math.min(devicePixelRatio || 1, 1.75); noche = osc.matches ? 1 : 0; mar = fuerza();
  mide(); dibuja(); cv.classList.add('on');
  new IntersectionObserver((x) => { visto = x[x.length - 1].isIntersecting; if (visto) despierta(); }).observe(cv);
  new MutationObserver(() => { if (!cv.parentNode.inert) despierta(); }).observe(cv.parentNode, { attributes: true, attributeFilter: ['inert'] });
  for (const e of ['pointerdown', 'scroll', 'keydown', 'focus']) addEventListener(e, despierta, { passive: true });
  document.addEventListener('visibilitychange', despierta);
  addEventListener('resize', () => { if (!esc) return; mide(); dibuja(); despierta(); });
  for (const m of [osc, quieto]) m.addEventListener('change', despierta);
  despierta();
}
window.Faro = {
  // Minutos que faltan (null: no hay bus). Sube o baja el mar.
  minutos: function (n) {
    const m = n == null ? 12 : n;
    if (m === min) return;
    min = m;
    if (esc && !pedido && !parado() && (quieto.matches || performance.now() - toque < 90000)) pedido = requestAnimationFrame(paso);
  },
  // Un fotograma en webp, para faro/*.webp (tools/faro-fotos.js).
  foto: function (o) {
    cv = document.getElementById('faro'); esc = esc || crearEscena(cv);
    min = o.min;
    esc.pinta({ t: o.t, noche: o.noche, mar: fuerza(), cam: 0, corta: o.corta, cx: o.cx }, o.ancho, ALTO, o.dpr);
    return cv.toDataURL('image/webp', o.q);
  }
};
// Después de lo importante: primero los minutos, luego el mar.
const luego = window.requestIdleCallback || ((f) => setTimeout(f, 300));
if (document.readyState === 'complete') luego(arranca); else addEventListener('load', () => luego(arranca));
})();
