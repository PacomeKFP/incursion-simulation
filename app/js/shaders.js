// Programmes graphiques (GLSL ES 3.0). Unites : 1 = 1000 km, luminance 1 = surface blanche au soleil.
'use strict';
const SH = {};

SH.COM = /* glsl */`
#define PI 3.14159265
#define RT 6.371
#define LT 320
ivec2 tx(int i){return ivec2(i%LT,i/LT);}
float hh(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
vec3 h3(float p){vec3 q=fract(vec3(p)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xxy+q.yzz)*q.zyx);}
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
`;

// ---------- rayonnement : corps noir (Planck, table calculee en JS) et photosphere
SH.CN = /* glsl */`
uniform sampler2D uCN;
vec3 cn(float T){return texture(uCN,vec2(log2(max(T,500.)/500.)/6.6438562,.5)).rgb*smoothstep(560.,900.,T);}
// la vapeur de silicates est opaque : on voit sa photosphere, bien plus froide que le milieu choque dessous
float photo(float T){return T<1700.?T:1700.+1050.*(1.-exp(-(T-1700.)/7000.))+max(0.,T-16000.)*.06;}
`;

// ---------- diffusion atmospherique simple : Rayleigh (1/lambda^4) + Mie, profondeur optique de Chapman
SH.ATM = /* glsl */`
uniform float uEp;
const vec3 BR=vec3(5.8,13.5,33.1);const vec3 BM=vec3(3.2);
float chap(float X,float mu){float c=sqrt(1.5707963*X);if(mu>=0.)return c/((c-1.)*mu+1.);
  float s=sqrt(max(1e-6,1.-mu*mu));return 2.*sqrt(1.5707963*X*s)*exp(min(X-X*s,30.))-c/((c-1.)*(-mu)+1.);}
vec3 versSoleil(vec3 p,float r,float R,vec3 L,float dens){vec2 H=vec2(.008,.0013)*uEp;float h=max(r-R,0.),mu=dot(p,L)/r;
  vec2 o=H*exp(-h/H)*vec2(chap(r/H.x,mu),chap(r/H.y,mu))*dens/uEp;return exp(-min(BR*o.x+BM*1.1*o.y,vec3(60.)));}
void atmos(vec3 o,vec3 rd,float R,float t1,vec3 L,int n,float dens,bool sol,out vec3 I,out vec3 Tr){
  I=vec3(0.);Tr=vec3(1.);vec2 H=vec2(.008,.0013)*uEp;float b=dot(o,rd),q=dot(o,o),Ra=R+.075*uEp,d=b*b-q+Ra*Ra;if(d<=0.)return;
  d=sqrt(d);float a=max(-b-d,0.),e=min(-b+d,t1);if(e<=a)return;
  float mu=dot(rd,L),pr=.0596831*(1.+mu*mu)*1.12,g=.78,pm=.0795775*(1.-g*g)/pow(1.+g*g-2.*g*mu,1.5);vec2 od=vec2(0.);float x0=0.;
  for(int i=0;i<n;i++){float x1=float(i+1)/float(n);float s0=sol?1.-(1.-x0)*(1.-x0):x0,s1=sol?1.-(1.-x1)*(1.-x1):x1;
    float ds=(e-a)*(s1-s0);vec3 p=o+rd*(a+(e-a)*.5*(s0+s1));float r=length(p),h=max(r-R,0.);vec2 dn=exp(-h/H)*ds*dens/uEp;od+=dn*.5;
    I+=exp(-(BR*od.x+BM*1.1*od.y))*versSoleil(p,r,R,L,dens)*(BR*dn.x*pr+BM*dn.y*pm);od+=dn*.5;x0=x1;}
  I*=PI;Tr=exp(-(BR*od.x+BM*1.1*od.y));}
`;

// ---------- calculs sur les particules ----------
SH.interp = /* glsl */`
uniform isampler2DArray uTr;uniform ivec4 uL;uniform vec4 uW,uDW;uniform float uS,uQ;uniform int uN,uNe;
uniform bool uRig;uniform mat3 uRot[3];uniform vec3 uCen[3],uVit[3],uOm[3];uniform sampler2D uMod;
layout(location=0) out vec4 o0;layout(location=1) out vec4 o1;
float dT(int a){return float(a&255);}float dR(float l){return max(1e-3*exp2(l/4.)-.97,.02)*1.36;}
void main(){ivec2 p=ivec2(gl_FragCoord.xy);int i=p.y*LT+p.x;o0=vec4(0.,0.,-1e4,0.);o1=vec4(0.);if(i>=uN)return;
  if(uRig){int e=i/uNe;vec3 X=texelFetch(uMod,tx(i-e*uNe),0).xyz,d=uRot[e]*X;ivec4 a=texelFetch(uTr,ivec3(p,uL.x),0);
    o0=vec4(uCen[e]+d,dT(a.w)/16.);o1=vec4(uVit[e]+cross(uOm[e],d),dR(float((a.w>>8)&255)));return;}
  ivec4 a=texelFetch(uTr,ivec3(p,uL.x),0),b=texelFetch(uTr,ivec3(p,uL.y),0),c=texelFetch(uTr,ivec3(p,uL.z),0),d=texelFetch(uTr,ivec3(p,uL.w),0);
  if(max(abs(c.x),max(abs(c.y),abs(c.z)))>32000)return;
  o0=vec4((vec3(a.xyz)*uW.x+vec3(b.xyz)*uW.y+vec3(c.xyz)*uW.z+vec3(d.xyz)*uW.w)*uQ,mix(dT(b.w),dT(c.w),uS)/16.);
  o1=vec4((vec3(a.xyz)*uDW.x+vec3(b.xyz)*uDW.y+vec3(c.xyz)*uDW.z+vec3(d.xyz)*uDW.w)*uQ,dR(mix(float((b.w>>8)&255),float((c.w>>8)&255),uS)));}
`;
// croute : chaque sommet est une combinaison lineaire fixe (moindres carres mobiles) de K particules voisines
SH.peau = /* glsl */`
uniform sampler2D uPos,uPeau,uT0;uniform int uNe,uM,uK;out vec4 o;
void main(){ivec2 p=ivec2(gl_FragCoord.xy);int e=p.y/uM,l=p.y-e*uM;vec3 x=vec3(0.);float t=0.,w=0.;
  for(int k=0;k<uK;k++){vec2 s=texelFetch(uPeau,ivec2(p.x,l*uK+k),0).xy;int i=int(s.x+.5);vec4 q=texelFetch(uPos,tx(i+e*uNe),0);x+=q.xyz*s.y;
    float a=max(s.y,0.);t+=a*max(0.,exp2(q.w)-exp2(texelFetch(uT0,tx(i),0).x));w+=a;}
  o=vec4(x,300.*t/w);}
`;

// ---------- surface des Terres ----------
SH.terreVS = /* glsl */`
layout(location=0) in vec2 aG;layout(location=1) in vec3 aD;layout(location=2) in vec4 aB;
uniform sampler2D uGeo;uniform int uE,uM;uniform mat4 uVP;uniform float uAlt;
out vec3 vP,vN,vD,vE,vNo;out vec3 vA;
vec3 G(ivec2 c){return texelFetch(uGeo,ivec2(c.x,c.y+uE*uM),0).xyz;}
void main(){ivec2 c=ivec2(aG);vec4 g=texelFetch(uGeo,ivec2(c.x,c.y+uE*uM),0);
  vec3 pu=G(c+ivec2(1,0))-G(c-ivec2(1,0)),pv=G(c+ivec2(0,1))-G(c-ivec2(0,1));vec3 n=normalize(cross(pu,pv));
  // aB : composantes (est,nord) des tangentes de repos u et v ; on inverse pour obtenir l'est et le nord deformes
  float dt=aB.x*aB.w-aB.y*aB.z;vE=(pu*aB.w-pv*aB.y)/dt;vNo=(pv*aB.x-pu*aB.z)/dt;
  float su=length(pu)/length(aB.xy),sv=length(pv)/length(aB.zw),ar=length(cross(pu,pv))/abs(dt);
  vA=vec3(max(max(su,sv),ar/max(min(su,sv),.2)),g.w,ar);vN=n;vD=aD;vP=g.xyz+n*uAlt;gl_Position=uVP*vec4(vP,1.);
  // croute dechiquetee ou fondue : sommets reunis en un point hors champ, triangle sans surface
  if(vA.x>4.5||g.w>4200.)gl_Position=vec4(2.,2.,2.,1.);}
`;
SH.SURF = /* glsl */`
uniform sampler2D uJour,uNuit,uMasq;uniform sampler3D uBruit;uniform float uLon,uNua;uniform vec3 uSol,uCen[3],uLP[3],uLC[3];
vec2 uvT(vec3 d){return vec2(atan(d.y,d.x)/(2.*PI)+.5+uLon,acos(clamp(d.z,-1.,1.))/PI);}
vec4 tg(sampler2D s,vec2 u,vec2 dx,vec2 dy){return textureGrad(s,u,dx,dy);}
vec3 lin(vec3 c){return c*c*(c*.305306+.682171)+c*.012523;}
float eclipse(vec3 p,int moi){float s=1.;for(int k=0;k<3;k++){if(k==moi)continue;vec3 d=uCen[k]-p;float t=dot(d,uSol);if(t<=0.)continue;float r=length(d-uSol*t),a=t*.00465;s*=smoothstep(RT-a-.03,RT+a+.03,r);}return s;}
// lumiere renvoyee par les autres Terres (sphere de Lambert, albedo 0,3)
vec3 clair(vec3 p,vec3 n,int moi){vec3 s=vec3(0.);for(int k=0;k<3;k++){if(k==moi)continue;vec3 d=uCen[k]-p;float r2=dot(d,d);d/=sqrt(r2);float ca=clamp(-dot(d,uSol),-1.,1.),al=acos(ca);
  s+=vec3(.75,.92,1.25)*.2*min(RT*RT/r2,1.)*(sin(al)+(PI-al)*ca)/PI*max(dot(n,d)*.8+.2,0.);}return s;}
vec3 braises(vec3 p,vec3 n){vec3 s=vec3(0.);for(int k=0;k<3;k++){vec3 d=uLP[k]-p;float r2=dot(d,d);d/=sqrt(r2+1e-4);s+=uLC[k]*max((dot(n,d)+.35)/1.35,0.)/(1.+r2*.045);}return s;}
`;
SH.terreFS = /* glsl */`
in vec3 vP,vN,vD,vE,vNo,vA;uniform vec3 uCam;uniform int uE,uCarte;uniform float uAtm,uCoupe,uZc,uNat;uniform vec3 uAcc;
layout(location=0) out vec4 o;
vec3 carteG(float g){float x=(g-9.81);vec3 leger=mix(vec3(.45,.78,.86),vec3(.10,.20,.62),smoothstep(0.,9.,-x)),lourd=mix(vec3(.95,.72,.45),vec3(.78,.12,.05),smoothstep(0.,2.4,x));return x<0.?leger:lourd;}
void main(){
  if(uCoupe>.5&&vP.z>uZc)discard;
  vec3 d=normalize(vD),n0=normalize(vN),V=normalize(uCam-vP),L=uSol;vec2 u=uvT(d);vec2 dx=dFdx(u),dy=dFdy(u);dx.x-=round(dx.x);dy.x-=round(dy.x);
  vec4 b1=texture(uBruit,d*2.3),b2=texture(uBruit,d*7.1+.37);
  float etir=vA.x,dt=vA.y,rup=.5*b1.r+.5*b2.a;
  if(etir>1.55+rup*.9||dt>900.+rup*1700.)discard;
  if(!gl_FrontFacing){float k=max(dot(-n0,V),0.);o=vec4(cn(1500.+700.*b1.r+350.*b2.a+dt*.12)*.22*(.35+.65*k),1.);return;}
  vec3 m=tg(uMasq,u,dx,dy).rgb;float terre=smoothstep(.35,.65,m.g);
  vec2 un=u+vec2(uNua,0.);float nu=tg(uMasq,un,dx,dy).b;nu=clamp(nu*1.12+(b2.a-.5)*.35*nu*(1.-nu)*4.-.03,0.,1.);
  // relief : gradient de l'altitude, amplifie 7 fois
  float ex=1./4096.;float hx=tg(uMasq,u+vec2(ex,0.),dx,dy).r-tg(uMasq,u-vec2(ex,0.),dx,dy).r,hy=tg(uMasq,u-vec2(0.,ex*2.),dx,dy).r-tg(uMasq,u+vec2(0.,ex*2.),dx,dy).r;
  float cl=max(sin(u.y*PI),.08);vec3 Es=normalize(vE),No=normalize(vNo);
  vec3 n=normalize(n0-terre*7.*(.0085*hx/(2.*ex*2.*PI*RT*cl)*Es+.0085*hy/(4.*ex*PI*RT)*No));
  float nl=dot(n,L),nl0=dot(n0,L),nv=max(dot(n0,V),.02);
  float ecl=eclipse(vP,uE);vec3 c0=vP-n0*RT;vec3 Ts=versSoleil(vP-c0,RT+.001,RT,L,uAtm)*ecl;
  // ombre portee des nuages
  vec3 Lt=L-n0*nl0;float on=tg(uMasq,un+vec2(dot(Lt,Es)/cl,-dot(Lt,No)*2.)*.0016/max(nl0,.12),dx,dy).b*smoothstep(-.05,.15,nl0);
  vec3 al=lin(tg(uJour,u,dx,dy).rgb);al=mix(mix(al*.42,vec3(.0035,.013,.034),.62),al*1.18,terre);al*=.92+.16*b2.r;
  float brule=smoothstep(60.,700.,dt+rup*150.-75.);al=mix(al,vec3(.018,.015,.013)*(.6+.8*b2.r),brule);nu*=1.-smoothstep(20.,260.,dt);
  vec3 E=Ts*max(nl,0.)*(1.-.72*on)+vec3(.035,.055,.10)*uAtm*max(nl0+.15,0.)*ecl*(1.-brule);
  vec3 am=clair(vP,n0,uE)+braises(vP,n)+vec3(.0006,.0008,.0013);
  vec3 col=al*(E+am);
  // ocean : reflet speculaire (Fresnel + GGX)
  vec3 H=normalize(L+V);float ro=.27+.10*b2.a,a2=ro*ro*ro*ro,nh=max(dot(n0,H),0.),dg=nh*nh*(a2-1.)+1.;float F=.02+.98*pow(1.-max(dot(H,V),0.),5.);
  float sp=a2/(PI*dg*dg)*F/(4.*max(nv,.12)*max(nl0,.12)+.05)*max(nl0,0.);
  col+=(1.-terre)*(1.-brule)*(1.-on)*min(sp*PI,2.2)*Ts*(1.-nu);
  // nuages
  vec3 cn1=mix(vec3(.76),vec3(.84,.84,.835),nu);col=mix(col,cn1*(pow(max(Ts/max(ecl,1e-3),1e-4),vec3(.5))*ecl*max(nl0*.94+.06,0.)*(.80+.2*b2.r)+vec3(.04,.06,.10)*uAtm*max(nl0+.2,0.)*ecl+am),nu*.94);
  // villes, visibles cote nuit
  float vi=tg(uNuit,u,dx,dy).r;col+=vec3(1.,.66,.32)*vi*vi*1.7*smoothstep(.06,-.14,nl0*ecl)*(1.-.75*nu)*(1.-brule);
  // fissures : la croute cede des 1 % d'etirement, le manteau chaud apparait
  float ouv=smoothstep(1.012,1.45,etir)*.55+smoothstep(150.,1100.,dt)*.6;
  if(ouv>.002){vec3 dw=(vec3(b1.r,b1.a,b2.r)-.5)*.17+(vec3(b2.a,b2.r,b1.a)-.5)*.05;vec4 k1=texture(uBruit,d*1.35+.11+dw),k2=texture(uBruit,d*4.1+b1.rgb*.05+dw);float w=(.02+.42*ouv)*(.25+1.5*b1.a);
    float fi=max(1.-smoothstep(0.,w,k1.b),.75*(1.-smoothstep(0.,w*.8,k2.b)))*smoothstep(0.,.05,ouv);
    col=mix(col,vec3(0.),fi*.6);col+=cn(1250.+900.*fi*(.5+k2.r)+dt*.25)*fi*(.5+1.6*ouv);}
  col+=cn(288.+dt*(.75+.5*b2.r))*.9;
  // voile atmospherique entre l'oeil et le sol
  vec3 I,Tr;float D=length(uCam-vP);atmos(uCam-c0,-V,RT,D,L,5,uAtm*(1.-brule*.9),true,I,Tr);float fu=brule*(1.-smoothstep(500.,1500.,dt));I=mix(I,vec3(.045,.036,.030)*max(nl0+.1,0.)*(.6+b1.r),fu);col=col*mix(Tr,sqrt(Tr),nu)+I*ecl*mix(.86,.55,nu);
  if(uCarte==1){vec3 g=vec3(0.);for(int k=0;k<3;k++){vec3 r=uCen[k]-vP;float l=max(length(r),k==uE?1.:RT);g+=r*398.6/(l*l*l);}
    float ge=length(g-uAcc);float k=smoothstep(.02,.9,abs(ge-9.81));vec3 cg=carteG(ge);float li=abs(fract(ge+.5)-.5),fw=fwidth(ge);float iso=1.-smoothstep(.2,1.6,li/max(fw,1e-4));
    float lu=dot(col,vec3(.3,.6,.1));col=mix(col,cg*(.20+.95*min(lu*1.6+.12,1.)),k*.80*uNat);col+=cg*iso*.35*k*uNat;}
  o=vec4(col,1.);}
`;
// halo : faces arriere d'une coquille a 110 km, integrale sur la corde vue par l'oeil
SH.haloFS = /* glsl */`
in vec3 vP,vN,vA;uniform vec3 uCam;uniform float uAtm,uCoupe,uZc;uniform int uE;layout(location=0) out vec4 o;
void main(){if(uCoupe>.5&&vP.z>uZc)discard;float vie=(1.-smoothstep(1.15,1.7,vA.x))*(1.-smoothstep(80.,600.,vA.y));if(vie<.01)discard;
  vec3 c=vP-normalize(vN)*(RT+.075*uEp),rd=normalize(vP-uCam),I,Tr;atmos(uCam-c,rd,RT,1e9,uSol,12,uAtm*vie,false,I,Tr);
  vec3 q=uCam-c;float s=eclipse(uCam-rd*dot(q,rd),uE);o=vec4(I*s,1.-dot(Tr,vec3(.33)));}
`;

// ---------- matiere fondue : surface reconstruite dans l'espace ecran ----------
SH.PART = /* glsl */`
uniform sampler2D uPos,uVel,uFer;uniform mat4 uV,uP;uniform vec2 uRes;uniform float uRay,uCoupe,uZc;uniform int uNe;
float rayon(float rho){return uRay*pow(3.6/clamp(rho,.9,14.),.33333)*smoothstep(.75,1.65,rho);}
bool ecran(vec4 q,float m){return q.w>0.&&abs(q.x)<q.w*(1.+m)&&abs(q.y)<q.w*(1.+m);}
`;
SH.goutteVS = /* glsl */`
uniform sampler2D uZm,uZp;uniform float uCull,uSeuil,uLarge;uniform mat4 uPp,uVp;flat out vec3 vC;flat out float vR;flat out vec4 vA;flat out vec3 vV;
void main(){gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=1.;int i=gl_VertexID;vec4 p=texelFetch(uPos,tx(i),0),v=texelFetch(uVel,tx(i),0);float T=300.*exp2(p.w);
  vec4 id=texelFetch(uFer,tx(i%uNe),0);if(T<uSeuil||v.w<.85||p.z<-9e3||(id.y>5.95&&T-300.*exp2(id.x)<260.))return;float r=rayon(v.w);if(uCoupe>.5&&p.z>uZc-r-.10)return;
  vec4 c=uV*vec4(p.xyz,1.);if(c.z>-.05)return;vec4 q=uP*c;float px=r*uP[1][1]/(-c.z);if(!ecran(q,.02+px))return;vec2 uv=q.xy/q.w*.5+.5;
  // la croute intacte cache tout ce qui est derriere elle
  float zm=uP[3][2]/(texture(uZm,uv).r*2.-1.+uP[2][2]);if(-c.z>zm+2.2*r)return;
  if(uCull>.5){vec4 c2=uVp*vec4(p.xyz,1.),q2=uPp*c2;vec2 w=q2.xy/q2.w*.5+.5;if(all(lessThan(abs(w-.5),vec2(.49)))){float zp=texture(uZp,w).r;if(zp>0.&&-c2.z>zp+2.6*r)return;}}
  vC=c.xyz;vR=r;vA=vec4(p.w,id.z,min(v.w,8.),float(i/uNe));vV=v.xyz;gl_Position=q;gl_PointSize=min(px*uLarge*uRes.y+1.,900.);}
`;
SH.goutteZ = /* glsl */`
flat in vec3 vC;flat in float vR;uniform mat4 uP;layout(location=0) out vec4 o;
void main(){vec2 q=gl_PointCoord*2.-1.;float d=dot(q,q);if(d>1.)discard;float z=vC.z+vR*sqrt(1.-d);gl_FragDepth=.5+.5*(uP[2][2]*z+uP[3][2])/(-z);o=vec4(-z,0.,0.,1.);}
`;
SH.goutteA = /* glsl */`
flat in vec3 vC;flat in float vR;flat in vec4 vA;flat in vec3 vV;uniform sampler2D uZ;layout(location=0) out vec4 o0;layout(location=1) out vec4 o1;
void main(){vec2 q=gl_PointCoord*2.-1.;float d=dot(q,q);if(d>1.)discard;float zf=texelFetch(uZ,ivec2(gl_FragCoord.xy),0).r;if(zf<=0.)discard;float e=(-vC.z-zf)/vR;if(e>3.6||e<-1.5)discard;
  float w=(1.-d);w=w*w*(1.-smoothstep(1.3,3.6,e))+1e-5;o0=vec4(vA.x*w,vA.y*w,vA.z*w,w);o1=vec4(vV*w,(-vC.z-vR*(1.-1.35*d))*w);}
`;
// ouverture : un petit amas isole devant une surface continue laisse voir la surface qu'il cachait
SH.ouvreFS = /* glsl */`
uniform sampler2D uZ;uniform float uEch;out vec4 o;
void main(){ivec2 p=ivec2(gl_FragCoord.xy);float z=texelFetch(uZ,p,0).r;if(z<=0.){o=vec4(0.);return;}ivec2 mx=textureSize(uZ,0)-1;
  for(int j=0;j<3;j++){float L=j==0?.55:j==1?1.:1.6,R=L*uEch/z,h=z+.33+.33*L;if(R<1.5)continue;float s=0.;int n=0;
    for(int k=0;k<4;k++){float a=float(k)*.7854+.2;ivec2 d=ivec2(round(vec2(cos(a),sin(a))*R));float u=texelFetch(uZ,clamp(p+d,ivec2(0),mx),0).r,v=texelFetch(uZ,clamp(p-d,ivec2(0),mx),0).r;if(u<=h||v<=h)break;n++;s+=u+v;}
    if(n==4){o=vec4(s/8.,0.,0.,1.);return;}}
  o=vec4(z,0.,0.,1.);}
`;
// profondeur moyenne ponderee (moindres carres mobiles d'ordre 0) : surface lisse, sans relief de particule
SH.zmoyFS = /* glsl */`
uniform sampler2D uZ,uA,uB;out vec4 o;
void main(){ivec2 p=ivec2(gl_FragCoord.xy);float z=texelFetch(uZ,p,0).r,w=texelFetch(uA,p,0).w;o=vec4(z>0.&&w>1e-4?clamp(texelFetch(uB,p,0).w/w,z-.25,z+1.5):z,0.,0.,1.);}
`;
SH.lisseFS = /* glsl */`
uniform sampler2D uZ;uniform vec2 uDir;uniform float uEch,uTaille;uniform bool uPrem;out vec4 o;
void main(){ivec2 p=ivec2(gl_FragCoord.xy);vec2 z0=texelFetch(uZ,p,0).rg;float z=z0.r;ivec2 mx=textureSize(uZ,0)-1;float zr=z;
  if(z<=0.){float m=1e9;for(int k=1;k<=13;k+=3){ivec2 d=ivec2(uDir*float(k));float a=texelFetch(uZ,clamp(p+d,ivec2(0),mx),0).r,b=texelFetch(uZ,clamp(p-d,ivec2(0),mx),0).r;if(a>0.)m=min(m,a);if(b>0.)m=min(m,b);}if(m>1e8){o=vec4(0.);return;}zr=m;}
  float n=clamp(uTaille*uEch/zr,1.,26.),s=0.,w=0.,c=0.,wc=0.;
  for(float i=-7.;i<=7.;i+=1.){ivec2 q=clamp(p+ivec2(round(uDir*i*n/7.)),ivec2(0),mx);vec2 a=texelFetch(uZ,q,0).rg;float g=exp(-i*i*.055);c+=g*(uPrem?step(1e-6,a.r):a.g);wc+=g;if(a.r<=0.)continue;float d=(a.r-zr)/1.05,k=g*exp(-d*d);s+=a.r*k;w+=k;}
  c/=wc;o=vec4(w>1e-4&&c>.10?s/w:0.,c,0.,1.);}
`;
SH.magmaFS = /* glsl */`
in vec2 vUv;uniform sampler2D uZ,uA,uB;uniform sampler3D uBruit;uniform mat4 uP,uIV;uniform vec3 uCam,uSol,uCen[3];uniform vec2 uRes;uniform float uP1,uP2,uM1,uGain;uniform int uCouleur;
layout(location=0) out vec4 o;
float couv(vec2 u){vec2 t=vec2(textureSize(uZ,0)),p=u*t-.5,f=fract(p);ivec2 i=ivec2(floor(p)),m=ivec2(t)-1;float a=texelFetch(uZ,clamp(i,ivec2(0),m),0).g,b=texelFetch(uZ,clamp(i+ivec2(1,0),ivec2(0),m),0).g,c=texelFetch(uZ,clamp(i+ivec2(0,1),ivec2(0),m),0).g,d=texelFetch(uZ,clamp(i+1,ivec2(0),m),0).g;return mix(mix(a,b,f.x),mix(c,d,f.x),f.y);}
float zz(vec2 u){ // agrandissement qui ignore les pixels vides
  vec2 t=vec2(textureSize(uZ,0)),p=u*t-.5,f=fract(p);ivec2 i=ivec2(floor(p)),m=ivec2(t)-1;float s=0.,w=0.;
  for(int k=0;k<4;k++){ivec2 d=ivec2(k&1,k>>1);float a=texelFetch(uZ,clamp(i+d,ivec2(0),m),0).r,q=(d.x==1?f.x:1.-f.x)*(d.y==1?f.y:1.-f.y);if(a>0.){s+=a*q;w+=q;}}return w>.02?s/w:0.;}
vec3 vue(vec2 u,float z){return vec3((u*2.-1.)*z/vec2(uP[0][0],uP[1][1]),-z);}
void main(){float z=zz(vUv);if(z<=0.)discard;float cou=couv(vUv);if(cou<.20)discard;vec4 A=texture(uA,vUv);if(A.w<1e-5)discard;vec4 B=texture(uB,vUv);
  vec2 e=2./vec2(textureSize(uZ,0));vec3 P=vue(vUv,z);float zl=zz(vUv-vec2(e.x,0.)),zr=zz(vUv+vec2(e.x,0.)),zb=zz(vUv-vec2(0.,e.y)),zt=zz(vUv+vec2(0.,e.y));
  vec3 a=vue(vUv-vec2(e.x,0.),zl),b=vue(vUv+vec2(e.x,0.),zr),c=vue(vUv-vec2(0.,e.y),zb),d=vue(vUv+vec2(0.,e.y),zt);
  vec3 gx=(zl>0.&&zr>0.)?(abs(zl-z)<abs(zr-z)*.5?P-a:abs(zr-z)<abs(zl-z)*.5?b-P:b-a):(zl>0.?P-a:b-P),gy=(zb>0.&&zt>0.)?(abs(zb-z)<abs(zt-z)*.5?P-c:abs(zt-z)<abs(zb-z)*.5?d-P:d-c):(zb>0.?P-c:d-P);
  vec3 n=normalize(cross(gx,gy));if(n.z<0.)n=-n;vec3 nw=normalize(mat3(uIV)*n),W=(uIV*vec4(P,1.)).xyz,V=normalize(uCam-W);
  float T=300.*exp2(A.x/A.w),fe=A.y/A.w,rho=A.z/A.w;vec3 v=B.xyz/A.w;float den=smoothstep(1.2,2.7,rho);cou=mix(smoothstep(.24,.86,cou),smoothstep(.36,.56,cou),den)*(.25+.75*smoothstep(.60,1.55,rho));if(cou<.01)discard;
  // texture transportee par l'ecoulement, deux phases fondues
  vec3 q1=(W-v*uP1)*.115,q2=(W-v*uP2)*.115+.53;vec4 t1=texture(uBruit,q1),t2=texture(uBruit,q2),s1=texture(uBruit,q1*3.7+t1.rgb*.09),s2=texture(uBruit,q2*3.7+t2.rgb*.09);
  float f=mix(t1.r,t2.r,uM1),g=mix(s1.r,s2.r,uM1);{vec3 vh=v-dot(v,V)*V;float vl=length(vh);vh*=.050*smoothstep(.3,3.,vl)/max(vl,1e-3);float l1=0.,l2=0.;for(int k=1;k<=3;k++){vec3 d=vh*float(k);l1+=texture(uBruit,q1*3.1+d).a+texture(uBruit,q1*3.1-d).a;l2+=texture(uBruit,q2*3.1+d).a+texture(uBruit,q2*3.1-d).a;}g=mix(g,.5+(mix(l1,l2,uM1)/6.-.5)*2.6,.75);}vec4 g1=texture(uBruit,q1*.31+.2),g2=texture(uBruit,q2*.31+.2);float gr=mix(g1.r,g2.r,uM1);
  vec3 w1=(vec3(t1.r,t1.a,s1.r)-.5)*.34,w2=(vec3(t2.r,t2.a,s2.r)-.5)*.34;float e1=texture(uBruit,q1*.62+w1).b,e2=texture(uBruit,q2*.62+w2).b,f1=texture(uBruit,q1*1.7+w1*1.6).b,f2=texture(uBruit,q2*1.7+w2*1.6).b;
  float fin1=smoothstep(.40,.62,mix(g1.a,g2.a,uM1)),cr=mix(min(e1,mix(1.,f1*1.5,fin1)),min(e2,mix(1.,f2*1.5,fin1)),uM1);
  float mu=max(dot(n,normalize(-P)),0.),bo=max(max(zl>0.?abs(zl-z):0.,zr>0.?abs(zr-z):0.),max(zb>0.?abs(zb-z):0.,zt>0.?abs(zt-z):0.));mu=mix(mu,max(mu,.80),max(smoothstep(.30,.85,bo),1.-den));float mod=.50*(f-.5)+.62*(g-.5)+.90*(gr-.5);float Tp=photo(T)*(1.+1.05*mod)*(.80+.20*sqrt(mu));float pl=smoothstep(12000.,3400.,T)*(.35+.65*smoothstep(.62,.36,gr+.25*(f-.5)));
  float lar=.035+.16*g;Tp*=mix(1.,mix(1.16,.72+.10*g,smoothstep(.0,lar,cr)),pl);
  vec3 rb=vec3(t1.r-.5,t1.a-.5,s1.r-.5)*1.5;float rel=clamp(1.+dot(rb,normalize(V+vec3(0.,0.,.7)))*1.1,.35,1.7);vec3 em=cn(Tp)*(.34+.66*mu)*rel*uGain;
  float s=1.;for(int k=0;k<3;k++){vec3 r=uCen[k]-W;float h=dot(r,uSol);if(h>1.){float l=length(r-uSol*h);s*=mix(1.,smoothstep(RT*.7,RT*1.1,l),smoothstep(1.,4.,h));}}
  vec3 nb=normalize(nw+(vec3(t1.r,t1.a,s1.r)-.5)*.9);vec3 al=mix(vec3(.060,.048,.042),vec3(.10,.085,.075),g);
  vec3 col=em+al*(max(dot(nb,uSol),0.)*s+.004);
  if(uCouleur==1)col=mix(col,mix(vec3(.55,.30,.16),vec3(.80,.86,.92),fe)*(.25+.75*mu),.75);
  o=vec4(col*cou,cou);
  float zn=-z;gl_FragDepth=clamp(.5+.5*(uP[2][2]*(zn-.32)+uP[3][2])/(-(zn-.32)),0.,1.);}
`;

// ---------- ejectas : chaque particule diluee est brisee en fragments ----------
SH.debrisVS = /* glsl */`
uniform float uPxMin,uExp,uTps;uniform vec3 uSol;out vec4 vC;flat out vec3 vDir;uniform int uSousN;
void main(){gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=1.;int i=gl_VertexID;vec4 v=texelFetch(uVel,tx(i),0);if(v.w>1.6)return;vec4 p=texelFetch(uPos,tx(i),0);if(p.z<-9e3)return;float T=300.*exp2(p.w);if(T<700.)return;
  float id=float(i)*7.31+float(gl_InstanceID)*913.7;vec3 h=h3(id),k=h3(id+3.3);float rr=.42*pow(3.6/clamp(v.w,.05,3.6),.42);
  float a=h.x*2.*PI,z=h.y*2.-1.,s=sqrt(1.-z*z);vec3 of=vec3(s*cos(a),s*sin(a),z)*pow(h.z,.5)*rr;vec3 P=p.xyz+of;if(uCoupe>.5&&P.z>uZc)return;
  vec4 c=uV*vec4(P,1.);if(c.z>-.05)return;vec4 q=uP*c;float t=.008+.045*pow(k.x,7.);float px=2.*t*uP[1][1]/(-c.z)*uRes.y*.5;float al=1.;if(px<uPxMin){al=px*px/(uPxMin*uPxMin);px=uPxMin;}
  if(!ecran(q,.05))return;vec3 ve=mat3(uV)*v.xyz;vec2 vp=ve.xy+c.xy/(-c.z)*ve.z;float vn=length(vp);vDir=vec3(vn>1e-3?vp/vn:vec2(1.,0.),1.+min(vn*.32,3.2));px*=vDir.z;float Tp=photo(T)*(.58+.46*k.y);vC=vec4(cn(Tp)*uExp+vec3(.05,.045,.04)*(.4+.6*k.z),1.)*al*smoothstep(1.6,.9,v.w)*3.2/float(uSousN);gl_Position=q;gl_PointSize=min(px,120.);}
`;
SH.debrisFS = /* glsl */`in vec4 vC;flat in vec3 vDir;layout(location=0) out vec4 o;void main(){vec2 q=gl_PointCoord*2.-1.;q.y=-q.y;q=vec2(dot(q,vDir.xy),dot(q,vec2(-vDir.y,vDir.x))*vDir.z);float d=dot(q,q);if(d>1.)discard;float k=(1.-d);o=vec4(vC.rgb*k,min(vC.a*k*.35,1.));}`;
// vapeur : taches douces, additives
SH.vapeurVS = /* glsl */`
uniform sampler2D uZs,uZm;uniform float uExp;out vec3 vC;flat out vec3 vS;
void main(){gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=1.;int i=gl_VertexID;vec4 v=texelFetch(uVel,tx(i),0);if(v.w>2.3)return;vec4 p=texelFetch(uPos,tx(i),0);if(p.z<-9e3)return;float T=300.*exp2(p.w);if(T<1500.)return;if(uCoupe>.5&&p.z>uZc)return;
  bool iso=v.w<.26;if(iso&&(i&1)==1)return;vec4 c=uV*vec4(p.xyz,1.);if(c.z>-.3)return;vec4 q=uP*c;float r=iso?2.9:1.05*pow(3.6/clamp(v.w,.32,3.6),.36);float px=2.*r*uP[1][1]/(-c.z)*uRes.y*.5;if(!ecran(q,.4))return;
  vec2 uv=q.xy/q.w*.5+.5;float zs=texture(uZs,uv).r;if(zs>0.&&-c.z>zs+(iso?.2:.9))return;float zm=uP[3][2]/(texture(uZm,uv).r*2.-1.+uP[2][2]);if(-c.z>zm+.2)return;
  vC=cn(min(photo(T),3050.)*(iso?.86:.92))*uExp*smoothstep(1500.,3500.,T)*(iso?.20:smoothstep(2.3,.9,v.w)*smoothstep(.22,.75,v.w));vS=h3(float(i));gl_Position=q;gl_PointSize=min(px,500.);}
`;
SH.vapeurFS = /* glsl */`in vec3 vC;flat in vec3 vS;uniform sampler3D uBruit;layout(location=0) out vec4 o;void main(){vec2 q=gl_PointCoord*2.-1.;float d=dot(q,q);if(d>1.)discard;float k=1.-d;vec4 b=texture(uBruit,vec3(q*.13,0.)+vS);k*=smoothstep(.22,.78,b.r*.6+b.a*.4+(k-.5)*.5)*1.7;o=vec4(vC*k*k,0.);}`;
SH.ajouteFS = /* glsl */`in vec2 vUv;uniform sampler2D uT;uniform float uK;out vec4 o;void main(){o=vec4(texture(uT,vUv).rgb*uK,0.);}`;

// ---------- ciel ----------
SH.voieFS = /* glsl */`
in vec2 vUv;uniform sampler3D uBruit;out vec4 o;
float fb(vec3 p){return texture(uBruit,p).r*.55+texture(uBruit,p*2.7+.2).r*.3+texture(uBruit,p*6.9+.6).r*.15;}
void main(){float a=(vUv.x-.5)*6.2831853,b0=vUv.y*3.14159265;vec3 d=vec3(cos(a)*sin(b0),sin(a)*sin(b0),cos(b0));
  vec3 N=normalize(vec3(.42,-.52,.74)),C=normalize(cross(N,vec3(.3,.8,.1)));float b=dot(d,N),l=dot(d,C);
  float w=.13+.10*smoothstep(-.2,1.,l),m=exp(-b*b/(w*w)),f=fb(d*1.15),g=fb(d*3.1+.4);
  float pous=smoothstep(.42,.66,g*.6+f*.55-abs(b)*1.2)*exp(-b*b/.012);
  vec3 c=mix(vec3(.55,.62,.85),vec3(1.,.80,.58),smoothstep(0.,1.,l*.7+m*.4))*m*(.35+1.1*f*f*2.)*(.45+.75*smoothstep(-.4,1.,l));c*=1.-.80*pous;
  o=vec4(c*.0125+vec3(.00035,.00042,.0006),1.);}
`;
SH.cielFS = /* glsl */`
in vec2 vUv;uniform mat4 uIVP;uniform vec3 uCam,uSol;uniform sampler2D uVoie;uniform float uSolK;out vec4 o;
void main(){vec4 a=uIVP*vec4(vUv*2.-1.,1.,1.);vec3 d=normalize(a.xyz/a.w-uCam);
  vec3 s=textureLod(uVoie,vec2(atan(d.y,d.x)*.15915494+.5,acos(clamp(d.z,-1.,1.))*.31830989),0.).rgb;
  float cs=dot(d,uSol);if(cs>.2){float an=acos(clamp(cs,-1.,1.));s+=uSolK*(vec3(1.,.96,.88)*(90.*smoothstep(.0060,.0044,an)+.9*exp(-an*42.)+.05*exp(-an*7.)));}o=vec4(s,1.);}
`;
SH.etoileVS = /* glsl */`layout(location=0) in vec4 aE;layout(location=1) in vec3 aC;uniform mat4 uVPr;uniform float uT;out vec3 vC;void main(){vec4 q=uVPr*vec4(aE.xyz,0.);gl_Position=q.xyww;gl_Position.z=q.w*.99999;gl_PointSize=(aE.w>.5?3.2:aE.w>.12?2.4:1.8)*uT;vC=aC*aE.w;}`;
SH.etoileFS = /* glsl */`in vec3 vC;out vec4 o;void main(){vec2 q=gl_PointCoord*2.-1.;float d=dot(q,q);if(d>1.)discard;o=vec4(vC*(1.-d)*(1.-d),0.);}`;

// ---------- champ de gravite : nappe dont la profondeur est le potentiel ----------
SH.MASSES = /* glsl */`
uniform sampler2D uAm;uniform int uNA;
void boule(vec3 r,float m,float R,inout vec3 g,inout float f){float d=dot(r,r),k;if(d<R*R){k=m/(R*R*R);f-=.5*k*(3.*R*R-d);}else{float s=inversesqrt(d);f-=m*s;k=m*s*s*s;}g+=r*k;}
vec4 champ(vec3 p){vec3 g=vec3(0.);float f=0.;for(int i=0;i<uNA;i++){vec4 q=texelFetch(uAm,ivec2(i&63,i>>6),0);vec3 r=q.xyz-p;if(q.w<0.){boule(r,-.809*q.w,6.371,g,f);boule(r,-.191*q.w,3.48,g,f);continue;}float s=inversesqrt(dot(r,r)+.35);float k=q.w*s;f-=k;g+=r*(k*s*s);}return vec4(g,f);}
`;
SH.nappeVS = /* glsl */`
layout(location=0) in vec2 aG;uniform mat4 uVP;uniform vec3 uCtr;uniform float uEt,uBas,uProf,uNid;uniform vec2 uNoy[3];out vec3 vP;out vec2 vF;out vec2 vX;
void main(){vec2 s=sign(aG)*pow(abs(aG),vec2(1.55))*uEt;vec3 p=vec3(uCtr.xy+s,uCtr.z);
  for(int k=0;k<3;k++){vec2 d=p.xy-uNoy[k];float l=length(d);if(l<uNid){p.xy=uNoy[k]+d*(l/uNid);break;}} // maille resserree autour de chaque noyau
  vec4 c=champ(p);vF=vec2(-c.w,length(c.xyz));vX=p.xy;p.z+=uBas+c.w*uProf;vP=p;gl_Position=uVP*vec4(p,1.);}
`;
SH.nappeFS = /* glsl */`
in vec3 vP;in vec2 vF,vX;uniform float uEt,uAl,uPas;uniform vec3 uCtr;layout(location=0) out vec4 o;
float li(float x,float e){float f=fwidth(x);float d=abs(fract(x-.5)-.5);return (1.-smoothstep(f*(e-.6),f*(e+.9),d))*(1.-smoothstep(.25,.6,f));}
void main(){float r=length(vX-uCtr.xy)/uEt,fo=1.-smoothstep(.45,.98,r);float g=vF.y;
  float x=clamp(log2(1.+g*3.)/5.3,0.,1.);vec3 c=x<.5?mix(vec3(.03,.10,.22),vec3(.10,.46,.62),x*2.):mix(vec3(.10,.46,.62),vec3(.93,.98,.86),x*2.-1.);
  float gr=max(li(vX.x/uPas,.5),li(vX.y/uPas,.5)),eq=li(vF.x/10.,.8),eq2=li(vF.x/50.,1.4);
  float a=(.10+.13*x+gr*.26+eq*.30+eq2*.42)*fo*uAl;o=vec4(c*(.18+.26*x+gr*.35+eq*.7+eq2*1.3)*fo*uAl,a*.8);}
`;
// rubans : lignes de champ magnetique
SH.rubanVS = /* glsl */`
layout(location=0) in vec4 aA;layout(location=1) in vec4 aB;uniform mat4 uVP;uniform vec2 uRes;uniform float uLa;out vec4 vC;out float vT;
void main(){int k=gl_VertexID;vec2 c=vec2(float(k&1),float(k>>1)*2.-1.);vec4 a=uVP*vec4(aA.xyz,1.),b=uVP*vec4(aB.xyz,1.);gl_Position=vec4(2.,2.,2.,1.);if(a.w<.05||b.w<.05)return;
  vec2 d=(b.xy/b.w-a.xy/a.w)*uRes;float l=length(d);d=l>1e-4?d/l:vec2(1.,0.);vec4 p=mix(a,b,c.x);p.xy+=vec2(-d.y,d.x)*c.y*uLa/uRes*p.w*2.;gl_Position=p;vT=c.y;vC=vec4(mix(aA.w,aB.w,c.x),0.,0.,1.);}
`;
SH.rubanFS = /* glsl */`in vec4 vC;in float vT;uniform float uTps,uAl;layout(location=0) out vec4 o;
void main(){float s=vC.x,B=fract(s)*1.0204,ph=floor(s);vec3 c=mix(vec3(.62,.20,.86),mix(vec3(.16,.72,.80),vec3(.80,1.,.86),smoothstep(.5,1.,B)),smoothstep(0.,.55,B));float k=1.-vT*vT;float p=.55+.45*sin(ph*.35-uTps*3.);o=vec4(c*k*(.25+.95*B)*p*uAl,0.);}`;

// ---------- coupe : champs interpoles sur le plan, noyau SPH ----------
SH.plancheVS = /* glsl */`
uniform sampler2D uPos,uVel,uFer;uniform vec3 uCtr;uniform float uEt,uZc,uPx;uniform int uNe;flat out vec4 vA;flat out float vD;
void main(){gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=1.;int i=gl_VertexID;vec4 p=texelFetch(uPos,tx(i),0),v=texelFetch(uVel,tx(i),0);float h=.62*pow(3.6/clamp(v.w,.4,14.),.3333);float dz=(p.z-uZc)/h;if(abs(dz)>1.)return;
  vec2 q=(p.xy-uCtr.xy)/uEt;if(any(greaterThan(abs(q),vec2(1.05))))return;gl_Position=vec4(q,0.,1.);gl_PointSize=2.*h/uEt*uPx*.5;vD=dz*dz;vA=vec4(p.w,texelFetch(uFer,tx(i%uNe),0).z,v.w,0.);}
`;
SH.plancheFS = /* glsl */`flat in vec4 vA;flat in float vD;layout(location=0) out vec4 o;void main(){vec2 q=gl_PointCoord*2.-1.;float d=dot(q,q)+vD;if(d>1.)discard;float w=(1.-d);w*=w;o=vec4(vA.x*w,vA.y*w,vA.z*w,w);}`;
SH.coupeVS = /* glsl */`uniform mat4 uVP;uniform vec3 uCtr;uniform float uEt,uZc;out vec2 vU;void main(){vec2 c=vec2(float(gl_VertexID&1),float(gl_VertexID>>1))*2.-1.;vU=c*.5+.5;gl_Position=uVP*vec4(uCtr.xy+c*uEt,uZc,1.);}`;
SH.coupeFS = /* glsl */`
in vec2 vU;uniform sampler2D uT;uniform int uMode;layout(location=0) out vec4 o;
vec3 chal(float x){vec3 a=vec3(.05,.03,.12),b=vec3(.42,.05,.32),c=vec3(.86,.22,.12),d=vec3(.99,.70,.20),e=vec3(1.,.99,.86);x=clamp(x,0.,1.)*4.;return x<1.?mix(a,b,x):x<2.?mix(b,c,x-1.):x<3.?mix(c,d,x-2.):mix(d,e,x-3.);}
void main(){vec4 a=texture(uT,vU);float al=smoothstep(.34,.72,a.w);if(al<.02)discard;float T=300.*exp2(a.x/a.w),fe=a.y/a.w,rho=a.z/a.w;al*=smoothstep(.7,1.5,rho);if(al<.02)discard;vec3 c;
  if(uMode==0){float x=(log2(T)-log2(1200.))/(log2(24000.)-log2(1200.));c=chal(x);float l=x*8.,f=fwidth(l);c*=1.-.28*(1.-smoothstep(0.,1.5*f,.5-abs(fract(l)-.5)));}
  else if(uMode==1)c=mix(mix(vec3(.30,.14,.07),vec3(.76,.44,.20),smoothstep(3.2,5.8,rho)),mix(vec3(.45,.52,.60),vec3(.94,.96,.98),smoothstep(8.,13.5,rho)),smoothstep(.35,.65,fe));
  else {float x=clamp((rho-2.)/11.5,0.,1.);c=mix(mix(vec3(.10,.08,.30),vec3(.05,.50,.55),x*2.),mix(vec3(.05,.50,.55),vec3(.98,.95,.62),x*2.-1.),step(.5,x));}
  float bo=smoothstep(.10,.03,abs(fe-.5))*step(.3,a.w);c=mix(c,vec3(1.),bo*.35);o=vec4(c*c*.62+c*.06,1.)*al;}
`;

// ---------- finition ----------
SH.reduitFS = /* glsl */`in vec2 vUv;uniform sampler2D uT;uniform float uPrem;out vec4 o;void main(){vec2 e=1./vec2(textureSize(uT,0));vec3 a=texture(uT,vUv+e*vec2(-1.,-1.)).rgb,b=texture(uT,vUv+e*vec2(1.,-1.)).rgb,c=texture(uT,vUv+e*vec2(-1.,1.)).rgb,d=texture(uT,vUv+e).rgb;
  if(uPrem>.5){a/=1.+max(a.r,max(a.g,a.b))*.12;b/=1.+max(b.r,max(b.g,b.b))*.12;c/=1.+max(c.r,max(c.g,c.b))*.12;d/=1.+max(d.r,max(d.g,d.b))*.12;}vec3 s=(a+b+c+d)*.25;if(uPrem>.5)s=max(s-.0,0.);o=vec4(min(s,vec3(60.)),1.);}`;
SH.agranditFS = /* glsl */`in vec2 vUv;uniform sampler2D uT;uniform float uK;out vec4 o;void main(){vec2 e=1./vec2(textureSize(uT,0));vec3 s=texture(uT,vUv).rgb*4.;s+=(texture(uT,vUv+e*vec2(1.,0.)).rgb+texture(uT,vUv-e*vec2(1.,0.)).rgb+texture(uT,vUv+e*vec2(0.,1.)).rgb+texture(uT,vUv-e*vec2(0.,1.)).rgb)*2.;
  s+=texture(uT,vUv+e).rgb+texture(uT,vUv-e).rgb+texture(uT,vUv+e*vec2(1.,-1.)).rgb+texture(uT,vUv+e*vec2(-1.,1.)).rgb;o=vec4(s/16.*uK,1.);}`;
SH.finFS = /* glsl */`
in vec2 vUv;uniform sampler2D uT,uBl;uniform float uExpo,uBloom,uTps,uVoile,uGris;out vec4 o;
vec3 aces(vec3 c){c=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777)*c;c=(c*(c+.0245786)-.000090537)/(c*(.983729*c+.4329510)+.238081);return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*c,0.,1.);}
void main(){vec3 c=texture(uT,vUv).rgb+texture(uBl,vUv).rgb*uBloom;vec2 q=vUv-.5;c*=1.-dot(q,q)*.42;c=aces(c*uExpo*1.7);{float l=dot(c,vec3(.2126,.7152,.0722));c=max(mix(vec3(l),c,1.14),0.);c=mix(c,c*c*(3.-2.*c),.16);}c=mix(c,vec3(dot(c,vec3(.3,.6,.1))),uGris);
  c=mix(12.92*c,1.055*pow(max(c,vec3(1e-5)),vec3(1./2.4))-.055,step(.0031308,c));c+=(ign(gl_FragCoord.xy+fract(uTps)*91.)-.5)*.018*(1.-.5*c);c=mix(c,vec3(1.),uVoile);o=vec4(c,dot(c,vec3(.299,.587,.114)));}
`;
SH.fxaaFS = /* glsl */`
in vec2 vUv;uniform sampler2D uT;out vec4 o;
void main(){vec2 e=1./vec2(textureSize(uT,0));vec4 M=texture(uT,vUv);float m=M.a,a=texture(uT,vUv+e*vec2(-.5,-.5)).a,b=texture(uT,vUv+e*vec2(.5,-.5)).a,c=texture(uT,vUv+e*vec2(-.5,.5)).a,d=texture(uT,vUv+e*vec2(.5,.5)).a;
  float lo=min(m,min(min(a,b),min(c,d))),hi=max(m,max(max(a,b),max(c,d)));if(hi-lo<max(.03,hi*.07)){o=vec4(M.rgb,1.);return;}
  vec2 r=vec2(-((a+b)-(c+d)),(a+c)-(b+d));float k=max((a+b+c+d)*.03125,.0078);r=clamp(r/(min(abs(r.x),abs(r.y))+k),-8.,8.)*e;
  vec3 A=.5*(texture(uT,vUv-r/6.).rgb+texture(uT,vUv+r/6.).rgb),B=A*.5+.25*(texture(uT,vUv-r*.5).rgb+texture(uT,vUv+r*.5).rgb);float l=dot(B,vec3(.299,.587,.114));o=vec4(l<lo||l>hi?A:B,1.);}
`;

// ---------- vue depuis l'ocean d'une des Terres ----------
SH.solCom = /* glsl */`
in vec2 vUv;uniform vec3 uObs,uZe,uAv,uDr;uniform float uFov,uAsp,uTps,uFis,uExpS,uTang,uG;uniform mat3 uRT[3];uniform float uLons[3];uniform int uMoi;layout(location=0) out vec4 o;
float bru(vec3 p){return texture(uBruit,p).r;}
// une autre Terre vue dans la direction rd : jour, nuages, villes, terminateur, fissures naissantes
vec3 astre(int k,vec3 rd,bool fin,out float cv){vec3 c=uCen[k]-uObs;float b=dot(c,rd),d2=dot(c,c)-b*b;cv=0.;if(b<=0.)return vec3(0.);float d=sqrt(max(d2,0.)),px=b*uFov*(fin?.0011:.012);cv=1.-smoothstep(RT-px,RT+px,d);
  float ha=d-RT;vec3 hal=vec3(0.);
  if(ha>-px&&ha<.12){vec3 pm=rd*b-c;float e=dot(normalize(pm),uSol);hal=vec3(.20,.44,1.)*exp(-max(ha,0.)/.015)*smoothstep(-.12,.5,e)*.5;}
  if(cv<=0.)return hal;float t=b-sqrt(max(RT*RT-d2,0.));vec3 P=rd*t,n=normalize(P-c);vec3 X=uRT[k]*n;vec2 u=vec2(atan(X.y,X.x)/(2.*PI)+.5+uLons[k],acos(clamp(X.z,-1.,1.))/PI);
  float nv=max(dot(n,-rd),0.),lo=log2(max(px/max(nv,.12)*4096./(2.*PI*RT),1.));vec3 al=lin(textureLod(uJour,u,lo).rgb),m=textureLod(uMasq,u,lo).rgb;float te=smoothstep(.35,.65,m.g),nu=clamp(m.b*1.12,0.,1.);
  al=mix(mix(al*.42,vec3(.0035,.013,.034),.62),al*1.18,te);float nl=dot(n,uSol),ec=eclipse(uObs+P,k);vec3 Ts=mix(vec3(1.,.42,.16),vec3(.98,.95,.88),smoothstep(.0,.30,nl));al=mix(al,vec3(.82),nu*.94);
  vec3 cl=al*(max(nl,0.)*Ts*ec+vec3(.0012,.0016,.0026))+vec3(.050,.10,.23)*pow(1.-nv,2.2)*smoothstep(-.1,.4,nl)*ec*(1.-.5*nu)+vec3(.010,.024,.062)*max(nl,0.)*ec*(1.-.6*nu);
  if(fin){cl+=vec3(1.,.66,.32)*pow(textureLod(uNuit,u,lo).r,2.)*1.5*smoothstep(.05,-.12,nl*ec)*(1.-.7*nu);
    vec4 b1=texture(uBruit,X*2.3),b2=texture(uBruit,X*7.1+.37);vec3 dw=(vec3(b1.r,b1.a,b2.r)-.5)*.17+(vec3(b2.a,b2.r,b1.a)-.5)*.05;float ou=max(uFis-.45,0.)*smoothstep(.46,.78,b1.r+.12*b2.a),fi=1.-smoothstep(0.,.008+.13*ou,texture(uBruit,X*1.35+.11+dw).b);cl+=vec3(1.,.34,.07)*fi*ou*.9;}
  return cl*cv+hal*(1.-cv);}
vec3 lueur(vec3 rd){vec3 e=vec3(0.);for(int k=0;k<3;k++){if(k==uMoi)continue;vec3 d=normalize(uCen[k]-uObs);e+=vec3(.85,.95,1.15)*(.022*pow(max(dot(d,rd)*.5+.5,0.),3.)+.05*pow(max(dot(d,rd),0.),10.));}return e;}
uniform sampler2D uAir;
vec2 uvAir(vec3 rd){vec3 h=normalize(uAv-uZe*dot(uAv,uZe)),d=normalize(cross(h,uZe));float el=asin(clamp(dot(rd,uZe),0.,1.));return vec2(atan(dot(rd,d),dot(rd,h))/(2.*PI)+.5,sqrt(el/(.5*PI)));}
// lumiere diffusee par l'air : Soleil sous l'horizon et clarte des deux autres Terres (amplifiee pour l'ecran, comme un oeil adapte a la nuit)
vec3 air(vec3 rd){vec3 q=uZe*(RT+.00002),I,T,J,K;atmos(q,rd,RT,1e3,uSol,14,1.,false,I,T);I*=mix(vec3(1.),vec3(1.22,.60,1.15),smoothstep(.10,-.10,dot(uSol,uZe)));vec3 s=I;
  for(int k=0;k<3;k++){if(k==uMoi)continue;vec3 d=uCen[k]-uObs;float r2=dot(d,d);d/=sqrt(r2);float ca=clamp(-dot(d,uSol),-1.,1.),al=acos(ca),e=.2*RT*RT/r2*(sin(al)+(PI-al)*ca)/PI;if(e<1e-5||dot(d,uZe)<-.2)continue;atmos(q,rd,RT,1e3,normalize(d+uZe*.14),8,1.,false,J,K);s+=J*e*vec3(.85,.95,1.15)*4.5;}return s;}
vec3 ciel(vec3 rd,bool fin){vec3 s=textureLod(uAir,uvAir(rd),0.).rgb;vec2 H=vec2(.008,.0013)*uEp;float mu=max(dot(rd,uZe),0.);vec2 od=H*vec2(chap(RT/H.x,mu),chap(RT/H.y,mu))/uEp;vec3 T=exp(-(BR*od.x+BM*1.1*od.y));
  float a,oc=1.;vec3 as=vec3(0.);for(int k=0;k<3;k++){if(k==uMoi)continue;vec3 v=astre(k,rd,fin,a);as=as*(1.-a)+v;oc*=1.-a;}
  float z=max(mu,.03);vec3 p=rd/z;vec2 w=vec2(dot(p,uDr),dot(p,uAv));float c1=bru(vec3(w*vec2(.022,.040)+uTps*.0005,.2))*.6+bru(vec3(w*vec2(.07,.13),.5+uTps*.0007))*.3+bru(vec3(w*.31,.8))*.13,ci=smoothstep(.53,.78,c1)*exp(-dot(w,w)*.0035)*.62;
  vec3 ec=lueur(rd)*1.5+s*.4;as=mix(as,ec,ci*.8);
  if(fin){vec3 g=floor(rd*210.),f=fract(rd*210.)-.5;float h=hh(dot(g,vec3(1.,57.,113.)));if(h>.9965)as+=oc*(1.-ci)*smoothstep(.20,.0,length(f))*mix(vec3(1.,.85,.7),vec3(.75,.88,1.),fract(h*977.))*.10*pow(fract(h*313.),3.)*exp(-dot(s,vec3(9.)));}
  return s+as*T;}
`;
SH.airFS = /* glsl */`
void main(){float az=(vUv.x-.5)*2.*PI,el=.5*PI*vUv.y*vUv.y;vec3 h=normalize(uAv-uZe*dot(uAv,uZe)),d=normalize(cross(h,uZe));o=vec4(air(normalize((h*cos(az)+d*sin(az))*cos(el)+uZe*sin(el))),1.);}
`;
// ciel reduit en panorama (azimut, elevation) : reflets de la mer filtres par ses niveaux de detail
SH.panoFS = /* glsl */`
void main(){float az=(vUv.x-.5)*2.*PI,el=.5*PI*vUv.y*vUv.y;vec3 h=normalize(uAv-uZe*dot(uAv,uZe)),d=normalize(cross(h,uZe));o=vec4(ciel(normalize((h*cos(az)+d*sin(az))*cos(el)+uZe*sin(el)),false),1.);}
`;
SH.solFS = /* glsl */`
uniform sampler2D uPano;uniform float uPx;
void main(){vec2 q=(vUv*2.-1.)*vec2(uAsp,1.)*tan(uFov*.5);q=mat2(cos(uTang),sin(uTang),-sin(uTang),cos(uTang))*q;vec3 up=normalize(cross(uDr,uAv)),rd=normalize(uAv+uDr*q.x+up*q.y);float el=dot(rd,uZe);vec3 c,h=normalize(uAv-uZe*dot(uAv,uZe)),dr=normalize(cross(h,uZe));float az=atan(dot(rd,dr),dot(rd,h));
  // horizon vu de 14 m : cote lointaine en silhouette, avec ses lumieres
  float ho=-.0021,hm=.008+.050*smoothstep(.25,.95,abs(az+.08))*(.35+.9*bru(vec3(az*.42,.31,.7)))+.016*bru(vec3(az*1.9,.1,.2))+.004*bru(vec3(az*7.,.6,.4))-.013;hm*=smoothstep(.12,.42,abs(az+.08));
  if(el>ho){c=ciel(normalize(rd+uZe*max(.0008-el,0.)),true);
    if(el<hm){vec3 br=ciel(normalize(rd-uZe*el+uZe*.03),false);float f=smoothstep(0.,.07,hm-el);c=mix(vec3(.0012,.0016,.0026),br,.10+f*.10);float gx=az*380.,ix=floor(gx),r=hh(ix+7.),lh=.0002+.0045*hh(ix*3.1)*hh(ix*5.7);if(r>.60)c+=mix(vec3(1.,.58,.24),vec3(1.,.82,.6),hh(ix*9.))*.9*smoothstep(.45,.0,abs(fract(gx)-.5))*smoothstep(.0012,.0,abs(el-lh))*(.3+.7*hh(ix*2.2))*(uFis>.6?step(uFis-.55,hh(ix+floor(uTps*9.))*.8+.2):1.);}}
  else{ // mer : houle de vent, omega^2 = g k, pentes non resolues integrees dans la rugosite
    float al=max(-el,.0022),t=.014/al,fx=t*uPx,fy=fx/al;vec2 w=vec2(dot(rd,dr),dot(rd,h))*t,S=vec2(0.);float v=0.,H=0.,am=.80+1.5*uFis*uFis,la=.120;
    for(int i=0;i<11;i++){float fi=float(i),k=2.*PI/la,th=.55+(hh(fi*7.7+1.)-.5)*(1.1+.09*fi);vec2 di=vec2(cos(th),sin(th));float F=length(vec2(di.x*fx,di.y*fy))*k,a=exp(-.16*F*F),se=.068*am*(1.-.06*fi);
      if(a>.02){vec4 b=texture(uBruit,vec3(w/la*.045,fi*.137+.5));se*=.45+1.3*b.a;float ph=dot(di,w)*k+uTps*sqrt(uG*.001*k)*1.1+fi*2.4+4.5*b.r,co=cos(ph);S+=di*se*a*(co+.35*cos(2.*ph));H+=a*sin(ph)*1.25;}v+=se*se*.56*(1.-a*a);la*=.62;}
    float sg=sqrt(v+.0030);vec3 n=normalize(uZe-dr*S.x-h*S.y),r=reflect(rd,n);float er=asin(clamp(abs(dot(r,uZe)),0.,1.)),ar=atan(dot(r,dr),dot(r,h));er+=sg*.85*exp(-al/max(sg,.01));
    vec2 u=vec2(ar/(2.*PI)+.5,sqrt(clamp(er/(.5*PI),.0004,1.)));vec3 rf=textureGrad(uPano,u,vec2((2.*sg*al+.004)/(2.*PI),0.),vec2(0.,1.5*sg/(PI*max(u.y,.12)))).rgb;
    float ct=clamp(dot(n,-rd),0.,1.),Fr=.02+.98*pow(1.-ct,5.*exp(-2.69*sg))/(1.+22.7*pow(sg,1.5));vec3 am3=textureLod(uPano,vec2(.5,.62),7.).rgb;
    c=rf*Fr+am3*vec3(.012,.052,.070)*(1.-Fr)+am3*vec3(.02,.09,.10)*max(H*.05,0.)*exp(-t*3.);
    float ec=smoothstep(3.2-1.7*uFis,5.2-1.7*uFis,H+2.6*bru(vec3(w*22.,uTps*.02)))*exp(-t*5.)*(.25+.75*uFis);c+=am3*ec*.55*(.4+bru(vec3(w*160.,.3)));
    vec3 lo=textureLod(uPano,vec2(az/(2.*PI)+.5,.10),3.).rgb;c=mix(lo*.80,c,exp(-t/16.));}
  o=vec4(c*uExpS,1.);}
`;
