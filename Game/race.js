'use strict';

const raceLaps=3;
const drivers=[
  {name:'Bolt',color:'#bd8051',lane:-2.35,cruise:15.7},
  {name:'Rivet',color:'#738f98',lane:2.25,cruise:14.1},
  {name:'Cog',color:'#8d9974',lane:.1,cruise:12.5}
];
const ordinal=place=>['1st','2nd','3rd','4th'][place-1];

// Bumper footprints in metres. The player's origin is the rear axle, while
// robotModel draws each robot around the middle of its chassis.
const playerBody={center:wheelbase/2,halfLength:.85,halfWidth:.64};
const robotBody={center:0,halfLength:.99,halfWidth:.745};

// Project the bumper feature facing the other kart onto the contact tangent.
// Nearly parallel bumpers share a face. At an angle, a single corner leads.
function bumperFace(body,sn,cs,nx,nz){
  const forward=sn*nx+cs*nz,right=cs*nx-sn*nz;
  const tip=-right*body.halfLength,side=forward*body.halfWidth;
  const center=(Math.abs(forward)<.035?0:Math.sign(forward)*tip)+
    (Math.abs(right)<.035?0:Math.sign(right)*side);
  const span=(Math.abs(forward)<.035?Math.abs(tip):0)+(Math.abs(right)<.035?Math.abs(side):0);
  return {center,span,reach:Math.abs(forward)*body.halfLength+Math.abs(right)*body.halfWidth};
}

function bumperContact(a,bodyA,b,bodyB){
  if(Math.abs(b.x-a.x)>3.1||Math.abs(b.z-a.z)>3.1)return null;
  const ax=Math.sin(a.angle),az=Math.cos(a.angle),bx=Math.sin(b.angle),bz=Math.cos(b.angle);
  const dx=b.x+bx*bodyB.center-a.x-ax*bodyA.center;
  const dz=b.z+bz*bodyB.center-a.z-az*bodyA.center;
  let depth=Infinity,nx=0,nz=0;
  // Test the forward and sideways axes of both oriented rectangles.
  for(const [x,z] of [[ax,az],[az,-ax],[bx,bz],[bz,-bx]]){
    const radiusA=bodyA.halfLength*Math.abs(ax*x+az*z)+bodyA.halfWidth*Math.abs(az*x-ax*z);
    const radiusB=bodyB.halfLength*Math.abs(bx*x+bz*z)+bodyB.halfWidth*Math.abs(bz*x-bx*z);
    const separation=dx*x+dz*z,overlap=radiusA+radiusB-Math.abs(separation);
    if(overlap<=.0001)return null;
    if(overlap<depth){
      const sign=separation<0?-1:1;
      depth=overlap;nx=x*sign;nz=z*sign;
    }
  }
  const fa=bumperFace(bodyA,ax,az,nx,nz),fb=bumperFace(bodyB,bx,bz,-nx,-nz);
  const other=dx*nz-dz*nx-fb.center;
  const tangent=(Math.max(fa.center-fa.span,other-fb.span)+Math.min(fa.center+fa.span,other+fb.span))/2;
  const normal=fa.reach-depth/2;
  const rx=nx*normal+nz*tangent,rz=nz*normal-nx*tangent;
  return {depth,nx,nz,rx,rz,dx,dz};
}

function contactMotion(driver,body,rx,rz){
  // Robot translation follows the road frame even while its body spins.
  const heading=driver.trackAngle===undefined?driver.angle:driver.trackAngle;
  const sn=Math.sin(heading),cs=Math.cos(heading);
  const side=driver.slip+(driver.laneSpeed||0);
  return {driver,sn,cs,rx,rz,inverseInertia:3/(body.halfLength**2+body.halfWidth**2),
    vx:sn*driver.speed+cs*side+driver.spin*rz,
    vz:cs*driver.speed-sn*side-driver.spin*rx};
}

function applyImpulse(motion,x,z){
  const {driver,sn,cs,rx,rz,inverseInertia}=motion;
  driver.speed+=x*sn+z*cs;
  driver.slip+=x*cs-z*sn;
  driver.spin=clamp(driver.spin+(rz*x-rx*z)*inverseInertia,-6,6);
}

function resolveImpact(a,bodyA,b,hit){
  const {nx,nz,rx,rz,dx,dz}=hit;
  const ma=contactMotion(a,bodyA,rx,rz),mb=contactMotion(b,robotBody,rx-dx,rz-dz);
  const vx=ma.vx-mb.vx,vz=ma.vz-mb.vz,closing=vx*nx+vz*nz;
  if(closing<=0)return;
  // Equal masses. A corner hit spends part of its impulse on rotation.
  function effectiveMass(x,z){
    const armA=ma.rz*x-ma.rx*z,armB=mb.rz*x-mb.rx*z;
    return 1/(2+armA*armA*ma.inverseInertia+armB*armB*mb.inverseInertia);
  }
  const normal=closing*(closing>1?1.2:1)*effectiveMass(nx,nz);
  const tangentAfterNormal=vx*nz-vz*nx-normal*(
    (ma.rz*nx-ma.rx*nz)*(ma.rz*nz+ma.rx*nx)*ma.inverseInertia+
    (mb.rz*nx-mb.rx*nz)*(mb.rz*nz+mb.rx*nx)*mb.inverseInertia);
  const friction=clamp(tangentAfterNormal*effectiveMass(nz,-nx),-.32*normal,.32*normal);
  const x=normal*nx+friction*nz,z=normal*nz-friction*nx;
  const response=a.shieldTime>0 ? .22 : 1;
  applyImpulse(ma,-x*response,-z*response);applyImpulse(mb,x,z);
  if(a.impact&&normal*response>.65){
    const strength=clamp(normal*response/8,0,1),impact=a.impact;
    if(impact.age>.12||strength>impact.strength*1.2){
      impact.age=0;impact.strength=strength;impact.sound=Math.max(impact.sound,strength);
      impact.side=-(nx*ma.cs-nz*ma.sn);impact.forward=-(nx*ma.sn+nz*ma.cs);
    }
  }
}

// Three painted xylophone bars follow the road, including hand-drawn bends.
function makeMusicPads(track){
  const halfWidth=track.width*.24,spacing=Math.min(10,track.length*.045);
  return ['#da927b','#e1c46d','#87b4aa'].map((color,i)=>{
    const at=track.length*.36+(i-1)*spacing,lane=(i-1)*track.width*.13;
    const [x,z]=track.point(at,lane);
    const shape=points=>points.map(([across,along])=>track.point(at+along,lane+across));
    const rim=halfWidth-.18;
    const bar=shape([[-rim,-1.65],[rim,-1.65],[halfWidth,-1.38],[halfWidth,1.38],
      [rim,1.65],[-rim,1.65],[-halfWidth,1.38],[-halfWidth,-1.38]]);
    const note=shape([[-.5,-.55],[-.22,-.77],[.14,-.64],[.25,-.39],[.25,.56],
      [.62,.34],[.83,.37],[.59,.78],[.04,.98],[.04,-.28],[-.26,-.24],[-.5,-.34]]);
    return {at,x,z,halfWidth,bar,note,color,pitch:[523.25,659.25,783.99][i],playedLap:0};
  });
}

function makeGrassDiscoveries(track){
  const sites=[];
  const landmarks=[
    ['rabbit',.23,-1,'A rabbit popped out of the hat!'],
    ['pinwheel',.55,1,'The pinwheel burst into confetti!'],
    ['dragon',.83,-1,'A pocket dragon hatched!']
  ];
  for(const [kind,fraction,preferredSide,message] of landmarks){
    // Try either verge, moving along the course if a crossing or pit occupies it.
    for(let shift=0;shift<track.length;shift+=2){
      const at=(track.length*fraction+shift)%track.length;
      for(const side of [preferredSide,-preferredSide]){
        const [x,z]=track.point(at,side*(track.width/2+1.65));
        const nearest=track.locate(x,z);
        if(nearest.dist<track.width/2+1.2||track.inPit(nearest,x,z))continue;
        if(sites.some(site=>Math.hypot(site.x-x,site.z-z)<14))continue;
        sites.push({kind,at,x,z,message,foundAt:null});
        break;
      }
      if(sites.length&&sites[sites.length-1].kind===kind)break;
    }
  }
  return sites;
}

class RobotRace {
  constructor(track){
    this.track=track;
    this.clock=0;this.stoppedTime=0;this.onRoad=0;this.bestLap=Infinity;this.result=null;
    const at=Math.min(32,track.length*.12),[x,z]=track.point(at,track.width*.27);
    this.passenger={at,x,z,boardedAt:null};
    this.musicPads=makeMusicPads(track);
    this.grassDiscoveries=makeGrassDiscoveries(track);
    this.latestDiscovery=null;
    this.noteTime=-Infinity;this.notePitch=0;this.noteCount=0;
    this.boxes=[.19,.48,.79].map((fraction,i)=>{
      const at=track.length*fraction,[x,z]=track.point(at,[0,1,-1][i]);
      return {at,x,z,collectedLap:0};
    });
    this.robots=drivers.map((driver,i)=>{
      const robot={...driver,progress:-6-i*4,speed:0,slip:0,spin:0,skidAngle:0,laneSpeed:0,
        offset:driver.lane,parkAt:raceLaps*track.length+14+i*6,finish:null};
      this.pose(robot);
      return robot;
    });
  }
  pose(robot){
    const [x,z]=this.track.point(robot.progress,robot.offset);
    const next=this.track.point(robot.progress+.6,robot.offset);
    robot.trackAngle=Math.atan2(next[0]-x,next[1]-z);
    robot.x=x;robot.z=z;robot.angle=robot.trackAngle+robot.skidAngle;
  }
  driveRobot(robot,kart,dt){
    const tr=this.track;
    // Look into the next bend and choose a speed from its change in heading.
    const a=tr.point(robot.progress),b=tr.point(robot.progress+6),c=tr.point(robot.progress+12);
    const corner=Math.atan2((b[0]-a[0])*(c[1]-b[1])-(b[1]-a[1])*(c[0]-b[0]),
      (b[0]-a[0])*(c[0]-b[0])+(b[1]-a[1])*(c[1]-b[1]));
    let target=Math.min(robot.cruise,Math.sqrt(6*7.2/Math.max(.01,Math.abs(corner))));
    let lane=robot.lane;
    const dx=kart.x-robot.x,dz=kart.z-robot.z;
    const along=dx*Math.sin(robot.angle)+dz*Math.cos(robot.angle);
    const across=dx*Math.cos(robot.angle)-dz*Math.sin(robot.angle);
    if(along>-1&&along<6&&Math.abs(across)<1.6)
      lane=clamp(robot.offset+(across>=0?-1.7:1.7),-3.2,3.2);
    if(robot.finish!==null){
      lane=3.8;target=robot.progress<robot.parkAt?6:0;
    }
    const edge=tr.width/2-robotBody.halfWidth;
    robot.laneSpeed=clamp((lane-robot.offset)/dt,-1.8,1.8);
    robot.offset=clamp(robot.offset+(robot.laneSpeed+robot.slip)*dt,-edge,edge);
    if(Math.abs(robot.offset)>=edge&&robot.slip*robot.offset>0)robot.slip=0;
    robot.slip*=Math.exp(-3.2*dt);
    robot.spin+=(-7*robot.skidAngle-3.4*robot.spin)*dt;
    robot.skidAngle+=robot.spin*dt;
    robot.speed+=clamp(target-robot.speed,-dt*9,dt*5.8);
    robot.previousProgress=robot.progress;
    robot.progress+=robot.speed*dt;
    this.pose(robot);
  }
  push(driver,kart,dx,dz){
    if(driver===kart){
      kart.x+=dx;kart.z+=dz;
    }else{
      const sn=Math.sin(driver.trackAngle),cs=Math.cos(driver.trackAngle);
      driver.progress+=dx*sn+dz*cs;
      const edge=this.track.width/2-robotBody.halfWidth;
      driver.offset=clamp(driver.offset+dx*cs-dz*sn,-edge,edge);
      this.pose(driver);
    }
  }
  moveField(kart,dt){
    for(const robot of this.robots)this.driveRobot(robot,kart,dt);
    const field=[kart,...this.robots];
    // Repeat for pileups, since separating one pair can push a third kart.
    for(let pass=0;pass<6;pass++){
      let touched=false;
      for(let i=0;i<field.length;i++)for(let j=i+1;j<field.length;j++){
        const a=field[i],b=field[j];
        const bodyA=a===kart?playerBody:robotBody;
        const hit=bumperContact(a,bodyA,b,robotBody);
        if(!hit)continue;
        touched=true;
        const {depth,nx,nz}=hit;
        resolveImpact(a,bodyA,b,hit);
        this.push(a,kart,-nx*depth/2,-nz*depth/2);
        this.push(b,kart,nx*depth/2,nz*depth/2);
      }
      if(!touched)break;
    }
    const line=raceLaps*this.track.length;
    for(const robot of this.robots){
      if(robot.finish===null&&robot.progress>=line){
        const fraction=(line-robot.previousProgress)/(robot.progress-robot.previousProgress);
        robot.finish=this.clock+dt*fraction;
      }
    }
  }
  place(kart){
    return 1+this.robots.filter(r=>r.finish!==null||r.progress>kart.progress).length;
  }
  useItem(kart){
    if(!kart.item||kart.paused||!kart.started||this.result)return;
    if(kart.item==='Turbo')kart.turboTime=3;
    else kart.shieldTime=5;
    kart.item=null;
  }
  step(kart,dt){
    if(this.result||kart.paused)return;
    const beforeLap=kart.lap, beforeProgress=kart.progress, beforeDistance=kart.distance;
    kart.step(dt,()=>this.moveField(kart,dt));
    if(!kart.started)return;
    if(kart.onGrass){
      for(const site of this.grassDiscoveries){
        if(site.foundAt!==null||Math.hypot(kart.x-site.x,kart.z-site.z)>6)continue;
        // At a crossing the physics follows one branch, but both ribbons are road.
        if(this.track.hasCrossings&&this.track.locate(kart.x,kart.z).dist<=this.track.width/2)continue;
        site.foundAt=this.clock;
        this.latestDiscovery=site;
      }
    }
    const passenger=this.passenger;
    const lapPosition=kart.progress-(kart.lap-1)*this.track.length;
    if(passenger.boardedAt===null&&Math.abs(lapPosition-passenger.at)<3&&
        Math.hypot(kart.x-passenger.x,kart.z-passenger.z)<2.7)passenger.boardedAt=this.clock;
    for(const pad of this.musicPads){
      const target=(kart.lap-1)*this.track.length+pad.at;
      if(pad.playedLap===kart.lap||beforeProgress>=target||kart.progress<target)continue;
      if(Math.hypot(kart.x-pad.x,kart.z-pad.z)>pad.halfWidth)continue;
      pad.playedLap=kart.lap;this.noteTime=this.clock;this.notePitch=pad.pitch;
      this.noteCount=this.musicPads.filter(p=>p.playedLap===kart.lap).length;
      if(this.noteCount===3)kart.turboTime=Math.max(kart.turboTime,2.5);
    }
    if(!kart.item&&!kart.turboTime&&!kart.shieldTime){
      for(const box of this.boxes){
        if(box.collectedLap===kart.lap||Math.abs(lapPosition-box.at)>3||Math.hypot(kart.x-box.x,kart.z-box.z)>1.7)continue;
        box.collectedLap=kart.lap;kart.item=Math.random()<.5?'Turbo':'Shield';break;
      }
    }
    const travel=kart.distance-beforeDistance;
    const beingServiced=kart.inPit&&kart.pitTime<pitServiceSeconds;
    this.stoppedTime=travel<.1*dt&&!beingServiced?this.stoppedTime+dt:0;
    if(!kart.onGrass)this.onRoad+=travel;
    if(kart.lap>beforeLap)this.bestLap=Math.min(this.bestLap,kart.lastLap);
    if(kart.lap>raceLaps){
      const fraction=clamp((raceLaps*this.track.length-beforeProgress)/(kart.progress-beforeProgress||1),0,1);
      const time=this.clock+dt*fraction;
      const place=1+this.robots.filter(r=>r.finish!==null&&r.finish<time).length;
      const roadShare=clamp(this.onRoad/Math.max(.001,kart.distance),0,1);
      const beaten=this.robots.length+1-place,clean=roadShare>=.9;
      this.result={place,time,bestLap:this.bestLap,roadShare,beaten,clean,stars:1+beaten+Number(clean)};
      kart.speed=0;kart.keys.clear();
    }
    this.clock+=dt;
  }
}
