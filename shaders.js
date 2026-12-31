'use strict';
// Все шейдеры подарка. Лепесток складывается из слоёв света: тело, кромка, прожилки, блики, слова.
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
const GLYPH = `
uniform sampler2D uAtlas; uniform usampler2D uText; uniform vec2 uAG; uniform ivec3 uLen;
float glyph(vec2 g,vec2 dx,vec2 dy,int line,float start){
  float c=floor(g.x); int n=uLen[line]; int i=int(mod(start+c,float(n)));
  float id=float(texelFetch(uText,ivec2(i,line),0).r); vec2 f=vec2(g.x-c,fract(g.y));
  return textureGrad(uAtlas,(vec2(mod(id,uAG.x),floor(id/uAG.x))+f)/uAG,dx/uAG,dy/uAG).r; }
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
const PETAL_FS = HEAD + LUT + NOISE + GLYPH + `
in vec4 vS; in vec3 vN; in vec4 vM; flat in vec4 vF; flat in vec3 vQ; in vec2 vG; out vec4 o;
uniform float uK,uFilm,uWords; uniform vec2 uCell;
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
  float rim=smoothstep(fw*1.6+.0022,0.,d)*1.5+exp(-d*170.)*.45+exp(-d*36.)*.09;
  // прожилки веером и тонкая сетка между ними
  float vx=u*(leaf>.5?1.:4.5)+.35*sin(s*5.+sd*20.)*u, vf=abs(fract(vx+.5)-.5), vw=fwidth(vx);
  float vein=smoothstep(vw*1.3+.030,vw*.2,vf)*(1.-smoothstep(.55,.98,s));
  float ny=s*(leaf>.5?22.:15.)-vf*(leaf>.5?14.:3.2), nf=abs(fract(ny+.5)-.5), nw=fwidth(ny);
  float net=smoothstep(nw*1.3+.04,nw*.2,nf)*smoothstep(.4,.15,nw);
  // каустика: блики как на дне бассейна
  float ca=vn(vM.xy*11.+vec2(uK*.16,sd*30.)), cb=vn(vM.xy*13.-vec2(uK*.12,uK*.09)+9.); float caus=pow(1.-abs(ca-cb),16.);
  // слова: строки лежат на лепестке и медленно текут
  float fl=vF.z, y=fl>0.?vM.w-vM.y:vM.y; vec2 gc=vec2(vM.x*side*fl*uCell.x,y*uCell.y); vec2 dx=dFdx(gc),dy=dFdy(gc);
  float row=floor(gc.y), K=ceil(2.*vQ.x*uCell.x); gc.x+=K*.5+uK*(.55+.25*h1(row+sd*9.));
  float cov=glyph(gc,dx,dy,leaf>.5?1:0,vF.w*83.+row*K), tw=h2(vec2(floor(gc.x)+row*57.,sd*99.));
  float inkw=.45+.55*sin(uK*.8-s*7.+sd*12.+nz1*4.); inkw=.38+.9*inkw*inkw+1.4*pow(.5+.5*sin(uK*(.5+tw)+tw*40.),24.);
  float word=cov*inkw*smoothstep(.10,.30,s)*smoothstep(.002,.014,d)*mix(.55,1.,smoothstep(.1,.5,q))*uWords;
  float body=.012+.075*pow(s,1.7)+.26*fr+.05*nz1*nz1;
  vec3 c=A*body + mix(A,B,.6)*(vein*.15+net*.045*(.3+s)) + mix(B,film,.55)*caus*.20*s + film*fr*.13;
  c*=mix(.34,1.15,smoothstep(.12,.88,s)); c+=film*fr*.12*s;
  c+=iri(d*9.+s*.6+uK*.06+sd)*A*exp(-d*24.)*.30*smoothstep(.25,.9,s);
  c+=mix(B,vec3(1.,.93,.97),.50)*rim*(.06+.62*smoothstep(.15,.9,s))*mix(.75,1.1,q);
  c+=mix(B,vec3(1.,.95,.98),.48)*word*.46*mix(.45,1.1,smoothstep(.15,.8,s));
  c+=leaf>.5?vec3(0.):vec3(1.,.62,.34)*exp(-s*(7.+7.*q))*mix(.42,.14,smoothstep(0.,.5,q));
  c+=mix(B,vec3(1.),.5)*(front*1.1+vG.y*(.07+rim*.45+word*.8+vein*.25));
  float a=.50+.30*fr-.06*s+.24*word+.25*min(rim,1.); if(leaf>.5){ a*=.7; c*=.42; }
  float dz=(1.-uFilm)*1.05, nn=nz1*.55+nz2*.35+.10*s; float k=vis*mix(uFilm*uFilm,1.,smoothstep(0.,.04,nn-dz)); c+=mix(B,vec3(1.,.9,.85),.4)*exp(-abs(nn-dz)*34.)*step(.01,dz)*uFilm*1.3; o=vec4(c*k,min(a,.85)*k);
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
  vC=vec4(mix(lut(.35+.5*aD.y+.2*r1+uK*.02,P.pal),vec3(1.,.95,.98),.25+.5*tw)*I*mix(1.5+1.6*exp(-R*4.),1.,e)*mix(.55,1.,smoothstep(0.,1.4,uT))*smoothstep(0.,3.,uK),1.);
}`;
const DUST_FS = HEAD + `
in vec4 vC; flat in float vK; out vec4 o;
void main(){ vec2 p=gl_PointCoord*2.-1.; float r=length(p), k;
  if(vK>.5) k=exp(-r*r*30.)*1.3+.45*exp(-abs(p.x)*34.-abs(p.y)*3.6)+.45*exp(-abs(p.y)*34.-abs(p.x)*3.6); else k=exp(-r*r*3.6);
  o=vec4(vC.rgb*k*smoothstep(1.,.75,r),0.); }`;

// Буквы, которые отрываются от цветов и плывут вверх.
const MOTE_VS = HEAD + VIEW + PETAL + LUT + `
layout(location=0) in vec4 aD; uniform float uUnit; out vec3 vC; flat out vec3 vI;
void main(){
  Pe P=pe(int(aD.x)); float sd=aD.w, r1=h1(sd*5.3), r2=h1(sd*17.1), b=bloomOf(P);
  float life=fract(uK*(.028+.03*r1)+sd*7.), on=ease((uT-P.delay-3.4)/2.);
  vec3 p=P.c+basis(P.ax)*loc(P,aD.y,aD.z,b);
  p+=vec3(sin(uK*.4+sd*30.+life*5.)*.22,1.15,.35*cos(uK*.3+sd*12.))*life*(.35+.75*r2);
  p+=normalize(p+.001)*uScatter*(.4+r1);
  gl_Position=proj(p); gl_PointSize=min((.030+.030*r2)*uUnit,120.);
  float I=on*sin(3.1416*life)*(.25+.9*pow(.5+.5*sin(uK*1.3+sd*50.),3.))*(1.-uScatter);
  vC=mix(lut(.5+.4*r1,P.pal),vec3(1.),.3)*I; vI=vec3(floor(h1(sd*2.7)*200.),(r1-.5)*1.6+.35*sin(uK*.5+sd*9.),0.);
}`;
const MOTE_FS = HEAD + GLYPH + `
in vec3 vC; flat in vec3 vI; out vec4 o;
void main(){ vec2 p=gl_PointCoord-.5; float c=cos(vI.y),s=sin(vI.y); p=mat2(c,-s,s,c)*p*vec2(2.3,1.36)+.5;
  if(any(lessThan(p,vec2(0.)))||any(greaterThan(p,vec2(1.)))) discard;
  float id=float(texelFetch(uText,ivec2(int(vI.x)%uLen.z,2),0).r);
  o=vec4(vC*texture(uAtlas,(vec2(mod(id,uAG.x),floor(id/uAG.x))+p)/uAG).r,0.); }`;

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
const STRAND_FS = HEAD + LUT + GLYPH + `
in vec4 vS; flat in vec4 vW; flat in vec3 vE; in float vP; out vec4 o; uniform float uK,uFilm; uniform vec2 uCell;
void main(){
  float s=vS.x,x=vS.y,vis=smoothstep(0.,.02,vS.z-s), front=exp(-abs(vS.z-s)*40.)*step(vS.z,1.05); if(vis<=0.) discard;
  vec3 A=lut(.18+.6*s+vW.w*.25+uK*.03,vW.y);
  if(vE.x>.5){ // слова, поднимающиеся по стеблю
    vec2 g=vec2(s*vE.y-uK*1.3,.5-x*.5); float cov=glyph(g,dFdx(g),dFdy(g),1,vW.w*200.);
    float k=smoothstep(0.,.08,s)*smoothstep(1.,.9,s); o=vec4((mix(A,vec3(1.),.35)*cov*(.55+.8*pow(.5+.5*sin(s*9.-uK*1.4),3.)+2.*vP)+A*.05*(1.-x*x))*k*vis*uFilm,.10*k*vis*uFilm); return; }
  float core=exp(-x*x*3.2)*.8+exp(-abs(x)*2.2)*.16, run=pow(.5+.5*cos(TAU*(s*(1.5+vW.w)-uK*(.16+.12*vW.w)+vW.w*7.)),40.);
  vec3 c=A*(.15+.13*s)+mix(A,vec3(1.,.93,.9),.6)*(run*1.15+front*2.+vP*1.2); c*=mix(.62,1.,smoothstep(.0,.5,s));
  o=vec4(c*core*vis*vS.w*smoothstep(0.,.06,s+.02)*uFilm,.0);
}`;

// Лента письма: вьётся вокруг стеблей, на ней крупно бежит основной текст.
const RIBBON_VS = HEAD + VIEW + `
layout(location=0) in vec2 aG; uniform float uGrow,uRing; out vec4 vS; out vec3 vN; out float vP;
vec3 rp(float a){
  if(uRing>.5){ float t=a*TAU+uK*(uRing>1.5?-.13:.10), R=(uRing>1.5?.80:.92)*(1.+.012*sin(t*3.+uK*.7)); vec3 p=vec3(cos(t)*R,0.,-sin(t)*R)*(uRing>1.5?-1.:1.);
    float x=uRing>1.5?1.02+.10*sin(uK*.17):.34+.08*sin(uK*.21), z=uRing>1.5?-.52:.30; p.yz=mat2(cos(x),sin(x),-sin(x),cos(x))*p.yz; p.xy=mat2(cos(z),sin(z),-sin(z),cos(z))*p.xy; return p+vec3(0.,.50,.05); }
  float th=a*TAU*2.35-1.05+.22*sin(uK*.21), r=mix(.20,.80,pow(a,.8))*(1.+.05*sin(uK*.5+a*9.));
  return vec3(sin(th)*r,mix(-1.62,-.26,a)+.035*sin(a*17.-uK*.8),cos(th)*r); }
void main(){
  float a=aG.x, w=uRing>.5?.021:.056*smoothstep(0.,.10,a)*smoothstep(1.,.93,a)+.004; const float E=.002;
  vec3 p=rp(a), t=normalize(rp(a+E)-rp(a-E)), out1=normalize(uRing>.5?p-vec3(0.,.50,.05):vec3(p.x,0.,p.z)), v=normalize(cross(out1,t))*-1.; v=v.y<0.?-v:v;
  float tw=uRing>.5?0.:1.; v=normalize(v+out1*.35*tw*sin(a*13.-uK*.6)); p+=v*w*aG.y+out1*.02*tw*aG.y*sin(a*21.+uK*.5);
  p+=out1*uScatter*1.2; vN=uR*normalize(cross(t,v)); vec3 q=uR*(p-uC); vS=vec4(a,aG.y,q.z-(uR*((uRing>.5?vec3(0.,.50,.05):vec3(0.,p.y,0.))-uC)).z,w); vP=pulse(p); gl_Position=proj(p);
}`;
const RIBBON_FS = HEAD + LUT + NOISE + GLYPH + `
in vec4 vS; in vec3 vN; in float vP; out vec4 o; uniform float uK,uFront,uGrow,uRing,uFilm;
void main(){
  float f=smoothstep(-.03,.03,vS.z); f=uFront>.5?f:1.-f; float vis=smoothstep(0.,.015,uGrow*1.03-vS.x); if(f*vis<=0.) discard;
  float a=vS.x,v=vS.y,fr=pow(1.-abs(normalize(vN).z),2.); vec2 g=uRing>.5?vec2(a*(uRing>1.5?190.:220.),.5-v*.56):vec2(284.*(.2*a+.333*pow(a,1.8))+uK*1.35,.5-v*.62); vec2 dx=dFdx(g),dy=dFdy(g);
  float cov=(g.y>0.&&g.y<1.)?glyph(g,dx,dy,uRing>.5?1:0,0.):0.;
  if(uRing>.5){ float run=pow(.5+.5*cos(TAU*(a*2.-uK*.11)),10.), k=f*vis*uFilm; vec3 A=lut(.35+a*1.6+uK*.03,uRing>1.5?2.:0.);
    vec3 c=mix(A,vec3(1.,.94,.98),.35+.4*run)*cov*(.16+.75*run+vP)*mix(.30,1.,uFront)+A*(smoothstep(.72,1.,abs(v))*.10+.010); o=vec4(c*k,(.05+.12*cov)*k*uFront); return; }
  float x=.2+a*.9+fr*.4+uK*.035; vec3 A=lut(x,1.),B=lut(x+.3,3.);
  float e=1.-abs(v), fw=fwidth(v), rim=smoothstep(fw*2.+.05,0.,e)+exp(-e*7.)*.22, fronts=exp(-abs(uGrow*1.03-a)*60.)*step(uGrow,.999);
  float ends=smoothstep(0.,.07,a)*smoothstep(1.,.93,a), ink=.72+.38*sin(a*40.-uK*1.1);
  vec3 c=A*(.045+.16*fr)+iri(fr*1.3+a*4.+v*.25+uK*.06)*(fr*.10+.012)+B*rim*.36+vec3(1.,.90,.86)*cov*ink*mix(.16,.80,uFront)*ends+vec3(1.,.85,.8)*(fronts*.9+vP*(.4+cov));
  float al=(.22+.3*fr+.3*cov)*mix(.6,1.,uFront); float k=f*vis*uFilm; o=vec4(c*k,al*k);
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
  float per=6.156, t=uT-8.59-aD.x*2.052; /* залпы на первую долю такта песни */ if(t<0.) return; float n=floor(t/per), r=h1(n*3.7+aD.x*11.+2.), r2=h1(n*7.3+aD.x*5.), a=t-n*per-aD.z*.20; if(a<0.||a>3.) return;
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
const INK_FS = HEAD + LUT + NOISE + GLYPH + `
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
    float head=fract(p.y*.36+uK*.050*sp+h*7.), tail=exp(-head*5.)*smoothstep(0.,.012,head); vec2 gu=vec2(-floor(r.y)+fract(r.x)*.999,1.-fract(r.y));
    rain+=glyph(gu,vec2(sc*.004,0.),vec2(0.,sc*.004),i==0?0:1,floor(h*300.))*(tail+.9*exp(-head*60.)*smoothstep(0.,.006,head))*step(.45,h1(cx*1.7+fi*9.))*mix(1.,.6,fi); }
  vec3 A=lut(.08+f*.9+w.y*.4+uK*.012,0.),B=lut(.3+w2.x*.9-uK*.01,2.);
  vec3 c=mix(vec3(.0016,.0014,.006),vec3(.004,.003,.013),smoothstep(-1.,1.,p.y));
  c+=(A*veil*.115+B*veil*veil*.10+mix(A,B,.5)*(edge*.050+edge2*.040))*(.14+.86*m)*uGlow;
  c+=mix(A,B,.5+.5*sin(p.x*3.))*rain*.075*(.25+.75*uGlow)*(1.-.45*m);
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
const COPY_FS = HEAD + `in vec2 uv; out vec4 o; uniform sampler2D uTex; void main(){ o=vec4(texture(uTex,uv).rgb,1.); }`;
const FINAL_FS = HEAD + `
in vec2 uv; out vec4 o; uniform sampler2D uTex,uBloom,uRays; uniform float uK,uDim,uExp; uniform vec2 uSun;
void main(){
  vec2 v=uv-.5; float r2=dot(v,v); vec2 ca=v*r2*.010;
  vec3 c=vec3(texture(uTex,uv+ca).r,texture(uTex,uv).g,texture(uTex,uv-ca).b), b=texture(uBloom,uv).rgb;
  vec3 ry=vec3(0.); vec2 st=(uSun-uv)*.055, q=uv+st*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))); float wt=1.;
  for(int i=0;i<14;i++){ vec3 s=texture(uRays,q).rgb; ry+=max(s-.10,0.)*wt; wt*=.90; q+=st; }
  c=max(c+b*.165+ry*.017-.0045,0.); c*=uExp*uDim*(1.-.85*r2);
  // мягкое плечо сохраняет оттенок ярких мест, к белому уходит только самое горячее
  float l=max(c.r,max(c.g,c.b))+1e-5, t=1.-exp(-l*1.25); vec3 h=c/l; c=mix(h,vec3(1.),smoothstep(1.4,7.,l)*.75)*t;
  c=pow(c,vec3(1./2.2)); c=max(mix(vec3(dot(c,vec3(.3,.59,.11))),c,1.22),0.); c=mix(c,c*c*(3.-2.*c),.42);
  c+=(fract(52.9829189*fract(dot(gl_FragCoord.xy+floor(uK*24.)*5.588,vec2(.06711056,.00583715))))-.5)*.012; o=vec4(c,1.);
}`;
// Полёт букв: каждая из цветка или ленты в своё место в письме.
const FLY_VS = HEAD + `
layout(location=0) in vec2 aG; layout(location=1) in vec4 iF; layout(location=2) in vec4 iTo; layout(location=3) in vec4 iG;
uniform vec2 uView; uniform float uF,uShift; out vec4 vU; out vec4 vG; flat out float vInk;
void main(){
  vec2 g=vec2(aG.x*2.-1.,aG.y); float e=sat(uF*1.6-iG.z*.6), k=e<.5?4.*e*e*e:1.-pow(-2.*e+2.,3.)/2., arc=sin(3.14159*k), a=iG.w*TAU;
  vec2 sw=vec2(cos(a+k*3.4),sin(a+k*3.4)*.85-.45)*(46.+95.*fract(iG.w*7.3))*arc;
  vec2 sz=mix(iF.zw,iTo.zw,k)*(1.+.8*arc); sz.x=max(sz.x,sz.y*iTo.z/iTo.w);
  float tilt=(iG.w-.5)*5.*arc*(1.-k), c=cos(tilt),s=sin(tilt); vec2 q=g*.5*sz; q=vec2(c*q.x-s*q.y,s*q.x+c*q.y);
  vec2 p=mix(iF.xy,iTo.xy+vec2(0.,uShift),k)+sw+q; vInk=step(999.,iG.y);
  vU=vec4(g.x*.5*sz.x/(sz.y*iF.z/iF.w)+.5,g.x*.5*sz.x/(sz.y*iTo.z/iTo.w)+.5,g.y*.5+.5,0.); vG=vec4(iG.x,mod(iG.y,1000.),k,smoothstep(0.,.05,e)); vU.w=iG.w;
  gl_Position=vec4(p.x/uView.x*2.-1.,1.-p.y/uView.y*2.,0.,1.);
}`;
const FLY_FS = HEAD + LUT + `
in vec4 vU; in vec4 vG; flat in float vInk; out vec4 o; uniform sampler2D uAtlas,uSerif; uniform vec2 uAG; uniform float uA,uK;
vec2 at(float id,float x){ return (vec2(mod(id,uAG.x),floor(id/uAG.x))+clamp(vec2(x,vU.z),.01,.99))/uAG; }
float in1(float x){ return step(0.,x)*step(x,1.); }
void main(){
  float c=mix(texture(uAtlas,at(vG.x,vU.x)).r*in1(vU.x),texture(uSerif,at(vG.y,vU.y)).r*in1(vU.y),smoothstep(.40,.60,vG.z));
  vec3 t=pow(lut(.35+vU.w*.6+vG.z*.3,vU.w>.6?2.:vU.w>.3?1.:0.),vec3(.45)); // в полёте буква светится, на бумаге остывает в чернила
  t=mix(mix(vec3(dot(t,vec3(.33))),t,1.35)+.06,vInk>.5?vec3(.659,.094,.341):vec3(.227,.102,.259),smoothstep(.62,.98,vG.z)); float a=c*uA*vG.w; o=vec4(t*a,a*mix(.55,1.,smoothstep(.2,.7,vG.z)));
}`;
// Лист: сложен гармошкой, пока его тянут, расправляется. Бумага тонкая, букет светит сквозь неё.
const PAPER_VS = HEAD + `
layout(location=0) in vec2 aG; layout(location=1) in float aI; uniform vec2 uView,uHold; uniform vec4 uBox; uniform float uFold,uTilt,uPan,uPad; out vec2 vP; out vec2 vN;
void main(){
  float s=aG.x, x=aG.y*.5*uBox.z, k=s*uPan, f=fract(k), odd=mod(floor(k),2.), z=mix(f,1.-f,odd)*uBox.w/uPan*sin(uFold), y=s*uBox.w*cos(uFold);
  vP=vec2(x,s*uBox.w); vN=vec2(clamp(sin(3.14159*k)*4.,-1.,1.)*sin(uFold),cos(uFold));
  if(uPad>0.){ x=aG.y*(.5*uBox.z+uPad); y=mix(-uPad,uBox.w*cos(uFold)+uPad,s); z=0.; vP=vec2(x,y); }
  z+=(1.-cos(aG.y*1.2))*uHold.y*(1.-s)*(1.-step(.001,uPad)); // уголки чуть отгибаются
  float c=cos(uTilt),n=sin(uTilt); vec2 p=vec2(c*x-n*y,n*x+c*y)+uBox.xy, e=uView*vec2(.5,.42); p=e+(p-e)*1500./(1500.-z);
  gl_Position=vec4(p.x/uView.x*2.-1.,1.-p.y/uView.y*2.,0.,1.);
}`;
const PAPER_FS = HEAD + NOISE + `
in vec2 vP; in vec2 vN; out vec4 o; uniform sampler2D uBloom,uRays; uniform vec2 uCan; uniform vec4 uBox; uniform float uDpr,uPad,uFold,uLit,uPan,uOpen;
// Засушенный пион в углу листа: контуры лепестков и бледная краска.
vec2 pressed(vec2 p,float R){ float r=length(p)/R, a=atan(p.y,p.x), l=0., f=0.;
  for(int i=0;i<6;i++){ float t=float(i), n=3.+t, q=(.15+.15*t)*(.84+.18*abs(sin(a*n*.5+t*1.9))+.025*sin(a*n*2.+t)), d=(q-r)*R; l=max(l,smoothstep(1.4,.3,abs(d))*(.55+.35*sin(a*3.+t*2.))); f+=smoothstep(0.,26.,d)*step(0.,d)*.17; }
  return vec2(l,f); }
void main(){
  if(uPad>0.){ vec2 h=vec2(.5*uBox.z,.5*uBox.w*cos(uFold)), d=abs(vP-vec2(0.,h.y))-h+10.; float r=length(max(d,0.)); o=vec4(0.,0.,0.,exp(-r*r/(uPad*uPad*.16))*.62); return; }
  float e=min(.5*uBox.z-abs(vP.x),min(vP.y,uBox.w-vP.y))-vn(vP*.13)*1.7-vn(vP*.55)*.8, cov=sat(e*uDpr+.5); if(cov<=0.) discard;
  vec2 uv=gl_FragCoord.xy/uCan; vec3 b=texture(uBloom,uv).rgb*mix(.5,1.1,uOpen)+texture(uRays,uv).rgb*.8; b=pow(1.-exp(-b*1.3),vec3(mix(.55,.62,uOpen)));
  // закрыв собой цветы, лист темнеет и светится насквозь; буквы приносят свет на бумагу
  vec3 c=mix(mix(vec3(.72,.58,.67),vec3(.40,.28,.43),uOpen),vec3(.975,.930,.885),uLit);
  float fib=smoothstep(.035,.0,abs(vn(vP*vec2(.035,.24)+7.)-.5))+smoothstep(.03,.0,abs(vn(vec2(vP.x*.21+vP.y*.09,vP.y*.03-vP.x*.02)+3.)-.5));
  c*=1.+(vn(vP*.9)-.5)*.045+(vn(vP*.012+9.)-.5)*.07-fib*.022;
  vec2 f1=pressed(vP-vec2(.5*uBox.z-46.,uBox.w-92.),150.), f2=pressed(vP-vec2(-.5*uBox.z+18.,30.),92.)+pressed(vP-vec2(-.5*uBox.z-6.,uBox.w*.60),84.); // три: чётное не дарят
  c=mix(c,vec3(.93,.50,.63),(f1.y+f2.y*.7)*.24); c=mix(c,vec3(.70,.27,.47),(f1.x+f2.x*.7)*.34);
  float k=vP.y/uBox.w*uPan, q=(fract(k+.5)-.5)*uBox.w/uPan, in1=step(.5,k)*step(k,uPan-.5), up=mod(floor(k+.5),2.)*2.-1.; // сгибы
  c*=1.+in1*up*(exp(-q*q/1.6)*.05+sign(q)*exp(-abs(q)/26.)*.035);
  c*=max(.42,(vN.x*.30+vN.y*.86)/.86); c*=1.-.13*exp(-e/16.);
  c=1.-(1.-clamp(c,0.,1.))*(1.-b*mix(.80,.08,uLit)); o=vec4(c*cov,cov);
}`;
return { paper: [PAPER_VS, PAPER_FS], petal: [PETAL_VS, PETAL_FS], dust: [DUST_VS, DUST_FS], mote: [MOTE_VS, MOTE_FS], strand: [STRAND_VS, STRAND_FS], ribbon: [RIBBON_VS, RIBBON_FS], snow: [SNOW_VS, SNOW_FS],
  spark: [SPARK_VS, SPARK_FS], ink: [QUAD_VS, INK_FS], down: [QUAD_VS, DOWN_FS], up: [QUAD_VS, UP_FS], copy: [QUAD_VS, COPY_FS], final: [QUAD_VS, FINAL_FS], fly: [FLY_VS, FLY_FS] };
})();
