'use strict';
const storageKey='pencilKart.sketchbook.v1';
let setup={loop:null,design:stockDesign(),driver:stockDriver()}, raceTrack=circuit;
try{
  const saved=JSON.parse(localStorage.getItem(storageKey));
  if(saved){
    if(validDesign(saved.design))setup.design=saved.design;
    if(validDriver(saved.driver))setup.driver=saved.driver;
    if(saved.loop){
      const result=validateLoop(saved.loop);
      if(result.track){setup.loop=saved.loop;raceTrack=result.track;}
    }
  }
}catch(e){}
const kart=new Kart(raceTrack), canvas=document.getElementById('scene');
let race=new RobotRace(raceTrack), render=createRenderer(canvas,raceTrack,setup.design,setup.driver), editing=false,saveWarning='';
function restartRace(){kart.reset();race=new RobotRace(kart.track);sound.quiet();requestRaceFrame();}
document.getElementById('courseName').textContent=raceTrack.name;
function showDriver(){
  document.getElementById('racingName').textContent=setup.driver.name;
  driverIcon(document.getElementById('driverIcon'),setup.driver);
}
showDriver();
function raceSetup(loop,track,design,driver){
  const nextRender=createRenderer(canvas,track,design,driver);
  if(loop!==setup.loop)kart.best=Infinity;
  setup={loop,design,driver};raceTrack=track;kart.track=track;restartRace();showDriver();
  render=nextRender;saveWarning='';
  try{localStorage.setItem(storageKey,JSON.stringify(setup));}
  catch(e){saveWarning='Racing this session · setup could not be saved';}
  document.getElementById('courseName').textContent=track.name;
}
const sound=new KartSound();
const ui={};
['speed','lap','time','best','notice','pause','restart','sound','place','results','again','finishPlace','rating','resultTime','resultLap','resultRoad','ratingReason'].forEach(id=>ui[id]=document.getElementById(id));
const formatTime=t=>{
  const hundredths=Math.floor(t*100);
  return String(Math.floor(hundredths/6000)).padStart(2,'0')+':'+
    String(Math.floor(hundredths/100)%60).padStart(2,'0')+'.'+String(hundredths%100).padStart(2,'0');
};
let framePending=false,prev=0;
function requestRaceFrame(){
  if(!editing&&!framePending){
    framePending=true;requestAnimationFrame(frame);
  }
}
function label(el,text){if(el.textContent!==text)el.textContent=text;}
function setFlag(element,property,value){if(element[property]!==value)element[property]=value;}
function key(code,down,repeat){
  if(editing)return;
  if(down){
    if(code==='KeyM'){if(!repeat&&sound.available)sound.toggle();}
    else if(code==='KeyE'){if(!repeat)race.useItem(kart);}
    else if(code==='Space'){if(!repeat&&!race.result){kart.pause();if(kart.paused)sound.quiet();}
      else if(!repeat&&document.activeElement===ui.again)restartRace();}
    else if(code==='KeyR'){if(!repeat)restartRace();}
    else if(!kart.paused&&!race.result)kart.keys.add(code);
  }else kart.keys.delete(code);
  requestRaceFrame();
}
function suspend(){kart.keys.clear();if(kart.started&&!race.result)kart.paused=true;sound.quiet();requestRaceFrame();}
window.pencilKart={key,suspend};
const codes=['KeyW','KeyA','KeyS','KeyD','KeyE','ArrowUp','ArrowLeft','ArrowDown','ArrowRight','Space','KeyR','KeyM'];
for(const event of ['keydown','keyup'])window.addEventListener(event,e=>{
  if(e.metaKey||e.ctrlKey||e.altKey)return;
  if(!editing&&codes.indexOf(e.code)>=0){e.preventDefault();key(e.code,event==='keydown',e.repeat);}
});
window.addEventListener('blur',suspend);
window.addEventListener('resize',requestRaceFrame);
ui.pause.onclick=()=>key('Space',true,false);
ui.restart.onclick=restartRace;ui.again.onclick=restartRace;
ui.sound.onclick=()=>key('KeyM',true,false);
const confetti=document.getElementById('confetti');
for(let i=0;i<32;i++){
  const scrap=document.createElement('i');
  scrap.style.left=((i*37)%100)+'%';
  scrap.style.backgroundColor=pencils[1+i%4];
  scrap.style.animationDelay=((i*13)%31)/24+'s';
  scrap.style.setProperty('--drift',((i*17)%110-55)+'px');
  confetti.appendChild(scrap);
}
const itemButton=document.getElementById('useItem');
itemButton.onclick=()=>key('KeyE',true,false);
function frame(now){
  framePending=false;
  if(editing){prev=0;return;}
  const frameTime=Math.min(.08,Math.max(0,(now-(prev||now))/1000));prev=now;
  let dt=frameTime;
  const previousLap=kart.lap,previousNote=race.noteTime;
  while(dt>.000001){const tick=Math.min(1/120,dt);race.step(kart,tick);dt-=tick;}
  const finish=race.result;
  if(finish)sound.quiet();else sound.update(kart,kart.lap>previousLap,race.noteTime!==previousNote?race.notePitch:0);
  render(kart,kart.paused?0:frameTime,race);
  setFlag(itemButton,'disabled',!kart.item||kart.paused||Boolean(finish));
  setFlag(itemButton,'hidden',Boolean(finish));
  const effect=kart.turboTime?'Turbo · '+Math.ceil(kart.turboTime)+' s':kart.shieldTime?'Shield · '+Math.ceil(kart.shieldTime)+' s':'';
  label(itemButton,effect||(kart.item?kart.item+' · E':'Item slot · ?'));
  label(ui.place,ordinal(finish?finish.place:race.place(kart))+' / 4');
  if(finish&&ui.results.hidden){
    label(ui.finishPlace,ordinal(finish.place)+' place');
    label(ui.rating,'★'.repeat(finish.stars)+'☆'.repeat(5-finish.stars));
    ui.rating.setAttribute('aria-label',finish.stars+' out of 5 stars');
    label(ui.resultTime,formatTime(finish.time));label(ui.resultLap,formatTime(finish.bestLap));
    label(ui.resultRoad,(Math.floor(finish.roadShare*1000)/10)+'%');
    label(ui.ratingReason,finish.stars+'/5 stars · 1 for finishing + '+finish.beaten+' for rivals beaten + '+Number(finish.clean)+' for staying on track at least 90% of the distance.');
    const found=race.grassDiscoveries.filter(site=>site.foundAt!==null).length;
    const finds=document.getElementById('grassFinds');
    label(finds,'Grass discoveries · '+found+' / '+race.grassDiscoveries.length);finds.hidden=found===0;
    document.getElementById('passengerTicket').hidden=race.passenger.boardedAt===null;
    ui.results.hidden=false;ui.again.focus();
  }else if(!finish)setFlag(ui.results,'hidden',true);
  setFlag(ui.pause,'disabled',Boolean(finish));
  label(ui.speed,String(Math.round(Math.abs(kart.speed)*3.6)));
  label(ui.lap,Math.min(kart.lap,raceLaps)+' / '+raceLaps);label(ui.time,formatTime(finish?kart.lastLap:kart.clock));
  label(ui.best,isFinite(kart.best)?formatTime(kart.best):'—');
  label(ui.pause,kart.paused?'▷  Resume':'Ⅱ  Pause');
  const enabled=sound.available&&!sound.muted;
  label(ui.sound,enabled?'Sound on':'Sound off');
  if(ui.sound.getAttribute('aria-pressed')!==String(enabled))ui.sound.setAttribute('aria-pressed',String(enabled));
  setFlag(ui.sound,'disabled',!sound.available);
  let notice='';
  if(!finish){
    if(kart.paused)notice='Paused · Space to resume';
    else if(!kart.started)notice=saveWarning||(matchMedia('(any-pointer: coarse)').matches?'3 laps · Hold Gas to start':'3 laps · Hold W or ↑ to start');
    else if(kart.inPit&&kart.pitTime<pitServiceSeconds)
      notice=kart.pitTime>0?'Changing tires · '+Math.ceil(pitServiceSeconds-kart.pitTime)+' s':'Pit stop · brake to change tires';
    else if(race.latestDiscovery&&race.clock-race.latestDiscovery.foundAt<3)notice=race.latestDiscovery.message;
    else if(race.passenger.boardedAt!==null&&race.clock-race.passenger.boardedAt<3)notice='Pip hopped aboard!';
    else if(race.clock-race.noteTime<(race.noteCount===3?2.5:1.4))
      notice=race.noteCount===3?'♫ Encore turbo!':'♪  '+race.noteCount+' of 3 notes';
    else if(race.stoppedTime>=3)notice='Keep going!';
    else if(kart.inPit)notice='Fresh tires · accelerate to rejoin';
    else if(kart.hintTime>0)notice='Lap complete · '+formatTime(kart.lastLap);
  }
  label(ui.notice,notice);setFlag(ui.notice,'hidden',!notice);
  if(!race.result&&!kart.paused&&(kart.started||kart.keys.size||Math.abs(kart.steer)>.0001))requestRaceFrame();
  else prev=0;
}
requestRaceFrame();
