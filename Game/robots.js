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
  return faces;
}

function paintRobot(g,robot,faces,depth,project,focal){
  const sn=Math.sin(robot.angle),cs=Math.cos(robot.angle),visible=[];
  for(const face of faces){
    const vertices=face.points.map(([x,y,z])=>{
      const wx=robot.x+x*cs+z*sn,wz=robot.z-x*sn+z*cs;
      return [wx,y,wz,depth(wx,wz)];
    });
    const points=[],near=.32;
    let distance=0;
    for(let i=0;i<vertices.length;i++){
      const a=vertices[i],b=vertices[(i+1)%vertices.length];
      distance+=a[3];
      if(a[3]>=near)points.push(project(a[0],a[1],a[2]));
      if((a[3]>=near)!==(b[3]>=near)){
        const t=(near-a[3])/(b[3]-a[3]);
        points.push(project(a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t));
      }
    }
    if(points.length>=3)visible.push({points,d:distance/vertices.length,face});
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
