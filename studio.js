(() => {
'use strict';
const $=id=>document.getElementById(id),canvas=$('canvas'),stage=$('stage'),bar=$('bar'),dialog=$('saveBox');
const clamp=(a,lo,hi)=>Math.min(hi,Math.max(lo,a)),sleep=ms=>new Promise(r=>setTimeout(r,ms));
const widths=[360,540,720,1080],options={scene:0,yaw:0,zoom:1};
let renderer,gl,seed=1,sample,engine;
const gains=[1,1,1],fx=[1,1,1,1];
const accents=['stomp','snap','swing','shake'];
const limbs=LimbMix.create(true);
const style=Styles.create();
const chips=Styles.names.map((name,i)=>{
 const b=document.createElement('button');b.textContent=name;
 b.title=Styles.notes[i]+' ('+(i+1)+')';b.onclick=()=>changeStyle(i,false);
 $('styles').append(b);return b;
});
function showStyle(mode){
 choose(chips,mode.id);
 $('single').setAttribute('aria-pressed',String(!style.auto));
 $('follow').setAttribute('aria-pressed',String(style.auto));
 $('phrase').hidden=!style.auto;
 $('styleNote').textContent=style.auto?Styles.names[mode.id]+' · '+mode.reason:mode.reason;
 $('playing').textContent=playing?Styles.names[mode.id]+(style.auto?' · Auto':''):'At rest';
}
function changeStyle(id,auto){
 if(!engine||busy||dialog.open)return;
 const prior=engine.styleAt(beat);
 style.id=id;style.auto=auto;style.span=Number($('phrase').value);
 style.fade=playing?{at:beat,from:prior.weights}:null;
 // Change the pose layer without restarting playback or shifting a foot target.
 sample=t=>engine(t);dirty=true;
 showStyle(engine.styleAt(beat));
}
$('single').onclick=()=>changeStyle(engine.styleAt(beat).id,false);
$('follow').onclick=()=>changeStyle(style.id,true);
$('phrase').onchange=()=>changeStyle(style.id,true);

function updateRouting(){
 limbs.enabled=$('split').checked;
 $('routing').hidden=!limbs.enabled;
 $('bandHint').hidden=limbs.enabled;
 // Invalidate the auto-framing bounds without rebuilding the dance timeline.
 if(engine)sample=t=>engine(t);
 dirty=true;
}
const routes=LimbMix.parts.map((name,i)=>{
 const row=document.createElement('div');
 row.className='routeRow';
 row.innerHTML='<div><label for="source'+i+'">'+name+'</label><i></i></div>'+
  '<select id="source'+i+'"></select><div class="level"><input type="range" min="0" max="175" value="100" id="gain'+i+'" aria-label="'+name+' strength"><output for="gain'+i+'"></output></div>';
 const sel=row.querySelector('select'),range=row.querySelector('input'),label=row.querySelector('output');
 for(const [key,title] of LimbMix.sources)sel.add(new Option(title,key));
 function change(){
  limbs.source[i]=sel.value;
  limbs.gain[i]=Number(range.value)*.01;
  fill(range);label.value=range.value+'%';
  range.disabled=sel.value==='off';
  sel.title=sel.selectedOptions[0].text;
  updateRouting();
 }
 sel.onchange=range.oninput=change;
 range.defaultValue=String(Math.round(100*limbs.gain[i]));
 range.ondblclick=()=>{range.value=range.defaultValue;change()};
 $('routeRows').append(row);
 return {sel,range,meter:row.querySelector('i')};
});
function resetBands(){
 const defaults=LimbMix.create();
 routes.forEach(({sel,range},i)=>{
  sel.value=defaults.source[i];range.value=Math.round(100*defaults.gain[i]);sel.onchange();
 });
}
$('resetBands').onclick=resetBands;
$('split').onchange=updateRouting;
const smooth={value:.85};
const rest=Posture.rest(),standingView={shift:0,fit:1.01};
let stageTime=0,prevTime=0,settleUntil=0,windLevel=0,change=null;
let shown=rest,lastView=standingView,phase=0;
function windGoal(){
 return $('wind').checked?+$('windDir').value*+$('windPower').value/100:0;
}
function airChanged(){
 $('windSettings').hidden=!$('wind').checked;
 $('windPowerVal').value=$('windPower').value+'%';fill($('windPower'));
 settleUntil=stageTime+1.15;dirty=true;
}
$('wind').onchange=$('windDir').onchange=$('windPower').oninput=airChanged;
$('windPower').ondblclick=()=>{$('windPower').value=65;airChanged()};

function character(){
 Figure.reset();dirty=true;
}
for(const id of ['dress','hair','subdiv'])$(id).onchange=character;
$('original').onclick=()=>{
 $('wind').checked=false;$('windPower').value=65;$('windDir').value=1;windLevel=0;airChanged();
 $('dress').value=$('hair').value='1';$('subdiv').checked=true;
 for(const k of ['physics','smoothing']){$(k).value=$(k).defaultValue;$(k).oninput()}
 character();
};
function rematch(){
 style.fade=null;
 engine=Choreo.matcher({bpm:tempo,seed,gains,fx,limbs,style,smooth,offset:(Music.info?.offset||0)+Number($('offset').value)*.001,read:Music.pcm?Music.get:null});
 sample=t=>engine(t);dirty=true;
}
let seconds=0,exportStart=0,resumeAfter=false,loading=false,loadJob=0;
let beat=0,tempo=112,playing=false,dirty=true,stamp=0,last=0,frames=0,quality=2,autoLevel=1,rate=0;
let busy=false,cancel=false,remain,software=false;
const swatches=['Linen','Sage','Twilight','Chroma green'].map((name,i)=>{
 const b=document.createElement('button');
 b.title=name;b.setAttribute('aria-label',name);
 b.style.background=['#e2dacf','#90a887','linear-gradient(135deg,#9784cc,#342e52)','#00ff00'][i];
 b.onclick=()=>backdrop(i);$('swatches').append(b);return b;
});
$('beats').innerHTML='<i></i>'.repeat(8);
function choose(list,i){list.forEach((b,j)=>{b.classList.toggle('on',i===j);b.setAttribute('aria-pressed',String(i===j))})}
function backdrop(i){options.scene=i;choose(swatches,i);dirty=true}
function label(){

 const tick=(8+Math.floor(beat)%8)%8;
 Array.from($('beats').children).forEach((el,j)=>el.classList.toggle('on',playing&&j===tick));
 $('readout').textContent='9:16  ·  '+canvas.width+' × '+canvas.height+(playing?(rate?'  ·  '+rate+' fps':'') :Music.pcm?'  ·  Paused':'  ·  Ready');
}
function play(on){
 if(on&&!Music.pcm){if(!loading)startDemo();return}
 if(playing!==on){
  change={from:shown,view:lastView,phase,start:stageTime,duration:on?.38:.55};
  settleUntil=stageTime+1.22;
 }
 playing=on;
 if(Music.pcm){if(on&&!dialog.open)Music.play();else Music.stop()}
 last=stamp=frames=0;dirty=true;
 $('play').setAttribute('aria-label',playing?'Pause':'Play');
 $('play').title=playing?'Pause (Space)':Music.pcm?'Resume (Space)':'Play Iron Vanguard (Space)';
 $('play').querySelector('use').setAttribute('href',playing?'#pauseIcon':'#playIcon');
}
function remix(){
 if(busy||dialog.open||!engine)return;
 engine.shuffle(beat,++seed);
 sample=t=>engine(t);
 $('shuffle').textContent='Remix '+seed+' ↻';
 dirty=true;
}
$('play').onclick=()=>play(!playing);
$('next').onclick=$('shuffle').onclick=remix;
function fill(el){el.style.setProperty('--fill',(el.value-el.min)/(el.max-el.min)*100+'%')}
function ranges(){
 const before=tempo;tempo=+$('bpm').value;if(tempo!==before){if(Music.pcm)beat=beatAt(Music.time());rematch()}options.yaw=+$('angle').value;options.zoom=+$('zoom').value/100;options.height=+$('height').value/100;
 $('heightVal').textContent=$('height').value+' cm'; fill($('height'));
 $('speed').textContent=tempo+' BPM';$('angleVal').textContent=options.yaw+'°';$('zoomVal').textContent=$('zoom').value+'%';
 ['bpm','angle','zoom'].forEach(k=>fill($(k)));dirty=true;
}
for(const key of ['angle','zoom','bpm','height']){
 $(key).oninput=()=>{if((key==='zoom'&&+$('zoom').value>100)||key==='height')$('fit').checked=false;ranges()};
 $(key).ondblclick=()=>{$(key).value=$(key).defaultValue;ranges()};
}
function home(){
 $('angle').value=0;$('zoom').value=100;$('height').value=84;$('fit').checked=true;ranges();
}
$('home').onclick=home;
$('fit').onchange=()=>{if($('fit').checked){$('zoom').value=100;$('height').value=84;}ranges()};
$('quality').onchange=()=>{
 quality=+$('quality').value;if(quality===-1)autoLevel=software?0:1;
 frames=stamp=rate=last=0;dirty=true;
};
function reset(){
 Object.assign(style,Styles.create());$('phrase').value=4;
 $('split').checked=true;resetBands();
 removeSong();seconds=0;Figure.reset();$('physics').value=100;$('physics').oninput();
 beat=0;seed=1;$('shuffle').textContent='Remix ↻';for(const k of ['kick','attack','energy','strength','offset',...accents]){$(k).value=$(k).defaultValue;$(k).oninput()}rematch();
 $('bpm').value=112;$('quality').value=2;$('original').onclick();$('quality').onchange();
 home();backdrop(0);play(false);change=null;shown=rest;lastView=standingView;phase=0;settleUntil=0;label();
}
$('reset').onclick=reset;
let drag=null;
canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);drag={x:e.clientX,a:options.yaw}};
canvas.onpointermove=e=>{
 if(!drag)return;
 const a=Math.round(drag.a-(e.clientX-drag.x)/canvas.clientWidth*192);
 $('angle').value=((a+180)%360+360)%360-180;ranges();
};
canvas.onlostpointercapture=canvas.onpointercancel=()=>drag=null;
canvas.onwheel=e=>{
 e.preventDefault();$('zoom').value=clamp(+$('zoom').value-Math.sign(e.deltaY)*4,80,340);$('zoom').oninput();
};
async function fullscreen(){
 if(document.fullscreenElement)return document.exitFullscreen();
 if(stage.classList.contains('wide'))return stage.classList.remove('wide');
 try{await stage.requestFullscreen()}catch{stage.classList.add('wide')}
}
canvas.ondblclick=()=>stage.classList.contains('wide')?stage.classList.remove('wide'):home();
$('full').onclick=fullscreen;
document.onkeydown=e=>{
 if(dialog.open||e.altKey||e.ctrlKey||e.metaKey)return;
 if(e.key==='Escape')stage.classList.remove('wide');
 if(e.target.tagName==='SELECT'||e.target.type==='file'||(e.target.tagName==='BUTTON'&&e.code==='Space'))return;
 if(e.code==='Space'&&e.target.type!=='checkbox'){e.preventDefault();if(!e.repeat)play(!playing)}
 if(/^[1-5]$/.test(e.key)&&!e.repeat&&e.target.tagName!=='INPUT')changeStyle(+e.key-1,false);
 if(e.code==='KeyR'&&!e.repeat)remix();
 if(e.code==='KeyF'&&!e.repeat)fullscreen();
};
document.onvisibilitychange=()=>{last=stamp=frames=0};
function beatAt(t){
 return (t-(Music.info?.offset||0)-Number($('offset').value)*.001)*tempo/60;
}
function meters(t){

 const pos=t%Music.pcm.duration;
 $('seek').value=pos;fill($('seek'));
 $('clock').value=Math.floor(pos/60)+':'+String(Math.floor(pos%60)).padStart(2,'0');

}
function removeSong(){
 loadJob++;loading=false;Music.clear();play(false);seconds=beat=0;$('deck').hidden=$('clearSong').hidden=true;
 $('file').value='';$('song').textContent='Demo · Iron Vanguard · 1:18';
 $('strength').value=100;$('strength').oninput();$('offset').value=0;$('offset').oninput();rematch();$('addSong').textContent='+ Add MP3';$('withAudio').checked=true;last=0;dirty=true;
}
function resetMotion(){
 style.fade=null;
 rematch();
 Figure.reset();dirty=true;
}
for(const name of ['smoothing','physics','strength','offset','energy','kick','attack',...accents]){
 const el=$(name);
 el.oninput=()=>{
  $(name+'Val').value=el.value+(name==='offset'?' ms':'%');
  fill(el);dirty=true;
  if(name==='offset'&&Music.pcm){beat=beatAt(Music.time());rematch()}
  if(['energy','kick','attack','strength',...accents].includes(name)){
   if(style.auto&&engine&&playing&&['energy','kick','attack','strength'].includes(name)){
    style.fade={at:beat,from:engine.styleAt(beat).weights};
   }
   limbs.master=+$('strength').value/100;
   accents.forEach((k,i)=>fx[i]=+$(k).value/100);
   ['energy','kick','attack'].forEach((k,i)=>gains[i]=+$(k).value*+$('strength').value/10000);
   if(engine){engine.shuffle(beat,seed);sample=t=>engine(t)}
  }
  if(name==='smoothing'){smooth.value=+el.value/100;if(engine)sample=t=>engine(t)}
  if(name==='physics'&&!playing)Figure.reset();
 };
 el.ondblclick=()=>{el.value=el.defaultValue;el.oninput()};
 el.oninput();
}
$('addSong').onclick=()=>$('file').click();
$('clearSong').onclick=removeSong;
$('file').onchange=()=>loadSong($('file').files[0]);
function startDemo(){
 if(loading)return;
 changeStyle(Styles.names.indexOf('Contemporary'),false);
 return loadSong(new File([bytes(Demo)],'Iron Vanguard.mp3',{type:'audio/mpeg'}));
}
$('demo').onclick=startDemo;
async function loadSong(f){
 if(!f)return;
 play(false);$('file').value='';
 const job=++loadJob;loading=true;
 $('song').textContent='Listening for the beat…';$('deck').hidden=true;$('clearSong').hidden=false;
 try{
  const wait=Music.load(f);rematch();const signal=await wait;
  if(job!==loadJob||!signal)return;
  $('song').textContent=f.name+' · '+(signal.confidence<.13?'Weak beat · set tempo manually':signal.bpm+' BPM detected');
  $('addSong').textContent='Replace';$('deck').hidden=false;$('seek').max=Music.pcm.duration;
  $('bpm').value=signal.bpm;$('offset').value=0;$('offset').oninput();
  $('strength').value=100;$('strength').oninput();ranges();
  seconds=0;beat=beatAt(0);resetMotion();play(true);
 }catch(e){
  if(job!==loadJob)return;
  removeSong();$('song').textContent='Could not read that track. Try a local MP3 or WAV.';
 }finally{if(job===loadJob)loading=false}
};
function seek(to){
 if(!Music.pcm)return;
 Music.seek(to,playing);seconds=to;beat=beatAt(to);resetMotion();meters(to);
}
$('seek').oninput=()=>seek(+$('seek').value);
$('rewind').onclick=()=>seek(0);

function camera(t,active){
 if(!active&&$('fit').checked)return standingView;
 let view=$('fit').checked?Framing(sample,t,options.yaw):{shift:0,fit:1.135};
 return view;
}
function draw(t,w,l,sec=seconds){
 // Video follows the selected track even when the user paused to line
 // up an export. PNG captures the current live posture.
 const still=busy&&$('format').value==='png';
 const active=!!Music.pcm&&(busy&&!still||playing);
 let view=still?lastView:camera(t,active);
 let pose=still?shown:active?sample(t):rest;
 let fingerPhase=still?phase:active?t:0;
 if(!busy){
  showStyle(active?pose.style:engine.styleAt(t));
  if(change){
   const k=Choreo.ease((stageTime-change.start)/change.duration);
   pose=Posture.blend(change.from,pose,k);
   // Finger curl is periodic over two beats. Take the short way
   // around its cycle when resuming far into the song.
   change.turns??=2*Math.round((fingerPhase-change.phase)/2);
   fingerPhase=change.phase+(fingerPhase-change.phase-change.turns)*k;
   if($('fit').checked)view={
    fit:change.view.fit+(view.fit-change.view.fit)*k,
    shift:change.view.shift+(view.shift-change.view.shift)*k
   };
   if(k>=1)change=null;
  }
  shown=pose;lastView=view;phase=fingerPhase;
 }
 if(pose.limbLevels){
  routes.forEach(({meter},i)=>meter.style.setProperty('--amount',Math.min(100,Math.round(pose.limbLevels[i]*100))+'%'));
  $('bandStatus').textContent=active?'Both sides · Beat-locked steps':'At rest · Waiting for playback';
 }
 const events=pose.events;
 document.querySelectorAll('.effects i').forEach((el,i)=>el.style.setProperty('--active',Math.min(1,events[i])));
 const strongest=Math.max(...events);
 $('cue').textContent=strongest>.32?['Stomp','Snap','Swing','Head shake'][events.indexOf(strongest)]:(active?'Tracking music':'At rest');
 document.querySelectorAll('.channels i').forEach((m,i)=>m.style.setProperty('--value',Math.min(100,Math.round(pose.levels[i]*100))+'%'));
 const live=!busy||still;
 renderer.draw(pose,fingerPhase,{...options,...view,w,level:l,seconds:live?stageTime:sec,
  openEyes:live&&!playing&&!windLevel&&!change,wind:live?windLevel:windGoal(),hair:+$('hair').value,dress:+$('dress').value,subdiv:$('subdiv').checked,physics:+$('physics').value/100});
}
function loop(now){
 const elapsed=prevTime?Math.min(.25,(now-prevTime)/1000):0;
 prevTime=now;
 const breeze=windGoal();
 if(!busy&&!dialog.open&&(dirty||playing||change||breeze||stageTime<settleUntil)&&!document.hidden){
  stageTime+=elapsed;
  windLevel+=(breeze-windLevel)*(1-Math.exp(-elapsed*7));
  if(Math.abs(windLevel-breeze)<.001)windLevel=breeze;
  if(Music.pcm){
   seconds=Music.time();beat=beatAt(seconds);meters(seconds);
  }
  last=now;
  const l=quality<0?autoLevel:quality;
  const width=quality<0&&l===0&&software?234:widths[l];
  draw(beat,width,l);dirty=false;$('loading').hidden=true;
  if(playing||breeze){
   if(!stamp){stamp=now;frames=0}
   frames++;
   if(now-stamp>1650){
    rate=Math.round((frames-1)*1000/(now-stamp));
    if(quality<0){
     if(rate<22)autoLevel=Math.max(autoLevel-1,0);
     if(rate>48)autoLevel=Math.min(autoLevel+1,2);
    }
    frames=1;stamp=now;
   }
  }
  label();
 }
 requestAnimationFrame(loop);
}
$('export').onclick=()=>{if(!renderer||loading)return;resumeAfter=playing;Music.stop();
 if(Music.pcm){seconds=Music.time();beat=beatAt(seconds)}
 exportStart=seconds;$('format').onchange();$('again').hidden=true;$('message').textContent='';dialog.showModal()};
dialog.onclose=()=>{Figure.reset();if(resumeAfter)Music.play();last=frames=stamp=0;dirty=true};
$('format').onchange=()=>{
 const png=$('format').value==='png';dialog.querySelectorAll('.video').forEach(el=>el.hidden=png);
 $('audioRow').hidden=png||!Music.pcm;
 $('save').textContent='Render '+$('format').value.toUpperCase();
 $('note').textContent=png?'Save a clean image of the current pose.':Music.pcm?'Renders the dance from the playhead, even when paused. Keep this tab open.':'Exports the resting character. Enable Wind for movement, or play a track to export a dance.';
 $('again').hidden=true;$('message').textContent='';
};
$('format').onchange();
function saveFile(blob,type){
 if(!blob)throw Error('Could not encode the frame.');
 if(remain)URL.revokeObjectURL(remain);
 const a=$('again');a.href=remain=URL.createObjectURL(blob);a.download='DanceShader-v3.6.'+type;
 a.hidden=false;a.click();$('message').textContent='Ready · '+(blob.size/1048576).toFixed(2)+' MB';
}
function check(){
 if(cancel)throw Error('Cancelled.');
 if(gl.isContextLost())throw Error('Graphics context lost. Reload and choose a lower resolution.');
}
async function renderFrame(w,t,index,total){
 check();draw(t,w,widths.indexOf(w),exportStart+index/(+$('fps').value));gl.flush();
 bar.value=(index+1)/total;$('message').textContent='Rendering '+(index+1)+' / '+total;
 await sleep(0);check();
 if(gl.getError()!==gl.NO_ERROR)throw Error('GPU render error. Try a smaller frame size.');
}
async function record(w,h,type){
  if(!window.VideoEncoder||!window.VideoFrame)throw Error('This browser lacks WebCodecs. Try a recent desktop Chrome or Edge.');
  const fps=+$('fps').value,frames=Math.round(+$('seconds').value*fps),mp4=type==='mp4';
  if(!$('seconds').checkValidity()||!frames)throw Error('Choose 1 to 60 seconds.');
  const cfg={width:w,height:h,framerate:fps,bitrate:Math.min(70000000,Math.max(4500000,w*h*fps*.29))|0,
    codec:mp4?(w>1080?'avc1.640034':'avc1.64002a'):'vp09.00.51.08'};
  if(mp4)cfg.avc={format:'avc'};
  if(!(await VideoEncoder.isConfigSupported(cfg)).supported)throw Error('Unsupported encoder settings. Try WebM at 720p, 24 fps.');
  const sound=Music.pcm&&$('withAudio').checked?Music.pcm:null;
  const channels=sound?Math.min(2,sound.numberOfChannels):0;
  const audioCfg=sound?{codec:mp4?'mp4a.40.2':'opus',numberOfChannels:channels,sampleRate:sound.sampleRate,bitrate:128000}:null;
  if(sound&&mp4&&window.AudioEncoder&&!(await AudioEncoder.isConfigSupported(audioCfg)).supported)audioCfg.codec='opus';
  if(sound&&(!window.AudioEncoder||!window.AudioData||!(await AudioEncoder.isConfigSupported(audioCfg)).supported))
    throw Error(mp4?'AAC unavailable. Choose WebM for audio or clear Include track audio.':'Opus unavailable. Try another browser or clear Include track audio.');
  const audio=sound?{audio:{codec:mp4?(audioCfg.codec==='opus'?'opus':'aac'):'A_OPUS',numberOfChannels:channels,sampleRate:sound.sampleRate},firstTimestampBehavior:'offset'}:{};
  const lib=mp4?Mp4Muxer:WebMMuxer;
  const mux=new lib.Muxer({...audio,target:new lib.ArrayBufferTarget(),video:{codec:mp4?'avc':'V_VP9',width:w,height:h,frameRate:fps},...(mp4?{fastStart:'in-memory'}:{})});
  let err,aenc,cursor=0;
  function audioUntil(sec){
   if(!sound)return;
   const hz=sound.sampleRate,end=Math.round(sec*hz),first=Math.round(exportStart*hz);
   while(cursor<end){
    const frames=Math.min(960,end-cursor),data=new Float32Array(frames*channels);
    for(let c=0;c<channels;c++){
     const v=sound.getChannelData(c);
     for(let j=0;j<frames;j++)data[c*frames+j]=v[(first+cursor+j)%sound.length];
    }
    const a=new AudioData({format:'f32-planar',sampleRate:hz,numberOfFrames:frames,numberOfChannels:channels,timestamp:Math.round(cursor*1e6/hz),data});
    try{aenc.encode(a)}finally{a.close()}
    cursor+=frames;
   }
  }
  const enc=new VideoEncoder({output:(data,meta)=>{try{mux.addVideoChunk(data,meta)}catch(e){err=e}},error:e=>err=e});
  try{
    enc.configure(cfg);
    if(sound){
     aenc=new AudioEncoder({output:(chunk,meta)=>{try{mux.addAudioChunk(chunk,meta)}catch(e){err=e}},error:e=>err=e});
     aenc.configure(audioCfg);
    }
    for(let i=0;i<frames;i++){
      await renderFrame(w,Music.pcm?beatAt(exportStart+i/fps):beat+i*tempo/(fps*60),i,frames);
      if(err)throw err;
      const frame=new VideoFrame(canvas,{timestamp:Math.round(i*1e6/fps),duration:Math.round(1e6/fps)});
      try{enc.encode(frame,{keyFrame:i%(2*fps)===0})}finally{frame.close()}
      audioUntil((i+1)/fps);
      while(enc.encodeQueueSize>3||aenc?.encodeQueueSize>12){check();if(err)throw err;await sleep(8)}
    }
    await enc.flush();if(aenc)await aenc.flush();if(err)throw err;check();mux.finalize();
    saveFile(new Blob([mux.target.buffer],{type:'video/'+type}),type);
    if(mp4&&audioCfg?.codec==='opus')$('message').textContent+=' · Opus audio (AAC unavailable)';
  }finally{if(aenc&&aenc.state!=='closed')aenc.close();if(enc.state!=='closed')enc.close()}
}
$('cancel').onclick=()=>cancel=true;
dialog.oncancel=e=>{if(busy){e.preventDefault();cancel=true}};
function state(value){
  busy=value;
  for(const el of dialog.querySelectorAll('input,select,#close'))el.disabled=value;
  bar.hidden=$('cancel').hidden=!value;$('save').hidden=value;
}
$('save').onclick=async()=>{
  if(busy||!renderer)return;
  state(true);cancel=false;$('again').hidden=true;bar.value=0;
  const w=+$('size').value,type=$('format').value;
  try{
    if(type==='png'){
      await renderFrame(w,beat,0,1);
      const blob=await new Promise(r=>canvas.toBlob(r,'image/png'));check();saveFile(blob,'png');
    }else await record(w,w*16/9,type);
  }catch(e){$('message').textContent=e.message}
  finally{state(false);dirty=true;last=0}
};
function error(e){$('loading').hidden=false;$('loading').textContent=e.message;console.error(e)}
canvas.addEventListener('webglcontextlost',e=>{
 e.preventDefault();cancel=true;play(false);error(Error('Graphics context lost. Reload the page to restart.'));
});
(async()=>{
 const face={};
 await Promise.all(Object.entries(Anatomy.images).map(async([k,url])=>{
  const im=new Image();im.src=url;await im.decode();face[k]=im;
 }));
 renderer=Studio.create(canvas,face);gl=renderer.gl;
 const dbg=gl.getExtension('WEBGL_debug_renderer_info');
 software=!!dbg&&/swiftshader|llvmpipe|software/i.test(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL));
 reset();requestAnimationFrame(loop);
})().catch(error);
})();
