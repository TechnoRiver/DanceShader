// File-only music analysis. The worker receives mono PCM at the decoded rate.
// 100 Hz envelopes preserve transients while keeping the tempo search small.
function analyseMusic(x,rate){
 const n=Math.ceil(x.length*100/rate),arr=()=>new Float32Array(n),low=arr(),high=arr(),all=arr(),hits=arr(),energy=arr();
 const a=1-Math.exp(-2*Math.PI*158/rate),b=1-Math.exp(-2*Math.PI*2200/rate);
 let bass=0,mid=0,lp=0,j=0;
 for(let i=0;i<n;i++){
  let l=0,h=0,e=0,end=Math.min(x.length,Math.round((i+1)*rate/100)),start=j;
  for(;j<end;j++){
   const v=x[j];bass+=a*(v-bass);lp+=a*(bass-lp);mid+=b*(v-mid);
   l+=lp*lp;h+=(v-mid)**2;e+=v*v;
  }
  const len=Math.max(1,j-start);
  low[i]=Math.sqrt(l/len);high[i]=Math.sqrt(h/len);all[i]=Math.sqrt(e/len);
 }
 const quant=(v,p)=>v.slice().sort()[Math.floor(p*(n-1))]||.0001;
 function onsets(band){
  const out=arr(),gain=8/Math.max(.0003,quant(band,.98));let mean=0,pre=0;
  for(let i=0;i<n;i++){
   const v=Math.log1p(gain*band[i]);
   out[i]=Math.max(0,v-mean)*.37+Math.max(0,v-pre)*.63;
   pre=v;mean+=.26*(v-mean);
  }
  let max=0;for(const v of out)max=Math.max(v,max);
  const q=Math.max(.045,quant(out,.982),max*.31);
  for(let i=0;i<n;i++)out[i]=Math.min(1.45,out[i]/q);
  return out;
 }
 const kick=onsets(low),snap=onsets(high),wide=onsets(all);
 let slow=0,peak=0;
 for(let i=0;i<n;i++){
  hits[i]=kick[i]*.52+wide[i]*.28+snap[i]*.20;
  slow+=(all[i]-slow)*(all[i]>slow?.069:.028);energy[i]=slow;peak=Math.max(peak,slow);
 }
 const q=Math.max(peak*.5,quant(energy,.94),.0005);
 for(let i=0;i<n;i++)energy[i]=Math.min(1,energy[i]/q);
 // Compare normalized onsets at candidate beat and harmonic intervals.
 // Fractional offsets avoid snapping to the nearest 10 ms tempo bin.
 const ac=new Float64Array(325),N=Math.min(n,21000),mean=hits.subarray(0,N).reduce((a,b)=>a+b,0)/N;
 for(let d=1;d<ac.length;d++){
  let sum=0,aa=0,bb=0;
  for(let i=d;i<N;i++){
   const u=hits[i]-mean,v=hits[i-d]-mean;
   sum+=u*v;aa+=u*u;bb+=v*v;
  }
  ac[d]=sum/Math.sqrt(aa*bb+1e-9);
 }
 const at=d=>ac[Math.floor(d)]*(1-d%1)+ac[Math.ceil(d)]*(d%1);
 let best=0,bpm=112;
 for(let k=60;k<=180;k+=.1){
  const d=6000/k;
  const score=(at(d)+.46*at(2*d)+.245*at(3*d)+.11*at(d*.5))*(1-.14*Math.abs(Math.log2(k/115)));
  if(score>best){best=score;bpm=Math.round(k*10)/10}
 }
 // Longer intervals disambiguate tempo estimates that have almost the
 // same short-lag score. High-frequency clicks receive less weight here.
 const refined=new Map();
 function strength(lag){
  if(refined.has(lag))return refined.get(lag);
  let sum=0,n1=0,n2=0;
  for(let j=lag;j<N;j++){
   const a=kick[j]+.52*wide[j],b=kick[j-lag]+.52*wide[j-lag];
   sum+=a*b;n1+=a*a;n2+=b*b;
  }
  const value=sum/Math.sqrt(1e-10+n1*n2);refined.set(lag,value);return value;
 }
 function refine(initial){
  let top=-1,out=initial;
  const distance=6000/initial;
  const maxBeats=Math.min(64,Math.floor(.66*N/distance));
  let steps=[1,2,3,4,7,8,12,16,24,32,48,64].filter(k=>k<=maxBeats);
  for(let k=Math.max(60,initial*.984);k<=Math.min(180,initial*1.016);k+=.01){
   let score=0;
   for(let j of steps){
    const lag=j*6000/k,i=Math.floor(lag),a=lag-i;
    score+=(strength(i)*(1-a)+strength(i+1)*a)*(j===1?2:1);
   }
   if(score>top){top=score;out=k}
  }
  return Math.round(out*10)/10;
 }
 if(n>=175&&best>=.105){
  bpm=refine(bpm);
  if(bpm<=90){
   const half=3000/bpm;
   let score=0,base=0;
   for(let j of [1,3,5]){
    score+=strength(Math.round(j*half));base+=strength(Math.round((j+1)*half));
   }
   if(score>.73*base&&base>.85)bpm=refine(bpm*2);
  }
 }
 const confidence=Math.min(1,best/1.15);
 if(n<175||best<.105)bpm=112;
 let phase=0,top=-1,period=6000/bpm;
 // Align to the strongest repeating phase, with extra weight on the kick.
 for(let k=0;k<period;k++){
  let score=0;
  for(let i=k;i<Math.min(n,9000);i+=period){
   for(let j=-3;j<=3;j++){
    let u=Math.round(i)+j;
    if(u>=0&&u<n)score+=(hits[u]+.34*kick[u])*Math.exp(-j*j/6);
   }
  }
  if(score>top){top=score;phase=k}
 }
 if(n<175||best<.105)phase=0;
 // Score transients before stretching the onsets for the display. Short
 // differences measure the leading edge. The longer baseline rejects drones.
 const sat=x=>Math.max(0,Math.min(1,x)),range=(x,l,h)=>sat((x-l)/(h-l));
 function reference(v){
  let m=0;for(const x of v)m=Math.max(m,x);
  return Math.max(.0015,.61*m,quant(v,.986));
 }
 // Centered short-time Fourier transform. Normalize each band within this track.
 // Reuse bit reversal, twiddles, the Hann window and both work arrays.
 function spectrum(){
  let size=512;
  while(size<rate*.04&&size<4096)size*=2;
  const re=new Float32Array(size),im=new Float32Array(size),hann=new Float32Array(size);
  const rev=new Uint16Array(size),cs=new Float32Array(size/2),sn=new Float32Array(size/2);
  const split=Array.from({length:6},arr),splitRise=Array.from({length:6},arr),total=arr();
  const last=new Float32Array(size/2),bands=Array.from({length:4},arr),flux=Array.from({length:4},arr);
  for(let i=0;i<size;i++){
   const angle=2*Math.PI*i/size;
   rev[i]=(rev[i>>1]>>1)|((i&1)*(size>>1));
   hann[i]=.5-.5*Math.cos(angle);
   if(i<size/2){cs[i]=Math.cos(angle);sn[i]=-Math.sin(angle)}
  }
  for(let f=0;f<n;f++){
   const start=Math.round((f+.5)*rate/100)-size/2;
   for(let i=0;i<size;i++){
    const k=start+i;
    re[rev[i]]=(k<0||k>=x.length?0:x[k])*hann[i];
   }
   im.fill(0);
   for(let width=2;width<=size;width*=2){
    const half=width>>1,stride=size/width;
    for(let j=0;j<size;j+=width){
     for(let k=j,u=0;k<j+half;k++,u+=stride){
      const l=k+half,v=cs[u]*re[l]-sn[u]*im[l],w=sn[u]*re[l]+cs[u]*im[l];
      re[l]=re[k]-v;im[l]=im[k]-w;re[k]+=v;im[k]+=w;
     }
    }
   }
   for(let k=1;k<size/2;k++){
    const hz=k*rate/size;if(hz>12000)break;
    const band=hz<110?0:hz<280?1:hz<2200?2:3;
    const m=Math.sqrt(re[k]*re[k]+im[k]*im[k])*4/size;
    bands[band][f]+=m*m;
    const rise=Math.max(0,m-last[k]);flux[band][f]+=rise*rise;last[k]=m;
    const slot=hz<110?0:hz<280?1:hz<700?2:hz<2200?3:hz<5600?4:5;
    split[slot][f]+=m*m;splitRise[slot][f]+=rise*rise;
   }
  }
  // Keep physical power ratios before normalizing each band. Without
  // this test, low-level spectral leakage can impersonate a kick.
  const weight=arr(),brightness=arr(),midrange=arr();
  for(let i=0;i<n;i++){
   const bass=bands[0][i]+bands[1][i],sum=bass+bands[2][i]+bands[3][i]+1e-8;
   total[i]=Math.sqrt(sum);weight[i]=Math.sqrt(bass/sum);
   brightness[i]=Math.sqrt(bands[3][i]/sum);
   midrange[i]=Math.sqrt(bands[2][i]/sum);
  }
  for(const track of [...bands,...flux]){
   for(let i=0;i<n;i++)track[i]=Math.sqrt(track[i]);
   const normal=Math.max(.0015,reference(track));
   for(let i=0;i<n;i++)track[i]=Math.min(1.35,track[i]/normal);
  }
  return {bands,flux,weight,brightness,midrange,split,splitRise,total};
 }
 const {bands,flux,weight,brightness,midrange,split,splitRise,total}=spectrum();
 const bassRef=reference(low),mixRef=reference(all),hfRef=reference(high);
 function meanAt(v){
  const sum=new Float64Array(n+1);
  for(let i=0;i<n;i++)sum[i+1]=sum[i]+v[i];
  return (l,r)=>{
   l=Math.max(0,l);r=Math.min(n,r);
   return r<=l?0:(sum[r]-sum[l])/(r-l);
  };
 }
 const lf=meanAt(low),hf=meanAt(high),full=meanAt(all);
 const impact=arr(),edge=arr(),jump=arr();
 for(let i=0;i<n;i++){
  const bass=lf(i,i+5)/bassRef,drum=full(i,i+4)/mixRef;
  const hi=hf(i,i+3)/hfRef;
  const db=bass-lf(i-12,i-1)/bassRef,dd=drum-full(i-10,i-1)/mixRef;
  const dh=hi-hf(i-10,i-1)/hfRef;
  const lowShock=range(bass,.36,.97)*range(db,.09,.63)*(.53+.47*sat(kick[i]));
  const drumShock=range(drum,.50,1.05)*range(dd,.13,.65)*sat(wide[i])*(.68+.32*sat(snap[i]));
  const deep=Math.max(flux[0][i],.74*flux[1][i]),bright=Math.max(flux[3][i],.58*flux[2][i]);
  const spectralBass=range(deep,.19,.94)*range(Math.max(bands[0][i],.75*bands[1][i]),.24,.93)*range(bass,.06,.63);
  const broadband=range(.28*deep+.47*flux[2][i]+.25*bright,.32,.84)*range(drum,.21,.74);
  const bassGate=range(weight[i],.12,.50);
  const wideGate=range(midrange[i],.15,.38)*range(Math.max(weight[i],brightness[i]),.13,.34);
  impact[i]=Math.max(bassGate*(.70*lowShock+.30*spectralBass),wideGate*(.72*drumShock+.28*broadband),
    bassGate*.87*spectralBass,wideGate*.85*broadband);
  edge[i]=range(brightness[i],.037,.15)*Math.max(.78*range(dh,.07,.72)*range(hi,.13,.73)*(.48+.52*sat(snap[i])),range(bright,.29,1.02)*range(hi,.13,.68));
  if(i>=25&&i<n-25){
   const change=(full(i,i+26)-full(i-26,i))/q;
   // Require some persistence, so individual kick cycles do not fling both arms.
   const sustained=(full(i+5,i+40)-full(i-40,i-5))/q;
   const distant=(full(i+18,i+41)-full(i-41,i-18))/q;
   const near=(full(i,i+8)-full(i-8,i))/q;
   const contrast=Math.sign(change)*Math.min(Math.sign(change)*near,Math.sign(change)*distant);
   jump[i]=Math.sign(change)*range(Math.abs(change),.21,.69)*range(Math.sign(change)*sustained,.13,.56)
     *range(Math.sign(change)*contrast,.06,.25);
  }
 }
 function peaks(signal,threshold,gap){
  const candidates=[];
  for(let i=0;i<n;i++){
   const h=Math.abs(signal[i]);
   if(h>=threshold&&h>Math.abs(signal[i-1]||0)&&h>=Math.abs(signal[i+1]||0))candidates.push(i);
  }
  candidates.sort((a,b)=>Math.abs(signal[b])-Math.abs(signal[a]));
  const out=[],occupied=new Uint8Array(n);
  for(const i of candidates)if(!occupied[i]){
   out.push(i);occupied.fill(1,Math.max(0,i-gap),i+gap+1);
  }
  return out.sort((a,b)=>a-b);
 }
 // Reserve a few salient musical accents for a neck-led gesture. A raised
 // cosine envelope gives zero velocity at each end of the gesture.
 const shake=arr(),cue=arr();
 for(let i=0;i<n;i++)cue[i]=Math.max(.91*impact[i],.81*edge[i],Math.abs(jump[i]));
 const gap=Math.max(220,Math.round(period*5));
 let turn=1;
 for(const i of peaks(cue,.59,gap)){
  const length=Math.round(Math.max(48,Math.min(81,period*1.32)));
  if(i<14||i+length>=n)continue;
  const amount=(.53+.47*sat(cue[i]))*turn;
  for(let j=0;j<=length;j++){
   const u=j/length;
   shake[i+j-5]=amount*Math.sin(Math.PI*u)**2*Math.sin(3.6*Math.PI*u+.48);
  }
  turn*=-1;
 }
 const pulse=arr(),accent=arr(),sweep=arr();
 function bell(t,w){
  if(Math.abs(t)>=w)return 0;
  return .5+.5*Math.cos(Math.PI*t/w);
 }
 // A wind-up, a large rotation and a smaller, delayed return.
 let direction=1;
 for(const i of peaks(jump,.18,72)){
  const rise=jump[i]>0,amount=direction*Math.abs(jump[i])*(rise?1:-.81);
  if(rise)direction*=-1;
  for(let j=-29;j<=76;j++){
   const k=i+j;if(k<0||k>=n)continue;
   sweep[k]+=amount*(-.32*bell(j+11,18)+bell(j-15,27)-.31*bell(j-47,29));
  }
 }
 // Accent isolation protects the stance from double triggers. Keep off-grid
 // impulses in the body even when no footfall is close enough to reinforce.
 for(const i of peaks(impact,.28,58)){
  let previous=0;
  for(let j=Math.max(0,i-188);j<i-19;j++)previous=Math.max(previous,impact[j]);
  const surprise=range(impact[i]-previous,-.12,.25);
  const strength=range(impact[i],.23,.87)*(.42+.58*surprise);
  for(let j=-12;j<=12;j++)if(i+j>=0&&i+j<n)pulse[i+j]=strength*bell(j,13);
 }
 for(const i of peaks(edge,.13,16)){
  for(let j=-10;j<=22;j++)if(i+j>=0&&i+j<n){
   accent[i+j]+=edge[i]*(bell(j-3,13)-.25*bell(j-14,8));
  }
 }
 // Build continuous accents, with a short anticipatory rise and slower decay.
 for(let band of [kick,snap]){
  for(let i=1;i<n;i++)band[i]=Math.min(1,Math.max(band[i],band[i-1]*.906));
  for(let i=n-2;i>=0;i--)band[i]=Math.max(band[i],band[i+1]*.675);
 }
 // Offline 100 Hz damped tracking, including velocity feed-forward. Sampling
 // precomputed responses avoids integrating once per video frame or on seek.
 function track(signal,lead,frequency,damping,ff){
  const out=arr();let pos=0,velocity=0;
  for(let i=0;i<n;i++){
   const k=Math.min(n-1,i+lead),goal=signal[k];
   const slope=(signal[Math.min(n-1,k+3)]-signal[Math.max(0,k-3)])/.06;
   const accel=frequency*frequency*(goal-pos)+2*damping*frequency*(ff*slope-velocity);
   velocity+=.01*accel;pos+=.01*velocity;out[i]=Math.min(1.16,Math.max(0,pos));
  }
  return out;
 }
 // Use unnormalized power for leakage rejection. Each band then gets a
 // track-relative level, a positive spectral flux and a short damped release.
 const limbBands=split.map((energyBand,b)=>{
  const rises=splitRise[b],target=arr();
  for(let i=0;i<n;i++){
   energyBand[i]=Math.sqrt(energyBand[i]);
   rises[i]=Math.sqrt(rises[i]);
  }
  const ref=Math.max(.0015,reference(energyBand)),peak=Math.max(.0015,reference(rises));
  for(let i=0;i<n;i++){
   const proportion=energyBand[i]/Math.max(.002,total[i]);
   const gate=range(proportion,.019,.125);
   target[i]=gate*(.39*sat(energyBand[i]/ref)+.84*sat(rises[i]/peak));
  }
  // A short peak hold prevents fast percussion from disappearing between frames.
  for(let i=1;i<n;i++)target[i]=Math.max(target[i],target[i-1]*(b<3?.924:.873));
  return track(target,b<3?6:4,16+2.8*b,.81,.11);
 });
 return {limbBands,bpm,confidence,offset:phase/100,energy,kick,snap,pulse,accent,sweep,shake,
  flow:track(energy,13,11,.90,.18),thump:track(kick,4,22,.83,.19),strike:track(snap,4,26,.84,.23)};
}
function readFeatures(signals,duration,t){
 const x=((t%duration+duration)%duration)*100;
 const a=Math.min(signals.energy.length-1,Math.floor(x)),f=x-Math.floor(x);
 const lerp=v=>v[a]*(1-f)+v[Math.min(v.length-1,a+1)]*f;
 const {energy,kick,snap,pulse,accent,sweep,shake,flow,thump,strike}=signals;
 return [energy,kick,snap,pulse,accent,sweep,flow,thump,strike,shake,...signals.limbBands].map(lerp);
}
const Music=(()=>{
 let context,buffer,signals,source,origin=0,offset=0,worker,job=0;
 function stop(){
  if(source){offset=time();source.stop();source.disconnect();source=null}
 }
 function time(){return source?(context.currentTime-origin):offset}
 function play(){
  if(!buffer||source)return;
  context.resume().catch(()=>{});
  source=context.createBufferSource();source.buffer=buffer;source.loop=true;source.connect(context.destination);
  origin=context.currentTime-offset;source.start(0,offset%buffer.duration);
 }
 function seek(t,on){
  stop();offset=Math.max(0,t);if(on)play();
 }
 function clear(){
  job++;stop();if(worker)worker.terminate();worker=null;buffer=signals=null;offset=0;
 }
 async function load(file){
  clear();const id=job;
  context??=new AudioContext({sampleRate:48000});
  await context.resume();
  const sound=await context.decodeAudioData(await file.arrayBuffer());
  if(id!==job)return;
  const x=new Float32Array(sound.length);
  for(let c=0;c<sound.numberOfChannels;c++){
   const data=sound.getChannelData(c);
   for(let j=0;j<x.length;j++)x[j]+=data[j]/sound.numberOfChannels;
  }
  const code=analyseMusic.toString()+';onmessage=e=>postMessage(analyseMusic(e.data.x,e.data.rate));';
  const url=URL.createObjectURL(new Blob([code],{type:'text/javascript'}));
  const data=await new Promise((resolve,reject)=>{
   worker=new Worker(url);URL.revokeObjectURL(url);
   worker.onmessage=e=>resolve(e.data);worker.onerror=()=>reject(Error('Analysis failed.'));
   worker.postMessage({x,rate:sound.sampleRate},[x.buffer]);
  });
  if(id!==job)return;
  worker.terminate();worker=null;offset=0;buffer=sound;signals=data;return data;
 }
 function get(t){
  if(!signals)return null;
  return readFeatures(signals,buffer.duration,t);
 }
 return {load,clear,time,play,stop,seek,get,get pcm(){return buffer},get info(){return signals}};
})();
