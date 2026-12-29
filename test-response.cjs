// Optional regression checks. Run with Node, no packages needed.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const src=['music','captures','motion'].map(k=>fs.readFileSync(path.join(__dirname,k+'.js'),'utf8')).join('\n');
const {an,read,C}=Function(src+';return {an:analyseMusic,read:readFeatures,C:Choreo}')();
for(const type of ['silence','steady','bass','treble','jump']){
 const sr=24000,x=Float32Array.from({length:sr*3},(_,i)=>{
   const time=i/sr;
   if(type==='silence')return 0;
   const v=type==='steady'?.35:type==='jump'?(time>1.5?.58:.05):(time>=1.5&&time<1.58?.5:0);
   return v*Math.sin(2*Math.PI*time*({treble:6100,bass:70}[type]||540))
 });
 const z=an(x,sr);const score=['pulse','accent','sweep','shake'].map(k=>Math.max(...z[k].slice(50,250).map(Math.abs)));
 console.log(type,score.map(x=>+x.toFixed(2)));
 if(type==='silence'||type==='steady')assert(Math.max(...score)<.01)
 if(type==='bass')assert(score[0]>.5&&score[1]<.1&&score[2]<.1)
 if(type==='treble')assert(score[1]>.5&&score[0]<.1&&score[2]<.1)
 if(type==='jump')assert(score[2]>.55)
}
// Isolate the pose controller from audio decoding for a beat at 2 seconds.
const signal=s=>[.6,.3,.4,Math.abs(s-2)<.02?1:0,.83,.76,.65,.25,.44,.84];
const move=C.matcher({bpm:120,read:signal}),off=C.matcher({bpm:120,read:signal,fx:[0,0,0,0]});
const height=s=>s(3.68).feet[0].y;
assert(height(move)>height(off)+.12);
assert(move(4).feet[0].y===0);
assert(move(4).events.every(x=>x>.01));
assert(off(4).events.every(x=>x===0));
for(let b=0;b<60;b++){
 const a=move(b).feet[b%2],p=move(b+.999).feet[b%2];
 assert(a.y===0&&p.y===0&&a.x===p.x&&a.z===p.z);
}
const reference=move(17.15);
move(2.5);move(78.5);
assert.deepEqual(move(17.15),reference);
console.log('Passed signal isolation, stomp height, effect controls, 60 planted steps and repeatable seeking.');
