'use strict';
// Все шейдеры подарка. Лепесток складывается из слоёв света, а потом весь кадр набирается символами.
window.SHADERS = (() => {
const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D; precision highp usampler2D;
#define TAU 6.2831853
float sat(float x){ return clamp(x,0.,1.); }
float ease(float x){ x=sat(x); return x*x*(3.-2.*x); }
float h1(float n){ return fract(sin(n*91.3458)*47453.5453); }
float h2(vec2 p){ return fract(sin(dot(p,vec2(41.3,289.1)))*45758.5453); }
`;
// Общая камера. uK — вечные часы, uT — время с момента открытия.
const VIEW = `
uniform mat3 uR; uniform vec3 uC,uZ; uniform vec4 uV; uniform float uT,uK,uWave,uScatter; uniform vec2 uPx;
vec3 drift(vec3 p){ float h=max(0.,p.y+1.7);
  return p+h*vec3(.013*sin(uK*.55+p.y*1.1),.004*sin(uK*.7+p.x*2.),.014*cos(uK*.47+p.y)); }
vec4 projV(vec3 q){ float w=uV.w-q.z; return vec4((q.x*uV.x)*uZ.x+uZ.y*w,(q.y*uV.y+uV.z*w)*uZ.x+uZ.z*w,0.,w); }
vec4 proj(vec3 p){ return projV(uR*(drift(p)-uC)); }
// Волна света, расходящаяся от сердца главного цветка.
float pulse(vec3 p){ float d=length(p-vec3(0.,.55,.1))-uWave; return exp(-d*d*70.)*step(.001,uWave)*sat(1.6-uWave*.55); }
`;
const LUT = `
uniform sampler2D uLut;
vec3 lut(float x,float pal){ vec3 c=texture(uLut,vec2(x,(pal+.5)/6.)).rgb; return c*c*(.35+.65*c)*1.25; }
vec3 iri(float x){ return .5+.5*cos(TAU*(x+vec3(0.,.33,.67))); }
`;
const NOISE = `
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.);
  return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
`;
// Форма лепестка. Одна и та же функция двигает и плёнку, и пыльцу на ней.
const PETAL = `
uniform sampler2D uP;
struct Pe{ vec3 c,ax; float size,pal,phi,q,L,W,seed,delay,op,cup; };
Pe pe(int i){ vec4 a=texelFetch(uP,ivec2(0,i),0),b=texelFetch(uP,ivec2(1,i),0),c=texelFetch(uP,ivec2(2,i),0),d=texelFetch(uP,ivec2(3,i),0);
  return Pe(a.xyz,b.xyz,a.w,b.w,c.x,c.y,c.z,c.w,d.x,d.y,d.z,d.w); }
float wid(Pe P,float s){ return P.pal>3.5&&P.pal<4.5 ? pow(sin(3.1416*pow(clamp(s,.0001,.9999),.72)),.85)
  : (.13+.87*smoothstep(0.,.64,s))*sqrt(max(0.,1.-pow(s,5.5))); }
float bloomOf(Pe P){ float t=uT-P.delay; float b=ease((t-.5)/3.2); return b*(.965+.035*sin(uK*.55+P.c.x*7.)); }
vec3 loc(Pe P,float s,float u,float b){
  float a=mix(.05+.13*P.q,P.op,b), c=mix(.95,P.cup,b), a0=a+c+.05*b*sin(uK*.6+P.seed*TAU), k2=2.*c;
  float wd=wid(P,s), v=u*wd; // всё считается по реальной ширине, иначе кончик рвётся
  float L=P.L*(1.-.07*exp(-v*v*22.)*smoothstep(.55,1.,s)*step(P.pal,3.5));
  float al=a0-k2*s, r=.13*P.L*P.q+L*(cos(al)-cos(a0))/k2, h=L*(sin(a0)-sin(al))/k2-.05*P.L*P.q;
  float w=P.W*wd, Rc=mix(.34,1.05,P.q)*P.L*mix(.55,1.,b), x=clamp(w*u/Rc,-1.5,1.5);
  float e=smoothstep(.3,1.,s)*b*P.L;
  // шёлк под водой: длинная волна вдоль и мелкая оборка по краю
  float k=-Rc*(1.-cos(x))+e*(.055*sin(s*5.-uK*.9+P.seed*9.+v*1.6)+.052*(.25+.75*v*v)*sin(v*5.2+P.seed*17.+uK*.45)
    +.020*smoothstep(.55,1.,s)*sin(v*14.+P.seed*31.-uK*.7)+.10*P.q*smoothstep(.70,1.,s));
  vec3 l=vec3(Rc*sin(x),h-sin(al)*k,r+cos(al)*k);
  float cp=cos(P.phi),sp=sin(P.phi); return vec3(cp*l.x+sp*l.z,l.y,-sp*l.x+cp*l.z); }
mat3 basis(vec3 y){ vec3 X=normalize(cross(vec3(.13,.21,1.),y)); return mat3(X,y,cross(X,y)); }
`;

const PETAL_VS = HEAD + VIEW + PETAL + `
layout(location=0) in vec2 aG; layout(location=1) in float iI;
out vec4 vS; out vec3 vN; out vec4 vM; flat out vec4 vF; flat out vec3 vQ; out vec2 vG;
void main(){
  Pe P=pe(int(iI)); float t=uT-P.delay;
  if(t<=0.||uScatter>.995){ gl_Position=vec4(9.,9.,9.,1.); return; }
  float b=bloomOf(P), s=1.-pow(1.-aG.x,1.8),u=aG.y, sn=min(s,.965); const float E=.012;
  vec3 p=loc(P,s,u,b), q0=loc(P,sn,u,b), n=cross(loc(P,sn,u+E,b)-q0,loc(P,sn+E,u,b)-q0);
  mat3 M=basis(P.ax); vec3 w=P.c+M*(p*(1.+.45*uScatter)+vec3(sin(P.phi),.4,cos(P.phi))*uScatter*uScatter*(.10+.35*P.seed));
  vN=uR*(M*n); vS=vec4(s,u,P.q,b); float W=P.W*wid(P,s);
  vM=vec4(W*u,P.L*s,W,P.L);
  // Лепестки, смотрящие вниз, переворачивают строки, чтобы слова не шли вверх ногами.
  float up=(uR*(M*vec3(sin(P.phi),0.,cos(P.phi)))).y;
  vF=vec4(P.pal,P.seed,up<-.05?-1.:1.,iI); vQ=vec3(P.W,P.size,0.);
  vG=vec2(ease(t/2.6),pulse(w));
  gl_Position=proj(w);
}`;
const PETAL_FS = HEAD + LUT + NOISE + `
in vec4 vS; in vec3 vN; in vec4 vM; flat in vec4 vF; flat in vec3 vQ; in vec2 vG; out vec4 o;
uniform float uK,uFilm;
void main(){
  vec3 N=normalize(vN); float side=sign(N.z), nz=abs(N.z), fr=pow(1.-nz,2.2), s=vS.x,u=vS.y,q=vS.z,pal=vF.x,sd=vF.y;
  float leaf=step(3.5,pal)*step(pal,4.5);
  // расстояние до края в мировых единицах: кромка одинаково тонкая у большого и малого лепестка
  float ww=leaf>.5?pow(sin(3.1416*pow(clamp(s,.0001,.9999),.72)),.85):(.13+.87*smoothstep(0.,.64,s))*sqrt(max(0.,1.-pow(s,5.5)));
  float d=min(vQ.x*ww*(1.-abs(u)),vM.w*(1.-s)*.8), fw=max(fwidth(d),1e-5);
  float nz1=vn(vM.xy*7.+sd*40.+vec2(0.,-uK*.10)), nz2=vn(vM.xy*19.-sd*17.+uK*.13);
  // рост: светящийся фронт бежит от сердцевины к краю
  float g=vG.x*1.25-(nz1*.6+nz2*.4)*.2, vis=smoothstep(0.,.03,g-s), front=exp(-abs(g-s)*26.)*step(vG.x,.999);
  if(vis<=0.) discard;
  float x=.12+.44*s+.24*q+.36*fr+.28*(nz1-.5)+.085*sin(uK*.42-s*4.2+sd*2.4+q*2.)+.05*sin(uK*.19+vM.x*6.)+.03*u+.12*(h1(sd*3.1)-.5)+.20*dot(N*side,vec3(-.62,.55,.0));
  vec3 A=lut(x,pal), B=lut(x+.24,pal), film=iri(fr*1.5+s*.7+nz1*.55+uK*.045+sd*.3);
  float rim=smoothstep(fw*2.2+.004,0.,d)*1.5+exp(-d*120.)*.35;
  // прожилки веером и тонкая сетка между ними
  float vx=u*(leaf>.5?1.:4.5)+.35*sin(s*5.+sd*20.)*u, vf=abs(fract(vx+.5)-.5), vw=fwidth(vx);
  float vein=smoothstep(vw*1.3+.030,vw*.2,vf)*(1.-smoothstep(.55,.98,s));
  float ny=s*(leaf>.5?22.:15.)-vf*(leaf>.5?14.:3.2), nf=abs(fract(ny+.5)-.5), nw=fwidth(ny);
  float net=smoothstep(nw*1.3+.04,nw*.2,nf)*smoothstep(.4,.15,nw);
  // каустика: блики как на дне бассейна
  float ca=vn(vM.xy*11.+vec2(uK*.16,sd*30.)), cb=vn(vM.xy*13.-vec2(uK*.12,uK*.09)+9.); float caus=pow(1.-abs(ca-cb),16.);
  float body=.006+.30*pow(s,3.2)+.12*fr;
  vec3 c=A*body + mix(A,B,.6)*vein*.10*s + mix(B,film,.55)*caus*.16*s*s + film*fr*.10;
  c*=mix(.10,1.,smoothstep(.20,.95,s));
  c+=iri(d*9.+s*.6+uK*.06+sd)*A*exp(-d*24.)*.30*smoothstep(.25,.9,s);
  c+=mix(B,vec3(1.,.93,.97),.50)*rim*(.06+.62*smoothstep(.15,.9,s))*mix(.75,1.1,q);
  c+=leaf>.5?vec3(0.):vec3(1.,.62,.34)*exp(-s*(7.+7.*q))*mix(.42,.14,smoothstep(0.,.5,q));
  c+=mix(B,vec3(1.),.5)*(front*1.1+vG.y*(.07+rim*.6+vein*.5));
  float a=.80+.10*fr+.25*min(rim,1.); if(leaf>.5){ a*=.7; c*=.42; }
  float dz=(1.-uFilm)*1.05, nn=nz1*.55+nz2*.35+.10*s; float k=vis*mix(uFilm*uFilm,1.,smoothstep(0.,.04,nn-dz)); c+=mix(B,vec3(1.,.9,.85),.4)*exp(-abs(nn-dz)*34.)*step(.01,dz)*uFilm*1.3; o=vec4(c*k,min(a,.93)*k);
}`;

// Пыльца: десятки тысяч искр сидят на лепестках, часть срывается и уплывает.
const DUST_VS = HEAD + VIEW + PETAL + LUT + `
layout(location=0) in vec4 aD; uniform float uUnit; out vec4 vC; flat out float vK;
void main(){
  Pe P=pe(int(aD.x)); float sd=aD.w, r1=h1(sd*7.1), r2=h1(sd*13.7), t=uT-P.delay*.75-r1*1.6-.2;
  float b=bloomOf(P), e=ease(t/2.4); mat3 M=basis(P.ax);
  vec3 home=P.c+M*loc(P,aD.y,aD.z,b);
  // до цветения искры кружат галактикой у земли
  float r3=h1(sd*29.3), R=(.04+1.02*pow(r2,.75))*(1.-.45*e), arm=floor(r3*3.)*TAU/3., jit=(h1(sd*51.7)-.5)*(h1(sd*61.1)-.5)*2.6;
  float th=arm-R*4.6+jit+uK*(.16+.10/(.22+R))+e*4.; vec3 orb=vec3(cos(th)*R,(r1-.5)*.16*(1.2-R),sin(th)*R); orb.y+=-.62-.62*orb.z+e*.8;
  float free=step(.74,h1(sd*3.3)), life=fract(uK*(.035+.05*r1)+sd*11.)*free;
  vec3 fly=vec3(sin(home.y*5.+uK*.6+sd*20.),1.5,cos(home.x*5.+uK*.5+sd*9.))*life*(.18+.42*r2)+vec3(0.,.35,0.)*life*life;
  vec3 p=mix(orb,home+fly*smoothstep(.6,1.,e),e);
  vec3 dir=normalize(p-vec3(0.,.25,0.)+.001); p+=(dir*(.5+1.6*r1)+vec3(sin(sd*90.),.6,cos(sd*70.))*.5)*uScatter*uScatter;
  gl_Position=proj(p); float pu=pulse(p);
  float tw=pow(.5+.5*sin(uK*(1.+3.*r2)+sd*80.),5.), star=step(.972,r2);
  float sz=(.0030+.0055*pow(r1,3.)+.030*star*(.35+.65*tw))*uUnit*(1.-.5*life*free); float px=max(sz,1.25);
  gl_PointSize=min(px*(star>.5?1.:1.5),90.); vK=star;
  float I=(.06+.75*tw+1.4*pu)*min(1.,sz*sz/(px*px)*1.4+.15)*mix(1.,sin(3.1416*life),free)*(1.-uScatter*.75);
  vC=vec4(mix(lut(.35+.5*aD.y+.2*r1+uK*.02,P.pal),vec3(1.,.95,.98),.08+.34*tw)*I*mix(1.5+1.6*exp(-R*4.),1.,e)*smoothstep(0.,2.,uK),1.);
}`;
const DUST_FS = HEAD + `
in vec4 vC; flat in float vK; out vec4 o;
void main(){ vec2 p=gl_PointCoord*2.-1.; float r=length(p), k;
  if(vK>.5) k=exp(-r*r*30.)*1.3+.45*exp(-abs(p.x)*34.-abs(p.y)*3.6)+.45*exp(-abs(p.y)*34.-abs(p.x)*3.6); else k=exp(-r*r*3.6);
  o=vec4(vC.rgb*k*smoothstep(1.,.75,r),0.); }`;

// Нити: стебли, тычинки, травинки. Кубическая кривая, развёрнутая к камере.
const STRAND_VS = HEAD + VIEW + `
layout(location=0) in vec2 aG; layout(location=1) in vec3 i0; layout(location=2) in vec3 i1; layout(location=3) in vec3 i2; layout(location=4) in vec3 i3;
layout(location=5) in vec4 iW; layout(location=6) in vec3 iE; uniform float uUnit;
out vec4 vS; flat out vec4 vW; flat out vec3 vE; out float vP;
vec3 bz(float s){ float r=1.-s; vec3 p=r*r*r*i0+3.*r*r*s*i1+3.*r*s*s*i2+s*s*s*i3;
  float a=s*iE.z+iW.w*TAU+uK*.25*sign(iE.z); return p+vec3(cos(a),0.,sin(a))*abs(iE.z)*.0032*sin(3.1416*min(1.,s*1.02)); }
void main(){
  float s=aG.x, g=ease((uT-iW.z)/2.4);
  if(g<=0.||uScatter>.98){ gl_Position=vec4(9.,9.,9.,1.); return; }
  vec3 p=bz(s); vec4 c=proj(p), n=proj(bz(s+.012)); vec2 d=(n.xy/n.w-c.xy/c.w)*uPx; d=length(d)>1e-6?normalize(d):vec2(0.,1.);
  float w=iW.x*uUnit*(iE.x>.5?1.:mix(1.,.35,s)), px=max(w,1.1), ext=iE.x>.5?1.:3.2;
  c.xy+=vec2(-d.y,d.x)*aG.y*px*ext/uPx*c.w; gl_Position=c;
  vS=vec4(s,aG.y*ext,g*1.06,min(1.,w/1.1)); vW=iW; vE=iE; vP=pulse(p);
}`;
const STRAND_FS = HEAD + LUT + `
in vec4 vS; flat in vec4 vW; flat in vec3 vE; in float vP; out vec4 o; uniform float uK,uFilm;
void main(){
  float s=vS.x,x=vS.y,vis=smoothstep(0.,.02,vS.z-s), front=exp(-abs(vS.z-s)*40.)*step(vS.z,1.05); if(vis<=0.) discard;
  vec3 A=lut(.18+.6*s+vW.w*.25+uK*.03,vW.y);
  float core=exp(-x*x*3.2)*.8+exp(-abs(x)*2.2)*.16, run=pow(.5+.5*cos(TAU*(s*(1.5+vW.w)-uK*(.16+.12*vW.w)+vW.w*7.)),40.);
  vec3 c=A*(.15+.13*s)+mix(A,vec3(1.,.93,.9),.6)*(run*1.15+front*2.+vP*1.2); c*=mix(.62,1.,smoothstep(.0,.5,s));
  o=vec4(c*core*vis*vS.w*smoothstep(0.,.06,s+.02)*uFilm,.0);
}`;

// Снег: мягкие хлопья не в фокусе, мелкая пыль и настоящие кристаллы.
const SNOW_VS = HEAD + VIEW + `
layout(location=0) in vec4 aD; layout(location=1) in vec4 aE; uniform float uUnit,uNear; uniform vec2 uBox; out vec3 vC; flat out vec3 vI;
void main(){
  float y=fract(aD.y-uK*aE.x/uBox.y*.5), z=aD.z; if((z>.35?1.:0.)!=uNear){ gl_Position=vec4(9.,9.,9.,1.); return; }
  vec3 p=vec3((aD.x*2.-1.)*uBox.x*1.25+.09*sin(uK*.5+aD.w*30.),(y*2.-1.)*uBox.y*1.1,z)+uC;
  gl_Position=projV(uR*(p-uC)); float px=aE.y*uUnit; gl_PointSize=clamp(px,1.6,150.);
  float tw=.6+.4*sin(uK*(.7+aD.w)+aD.w*60.); vC=mix(vec3(.62,.74,1.),vec3(1.,.72,.86),step(.6,fract(aD.w*7.)))*aE.w*tw*smoothstep(0.,.06,y)*smoothstep(1.,.94,y); vI=vec3(aE.z,uK*(.10+.2*aD.w)*(aD.w>.5?1.:-1.)+aD.w*9.,0.);
}`;
const SNOW_FS = HEAD + `
in vec3 vC; flat in vec3 vI; out vec4 o;
float seg(vec2 p,vec2 a,vec2 b){ vec2 q=p-a,d=b-a; return length(q-d*clamp(dot(q,d)/dot(d,d),0.,1.)); }
void main(){ vec2 p=gl_PointCoord*2.-1.; float r=length(p),k; if(r>1.) discard;
  if(vI.x<.5) k=exp(-r*r*4.);
  else if(vI.x<1.5) k=smoothstep(1.,.86,r)*(.35+.65*smoothstep(.35,.95,r));
  else { float a=atan(p.y,p.x)+vI.y; a=abs(mod(a+TAU/12.,TAU/6.)-TAU/12.); p=r*vec2(cos(a),sin(a));
    float d=seg(p,vec2(0.),vec2(.88,0.)); d=min(d,seg(p,vec2(.36,0.),vec2(.54,.19))); d=min(d,seg(p,vec2(.56,0.),vec2(.72,.17))); d=min(d,seg(p,vec2(.20,0.),vec2(.18,.105)));
    k=smoothstep(.040,.008,d)+exp(-d*16.)*.22; k*=smoothstep(1.,.85,r); }
  o=vec4(vC*k,0.); }`;

// Салют за букетом: шары и сердца, у каждой искры свой хвост.
const SPARK_VS = HEAD + VIEW + LUT + `
layout(location=0) in vec4 aD; uniform float uUnit,uFilm; out vec3 vC;
void main(){
  gl_Position=vec4(9.,9.,9.,1.); gl_PointSize=1.; vC=vec3(0.);
  float per=5.1+aD.x*1.3, t=uT-8.3-aD.x*1.9; if(t<0.) return; float n=floor(t/per), r=h1(n*3.7+aD.x*11.+2.), r2=h1(n*7.3+aD.x*5.), a=t-n*per-aD.z*.20; if(a<0.||a>3.) return;
  float th=aD.y*TAU, cz=aD.w*2.-1., sz=sqrt(1.-cz*cz); vec3 d=vec3(cos(th)*sz,sin(th)*sz,cz)*(.86+.14*h1(aD.w*9.));
  float heart=step(1.5,mod(n+aD.x,3.)); float layer=.62+.38*step(.35,h1(aD.w*31.));
  if(heart>.5) d=vec3(pow(sin(th),3.),(13.*cos(th)-5.*cos(2.*th)-2.*cos(3.*th)-cos(4.*th))/16.,(aD.w-.5)*.15)*layer;
  vec2 half2=uV.w/uV.xy; // видимая половина экрана: на широком окне салют расходится по сторонам
  vec3 c=vec3((r-.5)*2.*max(.8,half2.x*1.1-.5),uC.y+half2.y*1.1-.44-r2*(half2.x>1.6?1.3:.5),-.75), p=c+d*(.36+.22*r2)*(1.-exp(-a*2.7))*(1.+.12*a)-vec3(0.,.085*a*a,0.);
  gl_Position=proj(p); float px=.0135*(1.-.65*aD.z)*uUnit; gl_PointSize=max(px,1.5);
  float I=exp(-a*1.25)*(1.-aD.z)*(1.-aD.z)*smoothstep(3.,1.8,a)*(1.+3.*exp(-a*9.)); I*=mix(1.,pow(.5+.5*sin(uK*22.+aD.w*90.),2.)*1.7,smoothstep(.8,1.7,a));
  vC=mix(lut(.30+.45*r+.22*a,floor(r2*3.99)),vec3(1.,.95,.9),.5*exp(-a*3.))*I*2.1*uFilm*min(1.,px*px/2.25);
}`;
const SPARK_FS = HEAD + `in vec3 vC; out vec4 o; void main(){ vec2 p=gl_PointCoord*2.-1.; float r=dot(p,p); o=vec4(vC*exp(-r*4.)*smoothstep(1.,.6,r),0.); }`;

const QUAD_VS = HEAD + `out vec2 uv; void main(){ vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.); uv=p*.5+.5; gl_Position=vec4(p,0.,1.); }`;
// Фон: чернильный дым. Поле сворачивается само в себя, тонкие яркие контуры — его линии уровня.
const INK_FS = HEAD + LUT + NOISE + `
in vec2 uv; out vec4 o; uniform float uK,uAsp,uGlow; uniform vec2 uFocus;
float fb(vec2 p){ float a=.5,s=0.; mat2 m=mat2(.8,.6,-.6,.8)*2.03; for(int i=0;i<4;i++){ s+=a*vn(p); p=m*p; a*=.5; } return s; }
void main(){
  vec2 p=(uv*2.-1.)*vec2(uAsp,1.), q=p*1.15+vec2(0.,-uK*.045);
  vec2 w=vec2(fb(q+uK*.03),fb(q+vec2(5.2,1.3)-uK*.02)); vec2 w2=vec2(fb(q+2.6*w+vec2(1.7,9.2)),fb(q+2.6*w+vec2(8.3,2.8)));
  float f=fb(q*.9+2.4*w2);
  vec2 k=p-uFocus; float m=exp(-dot(k*vec2(1.,.72),k*vec2(1.,.72))*1.15), veil=smoothstep(.42,.80,f)*(.25+.75*w.x);
  float g1=f*8.-uK*.02, g2=w2.x*6.+uK*.015, f1=fwidth(f)*8., f2=fwidth(w2.x)*6.;
  float l1=abs(fract(g1)-.5), l2=abs(fract(g2)-.5);
  float edge=(.25*smoothstep(f1*1.6+.012,0.,l1)+exp(-l1*9.))*smoothstep(.55,.12,f1)*smoothstep(.40,.72,f), edge2=(.20*smoothstep(f2*1.6+.010,0.,l2)+exp(-l2*10.))*smoothstep(.55,.12,f2)*smoothstep(.45,.75,w2.y);
  float rain=0.; for(int i=0;i<2;i++){ float fi=float(i), sc=mix(21.,33.,fi); vec2 r=p*vec2(sc,sc*.60); float cx=floor(r.x), h=h1(cx+fi*77.), sp=.55+.9*h; r.y+=h*40.;
    float head=fract(p.y*.36+uK*.050*sp+h*7.);
    rain+=(exp(-head*5.)*(.35+.65*h2(vec2(cx,floor(r.y)+floor(uK*2.*h))))+1.2*exp(-head*60.))*smoothstep(0.,.006,head)*smoothstep(.5,.2,abs(fract(r.x)-.5))*step(.62,h1(cx*1.7+fi*9.))*mix(1.,.6,fi); }
  vec3 A=lut(.08+f*.9+w.y*.4+uK*.012,0.),B=lut(.3+w2.x*.9-uK*.01,2.);
  vec3 c=mix(vec3(.0016,.0014,.006),vec3(.004,.003,.013),smoothstep(-1.,1.,p.y));
  c+=(A*veil*.115+B*veil*veil*.10+mix(A,B,.5)*(edge*.050+edge2*.040))*(.14+.86*m)*uGlow;
  c+=mix(A,B,.5+.5*sin(p.x*3.))*rain*.048*(.25+.75*uGlow)*(1.-.45*m);
  c+=mix(vec3(.16,.02,.13),vec3(.05,.03,.18),uv.y)*m*m*.045*uGlow; o=vec4(c,1.);
}`;
const DOWN_FS = HEAD + `
in vec2 uv; out vec4 o; uniform sampler2D uTex; uniform vec2 uD; uniform float uCut;
vec3 S(vec2 p){ vec3 c=min(texture(uTex,p).rgb,vec3(24.)); if(uCut<.5) return c; float l=max(c.r,max(c.g,c.b)); return c*smoothstep(.12,1.1,l)/(1.+l*.10); }
void main(){ vec3 c=S(uv)*4.; c+=S(uv-uD)+S(uv+uD)+S(uv+vec2(uD.x,-uD.y))+S(uv-vec2(uD.x,-uD.y)); o=vec4(c/8.,1.); }`;
const UP_FS = HEAD + `
in vec2 uv; out vec4 o; uniform sampler2D uTex; uniform vec2 uD;
void main(){ vec3 c=texture(uTex,uv+vec2(-uD.x*2.,0.)).rgb+texture(uTex,uv+vec2(uD.x*2.,0.)).rgb+texture(uTex,uv+vec2(0.,uD.y*2.)).rgb+texture(uTex,uv+vec2(0.,-uD.y*2.)).rgb;
  c+=2.*(texture(uTex,uv+vec2(-uD.x,uD.y)).rgb+texture(uTex,uv+uD).rgb+texture(uTex,uv+vec2(uD.x,-uD.y)).rgb+texture(uTex,uv-uD).rgb); o=vec4(c/12.*.70,1.); }`;
// Набор: для каждой клетки ищется символ, чья форма точнее всего повторяет свет внутри неё. Самой картинки под символами нет.
const PICK_FS = HEAD + `
in vec2 uv; out vec4 o; uniform sampler2D uTex,uShape; uniform usampler2D uOver; uniform int uN; uniform float uK; uniform vec2 uGrid;
float lm(vec3 c){ return max(c.r,max(c.g,c.b)); }
void main(){
  ivec2 ci=ivec2(gl_FragCoord.xy); vec2 cell=vec2(ci); float v[6]; vec3 sum=vec3(0.); float w=1e-5,m=1e-4;
  for(int i=0;i<6;i++){ vec3 c=min(texture(uTex,(cell+vec2(float(i%2)*.5+.25,(2.5-float(i/2))/3.))/uGrid).rgb,vec3(5.)); float l=lm(c); v[i]=1.-exp(-l*2.6); sum+=c*l; w+=l; m=max(m,v[i]); }
  vec3 hue=sum/w; hue/=lm(hue)+1e-5; hue=max(mix(vec3(dot(hue,vec3(.3,.59,.11))),hue,1.25),0.);
  float av=0.; for(int i=0;i<8;i++){ float a=float(i)*TAU/8.; av+=1.-exp(-lm(texture(uTex,(cell+.5+vec2(cos(a),sin(a)*.62)*3.2)/uGrid).rgb)*2.6); }
  float m0=m; m*=pow(clamp((m+.02)/(av/8.+.02),.35,1.7),1.25); m=min(m,1.);
  for(int i=0;i<6;i++) v[i]=pow(v[i]/m0,1.7)*min(1.,m*1.12);
  vec4 va=vec4(v[0],v[1],v[2],v[3]); vec2 vb=vec2(v[4],v[5]);
  // символ живёт в клетке недолго: раз в пару секунд выбор слегка перемешивается
  float tick=floor(uK*.55+h2(cell)*9.), best=9., id=0.;
  if(m>.06) for(int i=1;i<uN;i++){ vec4 a=texelFetch(uShape,ivec2(0,i),0); vec2 b=texelFetch(uShape,ivec2(1,i),0).rg; vec4 da=a-va; vec2 db=b-vb;
    float d=dot(da,da)+dot(db,db)+.34*h2(cell*1.37+vec2(float(i)*3.1,tick*7.7)); if(d<best){ best=d; id=float(i); } }
  o=vec4(hue*(.05+1.15*pow(m,1.25)),id/255.);
  uvec4 ov=texelFetch(uOver,ci,0); if(ov.r>0u){ vec3 h=m>.16?hue:vec3(1.,.50,.78); o=vec4(mix(h,vec3(1.,.93,.96),.38)*1.25*float(ov.a)/255.,float(ov.r-1u)/255.); }
}`;
const FINAL_FS = HEAD + `
in vec2 uv; out vec4 o; uniform sampler2D uTex,uBloom,uRays,uAtlas; uniform usampler2D uOver; uniform float uK,uDim; uniform vec2 uSun,uGrid,uAG,uRes;
void main(){
  vec2 g=uv*uGrid, f=fract(g); ivec2 ci=ivec2(g); f.y=1.-f.y; vec4 p=texelFetch(uTex,ci,0); float id=floor(p.a*255.+.5), k=1.; uvec4 ov=texelFetch(uOver,ci,0);
  if(ov.r>0u){ k=float(ov.b); f=(vec2(float(ov.g&15u),float(ov.g>>4))+f)/k; }
  vec2 d=uGrid/uRes*.72/k; float cov=textureGrad(uAtlas,(vec2(mod(id,uAG.x),floor(id/uAG.x))+f)/uAG,vec2(d.x,0.)/uAG,vec2(0.,d.y)/uAG).r;
  vec2 v=uv-.5; float r2=dot(v,v); vec3 b=texture(uBloom,uv).rgb;
  vec3 ry=vec3(0.); vec2 st=(uSun-uv)*.055, q=uv+st*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))); float wt=1.;
  for(int i=0;i<12;i++){ ry+=max(texture(uRays,q).rgb-.10,0.)*wt; wt*=.90; q+=st; }
  vec3 c=p.rgb*cov*2.1+(b*.019+ry*.004)*vec3(.95,.66,1.08); c=max(c-.003,0.)*uDim*(1.-.8*r2);
  // мягкое плечо сохраняет оттенок ярких мест, к белому уходит только самое горячее
  float l=max(c.r,max(c.g,c.b))+1e-5, t=1.-exp(-l*1.5); vec3 h=c/l; c=mix(h,vec3(1.),smoothstep(1.6,7.,l)*.6)*t;
  c=pow(c,vec3(1./2.2)); c=max(mix(vec3(dot(c,vec3(.3,.59,.11))),c,1.15),0.); c=mix(c,c*c*(3.-2.*c),.35);
  c+=(fract(52.9829189*fract(dot(gl_FragCoord.xy+floor(uK*24.)*5.588,vec2(.06711056,.00583715))))-.5)*.010; o=vec4(c,1.);
}`;
// Полёт букв: каждая из цветка или ленты в своё место в письме.
const FLY_VS = HEAD + `
layout(location=0) in vec2 aG; layout(location=1) in vec4 iF; layout(location=2) in vec4 iTo; layout(location=3) in vec4 iG;
uniform vec2 uView; uniform float uF; out vec4 vU; out vec4 vG;
void main(){
  vec2 g=vec2(aG.x*2.-1.,aG.y); float e=sat(uF*1.6-iG.z*.6), k=e<.5?4.*e*e*e:1.-pow(-2.*e+2.,3.)/2., arc=sin(3.14159*k), a=iG.w*TAU;
  vec2 sw=vec2(cos(a+k*3.4),sin(a+k*3.4)*.85-.45)*(46.+95.*fract(iG.w*7.3))*arc;
  vec2 sz=mix(iF.zw,iTo.zw,k)*(1.+.8*arc); sz.x=max(sz.x,sz.y*iTo.z/iTo.w);
  float tilt=(iG.w-.5)*5.*arc*(1.-k), c=cos(tilt),s=sin(tilt); vec2 q=g*.5*sz; q=vec2(c*q.x-s*q.y,s*q.x+c*q.y);
  vec2 p=mix(iF.xy,iTo.xy,k)+sw+q;
  vU=vec4(g.x*.5*sz.x/(sz.y*iF.z/iF.w)+.5,g.x*.5*sz.x/(sz.y*iTo.z/iTo.w)+.5,g.y*.5+.5,0.); vG=vec4(iG.xy,k,smoothstep(0.,.05,e)); vU.w=iG.w;
  gl_Position=vec4(p.x/uView.x*2.-1.,1.-p.y/uView.y*2.,0.,1.);
}`;
const FLY_FS = HEAD + LUT + `
in vec4 vU; in vec4 vG; out vec4 o; uniform sampler2D uAtlas,uSerif; uniform vec2 uAG; uniform float uA,uK;
vec2 at(float id,float x){ return (vec2(mod(id,uAG.x),floor(id/uAG.x))+clamp(vec2(x,vU.z),.01,.99))/uAG; }
float in1(float x){ return step(0.,x)*step(x,1.); }
void main(){
  float c=mix(texture(uAtlas,at(vG.x,vU.x)).r*in1(vU.x),texture(uSerif,at(vG.y,vU.y)).r*in1(vU.y),smoothstep(.40,.60,vG.z));
  vec3 t=pow(lut(.35+vU.w*.6+vG.z*.3,vU.w>.6?2.:vU.w>.3?1.:0.),vec3(.45)); t=mix(mix(t,vec3(1.),.25),vec3(.992,.941,.925),smoothstep(.55,1.,vG.z)); float a=c*uA*vG.w; o=vec4(t*a,a);
}`;
return { petal: [PETAL_VS, PETAL_FS], dust: [DUST_VS, DUST_FS], strand: [STRAND_VS, STRAND_FS], snow: [SNOW_VS, SNOW_FS],
  spark: [SPARK_VS, SPARK_FS], ink: [QUAD_VS, INK_FS], down: [QUAD_VS, DOWN_FS], up: [QUAD_VS, UP_FS], pick: [QUAD_VS, PICK_FS], final: [QUAD_VS, FINAL_FS], fly: [FLY_VS, FLY_FS] };
})();
