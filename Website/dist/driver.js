'use strict';

const racers={
  fox:{label:'Fox',name:'Ember',fur:'#ba7950',light:'#eed5ac'},
  hare:{label:'Hare',name:'Pip',fur:'#aba392',light:'#e5dfcc'},
  bear:{label:'Bear',name:'Bramble',fur:'#967252',light:'#ceb18a'}
};
const stockDriver=()=>({kind:'fox',name:racers.fox.name,suit:pencils[3],scarf:pencils[1]});
function validDriver(d){
  return d&&Object.prototype.hasOwnProperty.call(racers,d.kind)&&typeof d.name==='string'&&
    d.name.trim().length>0&&d.name.length<=18&&pencils.includes(d.suit)&&pencils.includes(d.scarf);
}

// Portrait coordinates centre on the face. The same drawing fits the selection
// stamps, Sketchbook sheet and race HUD without storing any bitmap assets.
function drawDriver(g,driver){
  const {kind,suit,scarf}=driver,{fur,light}=racers[kind],ink='#393d33',paper='#f4ead2';
  g.save();g.lineJoin='round';g.lineCap='round';
  const shape=(p,fill)=>path(g,p,fill,ink,1.8);
  const coat=[[-52,76],[-48,59],[-34,47],[-17,43],[-13,35],[16,35],[20,43],[37,48],[47,58],[52,76]];
  shape(coat,suit);hatch(g,[[-52,76],[-48,59],[-32,48],[-37,76]],'rgba(58,56,42,.35)',3.5,.35);
  line(g,[[2,52],[2,75]],ink,1.4);
  for(const side of [-1,1]){
    g.save();g.scale(side,1);
    if(kind==='bear'){
      oval(g,29,-29,12,13,fur,ink,2);oval(g,30,-30,7,7,light,ink,1);
    }else if(kind==='hare'){
      g.save();g.translate(20,-29);g.rotate(.18);
      oval(g,0,-21,9,27,fur,ink,2);oval(g,1,-22,4.2,19,'#c39987',null);g.restore();
    }else{
      shape([[10,-30],[35,-59],[38,-19],[26,-10]],fur);
      path(g,[[22,-31],[32,-48],[33,-27]],'#784e3d',null);
    }
    g.restore();
  }
  if(kind==='fox')shape([[-33,-20],[-36,3],[-44,10],[-34,13],[-38,17],[-13,32],[0,39],[13,32],[38,17],[34,13],[44,10],[36,3],[33,-20]],fur);
  else oval(g,0,1,kind==='bear'?37:30,36,fur,ink,2);
  // A stitched canvas racing cap pulled down just above the eyes.
  shape([[-34,-10],[-34,-21],[-27,-34],[-13,-41],[5,-43],[21,-38],[32,-28],[35,-12],[26,-8],[12,-17],[-9,-17],[-26,-8]],suit);
  path(g,[[-7,-41],[1,-42],[5,-18],[-4,-18]],paper,null);
  line(g,[[-31,-14],[-18,-22],[-4,-24],[13,-23],[30,-15]],ink,1.4);
  for(const side of [-1,1]){
    g.save();g.scale(side,1);
    oval(g,13,-1,4.5,6,ink,null);oval(g,12,-3,1.3,1.5,paper,null);
    line(g,[[8,-10],[14,-12],[19,-10]],ink,1.4);
    if(kind==='fox')path(g,[[37,8],[24,15],[11,8],[0,17],[0,34],[17,25]],light,null);
    else oval(g,7,17,kind==='bear'?12:9,10,light,null);
    for(let i=0;i<3;i++)line(g,[[18+i*2,15+i*2],[27+i*2,14+i*2]],'#756853',.85);
    g.restore();
  }
  shape([[-6,11],[0,10],[6,11],[4,15],[0,17],[-4,15]],ink);
  line(g,[[0,17],[0,21],[4,23],[8,21]],ink,1.3);
  shape([[-22,33],[-7,37],[10,36],[23,31],[25,40],[2,49],[-20,43]],scarf);
  shape([[15,42],[23,38],[36,49],[29,50],[31,56],[20,50]],scarf);
  line(g,[[-15,38],[-2,41],[10,39]],paper,1.1);
  g.restore();
}

function driverIcon(canvas,driver){
  const g=canvas.getContext('2d'),s=canvas.height/148;
  g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,canvas.width,canvas.height);
  g.translate(canvas.width/2,canvas.height*.5);g.scale(s,s);drawDriver(g,driver);
}
