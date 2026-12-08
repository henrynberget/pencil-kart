'use strict';

// A small transparent canvas lets a visitor move without repainting the player's sheet.
function createSheetVisitor(sprite,metrics){
  const g=sprite.getContext('2d'),ink='#414636',cream='#f7eace';
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
  let visit=null,frame=0,timer=0;

  function mouse(t){
    line(g,[[-10,0],[-17,3],[-23,2],[-25,-2]],'#956b66',1.6);
    for(const y of [-7,7])oval(g,1,y,5,2.4,ink,null);
    oval(g,0,0,12,7,'#abac9d',ink,1.4);
    path(g,[[6,-5],[17,0],[6,5]],'#c6c3ad',ink,1.2);
    oval(g,6,-5,3,3.6,'#dca99c',ink,1);
    oval(g,11,-1.8,1.1,1.1,ink,null);oval(g,17,0,1.7,1.4,'#9f6559',null);
    line(g,[[-5,-2],[-5,-10]],ink,1.6);
    const turn=1.3+2*Math.abs(Math.cos(t*16*Math.PI));
    for(const x of [-8,-2])oval(g,x,-10,3,turn,'#dcb56a',ink,1);
  }
  function moth(t){
    const spread=.8+.2*Math.cos(t*12*Math.PI);
    for(const side of [-1,1]){
      g.save();g.scale(side*spread,1);
      path(g,[[0,-3],[20,-15],[23,-9],[18,2],[11,5],[1,4]],'#e8c481',ink,1.4);
      path(g,[[1,2],[13,3],[11,13],[6,16],[1,8]],'#b6bfa2',ink,1.3);
      line(g,[[19,-12],[9,-1],[1,2]],'#967952',1.1);
      oval(g,13,-5,2.5,2.8,cream,ink,.7);
      line(g,[[1,-4],[3,-10],[6,-12]],ink,1.2);g.restore();
    }
    oval(g,0,2,2.5,7.5,'#726953',ink,1.1);oval(g,0,-5,3,3,ink,null);
  }
  function chameleon(t,colors){
    const [body,stripe,cheek]=colors;
    g.beginPath();g.moveTo(-8,2);g.bezierCurveTo(-25,-6,-27,16,-16,12);
    g.bezierCurveTo(-10,9,-17,3,-19,8);
    g.strokeStyle=ink;g.lineWidth=4.5;g.stroke();g.strokeStyle=body;g.lineWidth=2.5;g.stroke();
    oval(g,-1,0,12,8,body,ink,1.4);
    for(const x of [-4,2])line(g,[[x,-6],[x-2,-1],[x+1,2]],stripe,2.5);
    for(const x of [-6,6])line(g,[[x,5],[x-1,10],[x+4,10]],ink,1.5);
    path(g,[[6,-3],[9,-12],[17,-9],[21,-1],[17,4],[7,4]],body,ink,1.5);
    oval(g,15,-5,4.4,4.3,cheek,ink,1);oval(g,16,-5.5,2,2,cream,ink,.8);
    oval(g,16.7,-5.5,.9,1,ink,null);
    const reach=Math.max(0,Math.sin(t*4*Math.PI));
    line(g,[[17,1],[21,1],[22+8*reach,1-2*reach]],'#ab6458',1.4);
    oval(g,31,-1,1.5,1.5,stripe,null);
  }
  function clear(){
    cancelAnimationFrame(frame);clearTimeout(timer);visit=null;sprite.hidden=true;
  }
  function paint(now){
    if(!visit)return;
    const t=clamp((now-visit.start)/4800,0,1),phase=reduced.matches?.25:t;
    const {kind,track,point,colors}=visit;
    const {left,top,scale}=metrics();
    let x,y,angle=0;
    if(kind==='mouse'){
      const at=track.length*phase,[wx,wz]=track.point(at),ahead=track.point(at+.5);
      x=sheet.w/2+wx/sheet.metresPerUnit;y=sheet.h/2-wz/sheet.metresPerUnit;
      angle=Math.atan2(wz-ahead[1],ahead[0]-wx);
    }else{
      [x,y]=point;
      if(kind==='moth'){
        x+=11*Math.sin(phase*Math.PI*2);y-=12*Math.sin(phase*Math.PI);
      }else y-=21;
      x=clamp(x,32,sheet.w-32);y=clamp(y,20,sheet.h-20);
    }
    sprite.style.left=(left+x*scale)+'px';sprite.style.top=(top+y*scale)+'px';
    sprite.style.width=sprite.style.height=(64*scale)+'px';
    g.setTransform(2,0,0,2,64,64);g.clearRect(-32,-32,64,64);g.save();
    if(kind==='mouse'){g.rotate(angle);mouse(phase);}
    else if(kind==='moth')moth(phase);
    else chameleon(phase,colors);
    g.restore();
    if(!reduced.matches&&t<1)frame=requestAnimationFrame(paint);
  }
  function show(details){
    clear();visit={...details,start:performance.now()};
    sprite.setAttribute('aria-label',{mouse:'A wind-up mouse races your circuit.',moth:'A paper moth flutters over the crossing.',
      chameleon:'A chameleon borrows your pencil colors.'}[visit.kind]);
    sprite.hidden=false;paint(visit.start);timer=setTimeout(clear,5000);
  }
  window.addEventListener('resize',()=>{if(visit){cancelAnimationFrame(frame);paint(performance.now());}});
  return {show,clear};
}
