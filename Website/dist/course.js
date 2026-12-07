'use strict';

// Metres in plan view, ordered in the direction of travel. The first point is the timing line.
const course = {
  name: 'Pine Hollow', width: 10,
  points: [[0,0],[1,43],[19,77],[57,89],[89,72],[95,49],[77,31],[57,21],
    [53,3],[78,-17],[84,-43],[63,-61],[27,-58],[4,-37]]
};

function makeCircuit(plan) {
  const samples = [], pts = plan.points;
  for (let i=0; i<pts.length; i++) {
    const [a,b,c,d] = [-1,0,1,2].map(k => pts[(i+k+pts.length)%pts.length]);
    const steps=plan.spacing?Math.max(3,Math.ceil(Math.hypot(c[0]-b[0],c[1]-b[1])/plan.spacing)):16;
    for (let j=0; j<steps; j++) {
      const t=j/steps;
      samples.push([0,1].map(k => .5*(2*b[k]+(-a[k]+c[k])*t+
        (2*a[k]-5*b[k]+4*c[k]-d[k])*t*t+(-a[k]+3*b[k]-3*c[k]+d[k])*t*t*t)));
    }
  }
  let length=0;
  const nodes=samples.map(([x,z],i) => {
    const [u,v]=samples[(i+1)%samples.length], dx=u-x, dz=v-z, len=Math.hypot(dx,dz);
    const n={x,z,dx,dz,len,at:length}; length+=len; return n;
  });
  nodes.forEach((n,i) => {
    const prev=nodes[(i+nodes.length-1)%nodes.length];
    const tx=n.dx/n.len+prev.dx/prev.len,tz=n.dz/n.len+prev.dz/prev.len,l=Math.hypot(tx,tz);
    n.rx=tz/l; n.rz=-tx/l;
  });
  const wrap=s=>((s%length)+length)%length;
  function nodeIndex(s){
    let lo=0,hi=nodes.length;
    while(lo+1<hi){const m=(lo+hi)>>1;if(nodes[m].at<=s)lo=m;else hi=m;}
    return lo;
  }
  function locate(x,z,near) {
    let min=Infinity, index=0, fraction=0;
    let first=0,last=nodes.length-1;
    if(near!==undefined){
      // One physics tick stays on the same stretch even where two roads meet.
      first=nodeIndex(wrap(near-plan.width));last=nodeIndex(wrap(near+plan.width));
      if(last<first)last+=nodes.length;
    }
    for(let k=first;k<=last;k++){
      const i=k%nodes.length;
      const n=nodes[i], t=clamp(((x-n.x)*n.dx+(z-n.z)*n.dz)/(n.len*n.len),0,1);
      const dx=x-n.x-t*n.dx, dz=z-n.z-t*n.dz, sq=dx*dx+dz*dz;
      if(sq<min){min=sq;index=i;fraction=t;}
    }
    const n=nodes[index];
    return {index,at:n.at+fraction*n.len,dist:Math.sqrt(min),x:n.x+n.dx*fraction,z:n.z+n.dz*fraction};
  }
  function point(s,offset=0) {
    s=wrap(s);
    const lo=nodeIndex(s);
    const n=nodes[lo],t=(s-n.at)/n.len, m=nodes[(lo+1)%nodes.length];
    return [n.x+t*n.dx+offset*(n.rx+(m.rx-n.rx)*t),n.z+t*n.dz+offset*(n.rz+(m.rz-n.rz)*t)];
  }
  // Look for a shoulder clear of other branches, starting past the timing line.
  const pit={start:12,end:28,side:1,outer:plan.width/2+3.8};
  let bestClearance=-Infinity;
  for(let i=0;i<24&&bestClearance<pit.outer-.35;i++){
    const start=12+(length-42)*i/24;
    for(const side of [1,-1]){
      let clearance=Infinity;
      for(let s=start;s<=start+16;s+=2)
        clearance=Math.min(clearance,locate(...point(s,side*pit.outer)).dist);
      if(clearance>bestClearance){
        bestClearance=clearance;pit.start=start;pit.end=start+16;pit.side=side;
      }
      if(clearance>=pit.outer-.35)break;
    }
  }
  function inPit(n,x,z){
    if(n.at<pit.start||n.at>pit.end||n.dist<plan.width/2)return false;
    const node=nodes[n.index];
    return ((x-n.x)*node.rx+(z-n.z)*node.rz)*pit.side>0;
  }
  return {nodes,length,point,locate,pit,inPit,width:plan.width,name:plan.name};
}
function clamp(v,a,b){return Math.max(a,Math.min(b,v));}
const circuit=makeCircuit(course);
// Kart dimensions in metres. The simulated ground position follows the rear axle.
const wheelbase=1.05, frontHalfTrack=.51, frontTireRadius=.135;
const pitServiceSeconds=2;

class Kart {
  constructor(track){this.track=track;this.keys=new Set();this.best=Infinity;this.reset();}
  reset(){
    const a=this.track.point(-19), b=this.track.point(-18);
    [this.x,this.z]=a;this.angle=Math.atan2(b[0]-a[0],b[1]-a[1]);
    this.speed=this.steer=this.clock=this.distance=this.lastLap=0;
    this.slip=this.spin=0; // Sideways m/s and clockwise radians/s from contact.
    this.impact={age:Infinity,strength:0,side:0,forward:0,sound:0};
    this.courseTurn=-1;this.progress=-19;
    this.frontWheels=[-1,1].map(side=>({side,heading:0,phase:0,spinRate:0}));
    this.lap=1;this.gate=0;this.started=this.paused=this.timing=false;
    this.onGrass=false;
    this.inPit=this.pitBrakeHeld=false;this.pitTime=this.tireBoost=0;
    this.item=null;this.turboTime=this.shieldTime=0;
    this.hintTime=0;this.keys.clear();
  }
  pause(){this.paused=!this.paused;this.keys.clear();}
  step(dt,moveOpponents){
    if(this.paused)return;
    const key=(a,b)=>this.keys.has(a)||this.keys.has(b);
    const gas=key('KeyW','ArrowUp'), brake=key('KeyS','ArrowDown');
    if(gas||brake)this.started=true;
    const tr=this.track, old=tr.locate(this.x,this.z,this.progress), grass=old.dist>tr.width/2&&!this.inPit;
    this.onGrass=grass;
    const turn=Number(key('KeyD','ArrowRight'))-Number(key('KeyA','ArrowLeft'));
    this.steer+=(turn-this.steer)*(1-Math.exp(-8*dt));
    const turbo=this.turboTime>0;
    this.turboTime=Math.max(0,this.turboTime-dt);this.shieldTime=Math.max(0,this.shieldTime-dt);
    const drive=gas?(this.speed<-.2?14:turbo?16:this.tireBoost>0?11:8.2):0;
    if(gas)this.tireBoost=Math.max(0,this.tireBoost-dt);
    const braking=brake?(this.speed>.2?17:4.3):0;
    const drag=(grass?1.25:.24)*this.speed+(!gas&&!brake?Math.sign(this.speed)*.75:0);
    const was=this.speed;
    this.speed=clamp(this.speed+(drive-braking-drag)*dt,Math.min(-4.1,was),Math.max(turbo?27:21,was-3*dt));
    if(!brake||gas||!this.inPit)this.pitBrakeHeld=false;
    else if(this.pitTime<pitServiceSeconds&&was>=0&&this.speed<.2)this.pitBrakeHeld=true;
    if(this.pitBrakeHeld)this.speed=0;
    if(!gas&&!brake&&was*this.speed<=0)this.speed=0;
    const curvature=this.steer*1.47/Math.max(5,Math.abs(this.speed));
    const spinYaw=this.spin*dt, yaw=curvature*this.speed*dt+spinYaw, startX=this.x, startZ=this.z;
    // The chassis can turn underneath its momentum until the tires regain grip.
    const slip=this.slip*Math.exp(-(grass?2.3:3.8)*dt);
    this.slip=slip*Math.cos(spinYaw)-this.speed*Math.sin(spinYaw);
    this.speed=this.speed*Math.cos(spinYaw)+slip*Math.sin(spinYaw);
    this.spin*=Math.exp(-3*dt);
    this.impact.age+=dt;
    this.angle+=yaw;
    const sn=Math.sin(this.angle),cs=Math.cos(this.angle);
    this.x+=(sn*this.speed+cs*this.slip)*dt;
    this.z+=(cs*this.speed-sn*this.slip)*dt;
    // Impacts rotate about the chassis centre. Driving still pivots at the rear axle.
    this.x+=(Math.sin(this.angle-spinYaw)-sn)*wheelbase/2;
    this.z+=(Math.cos(this.angle-spinYaw)-cs)*wheelbase/2;
    // Bumps can move the rear axle across a checkpoint or the timing line.
    if(this.started&&moveOpponents)moveOpponents();
    const n=tr.locate(this.x,this.z,old.at);
    this.inPit=tr.inPit(n,this.x,this.z);
    const limit=this.inPit?tr.pit.outer-.45:tr.width/2+2.1;
    if(n.dist>limit){this.x=n.x+(this.x-n.x)*limit/n.dist;this.z=n.z+(this.z-n.z)*limit/n.dist;this.speed*=Math.exp(-3*dt);}
    // Resolve actual ground travel after the track boundary has constrained the kart.
    const dx=this.x-startX, dz=this.z-startZ;
    const forward=dx*sn+dz*cs, lateral=dx*cs-dz*sn;
    for(const wheel of this.frontWheels){
      const offset=wheel.side*frontHalfTrack;
      wheel.heading=Math.atan2(wheelbase*curvature,1-offset*curvature);
      const travel=(forward-offset*yaw)*Math.cos(wheel.heading)+(lateral+wheelbase*yaw)*Math.sin(wheel.heading);
      const rotation=travel/frontTireRadius;
      wheel.phase=(wheel.phase+rotation)%(2*Math.PI);
      wheel.spinRate=rotation/dt;
    }
    this.onGrass=n.dist>tr.width/2&&!this.inPit;
    const travel=Math.hypot(dx,dz);
    this.distance+=travel;
    if(!this.inPit)this.pitTime=0;
    else if(this.started&&this.pitTime<pitServiceSeconds){
      this.pitTime=travel<.1*dt?Math.min(pitServiceSeconds,this.pitTime+dt):0;
      if(this.pitTime===pitServiceSeconds)this.tireBoost=4;
    }
    if(this.timing)this.clock+=dt;
    this.hintTime=Math.max(0,this.hintTime-dt);
    const crossed=old.at>tr.length*.9&&n.at<tr.length*.1;
    if(crossed)this.courseTurn++;
    else if(old.at<tr.length*.1&&n.at>tr.length*.9)this.courseTurn--;
    this.progress=this.courseTurn*tr.length+n.at;
    if(crossed){
      if((this.timing&&this.gate===3&&this.courseTurn===this.lap)||(!this.timing&&this.courseTurn===0)){
        if(this.timing){this.lastLap=this.clock;this.best=Math.min(this.best,this.clock);this.lap++;this.hintTime=3;}
        this.clock=0;this.gate=0;this.timing=true;
      }
    }else if(this.timing&&this.gate<3){
      const checkpoint=tr.length*(this.gate+1)/4;
      if(old.at<checkpoint&&n.at>=checkpoint&&n.at-old.at<tr.length*.1)this.gate++;
    }
  }
}
