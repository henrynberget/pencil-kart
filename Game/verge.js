'use strict';

// Draw in pencil units, with the base of each landmark at the ground plane.
function drawGrassDiscovery(g,kind,age,reducedMotion){
  const ink='#454839',cream='#f8edd0',teal='#73a99a',coral='#ca775e',gold='#e3ba60';
  const found=age!==null;
  const reveal=found?(reducedMotion?1:clamp(age/.45,0,1)):0;
  oval(g,0,-1,22,3,'rgba(74,70,45,.18)',null);
  if(kind==='rabbit'){
    // Clip the rabbit at the opening as it rises from the hat.
    g.save();g.beginPath();g.rect(-25,-85,50,63);g.clip();
    g.translate(0,31*(1-reveal));
    for(const side of [-1,1]){
      g.save();g.translate(side*5,-45);g.rotate(side*.19);
      oval(g,0,-7,4.2,12,cream,ink,1.3);
      oval(g,0,-8,1.7,8,'#d9a394',null);g.restore();
    }
    oval(g,0,-36,11,10,cream,ink,1.4);
    for(const side of [-1,1]){
      oval(g,side*4,-38,1.3,1.7,ink,null);
      line(g,[[side*5,-32],[side*14,-34]],ink,.8);
    }
    path(g,[[-2,-34],[2,-34],[0,-31]],coral,ink,.7);
    g.restore();
    path(g,[[-16,-22],[16,-22],[12,-2],[-11,-1]],'#65576c',ink,1.5);
    path(g,[[-15,-19],[15,-19],[14,-13],[-14,-13]],coral,ink,1);
    oval(g,0,-23,22,4,'#817389',ink,1.5);
    line(g,[[-10,-11],[-9,-4],[-6,-4]],'#a69aac',1);
  }else if(kind==='pinwheel'){
    line(g,[[1,-2],[0,-41]],ink,3.6);
    line(g,[[1,-3],[.4,-40]],'#c59969',1.8);
    g.save();g.translate(0,-41);
    if(found)g.rotate(reducedMotion?.72:5*(1-Math.exp(-age*1.8))+age*1.8);
    for(const color of [teal,gold,coral,'#97a9c0']){
      path(g,[[0,0],[-5,-10],[-16,-19],[3,-16]],color,ink,1.2);
      line(g,[[-15,-18],[-3,-9],[0,0]],ink,.8);g.rotate(Math.PI/2);
    }
    oval(g,0,0,3,3,cream,ink,1.2);g.restore();
    if(found&&(reducedMotion||age<2)){
      const t=reducedMotion?.48:age/2;
      g.save();g.globalAlpha*=1-t*t;
      for(let i=0;i<12;i++){
        const angle=i*2.4,spread=Math.sin(angle)*(10+35*t);
        const y=-41-(18+27*Math.abs(Math.cos(angle)))*Math.sin(t*Math.PI)+20*t*t;
        path(g,[[spread-2,y],[spread+1,y-2],[spread+3,y],[spread,y+2]],
          [teal,gold,coral][i%3],null);
      }
      g.restore();
    }
  }else{
    // The zigzag is shared by the two halves of the speckled eggshell.
    const crack=[[-16,-16],[-10,-21],[-4,-15],[2,-20],[8,-14],[15,-19]];
    if(found){
      g.save();g.translate(0,12*(1-reveal));g.scale(reveal,reveal);
      path(g,[[-5,-14],[-12,-29],[-21,-32],[-19,-21],[-13,-22]],teal,ink,1.4);
      oval(g,1,-19,9,12,teal,ink,1.3);
      path(g,[[-3,-33],[-6,-42],[1,-38],[4,-45],[8,-36]],gold,ink,1.3);
      oval(g,5,-32,10,8,teal,ink,1.4);
      oval(g,12,-29,7,4.5,'#a8c3a0',ink,1.1);
      oval(g,8,-34,1.5,2,ink,null);
      oval(g,16,-30,1,1,ink,null);g.restore();
    }
    g.save();g.translate(-13*reveal,-20*reveal);g.rotate(-.48*reveal);
    path(g,[...crack,[13,-28],[8,-34],[2,-37],[-4,-36],[-11,-30],[-15,-23]],'#c7d5bb',ink,1.3);
    oval(g,3,-29,3,2,teal,null);oval(g,-9,-24,1.8,2.3,teal,null);
    g.restore();
    path(g,[...crack,[16,-11],[12,-4],[5,-1],[-4,-1],[-12,-5],[-16,-11]],'#d8e0c7',ink,1.4);
    oval(g,-6,-9,3,2.2,teal,null);oval(g,9,-10,2,1.7,teal,null);
  }
}
