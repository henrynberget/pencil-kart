'use strict';

// Flat pencil-colored faces in kart coordinates, with +z pointing toward the nose.
function robotModel(driver){
  const faces=[],ink='#393f35',rubber='#565c50',metal='#aaa996',ivory='#e7e1cd';
  function face(points,fill,label){faces.push({points,fill,label});}
  function shell(footprint,lo,hi,side,top){
    const ring=y=>footprint.map(([x,z])=>[x,y,z]);
    const lower=ring(lo),upper=ring(hi);
    for(let i=0;i<upper.length;i++){
      const j=(i+1)%upper.length;
      face([lower[i],lower[j],upper[j],upper[i]],side);
    }
    face(upper,top);
  }
  function box(x0,x1,y0,y1,z0,z1,side,top=side){
    shell([[x0,z0],[x1,z0],[x1,z1],[x0,z1]],y0,y1,side,top);
  }
  function wheel(x,z){
    const ring=(side,r)=>Array.from({length:12},(_,i)=>{
      const a=i*Math.PI/6;
      return [x+side,.205+r*Math.cos(a),z+r*Math.sin(a)];
    });
    const left=ring(-.125,.205),right=ring(.125,.205);
    for(let i=0;i<12;i++){
      const j=(i+1)%12;
      face([left[i],right[i],right[j],left[j]],i<3||i>9?'#6c7162':rubber);
    }
    for(const sign of [-1,1]){
      face(sign<0?left:right,rubber);face(ring(sign*.127,.105),metal);
    }
  }
  for(const x of [-.62,.62])for(const z of [-.61,.58])wheel(x,z);
  shell([[-.55,-.86],[.55,-.86],[.58,-.39],[.35,.81],[.22,.98],[-.22,.98],[-.35,.81],[-.58,-.39]],.16,.33,driver.color,driver.color);
  box(-.66,.66,.16,.26,-.99,-.87,metal);
  box(-.32,.32,.28,.49,-.83,-.59,ink);
  box(-.32,.32,.24,.36,.68,.91,driver.color,ivory);
  // Rear number plate, bolts, and a bright stripe on the cowl.
  face([[-.29,.47,-.84],[.29,.47,-.84],[.29,.29,-.84],[-.29,.29,-.84]],ivory,driver.name);
  box(-.08,.08,.337,.35,.25,.72,ivory);
  box(-.23,.23,.34,.72,-.38,.12,driver.color,metal);
  box(-.105,.105,.70,.79,-.18,.02,ink);
  for(const sign of [-1,1]){
    box(sign*.33-.055,sign*.33+.055,.46,.59,-.12,.31,metal);
    box(sign*.33-.06,sign*.33+.06,.48,.60,.27,.40,ink);
  }
  // The clipped corners, side-mounted ears and antenna read from every angle.
  shell([[-.22,-.34],[.22,-.34],[.31,-.25],[.31,.10],[.22,.18],[-.22,.18],[-.31,.10],[-.31,-.25]],.76,1.10,metal,ivory);
  box(-.25,.25,.86,1.03,.178,.194,ink);
  for(const x of [-.12,.12])box(x-.045,x+.045,.92,.985,.194,.199,'#f3d58d');
  for(const x of [-.325,.325])box(x-.035,x+.035,.84,1.01,-.18,-.035,driver.color);
  box(-.19,.19,.84,1.01,-.35,-.34,driver.color);
  for(const x of [-.11,0,.11])box(x-.018,x+.018,.87,.96,-.354,-.35,ink);
  box(-.025,.025,1.10,1.27,-.12,-.075,metal);
  box(-.055,.055,1.25,1.33,-.15,-.04,driver.color);
  // Adjacent panels share vertex objects. Project each corner once per view.
  const ids=new Map(),vertices=[];
  for(const face of faces){
    face.indices=face.points.map(point=>{
      if(!ids.has(point)){ids.set(point,vertices.length);vertices.push(point);}
      return ids.get(point);
    });
  }
  return {faces,vertices};
}

function paintRobot(g,robot,model,depth,project,focal){
  const sn=Math.sin(robot.angle),cs=Math.cos(robot.angle),visible=[],near=.32;
  const vertices=model.vertices.map(([x,y,z])=>{
    const wx=robot.x+x*cs+z*sn,wz=robot.z-x*sn+z*cs,d=depth(wx,wz);
    return {wx,y,wz,d,screen:d>=near?project(wx,y,wz):null};
  });
  for(const face of model.faces){
    const points=[],ids=face.indices;
    let distance=0;
    for(let i=0;i<ids.length;i++){
      const a=vertices[ids[i]],b=vertices[ids[(i+1)%ids.length]];
      distance+=a.d;
      if(a.screen)points.push(a.screen);
      if(Boolean(a.screen)!==Boolean(b.screen)){
        const t=(near-a.d)/(b.d-a.d);
        points.push(project(a.wx+(b.wx-a.wx)*t,a.y+(b.y-a.y)*t,a.wz+(b.wz-a.wz)*t));
      }
    }
    if(points.length>=3)visible.push({points,d:distance/ids.length,face});
  }
  visible.sort((a,b)=>b.d-a.d);
  for(const {points,d,face} of visible){
    path(g,points,face.fill,'#464c40',clamp(focal*.008/Math.max(.3,d),.32,1.6));
    if(face.label&&points.length===4){
      const [a,b,c]=points,width=b[0]-a[0];
      if(width>14){
        g.save();g.translate((a[0]+c[0])/2,(a[1]+c[1])/2);
        g.rotate(Math.atan2(b[1]-a[1],width));g.fillStyle='#363c32';
        g.textAlign='center';g.textBaseline='middle';g.font='bold '+Math.max(5,width*.22)+'px Menlo';
        g.fillText(face.label.toUpperCase(),0,0,width*.93);g.restore();
      }
    }
  }
}

// Keep one image per opponent. Draw it at the live position and size until
// the change in perspective is large enough to move a detail by about a pixel.
function createRivalPainter(model){
  const sprite=surface(1,1),ctx=sprite.getContext('2d');
  let view=null;
  return function(g,robot,depth,project,f,d,u,y,cameraAngle,bearing,dpr){
    const scale=f/d;
    if(d<3||scale*dpr*(1+Math.abs(bearing))>210){
      paintRobot(g,robot,model,depth,project,f);
      return;
    }
    const angle=robot.angle-cameraAngle;
    const angleChange=view?Math.abs(Math.sin((angle-view.angle)/2))*2:Infinity;
    if(!view||scale*(angleChange*(1+Math.abs(bearing))+Math.abs(bearing-view.bearing)+
        2*Math.abs(1/d-view.inverseDepth))>1.25||dpr!==view.dpr||
        scale>view.scale*1.18||scale<view.scale*.82){
      // Bound the rotated mesh with a cylinder of radius 1.3 m and height 1.34 m.
      const reach=1.3/(1-1.3/d);
      const halfWidth=Math.ceil(scale*reach*(1+Math.abs(bearing)))+3;
      const above=Math.ceil(scale*(1.34+1.1*1.3/d)/(1-1.3/d))+3;
      const below=Math.ceil(scale*1.1*reach/d)+3;
      const width=2*halfWidth,height=above+below;
      const pixelsWide=Math.ceil(width*dpr),pixelsHigh=Math.ceil(height*dpr);
      if(sprite.width!==pixelsWide||sprite.height!==pixelsHigh){
        sprite.width=pixelsWide;sprite.height=pixelsHigh;
      }else{
        ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,pixelsWide,pixelsHigh);
      }
      const left=Math.floor((u-halfWidth)*dpr),top=Math.floor((y-above)*dpr);
      ctx.setTransform(dpr,0,0,dpr,-left,-top);
      ctx.lineJoin='round';ctx.lineCap='round';
      paintRobot(ctx,robot,model,depth,project,f);
      view={angle,bearing,inverseDepth:1/d,scale,dpr,originX:u-left/dpr,originY:y-top/dpr};
    }
    const ratio=scale/view.scale;
    g.drawImage(sprite,u-view.originX*ratio,y-view.originY*ratio,
      sprite.width*ratio/dpr,sprite.height*ratio/dpr);
  };
}
