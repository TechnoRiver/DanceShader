// Run "node test-limbs.cjs" without a browser. Test tones never leave memory.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const code=['anatomy','captures','music','motion','figure'].map(k=>fs.readFileSync(path.join(__dirname,k+'.js'),'utf8')).join('\n');
const {an,read,C,F,L}=Function(code+';return {an:analyseMusic,read:readFeatures,C:Choreo,F:Figure,L:LimbMix}')();
const rate=48000,tones=[70,185,440,1250,3610,8200];
const pcm=Float32Array.from({length:6*rate},(_,i)=>{
 const t=i/rate,f=t%1;
 return Math.sin(2*Math.PI*t*tones[Math.floor(t)])*.4*(f>.15&&f<.85);
});
const audio=an(pcm,rate);
for(let i=0;i<6;i++){
 const signal=read(audio,6,i+.52).slice(10);
 console.log(tones[i]+' Hz',signal.map(x=>x.toFixed(2)).join(' '));
 assert(signal[i]>.23);assert(signal.every((x,j)=>j===i||x<.08));
}
const fixed={read:()=>[.55,.28,.32,0,0,0,.55,.28,.32,0,1,1,1,1,1,1],bpm:120};
const plain=C.matcher(fixed),limbs=L.create(),routed=C.matcher({...fixed,limbs});
for(let j=0;j<120;j++)assert.deepEqual(plain(j/10),routed(j/10));
limbs.enabled=true;
const diff=(a,b)=>Math.max(...a.flat().map((v,i)=>Math.abs(v-b.flat()[i])));
for(let k=0;k<6;k++){
 limbs.gain.fill(0);limbs.gain[k]=1;
 let peak=0;
 for(let i=0;i<180;i++){
  const t=i/30,r=F.rig(plain(t),t),x=F.rig(routed(t),t);
  const joint=[15,16,17,1,2,3][k];
  peak=Math.max(peak,diff(x.A[joint],r.A[joint]));
  assert(x.P.flat().every(Number.isFinite));
  if(k===2)assert.equal(diff(x.P[17],r.P[17]),0);
  if(k===1)assert.equal(diff(x.P[16],r.P[16]),0);
 }
 console.log(L.parts[k],peak.toFixed(3));assert(peak>.04);
}
limbs.gain.fill(1.75);
for(let b=0;b<64;b++){
 const j=b%2,i=j?8:3;
 const c=F.rig(routed(b),b);
 for(let step=1;step<=12;step++){
  const t=b+step/12,q=F.rig(routed(t),t);
  assert.deepEqual(q.P[i],c.P[i]);assert.deepEqual(q.A[i],c.A[i]);assert.deepEqual(q.P[i+1],c.P[i+1]);
 }
}
limbs.source.fill('off');
for(let i=0;i<90;i++){
 const t=i/10;
 assert.deepEqual(F.rig(plain(t),t).P,F.rig(routed(t),t).P);
}
console.log('All six bands and joint groups, disabled mode and 64 stance intervals passed.');
