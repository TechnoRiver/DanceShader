// Two-pass WebGL 2 renderer. A directional depth map gives the limbs and
// moving hair real cast shadows. The character uses the supplied UV maps.
const Studio=(()=>{
const common=`#version 300 es
precision highp float;
precision highp int;
uniform vec3 eye,focus,rightV,upV;
uniform float scale,clock;
uniform int level,scene;
const vec3 L=vec3(-.5071,.7889,.3462);
const vec3 side=vec3(.56386,0.,.82587);
vec3 lamp(vec3 p){
 p.y-=.84;
 return vec3(dot(p,side)*.79,dot(p,cross(L,side))*.79,-dot(p,L)*.66);
}
`;
const vertex=common+`
layout(location=0) in vec3 point;
layout(location=1) in vec3 normal;
layout(location=2) in vec4 uvMaterial;
out vec3 pos,N;
out vec4 attr;
uniform bool depth;
void main(){
 pos=point;N=normal;attr=uvMaterial;
 if(depth){gl_Position=vec4(lamp(pos),1.);return;}
 vec3 v=point-eye;
 float z=dot(v,normalize(focus-eye));
 gl_Position=vec4(dot(v,rightV)*1.7777778*scale,dot(v,upV)*scale,1.2*z-2.2,z);
}
`;
const bgVertex=common+`
out vec2 screen;
void main(){
 screen=2.*vec2((gl_VertexID<<1)&2,gl_VertexID&2)-1.;
 gl_Position=vec4(screen,1.,1.);
}
`;
const util=common+`
uniform highp sampler2DShadow shadowMap;
uniform vec3 footA,footB,hips,toeA,toeB;
float sat(float v){return clamp(v,0.,1.);}
float hash(vec2 p){
 vec3 p3=fract(p.xyx*vec3(.1031,.1030,.0973));
 p3+=dot(p3,p3.yzx+33.33);
 return fract((p3.x+p3.y)*p3.z);
}
float noise(vec2 p){
 vec2 i=floor(p),f=fract(p);
 f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
            mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
float shadow(vec3 pos,float bias,float rad){
 if(level==0)return 1.;
 vec3 q=lamp(pos)*.5+.5;
 if(max(abs(q.x-.5),abs(q.y-.5))>.49)return 1.;
 q.z-=bias;
 float lit=0.;
 int cnt=level==1?5:level==2?12:22;
 vec2 d=vec2(.813,.582);
 for(int i=0;i<22;i++){
  if(i==cnt)break;
  lit+=texture(shadowMap,vec3(q.xy+d*rad*sqrt((float(i)+.4)/float(cnt)),q.z));
  d=mat2(-.737,.676,-.676,-.737)*d;
 }
 return lit/float(cnt);
}
`;
const bg=util+`
in vec2 screen;
out vec4 color;
float spot(vec2 a,vec2 w){return exp(-dot(a/w,a/w));}
float footShade(vec3 p,vec3 f){
 vec2 v=p.xz-f.xz-vec2(.014,.026);
 return spot(v,vec2(.115,.19))*.27*exp(-6.*max(0.,f.y-.074))+
 spot(v,vec2(.053,.102))*.36*exp(-17.*max(0.,f.y-.074));
}
void main(){
 if(scene==3){color=vec4(0.,1.,0.,1.);return;}
 vec3 d=normalize(focus-eye)+(rightV*screen.x*.5625+upV*screen.y)/scale;
 vec3 p=eye+d*(-eye.y/min(-.00001,d.y));
 float mask=smoothstep(-.04,.09,-d.y)*smoothstep(-4.,-.4,dot((p-focus).xz,normalize((eye-focus).xz)));
 vec2 q=screen;
 float vign=dot(q*vec2(.66,.8),q*vec2(.66,.8));
 float grain=hash(gl_FragCoord.xy)-.5;
 float beam=sin(4.1*q.x+3.6*q.y-.4);
 float shade=.035*beam+.013*cos(11.*q.x+10.*q.y);
 vec3 wall=vec3(.849,.824,.793)+.062-.073*vign+.041*q.x+.48*shade;
 wall+=.017*(noise(q*9.)-.5)+.006*(noise(q*66.)-.5);
 vec3 floorColor=vec3(.938,.921,.894)-.055*vign+.024*q.x;
 if(scene==1){
  wall=mix(vec3(.25,.36,.32),vec3(.795,.845,.722),sat(.48+q.x*.32-q.y*.21))+shade;
  floorColor=vec3(.72,.77,.66)+q.x*.05;
 }
 if(scene==2){
  wall=mix(vec3(.059,.069,.132),vec3(.31,.265,.403),exp(-vign*1.97));
  wall+=vec3(.08,.05,.005)*sin(q.x*2.+clock*.52);
  floorColor=vec3(.235,.20,.329)-.063*vign;
 }
 vec3 col=mix(wall,floorColor,mask);
 if(mask>.005){
  vec2 offset=p.xz-hips.xz;
  float shadowAmount=spot(offset-vec2(.27,-.175),vec2(.59,.27))*.17+spot(offset,vec2(.46,.25))*.13;
  shadowAmount+=footShade(p,footA)+footShade(p,footB);
  shadowAmount+=.46*spot(p.xz-toeA.xz,vec2(.061,.05))*exp(-18.*max(0.,toeA.y))+.46*spot(p.xz-toeB.xz,vec2(.061,.05))*exp(-18.*max(0.,toeB.y));
  col*=1.-mask*min(.65,shadowAmount);
 }
 color=vec4(col+.011*grain,1.);
}
`;
const coverage=`
bool cut(vec4 attr,float alpha){
 if(attr.z>12.5&&attr.w<-.246)return true;
 if(attr.z>11.5&&attr.z<12.5&&attr.w<99.){
  // Break up the hard outline of each hair ribbon and split the tips.
  float s=attr.x,y=attr.y;
  float wave=sin(32.*s+attr.w*3.13+2.*sin(10.*y+attr.w));
  float fringe=.026+.025*wave+.025*sin(21.*y+attr.w);
  if(min(s,1.-s)<fringe||y>.973+.04*wave)return true;
 }
 if(attr.z>10.5)return false;
 return alpha<(attr.z==3.||attr.z==4.?.37:.38);
}
`;
const depthFrag=common+coverage+`
in vec4 attr;
uniform sampler2D portrait;
void main(){if(cut(attr,texture(portrait,attr.xy).a))discard;}
`;
const frag=util+coverage+`
in vec3 pos,N;
in vec4 attr;
uniform sampler2D portrait,normalMap,surfaceMap;
out vec4 color;
void main(){
 vec2 uv=attr.xy;
 float id=floor(attr.z+.5);
 vec3 n=normalize(N),v=normalize(eye-pos);
 vec4 paint=texture(portrait,uv);
 vec3 dp=dFdx(pos),dq=dFdy(pos);
 vec2 du=dFdx(uv),dv=dFdy(uv);
 vec3 a=cross(dq,n),b=cross(n,dp);
 vec3 t=a*du.x+b*dv.x,bt=a*du.y+b*dv.y;
 vec3 bump=texture(normalMap,uv).rgb*2.-1.;
 if(cut(attr,paint.a))discard;
 if(level>0&&(id==0.||id==6.||id==7.||id==8.||id==13.)){
  n=normalize(n+(t*bump.x+bt*bump.y)*inversesqrt(max(1.e-14,max(dot(t,t),dot(bt,bt))))*(id==0.?.46:.62));
 }
 if(dot(n,v)<0.)n=-n;
 bool skin=id==0.,eyeMat=id==5.,hair=id==6.||id==12.,gown=id==11.||id==13.;
 vec2 micro=texture(surfaceMap,uv).rg;
 float ao=skin||id==7.||id==8.||id==13.?mix(1.,micro.x,.63):1.;
 float rough=skin||eyeMat||id==7.||id==8.||id==6.?micro.y:.66;
 vec3 albedo=paint.rgb;
 float satin=0.;
 // Approximate studio light panels in reflection space. The broad lobe
 // supplies the fill, while a narrow panel gives a broken glancing highlight.
 vec3 refl=reflect(-v,n);

 float pore=noise(uv*910.);
 if(skin){
  float lip=sat(attr.w),socket=sat(-attr.w*2.);
  albedo=mix(albedo,albedo*vec3(1.015,.745,.78),lip*.43);
  albedo*=1.-.19*socket;
  rough=clamp(rough+.10*(pore-.5)-.12*lip,.23,.85);
 }
 if(id==3.||id==4.)albedo=mix(vec3(.35,.217,.149),albedo,paint.a*.73);
 if(gown){
  float y=id==13.?attr.w:1.055-.91*uv.y;
  float band=.24*(1.-smoothstep(.016,.038,abs(y-1.025)));
  float trim=0.;
  if(id==11.){
   float aa=max(.0006,fwidth(uv.y)*.6);
   trim=1.-smoothstep(.0019-aa,.0023+aa,abs(abs(uv.y-.957)-.013));
   float angle=uv.x*6.283185*54.;
   float leaf=length(vec2(sin(angle),(uv.y-.916)*85.+.47*cos(angle)));
   trim+=.76*(1.-smoothstep(.36,.69,leaf));
  }
  // A two-scale cross weave with a pixel-footprint cutoff.
  vec2 loom=uv*(id==11.?vec2(485.,228.):vec2(385.,385.));
  vec2 visible=1.-smoothstep(vec2(.18),vec2(.70),fwidth(loom));
  vec2 thread=sin(loom*6.2831853)*visible;
  float grain=noise(uv*vec2(172.,114.));
  float weave=dot(thread,vec2(.022,.021))+.053*(grain-.5);
  albedo=mix(vec3(.048,.322,.323),vec3(.024,.163,.192),band);
  if(id==13.)albedo*=max(.49,paint.r*1.12);
  albedo*=1.+weave+.033*(noise(uv*49.)-.5);
  albedo=mix(albedo,vec3(.89,.682,.36),sat(trim));
  if(y<0.)albedo=vec3(.086,.103,.124);
  satin=.63+trim*.28;
 }
 float strands=0.;
 if(hair){
  float lock=attr.w;
  float u=id==12.?uv.x:uv.x*13.;
  float y=id==12.?uv.y:uv.y*2.2;
  float phase=lock*23.77;
  float seed=u+(.021+.017*cos(phase))*sin(y*13.+phase)+.008*sin(y*27.+u*4.+phase);
  float fine=noise(vec2(seed*65.+phase,y*4.));
  float grain=noise(vec2(seed*24.+phase,1.62*y));
  float streak=noise(vec2(seed*8.1+phase,y*2.5));
  float cutOff=1.-smoothstep(.14,1.2,fwidth(seed)*17.);
  strands=(.6*(streak-.5)+.69*(grain-.5)+.72*(fine-.5))*mix(.35,1.,cutOff);
  vec3 tint=vec3(.158,.108,.087);
  if(id==12.){
   albedo=tint*(.94+.14*cos(lock*13.1)+strands);
   if(lock>99.)albedo=albedo*1.11+vec3(.051,.042,.038);
  }else albedo=mix(albedo*vec3(.98,1.,1.07),tint,.37)*(1.+strands);
  n=normalize(n+(.15*strands)*t*inversesqrt(max(dot(t,t),1.e-22)));
  rough=.42;
 }
 float nl=dot(n,L),nv=sat(dot(n,v)),lit=.14+.86*shadow(pos+n*.0024,.00049,.0034);
 float rim=pow(1.-nv,3.)*(skin?.43:1.);
 vec3 h=normalize(v+L);
 float nh=sat(dot(n,h));
 float spec=pow(nh,mix(141.,18.,rough*rough));
 vec3 bounce=vec3(.106,.112,.136)*sat(n.x*.85+n.z*.21);
 vec3 light=vec3(.486,.465,.465)+.106*n.y+vec3(.632,.615,.59)*sat((nl+.24)*.82)*lit+bounce;
 light+=vec3(.038,.043,.055)*sat(n.z);
 if(skin){
  light+=vec3(.13,.084,.063)*sat(.67-nl)+vec3(.061,.052,.039);
  albedo=mix(vec3(dot(albedo,vec3(.299,.587,.114))),albedo,1.12);
 }
 vec3 col=albedo*light*ao;
 vec3 kicker=normalize(vec3(.64,.62,-.47));
 float edge=pow(sat(dot(n,normalize(kicker+v))),16.);
 col+=rim*vec3(.114,.117,.125)*(.38+.62*sat(n.y))*ao;
 col+=edge*vec3(1.,.845,.66)*(hair?.080:skin?.073:.041)*ao;
 if(skin||eyeMat){
  vec2 p=refl.xy-vec2(-.46,.50);
  float strip=exp(-p.x*p.x*146.-p.y*p.y*6.1);
  vec2 q=refl.xy-vec2(.63,.25);
  float rightLight=exp(-q.x*q.x*215.-q.y*q.y*7.7);
  float gloss=(.047+.34*(1.-rough)*(.81+.37*pore))*(.63+.37*lit);
  float panel=(strip+.57*rightLight)*smoothstep(-.25,.54,refl.z);
  col+=vec3(1.,.961,.922)*ao*(panel*gloss+.083*spec*lit);
  if(eyeMat){
   float glint=pow(sat(dot(n,normalize(v+vec3(-.34,.50,.77)))),249.);
   col+=vec3(.95,.96,1.)*(.97*glint+.36*pow(nh,94.))+.065*albedo;
  }
 }else if(hair){
  // Anisotropic response along each lock's growth direction.
  vec3 tangent=bt*inversesqrt(max(dot(bt,bt),1.e-22));
  float along=dot(tangent,h);
  float lobe=exp(-42.*pow(abs(along+.11),2.))+.32*exp(-75.*pow(abs(along-.16),2.));
  col+=vec3(.158,.143,.127)*lit*lobe*(.34+.66*nh)*(.91+strands);
  col+=vec3(.065,.066,.073)*spec*lit;
 }else if(gown){
  float velvet=pow(sat(1.-nv),2.2)*sat((nl+.6)*.72);
  col+=vec3(.19,.27,.26)*velvet*satin*lit+spec*.035*ao*lit;
 }else col+=spec*.028*lit*ao;
 if(scene==2)col=col*vec3(.965,.905,1.)+vec3(.095,.142,.28)*rim+vec3(.2,.07,.05)*sat(-n.x)*.59;
 if(scene==1)col*=vec3(.992,1.013,.977);
 color=vec4(col+.004*(hash(gl_FragCoord.xy)-.5),1.);
}
`;
function create(canvas,img){
 const gl=canvas.getContext('webgl2',{alpha:false,depth:true,antialias:true,preserveDrawingBuffer:true,powerPreference:'high-performance'});
 if(!gl)throw Error('Enable WebGL 2 and graphics acceleration to run DanceShader.');
 const G=gl;
 function link(v,f){
  const pr=G.createProgram();
  for(const [type,code] of [[G.VERTEX_SHADER,v],[G.FRAGMENT_SHADER,f]]){
   const s=G.createShader(type);G.shaderSource(s,code);G.compileShader(s);
   if(!G.getShaderParameter(s,G.COMPILE_STATUS))throw Error(G.getShaderInfoLog(s));
   G.attachShader(pr,s);G.deleteShader(s);
  }
  G.linkProgram(pr);if(!G.getProgramParameter(pr,G.LINK_STATUS))throw Error(G.getProgramInfoLog(pr));
  const u={};for(let i=0;i<G.getProgramParameter(pr,G.ACTIVE_UNIFORMS);i++){
   let name=G.getActiveUniform(pr,i).name;u[name]=G.getUniformLocation(pr,name);
  }
  return {pr,u};
 }
 const figure=link(vertex,frag),depth=link(vertex,depthFrag),back=link(bgVertex,bg);
 const vao=G.createVertexArray();G.bindVertexArray(vao);
 const vb=G.createBuffer(),ib=G.createBuffer();
 G.bindBuffer(G.ARRAY_BUFFER,vb);G.bindBuffer(G.ELEMENT_ARRAY_BUFFER,ib);
 for(let j=0;j<3;j++){G.enableVertexAttribArray(j);G.vertexAttribPointer(j,j===2?4:3,G.FLOAT,false,40,j*12)}
 const tex=G.TEXTURE_2D,maps={};
 for(const [k,source] of Object.entries(img)){
  maps[k]=G.createTexture();G.activeTexture(G.TEXTURE0);G.bindTexture(tex,maps[k]);
  G.texImage2D(tex,0,G.RGBA,G.RGBA,G.UNSIGNED_BYTE,source);G.generateMipmap(tex);
  G.texParameteri(tex,G.TEXTURE_MIN_FILTER,G.LINEAR_MIPMAP_LINEAR);
 }
 const shad=G.createTexture(),fbo=G.createFramebuffer();G.activeTexture(G.TEXTURE1);G.bindTexture(tex,shad);
 for(const p of [G.TEXTURE_MAG_FILTER,G.TEXTURE_MIN_FILTER])G.texParameteri(tex,p,G.LINEAR);
 for(const p of [G.TEXTURE_WRAP_S,G.TEXTURE_WRAP_T])G.texParameteri(tex,p,G.CLAMP_TO_EDGE);
 G.texParameteri(tex,G.TEXTURE_COMPARE_MODE,G.COMPARE_REF_TO_TEXTURE);
 G.texParameteri(tex,G.TEXTURE_COMPARE_FUNC,G.LEQUAL);
 G.bindFramebuffer(G.FRAMEBUFFER,fbo);
 G.framebufferTexture2D(G.FRAMEBUFFER,G.DEPTH_ATTACHMENT,tex,shad,0);
 G.drawBuffers([G.NONE]);G.readBuffer(G.NONE);
 let oldSize=0;
 function draw(p,t,opt){
  const {level,scene,yaw,zoom,w}=opt,h=w*16/9;
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
  const b=Figure.build(p,t,[.62,.79,1,1.18][level],opt.seconds,opt.physics,opt),r=b.r;
  G.bindVertexArray(vao);
  G.bufferData(G.ARRAY_BUFFER,b.v,G.STREAM_DRAW);
  if(b.reindex)G.bufferData(G.ELEMENT_ARRAY_BUFFER,b.i,G.STATIC_DRAW);
  const size=[32,768,1280,2048][level];
  if(oldSize!==size){
   oldSize=size;G.activeTexture(G.TEXTURE1);G.bindTexture(tex,shad);
   G.texImage2D(tex,0,G.DEPTH_COMPONENT24,size,size,0,G.DEPTH_COMPONENT,G.UNSIGNED_INT,null);
  }
  function render(){
   for(const p of b.parts){
    G.activeTexture(G.TEXTURE0);G.bindTexture(tex,maps[p.c]);
    G.activeTexture(G.TEXTURE2);G.bindTexture(tex,maps[p.n]||maps[0]);
    G.activeTexture(G.TEXTURE3);G.bindTexture(tex,maps[p.orm]||maps[0]);
    G.drawElements(G.TRIANGLES,p.count,G.UNSIGNED_INT,p.start*4);
   }
  }
  if(level>0){
   G.bindFramebuffer(G.FRAMEBUFFER,fbo);G.viewport(0,0,size,size);
   G.enable(G.DEPTH_TEST);G.clear(G.DEPTH_BUFFER_BIT);
   G.useProgram(depth.pr);G.uniform1i(depth.u.depth,1);render();
  }
  const angle=yaw*Math.PI/180,si=Math.sin(angle),co=Math.cos(angle),pitch=.048;
  const shift=opt.shift||0;
  const focus=[shift*co,opt.height??.837,-shift*si],eye=[focus[0]+si*4.65,focus[1]+4.65*pitch,focus[2]+co*4.65];
  function setup(prog){
   const {pr,u}=prog;G.useProgram(pr);
   const a=(n,x)=>{if(u[n])G.uniform3fv(u[n],x)};
   const b=(n,x)=>{if(u[n])G.uniform1f(u[n],x)};
   const c=(n,x)=>{if(u[n])G.uniform1i(u[n],x)};
   a('eye',eye);a('focus',focus);a('upV',[-si*pitch,.99885,-co*pitch]);a('rightV',[co,0,-si]);
   const toe=l=>l.ball;
   a('toeA',toe(r.legs[0]));a('toeB',toe(r.legs[1]));
   a('footA',r.legs[0].pos);a('footB',r.legs[1].pos);a('hips',r.center);
   b('scale',4.65*zoom/(opt.fit||1.15));b('clock',t);
   const q=(t+.26)%7.71;b('blink',Math.exp(-(((q-.74)/.114)**2)));
   c('surfaceMap',3);c('portrait',0);c('normalMap',2);c('shadowMap',1);c('scene',scene);c('level',level);c('depth',0);
  }
  G.bindFramebuffer(G.FRAMEBUFFER,null);G.viewport(0,0,w,h);G.disable(G.DEPTH_TEST);
  G.clear(G.DEPTH_BUFFER_BIT);setup(back);G.drawArrays(G.TRIANGLES,0,3);
  G.enable(G.DEPTH_TEST);setup(figure);render();
 }
 return {draw,gl};
}
return {create};
})();
