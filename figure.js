// World-space retargeter for the supplied skeleton and bind pose.
const Figure=(()=>{
const {pow,sin,cos,sqrt,abs,max,min,PI,hypot,exp,atan2}=Math,D=PI/180,T=2*PI;
const X=[1,0,0],Y=[0,1,0],Z=[0,0,1],I=[X,Y,Z];
const add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]],sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],
 mul=(a,s)=>[a[0]*s,a[1]*s,a[2]*s],mad=(a,b,s)=>[a[0]+b[0]*s,a[1]+b[1]*s,a[2]+b[2]*s],
 unit=a=>mul(a,1/(hypot(...a)||1)),dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],
 cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],
 mix=(a,b,t)=>a+(b-a)*t,lerp=(a,b,t)=>mad(a,sub(b,a),t),sat=a=>min(1,max(0,a)),sm=a=>Choreo.ease(a),
 gauss=x=>exp(-x*x),rot=(m,p)=>[m[0][0]*p[0]+m[1][0]*p[1]+m[2][0]*p[2],m[0][1]*p[0]+m[1][1]*p[1]+m[2][1]*p[2],m[0][2]*p[0]+m[1][2]*p[1]+m[2][2]*p[2]],
 M=(a,b)=>b.map(v=>rot(a,v)),rx=a=>[X,[0,cos(a),sin(a)],[0,-sin(a),cos(a)]],
 ry=a=>[[cos(a),0,-sin(a)],Y,[sin(a),0,cos(a)]],rz=a=>[[cos(a),sin(a),0],[-sin(a),cos(a),0],Z],
 angles=(a,b,c)=>M(ry(a*D),M(rz(c*D),rx(b*D))),
 at=(p,m,x,y,z)=>add(p,rot(m,[x,y,z]));
function align(axis,ref=X){
 const y=unit(axis),z=unit(cross(ref,y)),x=cross(y,z);return [x,y,z];
}
const trans=m=>X.map((_,j)=>m.map(b=>b[j])),basis=(v,pole)=>{
 const a=unit(v),b=unit(cross(pole,a));return [a,b,cross(a,b)];
},aim=(a,b,c,d)=>M(basis(c,d),trans(basis(a,b))),norm=a=>hypot(...a);
const R=Anatomy.rest,delta=(i,j)=>sub(R[i],R[j]);
const swing=(a,b)=>{
 a=unit(a);b=unit(b);
 const v=cross(a,b),c=dot(a,b);
 if(c<-.99995)return ry(PI);
 return I.map(x=>add(add(mul(x,c),cross(v,x)),mul(v,dot(v,x)/(1+c))));
};
function rig(p,t){
 const A=[],P=[],arms=[],legs=[];
 function attach(i,o,m){
  P[i]=add(P[o],rot(A[o],delta(i,o)));A[i]=m;return P[i];
 }
 const hip=M(ry(p.hip[0]),rz(p.hip[1])),center=[p.x,.963-p.drop,p.z];
 for(let j=0;j<2;j++){
  const f=p.feet[j],i=1+5*j,q=ry(f.yaw),shoe=M(q,rx(f.pitch)),s=j?-1:1;
  const pos=[f.x,.084+f.y+.128*sin(f.pitch)-.048*(1-cos(f.pitch)),f.z];
  const ball=add(pos,rot(shoe,delta(i+3,i+2)));
  const up=rot(hip,delta(i,0)),dist=norm(delta(i+1,i))+norm(delta(i+2,i+1))-.006;
  const maxY=pos[1]+sqrt(max(.001,dist*dist-(center[0]+up[0]-pos[0])**2-(center[2]+up[2]-pos[2])**2))-up[1];
  center[1]=min(center[1],maxY)-.0075*max(0,1-abs(center[1]-maxY)/.030)**2;
  legs.push({pos,ball,i,shoe,q,pole:rot(ry(f.yaw*.62+p.hip[0]*.3),[f.knee+s*.055,0,1])});
 }
 P[0]=center;A[0]=hip;
 for(const {pos,ball,i,shoe,q,pole} of legs){
  const start=attach(i,0,I),v=sub(pos,start),d=norm(v),axis=unit(v),a=delta(i+1,i),b=delta(i+2,i+1);
  const h=(dot(a,a)-dot(b,b)+d*d)/(2*d);
  const knee=mad(mad(start,axis,h),unit(mad(pole,axis,-dot(axis,pole))),sqrt(max(.00001,dot(a,a)-h*h)));
  A[i]=aim(a,Z,sub(knee,start),pole);
  P[i+1]=knee;A[i+1]=aim(b,Z,sub(pos,knee),pole);
  P[i+2]=pos;A[i+2]=shoe;P[i+3]=ball;A[i+3]=M(q,rx(p.feet[i===1?0:1].pitch*.52));
  attach(i+4,i+3,A[i+3]);
 }
 const [yaw,pitch,roll]=p.chest;
 const chest=M(ry(yaw),M(rz(roll),rx(pitch)));
 attach(11,0,M(ry(mix(p.hip[0],yaw,.34)),M(rz(p.lean*.85),rx(pitch*.7))));
 attach(12,11,M(ry(mix(p.hip[0],yaw,.72)),M(rz(p.lean),rx(pitch))));
 attach(13,12,chest);
 const head=M(ry(p.head[0]),M(rx(p.head[1]),rz(p.head[2])));
 attach(38,13,M(ry(mix(yaw,p.head[0],.52)),rx(mix(pitch,p.head[1],.47))));
 attach(39,38,head);attach(40,39,head);
 for(let j=0;j<2;j++){
  const s=j?-1:1,i=j?42:15,a=p.arms[j];
  let d=unit(a.d);
  const clav=M(chest,rz(s*(.06+a.lift*6)));
  attach(i-1,13,clav);
  const upper=delta(i+1,i),lower=delta(i+2,i+1);
  let l=unit(a.l);
  // Preserve the bend plane, even with very straight elbows.
  const bend=clipDot(dot(d,l)),ref=unit([-.32*s,.36,.92]);
  const side=sub(l,mul(d,bend));
  const projected=sub(ref,mul(d,dot(d,ref)));
  let plane=unit(add(side,mul(projected,max(0,.28-norm(side)))));
  if(a.arc){
   // While extending the arm, keep the elbow on the same side of
   // the bend plane. Nearly parallel directions otherwise flip the wrist.
   const guide=unit(projected);
   const floor=.22*sm((bend-.43)/.40);
   const stabilised=add(side,mul(guide,max(0,floor-dot(side,guide))));
   plane=unit(lerp(plane,unit(stabilised),a.arc*sm((bend-.42)/.33)));
  }
  // Carry both lower segments with the shoulder. Elbow flex changes
  // the joint angle within the existing bend plane.
  let palm=a.hand;
  if(a.raise){
   const abduction=.49*a.raise*max(.1,1-max(0,d[1])*.93);
   const lift=M(ry(-s*.14*a.raise),rz(s*abduction));
   const turned=rot(lift,d);
   const safe=swing(d,unit([s*max(.07,s*turned[0]),turned[1],turned[2]]));
   d=rot(safe,d);plane=rot(safe,plane);palm=rot(safe,palm);
  }
  const baseAngle=Math.acos(bend);
  const ang=min(2.44,max(.19,baseAngle+(a.flex||0)*.76*cos(.80*baseAngle)));
  l=add(mul(d,cos(ang)),mul(plane,sin(ang)));
  const m=aim(upper,lower,d,plane),n=aim(lower,upper,l,d);
  const shoulder=attach(i,i-1,m),elbow=attach(i+1,i,n);
  let hand=unit(lerp(l,palm,.46));
  let wristMat=M(swing(rot(n,delta(i+7,i+2)),hand),n);
  if(a.flick){
   // Wrist flexion and palm rotation about the forearm, independent of elbow angle.
   const axes=basis(l,d);
   const turn=M(axes,M(rx(.69*s*a.flick),M(ry(.31*a.flick),trans(axes))));
   wristMat=M(turn,wristMat);
  }
  const wrist=attach(i+2,i+1,wristMat);
  const curl=sin(t*PI+.8*s)*.048+.08*p.hit+.066*(a.flick||0);
  for(let f=0;f<5;f++){
   const root=i+3+4*f;
   for(let r=0;r<4;r++){
    const point=a.point||0;
    const v=(f===4?.2:1)*(1+f*.09)*((.068+curl)*(1-.43*(a.relax||0))*(1-point)+point*(f===0?-.012:.28))*(1+r*.56);
    attach(root+r,r?root+r-1:i+2,M(wristMat,ry(-s*v)));
   }
  }
  arms.push({elbow,wrist,e:hand,shoulder});
 }
 return {P,A,center,legs,arms};
}
const clipDot=a=>min(1,max(-1,a));
const parts=Anatomy.parts.map(p=>({...p,data:new Float32Array(bytes(p.v).buffer),ind:new Uint16Array(bytes(p.t).buffer)}));
const count=parts.reduce((s,p)=>s+p.data.length/16,0);
const v=new Float32Array(count*10),indices=new Uint32Array(parts.reduce((s,p)=>s+p.ind.length,0));
const state=new Float32Array(count*7),goals=new Float32Array(count*3),mats=new Float32Array(R.length*12);
let cur=0,it=0,last=NaN;
const lid=new Float32Array(2*count);
for(const p of parts){
 // The shirt and jeans share a material, but are separate islands.
 const pants=new Set();
 if(p.id===7){
  for(let j=0;j<p.data.length;j+=16)if(p.data[j+1]<.80)pants.add(j/16);
  let n=-1;
  while(n!==pants.size){
   n=pants.size;for(let j=0;j<p.ind.length;j+=3){
    const a=p.ind[j],b=p.ind[j+1],c=p.ind[j+2];
    if(pants.has(a)||pants.has(b)||pants.has(c)){pants.add(a);pants.add(b);pants.add(c)}
   }
  }
 }
 p.start=it;p.count=p.ind.length;
 for(const i of p.ind)indices[it++]=cur+i;
 for(let j=0;j<p.data.length;j+=16,cur++){
  const d=p.data,y=d[j+1],x=abs(d[j]);
  // Build an eyelid displacement in head space. The outer corners
  // move much less than the centre. Move the lashes with the lids.
  if((p.id===0||p.id===4)&&y>1.548&&y<1.575&&d[j+2]>.11){
   const corner=(x-.027)/.015;
   const influence=sm((1.13-abs(corner))/.46)*sm((d[j+2]-.11)/.006);
   const dy=y-1.5612-.00074*corner;
   const falloff=1-sm((abs(dy)-.0047)/.0074);
   const offset=min(.00165,max(-.006,(-dy-.0016)*1.06));
   lid[cur*2]=offset*influence*falloff;
   lid[cur*2+1]=.00122*influence*falloff;
  }
  if(p.id===6){
   // Part the forward fringe just above the brows.
   const w=sm((d[j+2]-.083)/.036)*gauss((y-1.556)/.056)*gauss((d[j]+.010)/.049);
   d[j]-=.021*w;d[j+1]+=.024*w;
  }
  v.set([d[j+6],d[j+7],p.id,p.id===7?(pants.has(j/16)?-y:y):1],cur*10+6);
  // Mouth and eye regions stay attached to the rest pose.
  if(p.id===0){
   const lip=gauss((y-1.509)/.009)*gauss((x/.021)**2);
   const eye=gauss((y-1.561)/.010)*gauss((x-.027)/.014);
   v[cur*10+9]=(lip-eye*.48)*sm((d[j+2]-.098)/.02);
  }
  state[cur*7+6]=p.id===6?sm((1.594-y)/.14):p.id===7?
   .39*gauss((y-.926)/.076)+.26*gauss((y-.185)/.055)+.39*sm((x-.142)/.10)*sm((y-1.04)/.10)+.14*gauss((y-.42)/.27):0;
 }
}
// Dual quaternion palette. The dual part represents pivot translation.
const dq=new Float64Array(8*R.length);
function pack(j,m,t){
 const [a,b,c]=m,k=8*j,tr=a[0]+b[1]+c[2];let x,y,z,w;
 if(tr>0){w=.5*sqrt(tr+1);x=(b[2]-c[1])/(4*w);y=(c[0]-a[2])/(4*w);z=(a[1]-b[0])/(4*w)}
 else if(a[0]>=b[1]&&a[0]>=c[2]){x=.5*sqrt(1+a[0]-b[1]-c[2]);w=(b[2]-c[1])/(4*x);y=(a[1]+b[0])/(4*x);z=(a[2]+c[0])/(4*x)}
 else if(b[1]>=c[2]){y=.5*sqrt(1+b[1]-a[0]-c[2]);w=(c[0]-a[2])/(4*y);x=(a[1]+b[0])/(4*y);z=(b[2]+c[1])/(4*y)}
 else {z=.5*sqrt(1+c[2]-a[0]-b[1]);w=(a[1]-b[0])/(4*z);x=(a[2]+c[0])/(4*z);y=(b[2]+c[1])/(4*z)}
 const [u,v,h]=t;
 dq.set([x,y,z,w,.5*(w*u+v*z-h*y),.5*(w*v+h*x-u*z),.5*(w*h+u*y-v*x),-.5*(u*x+v*y+h*z)],k);
}
// Cache one shared midpoint per edge. Across UV splits use the same
// geometric projection while retaining both sets of texture coordinates.
function refine(){
 const ids=new Map(),pos=new Map(),alias=[],edges=[],idx=[],groups=[];
 let k=0;
 for(const p of parts)for(let j=0;j<p.data.length;j+=16,k++){
  const key=p.id+':'+[0,1,2].map(q=>Math.round(p.data[j+q]*1e5)).join(',');
  if(!pos.has(key))pos.set(key,k);alias.push(pos.get(key));
 }
// Smooth the skinned shirt across duplicated UV seams. Tangential
// relaxation softens sparse angular edges at the sleeves and underarms.
const neighbors=new Map(),cloth=[];
function addLink(a,b){
 if(!neighbors.has(a))neighbors.set(a,new Set());
 neighbors.get(a).add(b);
}
for(let j=0;j<indices.length;j+=3){
 const a=indices[j];if(v[a*10+8]!==7||v[a*10+9]<0)continue;
 for(let k=0;k<3;k++){
  const u=alias[indices[j+k]],w=alias[indices[j+(k+1)%3]];
  addLink(u,w);addLink(w,u);
 }
}
for(let a=0;a<count;a++){
 const near=neighbors.get(alias[a]);
 if(near&&near.size>=4)cloth.push([10*a,...[...near].map(b=>10*b)]);
}
const relaxed=new Float32Array(3*cloth.length);
function softenShirt(){
 let i=0;
 for(const near of cloth){
  const a=near[0];let x=0,y=0,z=0;
  for(let j=1;j<near.length;j++){
   const b=near[j];x+=v[b]-v[a];y+=v[b+1]-v[a+1];z+=v[b+2]-v[a+2];
  }
  const len=sqrt(x*x+y*y+z*z),w=min(.39/(near.length-1),.004/(len+.00001));
  relaxed[i++]=w*x;relaxed[i++]=w*y;relaxed[i++]=w*z;
 }
 i=0;for(const near of cloth){
  const a=near[0];v[a]+=relaxed[i++];v[a+1]+=relaxed[i++];v[a+2]+=relaxed[i++];
 }
}
 function split(a,b){
  if(b<a){let tmp=a;a=b;b=tmp}
  const key=a*count+b;
  if(ids.has(key))return ids.get(key);
  const id=count+edges.length/4;ids.set(key,id);
  edges.push(10*a,10*b,10*alias[a],10*alias[b]);return id;
 }
 for(const p of parts){
  const start=idx.length;
  for(let j=p.start;j<p.start+p.count;j+=3){
   const a=indices[j],b=indices[j+1],c=indices[j+2];
   if(p.id===9||p.id===10){idx.push(a,b,c);continue}
   const ab=split(a,b),bc=split(b,c),ca=split(c,a);
   idx.push(a,ab,ca,b,bc,ab,c,ca,bc,ab,bc,ca);
  }
  groups.push({...p,start,count:idx.length-start});
 }
 const out=new Float32Array((count+edges.length/4)*10),e=Uint32Array.from(edges);
 for(let j=0,o=count*10;j<e.length;j+=4,o+=10)
  for(let k=6;k<10;k++)out[o+k]=.5*(v[e[j]+k]+v[e[j+1]+k]);
 return {i:Uint32Array.from(idx),parts:groups,v:out,update(){
  softenShirt();out.set(v);
  for(let j=0,o=count*10;j<e.length;j+=4,o+=10){
   const a=e[j],b=e[j+1],u=e[j+2],w=e[j+3];
   const x=v[w]-v[u],y=v[w+1]-v[u+1],z=v[w+2]-v[u+2];
   const s=x*v[u+3]+y*v[u+4]+z*v[u+5],t=x*v[w+3]+y*v[w+4]+z*v[w+5];
   const dotN=v[u+3]*v[w+3]+v[u+4]*v[w+4]+v[u+5]*v[w+5];
   const f=min(.22,.003/(abs(t)+abs(s)+.00001))*sat((dotN-.36)*2.3)*(v[a+8]===6?.45:1);
   for(let m=0;m<3;m++){
    out[o+m]=.5*(v[a+m]+v[b+m])+f*(t*v[w+m+3]-s*v[u+m+3]);
    out[o+m+3]=.5*(v[a+m+3]+v[b+m+3]);
   }
  }
 }};
}
const dense=refine(),basic={i:indices,parts,v};
let previous=null;
// Secondary motion in metres and seconds. Each panel has an animated
// reference surface, Verlet history and structural / bias / bending links.
function panel(cols,rows,loops,id,base){
 const w=cols+1,links=[],nv=w*(rows+1),hair=id===12;
 const target=new Float32Array(3*nv),x=target.slice(),old=x.slice(),goal=x.slice();
 const link=(a,b,k)=>links.push(a*3,b*3,k);
 for(let j=0;j<=rows;j++)for(let i=0;i<w;i++){
  let a=j*w+i,b=a+1;

  if(i<cols)link(a,b,.68);
  if(j){link(a,a-w,.84);if(i<cols){link(a,b-w,.21);link(b,a-w,.21)}}
  if(j>1&&!hair)link(a,a-w*2,.16);
  if(i>1&&!hair)link(a,a-2,.11);
  if(loops&&i===cols)link(a,a-cols,1);
 }
 const constraints=Float32Array.from(links);
 function solve(dt,reset,strength,collide){
  if(reset||!strength){
   x.set(target);
   if(loops)for(let a=w;a<nv;a++)collide(x,3*a,Math.floor(a/w)/rows);
   old.set(x);goal.set(target);return;
  }
  const steps=Math.ceil(dt*72),h=dt/steps;
  const damping=exp(-(hair?7:8.7)*h);
  for(let step=1;step<=steps;step++){
   for(let a=0;a<nv;a++){
    const u=Math.floor(a/w)/rows;
    const rate=(hair?13:12)+(hair?37:52)*(1-u)**4;
    const gain=1-exp(-rate*rate*h*h);
    for(let k=a*3;k<a*3+3;k++){
     const q=mix(goal[k],target[k],step/steps);
     let next=x[k]+damping*(x[k]-old[k])-(k%3===1?3.4*h*h:0);
     old[k]=x[k];x[k]=u?mix(next,q,gain):q;
    }
   }
   for(let iter=0;iter<2;iter++){
    for(let l=0;l<constraints.length;l+=3){
     const a=constraints[l],b=constraints[l+1];
     const dx=x[b]-x[a],dy=x[b+1]-x[a+1],dz=x[b+2]-x[a+2];
     const tx=target[b]-target[a],ty=target[b+1]-target[a+1],tz=target[b+2]-target[a+2];
     const rest=sqrt(tx*tx+ty*ty+tz*tz);
     const f=constraints[l+2]*(1-rest/sqrt(dx*dx+dy*dy+dz*dz+1.e-14));
     const s=a<3*w?0:b<3*w?f:f*.5,t=b<3*w?0:a<3*w?f:f*.5;
     x[a]+=s*dx;x[a+1]+=s*dy;x[a+2]+=s*dz;
     x[b]-=t*dx;x[b+1]-=t*dy;x[b+2]-=t*dz;
    }
   }
   for(let a=w;a<nv;a++){
    const k=a*3,u=Math.floor(a/w)/rows,lim=(hair?.119:.17)*u+.004;
    let dist=0;
    for(let m=k;m<k+3;m++)dist+=(x[m]-target[m])**2;
    if(dist>lim*lim){
     const f=lim/sqrt(dist);for(let m=k;m<k+3;m++)x[m]=mix(target[m],x[m],f);
    }
    collide(x,k,u);
    if(loops&&a%w===cols)for(let m=k;m<k+3;m++)x[m]=x[m-cols*3];
   }
  }
  goal.set(target);
 }
 // Cubic limit surface over the moving control cage. A shared stencil
 // wraps the skirt, clamps the hair edges and pins the top and bottom.
 const grids=[];
 function surface(rate){
  if(grids[rate])return grids[rate];
  const cx=cols*rate,cy=rows*rate,W=cx+1,points=W*(cy+1);
  const triangles=[],wisps=hair&&rate>1?(base>=30?5:2):0;
  const tmp=new Float32Array(W*(rows+1)*3),buf=new Float32Array(points*3);
  function weights(n,wrap){
   const idx=new Int32Array(4*(n*rate+1)),coef=new Float32Array(idx.length);
   for(let i=0;i<=n*rate;i++){
    const t=(i%rate)/rate,k=i*4,j=Math.floor(i/rate);
    for(let a=0;a<4;a++)idx[k+a]=wrap?(j+n+a-1)%n:min(n,max(0,j+a-1));
    if(rate===1||(!wrap&&(i===0||i===n*rate))){coef[k+1]=1;continue}
    coef.set([(1-t)**3/6,(4-6*t*t+3*t**3)/6,(1+3*t+3*t*t-3*t**3)/6,t**3/6],k);
   }
   return [idx,coef];
  }
  const [U,K]=weights(cols,loops),[V,H]=weights(rows,false);
  for(let j=0;j<cy;j++)for(let i=0;i<cx;i++){
   const a=j*W+i;triangles.push(a,a+W,a+1,a+1,a+W,a+W+1);
  }
  for(let n=0;n<wisps;n++)for(let j=0;j<cy;j++){
   const a=points+2*(n*(cy+1)+j);triangles.push(a,a+2,a+1,a+1,a+2,a+3);
  }
  function emit(out,start,strength){
   for(let i=0;i<x.length;i++)goal[i]=mix(target[i],x[i],strength);
   for(let j=0;j<=rows;j++)for(let c=0;c<W;c++){
    const a=4*c,k=(j*W+c)*3,s=3*j*w;
    for(let m=0;m<3;m++)tmp[k+m]=goal[s+3*U[a]+m]*K[a]+goal[s+3*U[a+1]+m]*K[a+1]+goal[s+3*U[a+2]+m]*K[a+2]+goal[s+3*U[a+3]+m]*K[a+3];
   }
   goal.set(target);
   for(let j=0;j<=cy;j++){
    const a=j*4,s=W*3;
    for(let k=0;k<s;k++)buf[s*j+k]=tmp[s*V[a]+k]*H[a]+tmp[s*V[a+1]+k]*H[a+1]+tmp[s*V[a+2]+k]*H[a+2]+tmp[s*V[a+3]+k]*H[a+3];
   }
   for(let a=0;a<points;a++){
    const i=a%W,j=Math.floor(a/W),k=a*3,o=(a+start)*10;
    const l=i?k-3:loops?k+3*(cx-1):k,r=i<cx?k+3:loops?k-3*(cx-1):k;
    const top=j?k-3*W:k,b=j<cy?k+3*W:k;
    const dx=buf[r]-buf[l],dy=buf[r+1]-buf[l+1],dz=buf[r+2]-buf[l+2];
    const ux=buf[b]-buf[top],uy=buf[b+1]-buf[top+1],uz=buf[b+2]-buf[top+2];
    const nx=uy*dz-uz*dy,ny=uz*dx-ux*dz,nz=ux*dy-uy*dx;
    const inv=1/sqrt(1.e-18+nx*nx+ny*ny+nz*nz);
    out[o]=buf[k];out[o+1]=buf[k+1];out[o+2]=buf[k+2];
    out[o+3]=nx*inv;out[o+4]=ny*inv;out[o+5]=nz*inv;
    out[o+6]=i/cx;out[o+7]=j/cy;out[o+8]=id;out[o+9]=base;
   }
   // Loose fibres share the guide's dynamics. Separate at the edges
   // and taper to a tip, maintaining a fine silhouette in close-ups.
   for(let n=0;n<wisps;n++){
    const s=n%2?1:-1,seed=base*3.031+n*14.7;
    for(let j=0;j<=cy;j++){
     const t=j/cy,i=j*W+(s>0?cx:0),o=(start+i)*10,m=o-10*s;
     const k=(start+points+2*(n*(cy+1)+j))*10;
     const dx=out[o]-out[m],dy=out[o+1]-out[m+1],dz=out[o+2]-out[m+2];
     const len=sqrt(dx*dx+dy*dy+dz*dz+1e-11);
     const wiggle=sin(t*9+seed),spread=sin(PI*t)*(.003+.003*wiggle+.002*cos(seed))+.004*t*t;
     const lift=.0035*sin(seed+5*t)*sin(PI*t);
     for(let q=0;q<2;q++){
      const u=k+q*10,f=(spread+(q-.5)*.00118*(1-t*t))/len;
      out[u]=out[o]+dx*f+out[o+3]*lift;out[u+1]=out[o+1]+dy*f+.021*wiggle*t*t;
      out[u+2]=out[o+2]+dz*f+out[o+5]*lift;
      for(let b=3;b<6;b++)out[u+b]=out[o+b];
      out[u+6]=q;out[u+7]=t;out[u+8]=12;out[u+9]=100+base+n;
     }
    }
   }
  }
  return grids[rate]={ix:triangles,nv:points+2*wisps*(cy+1),emit};
 }
 return {w,rows,target,solve,surface};
}
const skirt=panel(96,24,true,11,0);
const locks=Array.from({length:50},(_,k)=>panel(4,19,false,12,k));
function capsule(a,b,radius){
 const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2],q=1/(dx*dx+dy*dy+dz*dz+.0000001);
 return (x,k)=>{
  const s=sat(((x[k]-a[0])*dx+(x[k+1]-a[1])*dy+(x[k+2]-a[2])*dz)*q);
  const vx=x[k]-a[0]-dx*s,vy=x[k+1]-a[1]-dy*s,vz=x[k+2]-a[2]-dz*s;
  const d=vx*vx+vy*vy+vz*vz;
  if(d<radius*radius){
   const f=radius/sqrt(d+1e-12)-1;
   x[k]+=vx*f;x[k+1]+=vy*f;x[k+2]+=vz*f;
  }
 };
}
// Signed wind in world space. Slower gusts move the whole garment and
// shorter travelling ripples separate neighbouring locks and hem folds.
// Driven rest positions also keep the effect visible after a seek.
function breeze(time,amount){
 return {t:time,a:amount,g:.61+.22*sin(time*2.23)+.155*sin(time*3.87+.62)+.07*sin(time*7.9)};
}
function drape(r,dt,reset,sec,physics,wind){
 const {P,A}=r,colliders=[];
 for(const i of [1,6]){
  colliders.push(capsule(P[i],P[i+1],.087),capsule(P[i+1],P[i+2],.070));
 }
 // Project in the outward direction at each point of the skirt, even
 // on the first frame of a seek. A closest-point projection by itself
 // can trap a fold behind a fast moving calf.
 const normal=skirt.normals??=new Float32Array(skirt.target.length);
 const shins=[P[3],P[8]],knees=[P[2],P[7]];
 const collide=(x,k,u)=>{
  if(u>.40){
   const nx=normal[k],nz=normal[k+2];
   for(let j=0;j<2;j++){
    const foot=shins[j],knee=knees[j],dy=x[k+1]-foot[1];
    const h=sat(dy/max(.05,knee[1]-foot[1]));
    const dx=x[k]-mix(foot[0],knee[0],h),dz=x[k+2]-mix(foot[2],knee[2],h);
    const along=dx*nx+dz*nz,side=dx*nz-dz*nx;
    const clearance=.097-.014*h;
    const weight=sm((u-.40)/.17)*sm((.157-abs(side))/.07)*sm((dy+.12)/.11)*sm((knee[1]+.16-x[k+1])/.14);
    const push=weight*max(0,clearance-along-3.45*side*side);
    x[k]+=push*nx;x[k+2]+=push*nz;
   }
  }
  if(u>.1)for(const project of colliders)project(x,k);
  x[k+1]=max(.057,x[k+1]);
 };
 const {w,rows,target}=skirt;
 const waist=at(P[11],A[11],0,-.012,.024);
 for(let j=0;j<=rows;j++){
  const u=j/rows,fall=sm(u/.28);
  function guide(b){
   const f=sat((u-.15)/.85);
   const lo=lerp(P[b],P[b+1],f/.56),hi=lerp(P[b+1],P[b+2],(f-.56)/.44);
   const joint=lerp(lo,hi,sm((f-.26)/.6));
   return lerp(P[b],joint,.64);
  }
  const left=guide(1),right=guide(6),c=lerp(left,right,.5);
  const horiz=unit([left[0]-right[0],0,left[2]-right[2]]);
  const axis=unit(lerp(A[0][0],horiz,.46*fall)),front=unit(cross(axis,Y));
  const turn=sin(sec*2.4+3*u)*.038*u*physics;
  const load=wind.a*u*u,lag=wind.t-u*.32;
  const push=load*(.076*wind.g+.022*sin(4.1*lag));
  for(let i=0;i<w;i++){
   const theta=T*i/(w-1),a=theta+turn,sa=sin(a),ca=cos(a);
   const pos=at(waist,A[11],.136*sa,0,.094*ca);
   const wave=sin(12*a+.97*sin(3*a+u*3)+u*1.55)+.4*cos(23*a+u*5);
   const gather=.0037*sin(36*a+5*u+sin(11*a-2*u))*gauss((u-.27)/.31);
   const fold=(.005+.020*u)*wave+gather+.0032*sin(31*a+3*u+.8*cos(4*a));
   const reach=.087+.048*u+fold,depth=.116+.067*u+fold;
   const spread=.5*sa*(1.26-.26*sa*sa);
   const hem=.159+.013*sin(4*a+u)+.007*wave+.28*max(0,sa*(P[3][1]-P[8][1]));
   const height=mix(waist[1],hem,u)+.048*sin(PI*u);
   const k=(j*w+i)*3;
   normal[k]=axis[0]*sa+front[0]*ca;
   normal[k+2]=axis[2]*sa+front[2]*ca;
   target[k]=mix(pos[0],c[0]+spread*(left[0]-right[0])+axis[0]*sa*reach+front[0]*ca*depth,fall);
   target[k+1]=height+(pos[1]-waist[1])*(1-fall);
   target[k+2]=mix(pos[2],c[2]+spread*(left[2]-right[2])+axis[2]*sa*reach+front[2]*ca*depth,fall);
   if(load){
    const billow=.016*sin(6*a-8.3*lag+4.8*u)+.009*sin(13*a+5*u-12*lag);
    const flutter=load*billow;
    target[k]+=push+normal[k]*flutter;
    target[k+1]+=abs(load)*(.017*wind.g+.011*sin(5*a+7*u-7*lag))+.14*sa*push;
    target[k+2]+=normal[k+2]*flutter+.018*load*sin(3.28*lag+2*a);
   }
  }
 }
 skirt.solve(dt,reset,physics,collide);
}
function tresses(r,dt,reset,sec,physics,wind){
 const {P,A}=r,colliders=[capsule(P[38],P[39],.068),capsule(P[13],P[11],.125)];
 for(const i of [15,42])colliders.push(capsule(P[13],P[i],.081),capsule(P[i],P[i+1],.072));
 function collide(x,k,u){if(u>.16&&u<.79)for(const project of colliders)project(x,k)}
 for(let n=0;n<locks.length;n++){
  const {w,rows,target}=locks[n],front=n>=30,sign=n%2?1:-1;
  const rank=Math.floor((n-30)/2),angle=front?sign*(1.02+.076*rank):PI+(n/29-.5)*3.71;
  const len=(front?.351+.033*sin(rank*.86):.472)+.030*sin(n*4.83)+.014*cos(n*2);
  for(let j=0;j<=rows;j++){
   const u=j/rows,free=sm((u-.107)/.403),fall=sm((u-.06)/.77);
   const ripple=.008*sin(u*(10+1.4*cos(n*1.71))+n*.64+.42*physics*sin(sec*3.1-4*u))*free;
   const phase=wind.t-.22*u+.048*sin(n*2.41),load=wind.a*free*u**1.5;
   const flutter=load*(.017*sin(9.1*phase+n*1.83-4*u)+.008*cos(14*phase+n));
   const dx=load*(.099*wind.g+.032*sin(4.21*phase+angle)) + flutter;
   const lift=abs(load)*(.022*wind.g+.010*sin(6.75*phase-n*.33));
   const dz=load*.020*cos(4.98*phase+n*.24)+.64*flutter;
   for(let i=0;i<w;i++){
    const span=i/(w-1)-.5,taper=1-.979*sm((u-.6)/.42),s=span*taper,da=s*(front?.32:.51);
    const wave=.009*sin((10+2*sin(n*5.88))*u+1.01*n)+.006*cos(n*3.56)+sign*.008*sin(11*u+sign);
    const a=angle+da,rad=(front?.075+.013*sin(PI*min(1,u*3)):.078)+.005*sin(n*4.1)+ripple;
    const rootTaper=.82+.18*sm((u+.024)/.19);
    const top=at(P[39],A[39],sin(a)*rad*rootTaper,.096-u*len,.026+cos(a)*rad*rootTaper);
    const sx=front?sign*(.066+.0064*rank+.005*cos(n*2))+s*.033+wave:sin(angle)*(.124-u*.026)-s*.057*cos(angle)+.52*wave;
    const root=at(P[13],A[13],sx+ripple,0,front?.157+.013*sin(n*3.14+.33*rank)+ripple+.004*cos(s*5.7)+.008*sin(12*u+rank):-.117-.020*cos(n*2)-ripple-.008*cos(s*4.2));
    const k=3*(j*w+i);
    target[k]=mix(top[0],root[0],free)+dx;
    target[k+1]=mix(top[1],P[39][1]+.088-len*u,fall)+.009*span*u**3+lift;
    target[k+2]=mix(top[2],root[2],free)+dz;
   }
  }
  locks[n].solve(dt,reset,physics,collide);
 }
}
let accessory=null;
function accessories(mesh,r,dt,seconds,reset,physics,opt,detail){
 const dress=!!opt.dress,hair=!!opt.hair;
 const rate=opt.subdiv===false||detail<.70?1:detail>1.1?3:2;
 if(!dress&&!hair){accessory=null;return mesh}
 if(!accessory||accessory.rate!==rate||accessory.src!==mesh||accessory.hair!==hair||accessory.dress!==dress){
  reset=true;
  let nv=mesh.v.length/10;
  const groups=mesh.parts.slice(),ix=[],layers=[];
  for(const [panels,id] of [[dress?[skirt]:[],11],[hair?locks:[],12]]){
   const start=mesh.i.length+ix.length;
   for(const source of panels){
    const panel=source.surface(rate);
    layers.push([panel,nv]);for(const i of panel.ix)ix.push(i+nv);nv+=panel.nv;
   }
   groups.push({id,c:id===11?15:11,n:id===11?13:10,orm:id===11?14:12,start,count:mesh.i.length+ix.length-start});
  }
  const i=new Uint32Array(mesh.i.length+ix.length);i.set(mesh.i);i.set(ix,mesh.i.length);
  accessory={rate,src:mesh,dress,hair,i,parts:groups,v:new Float32Array(nv*10),layers};
 }
 const out=accessory.v;out.set(mesh.v);
 if(dress){
  for(let k=8;k<mesh.v.length;k+=10)if(out[k]===7)out[k]=13;
  drape(r,dt,reset,seconds,physics,opt.air);
 }
 if(hair)tresses(r,dt,reset,seconds,physics,opt.air);
 for(const [layer,start] of accessory.layers)layer.emit(out,start,physics);
 return accessory;
}

function build(p,t,detail,seconds=t/2,physics=1,opt={}){
 const air=breeze(opt.windTime??seconds,opt.wind||0);
 const r=rig(p,t),dt=seconds-last,reset=!(dt>=0&&dt<.21);
 last=seconds;
 for(let j=0;j<R.length;j++){
  const a=r.A[j],b=sub(r.P[j],rot(a,R[j]));
  pack(j,a,b);mats.set([...a[0],...a[1],...a[2],...b],j*12);
 }
 let u=0;
 for(const part of parts){
  const a=part.data;
  for(let i=0;i<a.length;i+=16,u++){
   const x=a[i],y=a[i+1],z=a[i+2],nx=a[i+3],ny=a[i+4],nz=a[i+5];
   let px=0,py=0,pz=0,sx=0,sy=0,sz=0;
   for(let k=0;k<4;k++){
    const weight=a[i+12+k];if(!weight)continue;
    const b=12*a[i+8+k],m=mats;
    px+=weight*(m[b]*x+m[b+3]*y+m[b+6]*z+m[b+9]);py+=weight*(m[b+1]*x+m[b+4]*y+m[b+7]*z+m[b+10]);pz+=weight*(m[b+2]*x+m[b+5]*y+m[b+8]*z+m[b+11]);
    sx+=weight*(m[b]*nx+m[b+3]*ny+m[b+6]*nz);sy+=weight*(m[b+1]*nx+m[b+4]*ny+m[b+7]*nz);sz+=weight*(m[b+2]*nx+m[b+5]*ny+m[b+8]*nz);
   }
   // Use volume-preserving skinning at bent joints. Fade towards the
   // matrix solution when two bone rotations approach a half turn.
   if(a[i+13]>.00001&&(part.id===0||part.id===7)){
    let X=0,Y=0,Z=0,W=0,U=0,V=0,H=0,S=0,confidence=1;
    const ref=a[i+8]*8;
    for(let k=0;k<4;k++){
     const w=a[i+12+k];if(!w)continue;
     const j=a[i+8+k]*8;
     const d=dq[ref]*dq[j]+dq[ref+1]*dq[j+1]+dq[ref+2]*dq[j+2]+dq[ref+3]*dq[j+3],h=d<0?-w:w;
     confidence=min(confidence,sat(abs(d)*4+max(0,1-9*w)));
     X+=h*dq[j];Y+=h*dq[j+1];Z+=h*dq[j+2];W+=h*dq[j+3];
     U+=h*dq[j+4];V+=h*dq[j+5];H+=h*dq[j+6];S+=h*dq[j+7];
    }
    const f=2/max(.001,X*X+Y*Y+Z*Z+W*W),q=confidence*(part.id===0?.75:.60);
    const h=Y*z-Z*y+U,k=Z*x-X*z+V,l=X*y-Y*x+H;
    px+=q*(x+f*(W*h+Y*l-Z*k-S*X)-px);
    py+=q*(y+f*(W*k+Z*h-X*l-S*Y)-py);
    pz+=q*(z+f*(W*l+X*k-Y*h-S*Z)-pz);
    const nh=Y*nz-Z*ny,nk=Z*nx-X*nz,nl=X*ny-Y*nx;
    sx+=q*(nx+f*(W*nh+Y*nl-Z*nk)-sx);sy+=q*(ny+f*(W*nk+Z*nh-X*nl)-sy);sz+=q*(nz+f*(W*nl+X*nk-Y*nh)-sz);
   }
   if(opt.hair&&part.id===6){
    // Tuck the blunt lower edge of the bob under the shoulder locks.
    const w=sm((1.559-y)/.106),m=r.A[39];
    const off=rot(m,[-x*.25*w,w*.005,-(z-.022)*.31*w]);
    px+=off[0];py+=off[1];pz+=off[2];
   }
   const b=u*10,h=u*7,g=u*3;
   v[b]=px;v[b+1]=py;v[b+2]=pz;v[b+3]=sx;v[b+4]=sy;v[b+5]=sz;
   if(air.a&&state[h+6]>.0001){
    const w=air.a*state[h+6]*(part.id===6?(opt.hair?.007:.022):.012);
    const lag=air.t*6.-y*8.+x*3.;
    v[b]+=w*(air.g+.38*sin(lag));
    v[b+1]+=.16*abs(w)*sin(1.8*lag);
    v[b+2]+=.33*w*sin(lag+z*6.);
   }
   if(state[h+6]>.0001){
    // A moving spring anchor and bounded offset at each free vertex.
    const hair=part.id===6,omega=hair?23:39,steps=reset?0:Math.ceil(dt*120),step=dt/steps;
    for(let k=0;k<3;k++){
     const to=v[b+k],from=goals[g+k];
     let x=reset?to:state[h+k],speed=reset?0:state[h+3+k];
     for(let j=1;j<=steps;j++){
      speed+=step*(omega*omega*(mix(from,to,j/steps)-x)-1.14*omega*speed);
      x+=speed*step;
     }
     goals[g+k]=to;state[h+k]=x;state[h+3+k]=speed;
     const limit=hair?.036:.026;
     v[b+k]+=physics*state[h+6]*limit*Math.tanh((x-to)/limit);
    }
   }
  }
 }
 // Asymmetric close / release, independent of the beat.
 const cycle=(seconds%17.9+17.9)%17.9;
 let blink=0;
 for(const at of [2.12,5.84,9.06,9.42,14.56]){
  const d=cycle-at;
  blink=max(blink,1-sm(abs(d)/(d<0?.077:.132)));
 }
 // A stationary preview must never freeze in the middle of a blink.
 if(blink>0&&!opt.openEyes){
  const m=r.A[39];
  for(let i=0;i<count;i++){
   const b=i*10;
   if(!lid[i*2]&&v[b+8]!==5)continue;
   const dy=lid[i*2]*blink,dz=v[b+8]===5?-.004*blink:lid[i*2+1]*blink;
   for(let k=0;k<3;k++)v[b+k]+=m[1][k]*dy+m[2][k]*dz;
  }
 }
 const mesh=opt.subdiv===false?basic:dense;
 if(mesh.update)mesh.update();
 const g=accessories(mesh,r,dt,seconds,reset,physics,{...opt,air},detail);
 const reindex=g.i!==previous;previous=g.i;
 return {v:g.v,i:g.i,parts:g.parts,r,reindex};
}
return {rig,build,reset:()=>{last=NaN}};
})();
const Framing=(()=>{
 let fn,lastYaw,bounds,cache,needed,lens,poses;
 const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
 function plan(sample,t,yaw){
  if(fn!==sample||lastYaw!==yaw||bounds.size>1200){
   if(fn!==sample||poses.size>1200)poses=new Map();
   fn=sample;lastYaw=yaw;bounds=new Map();cache=new Map();needed=new Map();lens=new Map();
  }
  const a=yaw*Math.PI/180,s=Math.sin(a),c=Math.cos(a);
  function edge(i){
   if(bounds.has(i))return bounds.get(i);
   if(!poses.has(i)){
    const {arms,legs}=Figure.rig(sample(i/8),i/8);
    poses.set(i,{arms,legs});
   }
   const r=poses.get(i);
   let lo=-.35,hi=.35,h=1.008;
   function take(p,w){
    const d=4.65/(4.65-s*p[0]-c*p[2]);
    const x=(c*p[0]-s*p[2])*d;
    lo=Math.min(lo,x-w);hi=Math.max(hi,x+w);
    h=Math.max(h,Math.abs(p[1]-.837)*d+.077);
   }
   for(const arm of r.arms){
    take(arm.elbow,.088);take(arm.wrist,.061);
    take(arm.wrist.map((x,k)=>x-(-arm.e[k])*.175),.065);
   }
   for(const f of r.legs)take(f.pos,.110);
   const o={lo,hi,h,cx:clamp((lo+hi)*.43,-.17,.17)};
   bounds.set(i,o);return o;
  }
  function smooth(i,get,n){
   let sum=0,q=0;
   for(let j=-n;j<=n;j++){
    const k=Math.exp(-3*j*j/(n*n));sum+=get(i+j)*k;q+=k;
   }
   return sum/q;
  }
  function center(i){
   if(!cache.has(i))cache.set(i,smooth(i,k=>edge(k).cx,11));
   return cache.get(i);
  }
  function fit(i){
   if(needed.has(i))return needed.get(i);
   const {lo,hi,h}=edge(i),shift=center(i);
   const size=Math.max(h,Math.max(hi-shift,shift-lo)*16/9);
   needed.set(i,size);return size;
  }
  function envelope(i){
   if(lens.has(i))return lens.get(i);
   let x=1.006;
   for(let j=-47;j<=47;j++)x=Math.max(x,fit(i+j)-.00034*j*j);
   lens.set(i,x);return x;
  }
  const i=Math.floor(t*8),u=t*8-i;
  const shift=center(i)*(1-u)+center(i+1)*u;
  const size=smooth(i,envelope,10)*(1-u)+smooth(i+1,envelope,10)*u;
  return {shift,fit:size+.014};
 }
 return plan;
})();
