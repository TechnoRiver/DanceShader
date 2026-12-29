// Each read of an excerpt uses 38 features per frame in the facing frame.
// The two-beat search interval is independent of the audio analysis hop.
function bytes(s){
 const raw=atob(s),out=new Uint8Array(raw.length);
 for(let i=0;i<raw.length;i++)out[i]=raw.charCodeAt(i);
 return out;
}
// Optional additive control. Selectors use names so mappings remain stable
// when the order of the menus changes.
const LimbMix=(()=>{
 const parts=['Upper arms','Forearms','Palms','Thighs','Shins','Feet'];
 const sources=[
  ['beatBass','Beat + sub-bass'],['beat','Beat grid'],['kick','Kick'],['attack','Attack'],['energy','Energy'],
  ['sub','Sub-bass · 23–110 Hz'],['bass','Bass · 110–280 Hz'],['low','Low mids · 280–700 Hz'],
  ['mid','Mids · 700–2,200 Hz'],['high','Highs · 2.2–5.6 kHz'],['air','Air · 5.6–12 kHz'],['off','Off']
 ];
 const defaults=['beat','bass','high','low','mid','high'];
 const slots={sub:10,bass:11,low:12,mid:13,high:14,air:15,kick:7,attack:8,energy:6};
 const create=(enabled=false)=>({enabled,source:defaults.slice(),gain:[1.35,1,1,1.31,1,1],master:1});
 const {min,max,cos,sin,PI,floor}=Math;
 function value(cfg,i,signal,beat){
  const id=cfg.source[i],phase=beat-Math.round(beat);
  const pulse=Math.abs(phase)<.39?.5+.5*cos(PI*phase/.39):0;
  const raw=id==='beatBass'?pulse*(.42+.67*(signal[10]||0)):id==='beat'?pulse:
   id==='off'?0:(signal[slots[id]]||0);
  return min(1.38,max(0,raw*cfg.gain[i]*cfg.master));
 }
 function apply(p,t,beatSec,music,config){
  // Arm and wrist accents have different response times. Sampling the
  // same envelopes on seek keeps the output independent of display rate.
  const now=music(t),lag=music(t-.065/beatSec),tail=music(t-.128/beatSec);
  const read=(i,a=now,dt=0)=>value(config,i,a,t-dt/beatSec);
  const levels=parts.map((_,i)=>read(i));
  const [upper,lower,palm,thigh,shin,foot]=levels;
  const U=.38*upper+.43*read(0,lag,.065)+.19*read(0,tail,.128);
  const L=.71*lower+.29*read(1,lag,.065);
  const P=palm-.46*read(2,tail,.128);
  const phase=PI*t,weight=sin(phase),knee=.63*thigh+.37*read(3,lag,.065);
  for(let j=0;j<2;j++){
   const s=j?-1:1,arm=p.arms[j],f=p.feet[j];
   arm.raise=U*(.83+.24*s*cos(phase-.75));
   arm.flex=L*(.85+.28*s*sin(phase+.58));
   arm.flick=P*(.94+.19*s*cos(phase));
   const n=floor((t-j)/2)*2+j;
   const u=min(1,max(0,(t-n-1.04)/.96));
   // Stance is immutable. The two-bone leg solver follows the new swing
   // trajectory and bend plane, with flat, stationary contacts on the grid.
   if(u<=0||u>=1)continue;
   const landing=n+2,contact=music(landing);
   const drive=value(config,5,contact,landing);
   const arc=sin(PI*u)**2,early=sin(PI*Math.min(1,u/.76))**2;
   const late=sin(PI*Math.max(0,(u-.31)/.69))**2;
   const push=.77*drive+.23*foot;
   f.knee+=s*.32*knee*arc;
   f.x+=s*.028*knee*arc;
   f.y+=.094*knee*arc+.042*shin*early+.080*push*late;
   // Fold the shin back, then release it toward the next landing.
   f.z+=.032*knee*arc+(.104*late-.099*early)*shin;
   f.pitch+=.17*shin*early+(.24*early-.144*late)*push;
   f.yaw+=s*.14*foot*arc;
   f.pitch=max(-.13,min(.68,f.pitch));
   f.y=min(.347,f.y);
  }
  p.drop=min(.238,p.drop+.032*knee+.023*foot);
  p.hip[1]-=.062*knee*weight;
  p.limbLevels=levels;
 }
 return {parts,sources,create,apply};
})();

// Style is a separate pose layer over the recorded motion. All timing is
// expressed in beats so seeking, camera look-ahead and exports agree.
const Styles=(()=>{
 const {PI,sin,cos,min,max,abs,floor,tanh,hypot}=Math;
 const names=['Disco','Ballad','Hip hop','Korean street','Contemporary'];
 const notes=['Diagonal reaches and a rolling hip groove','Soft sways and close, open-handed gestures','Low bounces, shoulder rolls and forward hits','Quick isolations, hand frames and sharp stops','Long arcs, side bends and suspended reaches'];
 const clip=(x,a=0,b=1)=>max(a,min(b,x)),smooth=x=>(x=clip(x),x*x*(3-2*x));
 const single=i=>names.map((_,j)=>Number(i===j)),mix=(a,b,t)=>a+(b-a)*t;
 const blend=(a,b,t)=>a.map((v,j)=>mix(v,b[j],t));
 const unit=a=>{const k=1/max(.001,hypot(...a));return a.map(x=>x*k)};
 function create(){return {id:0,auto:false,span:4,fade:null}}
 // Measure loudness, rhythmic pulse, sharp onsets, bass balance and dynamics
 // over consecutive phrases. The previous winner gets a small retention bonus.
 function analyze(music,bpm,start,span,prev){
  let e=0,k=0,h=0,b=0,a=0,sw=0,on=0,off=0,hi=0,lo=1;
  const count=span*12;
  for(let j=0;j<count;j++){
   const f=music(start+j/12),v=f[0];
   e+=v;k+=f[1];h+=f[2];sw+=abs(f[5]);b+=.58*(f[10]||0)+.42*(f[11]||0);
   a+=max(0,f[4])+.36*(f[14]||0);
   hi=max(hi,v);lo=min(lo,v);
   if(j%12<3)on+=f[1];if(j%12>=5&&j%12<8)off+=f[1];
  }
  e=clip(e/count);k=clip(k/count*2.35);h=clip(h/count*1.85);
  b=clip(b/count*1.82);a=clip(a/count*2.6);
  const pulse=clip((on-off)*4/count*1.65);
  const dynamics=clip(.67*(hi-lo)+2*sw/count);
  const fast=clip((bpm-82)/58);
  const scores=[
   .36*pulse+.18*e+.14*k+.14*fast+.18*(1-abs(bpm-121)/100),
   .68*(1-e)+.16*(1-fast)+.16*(1-k)-.13*dynamics,
   .36*b+.28*k+.16*(1-fast)+.14*e+.13*(1-pulse),
   .30*a+.24*h+.20*fast+.16*e+.14*(1-b),
   .42*dynamics+.18*(1-pulse)+.17*(1-abs(e-.54)*1.7)+.17*(1-k)+.06*e
  ];
  if(prev!=null)scores[prev]+=.052;
  const id=scores.indexOf(max(...scores));
  return {id,reason:['Steady beat','Soft energy','Heavy low end','Sharp attacks','Dynamic swells'][id]};
 }
 function planner(cfg,music,bpm,gains=[1,1,1]){
  const cache=new Map();let signature='';
  function weighted(beat){
   const f=music(beat).slice();
   for(const i of [0,5])f[i]*=gains[0];
   for(const i of [1,10,11])f[i]*=gains[1];
   for(const i of [2,4,14])f[i]*=gains[2];
   return f;
  }
  function decision(i){
   const key=gains.join(',');
   if(key!==signature){cache.clear();signature=key}
   const span=cfg.span;
   if(!cache.has(span))cache.set(span,[]);
   const list=cache.get(span);
   while(list.length<=i){
    const n=list.length;
    list.push(analyze(weighted,bpm,n*span,span,n?list[n-1].id:null));
   }
   return list[i];
  }
  return t=>{
   let w=single(cfg.id),id=cfg.id,reason=notes[id];
   if(cfg.auto){
    const n=max(0,floor(t/cfg.span)),u=t-n*cfg.span;
    const now=decision(n);id=now.id;reason=now.reason;
    w=single(id);
    if(n&&u<1.5)w=blend(single(decision(n-1).id),w,smooth(u/1.5));
   }
   const f=cfg.fade;
   if(f&&t>=f.at-.6&&t<f.at+1.4)w=blend(f.from,w,smooth(max(0,t-f.at)/1.4));
   return {id,weights:w,reason};
  };
 }
 function apply(p,t,mode){
  const [disco,ballad,hip,street,modern]=mode.weights;
  const beat=PI*t,step=sin(beat+.22),beatPulse=.5+.5*cos(2*beat-.65);
  const flow=sin(beat*.5),slow=sin(beat*.25),rock=cos(beat*.5),cut=tanh(3.6*sin(beat-.28)),push=tanh(2.8*cos(beat*.5+.32));
  const lift=.5+.5*cos(beat*.5-.77),down=.5+.5*cos(beat*2-.5);
  const base=p.drop,air=sin(beat*.25+.81),energy=clip(p.energy);
  p.x=clip(p.x*(1-.38*ballad-.18*modern)+.028*step*disco+.050*flow*ballad+.028*cut*street+.064*air*modern,-.158,.158);
  p.z+=.021*hip*rock+.019*modern*slow;
  p.drop=clip(base*(1-.52*ballad-.13*modern)+.010*ballad+.013*disco*beatPulse+
    hip*(.042+.045*down)+street*(.019+.034*max(0,cut))+.088*modern*(1-lift),.012,.227);
  p.hip[0]+=.22*disco*step+.11*ballad*flow+.18*hip*rock-.21*street*push+.19*modern*slow;
  p.hip[1]+=.089*disco*step+.053*ballad*flow-.082*hip*step+.060*street*cut;
  p.chest[0]=clip(p.chest[0]*(1-.42*ballad)-.23*disco*flow+.10*ballad*slow-.35*hip*rock+
   .36*street*push+.40*modern*air,-1.18,1.18);
  p.chest[1]+=hip*(.155+.089*down)+street*.068*cut+.14*modern*(1-lift)-.051*ballad;
  p.chest[2]+=.15*disco*flow-.092*ballad*flow-.13*hip*step+.114*street*cut+.30*modern*slow;
  p.lean=clip(p.lean*.74+.125*disco*flow-.092*ballad*flow+.125*hip*rock+.12*street*push+.31*modern*slow,-.42,.42);
  p.head[0]=clip(.79*p.head[0]+.35*disco*flow-.17*ballad*rock+.23*hip*step+.38*street*push-.47*modern*slow,-1.04,1.04);
  p.head[1]+=-.09*disco+.08*ballad*slow+.144*hip*down-.105*modern*lift+.048*street*cut;
  p.head[2]+=.056*disco*step+.094*ballad*flow+.108*hip*rock-.095*street*cut+.161*modern*slow;
  for(let j=0;j<2;j++){
   const s=j?-1:1,arm=p.arms[j],f=p.feet[j];
   const n=floor((t-j)/2)*2+j,u=clip((t-n-1.04)/.96),arc=sin(PI*u)**2;
   // Style the airborne part of the step only. Contact points stay shared.
   f.y*=1-.61*ballad-.21*hip-.17*modern;
   f.pitch*=1-.62*ballad;
   f.knee+=s*(.018*hip+.072*disco-.091*street);
   f.x+=arc*s*(.044*disco+.063*hip-.036*street+.062*modern);
   f.z+=arc*(.056*disco*rock-.090*hip*step+.074*street*push+.112*modern*slow);
   f.yaw+=arc*s*(.22*disco+.31*hip-.18*street);
   // Each style shapes the moving upper arm, elbow and hand. The capture
   // stays present throughout and the independent band controls run last.
   const up=smooth(.5+.62*s*flow),reach=.5+.5*s*rock;
   const pop=.5+.5*s*cut,frame=.5+.5*s*push;
   const wave=beat*.25+s*1.19,open=.5+.5*sin(wave),pend=sin(beat*.5-.48*s);
   const d=[0,0,0],l=[0,0,0];let w=0;
   function steer(q,a,b){
    if(q<=0)return;
    const va=unit(a),vb=unit(b);
    for(let i=0;i<3;i++){d[i]+=q*va[i];l[i]+=q*vb[i]}w+=q;
   }
   // A diagonal point passes through a low, bent elbow on the opposite side.
   steer(disco*(.73+.1*abs(flow)),[s*(.44+.21*reach),mix(-.88,.72,up),.20+.23*(1-abs(flow))],
    [s*mix(-.72,.38,up),mix(-.12+.33*step,.94,up),.57-.33*up]);
   // Slower near-chest gestures open into a soft offering motion.
   steer(ballad*.84,[s*(.19+.25*reach),-.88+.19*pend,.28+.17*reach],
    [s*(-.62+.74*reach),.27+.59*pend,.56+.31*reach]);
   // Lower center of gravity, loose elbows and alternating forward pushes.
   const punch=smooth(.5+.53*s*step)*(.70+.30*energy);
   steer(hip*.75,[s*(.39-.16*punch),-.98+.71*punch,.08+.74*punch],
    [s*(-.51+.52*punch),-.37-.70*down+.92*punch,.56+.29*punch]);
   // Quick level changes alternate a face frame with a lateral hit.
   steer(street*.79,[s*(.62+.30*frame),-.77+.86*pop,.44-.19*frame],
    [s*(-.76+.98*frame),-.21+.98*frame+.34*pop,.52+.27*(1-pop)]);
   // Opposed, sustained arm arcs with a slight delay toward the wrist.
   steer(modern*.79,[s*(.64+.26*open),.98*sin(wave),.34+.31*cos(wave)],
    [s*(.65+.21*cos(wave)),1.14*sin(wave-.48),.36-.22*cos(wave)]);
   arm.d=unit(arm.d.map((v,k)=>v*(1-w)+d[k]));
   arm.l=unit(arm.l.map((v,k)=>v*(1-w)+l[k]));
   arm.hand=unit(blend(arm.hand,arm.l,.35+.42*modern+.27*disco));
   arm.lift=clip(.6*arm.lift+.034*disco*up+.017*hip*down+.025*street*pop+.032*modern*open,0,.067);
   arm.arc=modern;arm.point=disco*up;arm.relax=ballad+.59*modern;
  }
  p.style=mode;
 }
 return {create,names,notes,planner,apply,analyze};
})();

const Choreo=(()=>{
 const {min,max,abs,sin,cos,PI,exp,sqrt,floor}=Math,clip=(x,a=0,b=1)=>min(b,max(a,x)),ease=x=>(x=clip(x),x*x*(3-2*x)),mix=(x,y,u)=>x+(y-x)*u;
 const N=38,db=[],tracks=Captures.map(c=>Float32Array.from(new Int16Array(bytes(c.data).buffer),x=>x*.0001));
 const weights=[.9,.48,.85,.55,.45,.65,.32,.21,.25,3,...Array(2).fill([.53,.53,.53,.44,.44,.44,.06,.06,.06,.8,.9,.8,.06,.46]).flat()];
 function descriptor(a,i){
  const vec=new Float32Array(2*N);
  for(let k=0;k<N;k++){
   vec[k]=a[i+k]*weights[k];vec[k+N]=(a[i+k+N*3]-a[i+k-N*3])*weights[k]*.78;
  }return vec;
 }
 // Score motion energy, fast hand accents and vertical impulses independently.
 tracks.forEach((a,src)=>{
  for(let start=12;start<a.length/N-48;start+=4){
   let speed=0,hands=0,pulse=0;
   for(let j=0;j<30;j+=2){
    const f=(start+j)*N,d=k=>a[f+k+2*N]-a[f+k-2*N];
    speed+=abs(d(2))+abs(d(0))+abs(d(19))+abs(d(33));
    pulse=max(pulse,abs(d(9))*7+abs(d(20)-d(34))*3+abs(d(1)));
    for(const i of [10,24]){
     const v=Math.hypot(d(i)+d(i+3),d(i+1)+d(i+4),d(i+2)+d(i+5));
     hands=max(hands,v);speed+=v*.36;
    }
   }
   db.push({src,start,first:descriptor(a,start*N),last:descriptor(a,(start+30)*N),speed,hands,pulse});
  }
 });
 for(const k of ['speed','hands','pulse']){
  const sorted=db.map(c=>c[k]).sort((a,b)=>a-b);
  for(const c of db)c[k]=sorted.indexOf(c[k])/db.length;
 }
 function demo(t){
  const u=t-floor(t),phase=(u+.5)%1;
  const cycle=(t%16+16)%16,e=.54+.23*sin(t*.33)+.13*cos(t*.81);
  const k=exp(-6*u)*(.72+.23*cos(t*PI)),a=exp(-8*phase)*.7;
  const bump=(x,w)=>abs(x)<w?.5+.5*cos(PI*x/w):0;
  const flow=.54+.23*sin((t-.1)*.33)+.13*cos((t-.1)*.81);
  return [e,k,a,bump(cycle-4,.23),.44*bump(u-.56,.23),
   .83*bump(cycle-8.21,.65)-.32*bump(cycle-8.87,.52),flow,
   (.72+.23*cos(t*PI))*bump((u+.35)%1-.48,.35),.49*bump(u-.59,.30),
   .78*bump(cycle-12.57,.64)*sin(PI*(cycle-12.57)*2.9),
   .90*bump((u+.45)%1-.47,.45),.34+.32*cos(PI*t),.43+.39*sin(PI*t*.50),
   .8*bump(u-.33,.33),.74*bump(u-.57,.26),.69*bump((u+.09)%.5-.25,.24)];
 }
 function matcher({bpm=112,offset=0,seed=1,read=null,gains=[1,1,1],fx=[1,1,1,1],limbs=null,style=null,smooth=null}={}){
  const route=[],targets=new Map(),beatSec=60/bpm;
  const music=t=>read?read(t*beatSec+offset):demo(t);
  const styleAt=style?Styles.planner(style,music,bpm,gains):null;
  function choose(n){
   let energy=0,kick=0,attack=0,peak=0,burst=0,sweep=0;
   for(let j=0;j<40;j++){
    const [e,k,h,p,a,w]=music(n*2+j/20);peak=max(peak,p);burst=max(burst,a);sweep=max(sweep,abs(w));energy+=e/40;kick+=clip(k)/40;attack+=clip(h)/40;
   }
   energy=clip(((energy-.24)*1.38+.24*sweep*fx[2])*gains[0],.05,1);
   kick=clip((kick*2.78+.35*peak*fx[0])*gains[1]);attack=clip((attack*2.85+.35*burst*fx[1])*gains[2]);
   const prev=route[n-1];let chosen,lowest=Infinity;
   let s=((n+1)*1733551+seed*1299827)>>>0;
   for(const c of db){
    s=(Math.imul(s,1664525)+1013904223)>>>0;
    let cost=2.3*(energy-c.speed)**2+.78*(kick-c.pulse)**2+.92*(attack-c.hands)**2+.43*s/4294967296;
    if(prev){
     const cont=c.src===prev.src&&abs(c.start-prev.start-30)<=2;
     if(cont)cost-=.075;
     for(let j=max(0,n-7);j<n;j++)if(c.src===route[j].src){
      const delta=abs(c.start-route[j].start);
      cost+=delta<26?3:delta<65&&!cont?.32:.035;
     }
     if(cost>=lowest)continue;
     let diff=0;for(let j=0;j<2*N;j++)diff+=(prev.last[j]-c.first[j])**2;
     cost+=diff*.47;
    }
    if(cost<lowest){lowest=cost;chosen=c}
   }
   return chosen;
  }
  function raw(t){
   const n=max(0,floor((t+.4)/2));
   while(route.length<=n)route.push(choose(route.length));
   const readAt=j=>{
    const c=route[j],a=tracks[c.src],x=clip(c.start+(t-j*2)*15,0,a.length/N-1.001);
    const i=floor(x)*N,v=new Float32Array(N);
    for(let k=0;k<N;k++)v[k]=mix(a[i+k],a[i+N+k],x%1);
    return v;
   };
   let v=readAt(n);
   if(n>0&&t<n*2+.4){
    const p=readAt(n-1),u=ease((t-n*2+.4)/.8);
    for(let k=0;k<N;k++)v[k]=mix(p[k],v[k],u);
   }
   return v;
  }
  // Alternating world-space contacts persist across clip boundaries.
  function target(n){
   if(targets.has(n))return targets.get(n);
   const s=n%2===0?1:-1,i=s===1?19:33,v=raw(n),e=clip(music(n)[0]*gains[0]);
   const w=clip(.113+(.035+.065*e)*sin(n*1.37)+.59*(s*v[i]-.091),.081,.239);
   let f=[s*w,clip(.59*v[i+2]+.061*sin(n*1.03),-.166,.143),clip(.11*s+v[i+3]*.46,-.44,.44)];
   targets.set(n,f);return f;
  }
  // The song was analyzed offline. A foot in flight can consult its landing
  // beat, even after a seek. A half-beat accent never drags a support foot.
  const stompAt=n=>clip((music(n)[3]||0)*gains[1]*fx[0],0,1.22);
  const bell=(x,width)=>abs(x)<width?.5+.5*cos(PI*x/width):0;
  function pose(t){
   const v=raw(t),[E,K,H,shock,attack,sw,drive,low,high,turn]=music(t);
   const energy=clip(drive*gains[0],0,1.42),kick=clip(low*gains[1]*1.62,0,1.38);
   const hit=clip(high*gains[2]*1.54,0,1.32);
   const snap=clip(attack*gains[2]*fx[1],-.32,1.18);
   const swing=clip(sw*gains[0]*fx[2],-1.24,1.24);
   const shake=clip(turn*fx[3]*max(gains[0],gains[2],gains[1]),-1.27,1.27);
   const beat=floor(t+.5),phase=t-beat,stomp=stompAt(beat);
   const landing=stomp*bell(phase-.105,.275),prep=stomp*bell(phase+.27,.222);
   const feet=[],arms=[],power=.44+.83*energy;
   const sway=sin(PI*(t+.16)),bounce=.5+.5*cos(2*PI*(t-.13));
   const trail=clip(music(t-.048/beatSec)[5]*gains[0]*fx[2],-1.22,1.22);
   for(let j=0;j<2;j++){
    const s=j?-1:1,i=10+j*14,n=floor((t-j)/2)*2+j,u=clip((t-n-1.04)/.96);
    const a=target(n),b=target(n+2),r=ease(u),lift=sin(PI*u)**2;
    // The knee leads the stomp. Leave the shoe high until the last third of
    // the step, then descend rapidly and flatten the sole before contact.
    const force=stompAt(n+2),arc=ease(u/.65)*(1-ease((u-.65)/.35));
    feet.push({x:mix(a[0],b[0],r)+s*.024*lift,z:mix(a[1],b[1],r)+.052*lift+.035*force*arc,
     y:lift*(.021+.063*energy+clip(v[i+10]+.789,0,.093)*.62)+.151*force*arc,
     yaw:mix(a[2],b[2],r),pitch:lift*(.15+.17*energy+.16*cos(u*PI))+.096*force*arc,
     knee:clip((v[i+13]-v[i+9])*.98+s*.07,-.3,.30)});
    const d=Array.from(v.slice(i,i+3)),l=Array.from(v.slice(i+3,i+6));
    const sharp=snap*(.72+s*.27*cos(t*PI));
    d[0]=s*max(.108,s*d[0]*power+.14*hit+.24*sharp+.13*landing);
    d[1]-=.83*(1-power)+.105*kick+.14*landing-.12*sharp;d[2]+=.094*hit+.09*sharp;
    l[1]+=.29*hit-.31*(1-power)+.28*sharp;l[2]+=.083*kick+.15*sharp;
    // Drive the shoulder first and let the forearm follow the sweep.
    function sweepArm(axis,angle,yaw){
     const [x,y,z]=axis,X=x*cos(angle)-y*sin(angle);
     axis[0]=X*cos(yaw)+z*sin(yaw);axis[1]=x*sin(angle)+y*cos(angle);
     axis[2]=z*cos(yaw)-X*sin(yaw);
    }
    d[0]+=.38*s*abs(swing);d[2]+=.22*abs(swing);
    sweepArm(d,.79*swing,-.26*swing);
    sweepArm(l,.91*trail,-.35*trail);
    d[0]=s*max(.132,s*d[0]);
    // Give an inward wrist a path in front of the rib cage when the
    // upper arm falls beside the torso, avoiding a reversed elbow bend.
    const beside=ease((-d[1]-.29)/.45)*ease((.66-abs(d[0]))/.44);
    const inward=ease((.28-s*l[0])/.46);
    l[2]+=beside*inward*ease((l[1]-.08)/.42)*max(0,.37-.69*d[2]-l[2]);
    arms.push({d,l,hand:Array.from(v.slice(i+6,i+9)),lift:clip(hit*.021+sharp*.023+max(0,d[1])*.036,0,.061)});
   }
   const x=clip(-.21*(v[19]+v[33])+.069*sway*power+.037*swing-(beat%2?-1:1)*.039*prep,-.141,.141);
   const z=clip(-.103*(v[21]+v[35])-.017*kick-.019*landing,-.083,.05);
   return {x,z,drop:clip(.019+clip(v[9],-.012,.11)*.65+.045*kick+bounce*(.008+.030*energy)+.066*landing-.022*prep,.012,.224),
    hip:[v[0]*power+.099*sway-.15*swing,v[1]+sway*.047-.057*swing],
    chest:[clip(v[2]*power-.073*sway-.43*swing,-1.19,1.19),.77*v[4]+.10*kick+.14*landing,clip(v[3]*power+.24*swing+.055*snap*sway,-.61,.61)],
    lean:clip(v[5]+.20*swing,-.48,.48),
    head:[clip(v[6]*.73-.22*trail+.414*shake,-1.06,1.06),clip((v[7]-.21)*.64,-.31,.29)+.13*kick+.088*hit+.073*landing,
     clip(v[8]*.77+.098*trail+.095*shake+.04*snap,-.48,.48)],
    arms,feet,hit,energy,levels:[K,H,E],events:[max(prep,landing),abs(snap),abs(swing),abs(shake)]};
  }
  // Apply a symmetric, short directional filter to damp fast wrist reversals
  // without retiming the beat clock or compromising exact contact points.
  function layer(t,poses){
   const p=poses[2];
   const directions=[];
   for(let j=0;j<2;j++)for(const name of ['d','l','hand']){
    const out=[0,0,0];
    for(let k=0;k<5;k++){
     const v=poses[k].arms[j][name],w=[1,4,6,4,1][k]/max(.3,Math.hypot(...v));
     for(let m=0;m<3;m++)out[m]+=w*v[m]/16;
    }
    directions.push(out);
   }
   const result={...p,arms:p.arms.map((a,j)=>({...a,d:directions[j*3],l:directions[j*3+1],hand:directions[j*3+2]}))};
   if(styleAt)Styles.apply(result,t,styleAt(t));
   if(limbs?.enabled)LimbMix.apply(result,t,beatSec,music,limbs);
   return result;
  }
  // A symmetric window over the completed motion catches impulses from
  // any source. Shared input poses keep the look-ahead affordable.
  function sample(t){
   const amount=smooth?.value||0,h=.035/beatSec,n=amount?4:0;
   const inputs=Array.from({length:5+n*2},(_,k)=>pose(t+(k-n-2)*h));
   if(!n)return layer(t,inputs);
   const seq=Array.from({length:9},(_,k)=>layer(t+(k-4)*h,inputs.slice(k,k+5)));
   const p=seq[4],weights=[1,4,10,16,19,16,10,4,1];
   function soften(values,key,tolerance,factor=1){
    const x=values[4][key];if(x==null)return;
    let sum=0,peak=0;
    for(let i=0;i<9;i++){
     const y=values[i][key]??0;sum+=weights[i]*y;
     if(i)peak=max(peak,abs(y-(values[i-1][key]??0)));
    }
    const k=peak/tolerance;
    values[4][key]=mix(x,sum/81,min(1,amount*factor*(.58+.60*k*k/(1+k*k))));
   }
   for(const key of ['x','z','drop','lean','hit'])soften(seq,key,key==='hit'?.13:.013);
   for(const key of ['hip','head','chest']){
    const v=seq.map(q=>q[key]);for(let i=0;i<v[4].length;i++)soften(v,i,.05);
   }
   for(let j=0;j<2;j++){
    const a=seq.map(q=>q.arms[j]),f=seq.map(q=>q.feet[j]);
    for(const key of ['d','l','hand']){
     const v=a.map(q=>q[key]);for(let i=0;i<3;i++)soften(v,i,.064);
    }
    for(const key of ['flex','flick','raise','lift','arc','relax','point'])soften(a,key,key==='lift'?.004:.089);
    soften(f,'knee',.045);
    // Zero velocity and zero displacement at either end of swing.
    const u=clip((t-2*floor((t-j)/2)-j-1.04)/.96);
    const gate=sin(PI*u)**2;
    if(gate>1.e-8)for(const key of ['x','y','z','yaw','pitch'])soften(f,key,.021,gate*.83);
   }
   return p;
  }
  sample.styleAt=styleAt;sample.route=route;
  sample.shuffle=(t,newSeed)=>{seed=newSeed;const n=max(0,floor((t+.45)/2)+1);route.splice(n);for(const k of targets.keys())if(k>=n*2+1)targets.delete(k)};
  return sample;
 }
 return {matcher,ease};
})();

// Live transport layer. All transitions happen before inverse kinematics,
// so the upper and lower segments retain their anatomical lengths.
const Posture=(()=>{
 function rest(){
  const arms=[],feet=[];
  for(const s of [1,-1]){
   arms.push({d:[s*.252,-.966,-.032],l:[s*.123,-.972,.207],hand:[s*.049,-.994,.097],lift:0,
     raise:0,flex:0,flick:0,point:0,arc:0,relax:.5});
   feet.push({x:s*.108,y:0,z:s*.009,knee:.018*s,yaw:s*.104,pitch:0});
  }
  return {x:0,z:.006,drop:.006,hip:[0,0],lean:0,chest:[0,0,0],head:[0,.029,0],
    arms,feet,hit:0,energy:0,events:[0,0,0,0],levels:[0,0,0],limbLevels:[0,0,0,0,0,0]};
 }
 function blend(a,b,k){
  if(k>=1)return b;if(k<=0)return a;
  const scalar=(x=0,y=0)=>x+(y-x)*k;
  function combine(x,y,keys){
   const p={...y};for(const key of keys)p[key]=scalar(x[key],y[key]);return p;
  }
  const p=combine(a,b,['x','z','drop','lean','hit','energy']);
  for(const name of ['hip','chest','head'])p[name]=a[name].map((x,j)=>scalar(x,b[name][j]));
  p.feet=a.feet.map((x,j)=>combine(x,b.feet[j],['x','y','z','knee','yaw','pitch']));
  p.arms=a.arms.map((x,j)=>{
   const y=b.arms[j],out=combine(x,y,['lift','raise','flex','flick','point','arc','relax']);
   for(const key of ['d','l','hand']){
    const v=x[key],u=y[key],d=v.map((z,m)=>scalar(z,u[m]));
    // Use a lateral arc for overhead reaches, avoiding a reversal at the shoulder.
    const sweep=4*k*(1-k)*Math.max(0,-(u[0]*v[0]+u[1]*v[1]+u[2]*v[2]));
    d[0]+=(j?-1:1)*sweep*(key==='d'?.83:.56);d[2]+=.35*sweep;
    const len=Math.hypot(...d);
    out[key]=len>.03?d.map(x=>x/len):[j?-.3:.3,-.8,.5];
   }
   return out;
  });
  return p;
 }
 return {rest,blend};
})();
