// No test dependencies. Run with node test-styles.cjs.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const code=['anatomy','captures','music','motion','figure'].map(k=>fs.readFileSync(path.join(__dirname,k+'.js'),'utf8')).join('\n');
const {C,F,L,T}=Function(code+';return {C:Choreo,F:Figure,L:LimbMix,T:Styles}')();
const style=T.create(),limbs=L.create(true);
assert(!style.auto&&style.id===0);
assert.deepEqual(limbs.source,['beat','bass','high','low','mid','high']);
assert.deepEqual(limbs.gain,[1.35,1,1,1.31,1,1]);
const motions=[];
for(let i=0;i<5;i++){
 style.id=i;
 const sample=C.matcher({bpm:120,style,limbs});
 let prev,peak=0,turns=0;const motion=[];
 for(let j=0;j<480;j++){
  const t=j/30,p=sample(t),r=F.rig(p,t);
  assert.equal(p.style.id,i);
  assert(r.P.flat().every(Number.isFinite));
  if(j%30===0){
   const k=j/30%2?8:3;
   const b=F.rig(sample(t+.99),t+.99);
   for(const n of [k,k+1]){
    assert.deepEqual(r.P[n],b.P[n]);assert.deepEqual(r.A[n],b.A[n]);
   }
  }
  if(prev)for(const k of [17,44]){
   peak=Math.max(peak,60*Math.hypot(...r.P[k].map((x,l)=>x-prev.P[k][l])));
   const trace=r.A[k].reduce((s,a,m)=>s+a.reduce((q,x,l)=>q+x*prev.A[k][m][l],0),0);
   if(trace<1)turns++;
  }
  motion.push(...r.P[17],...r.P[44]);prev=r;
 }
 console.log(T.names[i],'max wrist speed',peak.toFixed(2),'large wrist changes',turns);
 for(const m of motions)assert(Math.sqrt(m.reduce((s,x,j)=>s+(x-motion[j])**2,0)/m.length)>.07);
 motions.push(motion);
}
function signal(i,t){
 const [E,K,H,D,A]=[[.88,.26,.4,.5,.24],[.2,.05,.05,.1,.1],[.84,.45,.19,.68,.13],[.78,.26,.51,.18,.56],[.54,.09,.16,.2,.12]][i];
 return [E,K*(i===0?(t%1<.3?3:0):1),H,0,A,i===4?.29:0,0,0,0,0,D,D,.2,.2,A,.3];
}
for(let i=0;i<5;i++)assert.equal(T.analyze(t=>signal(i,t),[120,80,102,143,96][i],0,8).id,i);
style.auto=true;style.span=4;
const sample=C.matcher({style,limbs,bpm:120,read:t=>signal(Math.floor(Math.max(0,t)/2)%5,t*2)});
const trace=Array.from({length:5},(_,i)=>sample.styleAt(i*4+.5).id);
assert(new Set(trace).size>=4);
for(let t=4;t<40;t+=4){
 const before=sample.styleAt(t-.0001),after=sample.styleAt(t+.0001);
 assert(before.weights.every((w,i)=>Math.abs(after.weights[i]-w)<.00001));
}
const ref=sample(12.6);sample(57);sample(1);assert.deepEqual(sample(12.6),ref);
console.log('Passed styles, phrase selection, contact, transition continuity and seeking.');

const sensitivity=[1,1,1],pick=T.planner(style,t=>signal(0,t),120,sensitivity);
assert.equal(pick(0).id,0);
sensitivity.fill(0);
assert.equal(pick(0).id,1);
console.log('Style weights respond to changes in signal gain.');
