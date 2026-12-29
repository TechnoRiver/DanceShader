// No test dependencies. Run with node test-wind.cjs.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const code=['anatomy','captures','music','motion','figure'].map(k=>fs.readFileSync(path.join(__dirname,k+'.js'),'utf8')).join('\n');
const {C,F,L,T,P}=Function(code+';return {C:Choreo,F:Figure,L:LimbMix,T:Styles,P:Posture}')();
const rest=P.rest(),rig=F.rig(rest,0);
for(const a of rig.arms){
 assert(a.wrist[1]<rig.center[1]);
 assert(a.elbow[1]<a.shoulder[1]);
 assert(Math.abs(a.wrist[0])>.215);
}
for(const f of rest.feet)assert.equal(f.y,0);
const cfg={dress:1,hair:1,subdiv:true};
function frame(t,wind){
 F.reset();
 const g=F.build(rest,0,1,t,1,{...cfg,wind});
 assert(g.v.every(Number.isFinite));
 assert.deepEqual(g.r.P,rig.P);
 const v=g.v,sections=[[],[]];
 for(let j=0;j<v.length;j+=10){
  const id=v[j+8];if(id!==11&&id!==12)continue;
  sections[id-11].push([v[j],v[j+1],v[j+2],v[j+7]]);
 }
 return sections;
}
const a=frame(.36,0),b=frame(.36,1),c=frame(.36,-1),d=frame(1.03,1);
for(let k=0;k<2;k++){
 let up=0,down=0,change=0,n=0;
 for(let j=0;j<a[k].length;j++){
  const point=a[k][j];
  if(point[3]===0)assert.deepEqual(point,b[k][j]);
  if(point[3]<.84)continue;
  n++;up+=b[k][j][0]-point[0];down+=c[k][j][0]-point[0];
  change+=Math.abs(b[k][j][0]-d[k][j][0]);
 }
 console.log(k?'Hair':'Skirt', 'mean tip movement in cm', [up,down,change].map(x=>(x/n*100).toFixed(2)));
 assert(up/n>.01&&down/n<-.01&&change/n>.005);
}
assert.deepEqual(frame(.36,0),a);
const style=T.create();style.id=T.names.indexOf('Contemporary');
const sample=C.matcher({style,limbs:L.create(true),smooth:{value:.85}});
for(let i=0;i<=48;i++){
 const p=sample(i/12);
 const v=P.blend(rest,p,C.ease(i/48));
 if(!i)assert.deepEqual(v,rest);
 if(i===48)assert.deepEqual(v,p);
 assert(F.rig(v,i/12).P.flat().every(Number.isFinite));
}
console.log('Hands-down pose, fixed attachments, wind direction, gusts and transitions passed.');
