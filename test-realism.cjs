// No test dependencies. Run with node test-realism.cjs.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const code=['anatomy','captures','music','motion','figure'].map(k=>fs.readFileSync(path.join(__dirname,k+'.js'),'utf8')).join('\n');
const {C,F,L,T}=Function(code+';return {C:Choreo,F:Figure,L:LimbMix,T:Styles}')();
// Deliberately abrupt 35-60 ms transients, high-frequency changes and
// simultaneous bass and energy jumps. No actual audio is required.
const read=seconds=>{
 const u=seconds-Math.floor(seconds);
 const bass=+(u<.06||u>.53&&u<.57),snap=+((u*8)%1<.3),energy=+(u>.43);
 return [energy,bass,snap,bass,snap,energy-.5,energy,bass,snap,snap-.5,
  bass,bass,energy,snap,snap,snap];
};
const cfg={bpm:120,style:T.create(),limbs:L.create(true),read};
const plain=C.matcher(cfg),soft=C.matcher({...cfg,smooth:{value:.85}});
const err=[0,0],count=480,hist=[[],[]];
let stance=0;
for(let n=0;n<count;n++){
 const t=n/30,poses=[plain(t),soft(t)];
 for(let j=0;j<2;j++){
  if(((t-j+2)%2)<=1.04){
   stance++;
   for(const k of ['x','y','z','yaw','pitch'])assert.equal(poses[0].feet[j][k],poses[1].feet[j][k]);
  }
  const r=F.rig(poses[j],t);
  const frame=[0,2,7,15,16,17,39,42,43,44].flatMap(k=>r.P[k]);
  const [a,b]=hist[j];
  if(n>1)for(let k=0;k<frame.length;k++)err[j]+=(a[k]-2*b[k]+frame[k])**2;
  hist[j]=[b,frame];
 }
}
console.log('Stance samples',stance,'change in RMS joint acceleration',((Math.sqrt(err[1]/err[0])-1)*100).toFixed(2)+'%');
assert(err[1]<err[0]);
const pose=soft(2.6);
soft(28);assert.deepEqual(soft(2.6),pose);
for(const subdiv of [false,true])for(const hair of [0,1])for(const dress of [0,1]){
 const opts={subdiv,hair,dress};
 F.reset();let g=F.build(pose,2.6,1,0,1,opts);
 const n=g.i.length/3;
 assert.equal(n,(subdiv?119624:35582)+dress*(subdiv?18432:4608)+hair*(subdiv?42560:7600));
 assert(g.i.every(x=>10*x<g.v.length));
 assert.equal(g.parts.reduce((s,a)=>s+a.count,0),g.i.length);
 console.log(opts,n);
 let sim;
 for(let j=1;j<=12;j++){
  const t=2.6+j/12;g=F.build(soft(t),t,1,j/24,1,opts);
  assert(!g.reindex);
  assert(g.v.every(Number.isFinite));
 }
 if(hair||dress){
  const same=g.v.slice(),p=soft(3.6);
  F.reset();
  const still=F.build(p,3.6,1,.5,0,opts);
  const start=g.i[g.parts[9].start]*10;
  const tail=same.slice(start);
  let changed=0;
  for(let k=0;k<tail.length;k+=10)changed+=Math.abs(still.v[same.length-tail.length+k]-tail[k])>.001;
  assert(changed>tail.length*.01);
 }
}
console.log('Subdivision, accessory combinations, dynamics, contact preservation and seek passed.');

// Check topology changes and wrap continuity on the animated skirt.
// Test the render levels in both directions to exercise the index cache.
const both={subdiv:true,dress:1,hair:1};
for(const [detail,expected,rate] of [[.62,131832,1],[.79,180616,2],[1,180616,2],[1.18,247736,3],[1,180616,2]]){
 const m=F.build(pose,2.6,detail,.1,1,both);
 assert.equal(m.i.length/3,expected);
 assert(m.v.every(Number.isFinite));
 const start=m.i[m.parts[9].start],cols=96*rate;
 for(let row=0;row<=24*rate;row++){
  const o=(start+row*(cols+1))*10;
  for(let j=0;j<6;j++)assert(Math.abs(m.v[o+j]-m.v[o+cols*10+j])<1e-5);
 }
}
console.log('All detail levels and skirt seams passed.');
