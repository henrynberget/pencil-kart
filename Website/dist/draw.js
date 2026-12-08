'use strict';

function path(ctx,points,fill,stroke,width=1,close=true){
  ctx.beginPath();ctx.moveTo(points[0][0],points[0][1]);
  for(let i=1;i<points.length;i++)ctx.lineTo(points[i][0],points[i][1]);
  if(close)ctx.closePath();
  if(fill){ctx.fillStyle=fill;ctx.fill();}
  if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke();}
}
const line=(ctx,points,color='#383c34',width=1)=>path(ctx,points,null,color,width,false);
function polylines(ctx,lines,color,width){
  if(!lines.length)return;
  ctx.beginPath();
  for(const points of lines){
    ctx.moveTo(points[0][0],points[0][1]);
    for(let i=1;i<points.length;i++)ctx.lineTo(points[i][0],points[i][1]);
  }
  ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
}
function oval(ctx,x,y,rx,ry,fill,stroke,width=1){
  ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2);
  if(fill){ctx.fillStyle=fill;ctx.fill();}
  if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke();}
}
function surface(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;return c;}
function hatch(ctx,polygon,color,spacing,slope){
  ctx.save();path(ctx,polygon,null,null);ctx.clip();ctx.strokeStyle=color;ctx.lineWidth=1;ctx.beginPath();
  const xs=polygon.map(p=>p[0]),ys=polygon.map(p=>p[1]);
  const lo=Math.min(...ys),hi=Math.max(...ys),delta=(hi-lo)*slope;
  for(let x=Math.min(...xs)-Math.max(0,delta)-4;x<Math.max(...xs)-Math.min(0,delta)+4;x+=spacing){
    ctx.moveTo(x,lo);ctx.lineTo(x+delta,hi);
  }
  ctx.stroke();ctx.restore();
}

function drawBody(g,design){
  const ink='#383c34',body=design.outline||stockBody;
  path(g,body,design.fill,ink,3.4);hatch(g,body,'rgba(91,55,43,.25)',5,-.44);
  if(!design.outline){
    path(g,[[-20,-117],[-3,-117],[22,7],[-12,7]],'#eee4cc',ink,1.1);
    line(g,[[-140,0],[-113,-36],[-65,-78],[-46,-106]],'#e6a086',2.7);
    line(g,[[143,1],[109,-35],[68,-77],[47,-108]],'#773e31',2);
  }
  g.save();path(g,body,null,null);g.clip();
  for(const mark of design.marks){
    if(mark.points.length===1)oval(g,...mark.points[0],2.4,2.4,mark.color,null);
    else line(g,mark.points,mark.color,4.8);
  }
  g.restore();
}

function createCockpitRenderer(g){
  const ink='#383c34',tau=2*Math.PI;
  // The kart is illustrated in its own local coordinate system, independent of the circuit.
  function frontWheel(wheel,frameTime){
    const radius=50, shoulder=21, sidewall=25;
    const viewAngle=.38-wheel.side*wheel.heading;
    const ca=Math.cos(viewAngle), sa=Math.sin(viewAngle);
    const pitch=.48, cp=Math.cos(pitch), sp=Math.sin(pitch);
    // x runs along the axle. At angle zero the rubber is at the top of the tire.
    function project(x,r,angle){
      const y=r*Math.cos(angle), z=r*Math.sin(angle);
      return [192+x*ca-z*sa,-68-y*cp-(x*sa+z*ca)*sp];
    }
    function arc(x,r,start,sweep,steps){
      const points=[];
      for(let i=0;i<=steps;i++)points.push(project(x,r,start+sweep*i/steps));
      return points;
    }
    const visible=Math.atan2(-ca*cp,sp), start=visible-Math.PI/2;
    const near=sa>=0?-1:1;
    const farEdge=arc(-near*shoulder,radius,start,Math.PI,30);
    const nearEdge=arc(near*shoulder,radius,start,Math.PI,30);
    const rubber=g.createLinearGradient(0,-120,0,-16);
    rubber.addColorStop(0,'#858877');rubber.addColorStop(.38,'#717666');rubber.addColorStop(1,'#51574c');
    // Beveled shoulders connect the tread to the two narrower sidewall circles.
    const farFace=arc(-near*sidewall,radius-4,0,tau,48);
    path(g,farFace,'#62685b',ink,2);
    path(g,[...arc(-near*sidewall,radius-4,start,Math.PI,30),...farEdge.slice().reverse()],'#787d6c',ink,1.8);
    const belt=[...farEdge,...nearEdge.slice().reverse()];
    path(g,belt,rubber,ink,2.2);
    g.save();path(g,belt,null,null);g.clip();
    for(const x of [-12,12])line(g,arc(x,radius,start,Math.PI,30),'rgba(63,69,59,.40)',1);
    const count=12, spacing=tau/count;
    const sweep=wheel.spinRate*frameTime;
    // Reduce fine tread contrast as its angular spacing approaches the frame travel.
    // The single chalk mark stays readable at speeds where individual grooves merge.
    const contrast=1/(1+Math.pow(Math.abs(sweep)/(spacing*.48),2));
    g.globalAlpha=contrast;
    // The grooves never overlap, so each color is stroked as one path.
    const grooves=[],edges=[];
    for(let i=0;i<count;i++){
      const phase=wheel.phase+i*spacing;
      const a=visible+Math.atan2(Math.sin(phase-visible),Math.cos(phase-visible));
      if(a<start-.12||a>start+Math.PI+.12)continue;
      const treadPoint=(x,offset)=>project(x,radius,clamp(a+offset,start,start+Math.PI));
      grooves.push([treadPoint(-21,0),treadPoint(-10,.06),treadPoint(0,.12),treadPoint(11,.05),treadPoint(21,0)]);
      edges.push([treadPoint(-20,.04),treadPoint(-9,.105),treadPoint(0,.155)]);
    }
    polylines(g,grooves,'#42483d',2.2);polylines(g,edges,'#a2a28d',1);
    g.restore();
    const rimX=near*sidewall;
    path(g,[...nearEdge,...arc(rimX,radius-4,start+Math.PI,-Math.PI,30)],'#565c50',ink,1.6);
    path(g,arc(rimX,radius-4,0,tau,48),'#575e51',ink,2);
    line(g,arc(rimX,radius-8,0,tau,48),'#828673',1);
    const hub=arc(rimX,19,0,tau,32);
    path(g,hub,'#969787',ink,1.8);
    // Sweep the paint and the hub openings over part of the exposure at speed.
    const exposure=clamp(sweep*.65,-tau,tau), samples=Math.min(10,1+Math.ceil(Math.abs(exposure)*6));
    g.globalAlpha=1/samples;
    for(let i=0;i<samples;i++){
      const a=wheel.phase+(wheel.side>0 ? .8 : 0)-exposure*(i+.5)/samples;
      const offset=Math.atan2(Math.sin(a-visible),Math.cos(a-visible));
      if(Math.abs(offset)<Math.PI/2){
        const scuff=Math.min(visible+offset+.075,start+Math.PI);
        path(g,[project(near*11,radius,a),project(near*20,radius,a),
          project(near*20,radius,scuff),project(near*13,radius,scuff)],'#bcb8a0',null);
      }
      path(g,[...arc(rimX,41,a,.30,5),...arc(rimX,35,a+.30,-.30,5)],'#ded3af',null);
      g.beginPath();
      for(let j=0;j<3;j++){
        const angle=a+j*tau/3,opening=[...arc(rimX,15,angle,.85,5),...arc(rimX,8,angle+.85,-.85,5)];
        g.moveTo(opening[0][0],opening[0][1]);
        for(let k=1;k<opening.length;k++)g.lineTo(opening[k][0],opening[k][1]);
        g.closePath();
      }
      g.fillStyle='#4b5145';g.fill();
    }
    g.globalAlpha=1;
    path(g,arc(rimX,6,0,tau,16),'#b9b7a2',ink,1.2);
  }
  // The axles sit under the wheels. The tie rods and body sit over them. Neither
  // moves against the camera, so each is painted once at the pixel scale on screen.
  function layer(scale,paint){
    const c=surface(Math.ceil(520*scale),Math.ceil(300*scale)),ctx=c.getContext('2d');
    ctx.setTransform(scale,0,0,scale,260*scale,225*scale);ctx.lineJoin='round';ctx.lineCap='round';
    for(const side of [-1,1]){ctx.save();ctx.scale(side,1);paint(ctx);ctx.restore();}
    return c;
  }
  function axle(ctx){
    const plate=[[75,-35],[168,-88],[189,-84],[91,-22]];
    path(ctx,plate,'#a8a598',ink,2.7);hatch(ctx,plate,'#7e8071',5,.62);
    line(ctx,[[75,-36],[161,-82],[177,-83]],'#eee7ce',2.5);
  }
  function tieRod(ctx){
    line(ctx,[[87,-44],[151,-66],[174,-64]],ink,5);line(ctx,[[87,-45],[150,-68],[173,-66]],'#b4b3a0',1.5);
  }
  let cachedDesign,layerScale=0,under,over;
  function stamp(image,m){
    // Copy at whole pixels when only scaled and moved. A tilt during a bump resamples.
    if(m){g.save();g.setTransform(1,0,0,1,0,0);g.drawImage(image,Math.round(m.e-260*m.a),Math.round(m.f-225*m.a));g.restore();}
    else g.drawImage(image,-260,-225,520,300);
  }
  return function cockpit(kart,frameTime,design,driver){
    g.save();g.lineCap='round';g.lineJoin='round';
    let m=g.getTransform?g.getTransform():null;
    if(m&&(m.b||m.c||m.a!==m.d||!(m.a>0)))m=null;
    const scale=m?m.a:layerScale||2;
    if(design!==cachedDesign||scale!==layerScale){
      under=layer(scale,axle);
      over=layer(scale,tieRod);
      const ctx=over.getContext('2d');ctx.setTransform(scale,0,0,scale,260*scale,225*scale);
      drawBody(ctx,design);
      cachedDesign=design;layerScale=scale;
    }
    if(m&&m.a!==layerScale)m=null;
    stamp(under,m);
    for(const wheel of kart.frontWheels){
      g.save();g.scale(wheel.side,1);frontWheel(wheel,frameTime);g.restore();
    }
    stamp(over,m);
    g.translate(0,-31);g.rotate(kart.steer*.43);
    oval(g,0,-1,100,66,null,ink,17);oval(g,-.5,-2,100,66,null,'#65695c',10);
    oval(g,-.7,-3,102,66,null,'#959481',1.3);
    for(const [x,y] of [[-88,-23],[88,-23],[0,57]]){
      line(g,[[0,0],[x*.64,y*.64-1],[x,y]],ink,13);line(g,[[0,-2],[x*.64,y*.64-3],[x,y-2]],'#999887',6);
    }
    path(g,[[-8,-72],[4,-73],[7,-61],[-7,-60]],'#c16b4f',ink,1);
    oval(g,0,0,20,15,'#e5deca',ink,2.5);
    g.textAlign='center';g.font='italic bold 15px Georgia';g.fillStyle=ink;g.fillText('07',0,5);
    for(const side of [-1,1]){
      g.save();g.scale(side,1);
      path(g,[[85,-29],[92,-35],[101,-35],[111,-26],[115,-11],[139,22],[123,37],[97,4],[88,-2],[83,-12]],driver.suit,ink,2.3);
      path(g,[[98,1],[115,-11],[120,-4],[103,9]],driver.scarf,ink,1.4);
      for(let k=0;k<3;k++)line(g,[[89+k*4,-27-k],[95+k*4,-20-k]],'#e5dec8',1.1);
      g.restore();
    }
    g.restore();
  };
}

// A pair of small pencil illustrations, painted once for the road and dashboard.
function drawPip(waiting){
  const sprite=surface(280,200),p=sprite.getContext('2d'),ink='#384633';
  p.scale(2,2);p.translate(48,94);p.lineJoin='round';p.lineCap='round';
  if(waiting){
    oval(p,4,-2,44,4,'rgba(65,58,38,.18)',null);
    path(p,[[-26,-17],[21,-18],[23,-4],[19,-2],[-25,-2]],'#bb8453',ink,1.6);
    for(const x of [-16,11])line(p,[[x,-16],[x+1,-4]],'#785b45',3);
    line(p,[[45,-4],[46,-56]],'#796646',3.5);
    path(p,[[27,-71],[68,-74],[71,-52],[27,-49]],'#f4e7bf',ink,1.7);
    p.save();p.translate(49,-61);p.rotate(-.065);p.textAlign='center';
    p.font='bold 13px Georgia';p.fillStyle=ink;p.fillText('LIFT?',0,4);p.restore();
    p.translate(0,-15);
  }
  // Folded legs, a round belly, and an orange neckerchief.
  oval(p,-13,-11,12,8,'#71916a',ink,1.6);
  oval(p,12,-10,12,8,'#71916a',ink,1.6);
  oval(p,0,-19,17,16,'#91ad71',ink,1.7);
  oval(p,1,-17,11,10,'#d3d6a2',null);
  path(p,[[-13,-29],[12,-28],[22,-23],[16,-22],[20,-17],[8,-23],[-11,-25]],'#ca714d',ink,1.3);
  oval(p,0,-39,21,13,'#9fbd81',ink,1.7);
  for(const x of [-12,11]){
    oval(p,x,-49,7.5,9,'#9fbd81',ink,1.5);
    oval(p,x,-50,4.5,5.4,'#f7eed5',null);
    oval(p,x+1,-50,2,3,ink,null);
    oval(p,x,-37,3,1.5,'#c89374',null);
    line(p,[[x,-7],[x-4,-3],[x-7,-4]],ink,1.3);
  }
  line(p,[[-8,-37],[-4,-34],[2,-33],[8,-36]],ink,1.3);
  return sprite;
}

function createRenderer(canvas, track, design, driver) {
  const waitingPip=drawPip(true),ridingPip=drawPip(false);
  const g=canvas.getContext('2d',{alpha:false}), ink='#383c34', paper='#f5efdf', rust='#aa4d38', tau=2*Math.PI;
  let seed=714;
  function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}
  function pine(){
    const c=surface(220,372),p=c.getContext('2d');
    p.scale(2,2);p.translate(55,179);p.lineJoin='round';p.lineCap='round';
    path(p,[[-3,0],[-3,-113],[1,-146],[4,0]],'#8b806a','#5b5a4b',1.4);
    line(p,[[-1,-20],[0,-4],[9,-2]],'#8e8874');
    const tones=['#adb09a','#a1a68e','#b7baa0','#a6ac91'];
    const base=tones[Math.floor(random()*tones.length)];
    for(let tier=4;tier>=0;tier--){
      const peak=-177+tier*21,bottom=peak+54+tier*3,wide=12+tier*8;
      const left=-wide*(.85+.15*random()),right=wide*(.85+.15*random());
      const shape=[[0,peak],[right*.29,peak+24],[right*.2,peak+23],[right*.72,bottom-14],
        [right*.59,bottom-16],[right,bottom-3],[right*.68,bottom-8],[right*.56,bottom-3],
        [right*.32,bottom-6],[0,bottom-2],[left*.33,bottom-4],[left*.72,bottom+1],[left*.60,bottom-5],
        [left,bottom],[left*.55,bottom-18],[left*.69,bottom-16],[left*.22,peak+24],[left*.30,peak+25]];
      path(p,shape,base,'#596251',1.5);
      const shade=[[0,peak+8],[3,bottom-4],[left*.68,bottom],[left,bottom],[left*.47,bottom-23]];
      path(p,shade,'rgba(76,88,70,.14)',null);
      hatch(p,shade,'rgba(65,76,60,.55)',3.1,-.8);
      for(let j=0;j<8;j++){
        const t=.26+random()*.67, y=peak+t*(bottom-peak);
        line(p,[[1,y-4],[right*t*.46,y+4],[right*t*.78,y+7]],'#7c866e',.8);
      }
    }
    return c;
  }
  const cockpit=createCockpitRenderer(g);
  const bounds=track.nodes.reduce((b,n)=>[Math.min(b[0],n.x),Math.max(b[1],n.x),Math.min(b[2],n.z),Math.max(b[3],n.z)],[Infinity,-Infinity,Infinity,-Infinity]);
  const pines=Array.from({length:9},pine),trees=[],grass=[];
  for(let i=0;i<650;i++){
    const x=bounds[0]-65+random()*(bounds[1]-bounds[0]+130),z=bounds[2]-60+random()*(bounds[3]-bounds[2]+120),clear=track.locate(x,z).dist;
    if(clear>9.5)trees.push({x,z,h:3+random()*8,variant:Math.floor(random()*pines.length)});
  }
  for(let i=0;i<650;i++){
    const side=random()<.5?-1:1;
    const [x,z]=track.point(random()*track.length,side*(5.8+Math.pow(random(),1.6)*19));
    grass.push([x,z,.12+random()*.35]);
  }
  // Pack every pencil tree at widths a quarter octave apart, largest first. A tree is
  // drawn from the largest copy that fits, so it never grows by more than 19%.
  const pineRows=[];
  let shelfX=0,shelfY=0,shelfHeight=0,atlasWidth=0;
  for(let k=18;k>=0;k--){
    const width=Math.round(8*2**(k/4)),height=Math.round(width*186/110),span=pines.length*(width+2);
    if(shelfX+span>2048){shelfY+=shelfHeight;shelfX=0;shelfHeight=0;}
    pineRows.push({width,height,x:shelfX,y:shelfY});
    shelfX+=span;shelfHeight=Math.max(shelfHeight,height+2);atlasWidth=Math.max(atlasWidth,shelfX);
  }
  const pineAtlas=surface(atlasWidth,shelfY+shelfHeight),atlasContext=pineAtlas.getContext('2d');
  const pineCell=(row,i)=>[row.x+i*(row.width+2)+1,row.y+1,row.width,row.height];
  // Reduce each copy from the next larger one, so every step stays a gentle resample.
  pineRows.forEach((row,r)=>pines.forEach((pine,i)=>{
    if(r)atlasContext.drawImage(pineAtlas,...pineCell(pineRows[r-1],i),...pineCell(row,i));
    else atlasContext.drawImage(pine,...pineCell(row,i));
  }));
  let forestImage=pineAtlas;
  if(typeof createImageBitmap==='function'){
    createImageBitmap(pineAtlas).then(bitmap=>{forestImage=bitmap;}).catch(()=>{});
  }
  const pit=track.pit;
  const besidePit=(s,side)=>side===pit.side&&s>=pit.start&&s<=pit.end;
  const road=track.nodes.map((n,i)=>{
    const w=track.width/2;
    const mid=n.at+n.len/2;
    const curbSides=[0,2].filter(t=>{
      const side=t===0?-1:1;
      return !besidePit(mid,side)&&(!track.hasCrossings||track.locate(...track.point(mid,side*(w+.24))).dist>=w);
    });
    return {mid:[n.x,n.z], edges:[-w-.48,-w,w,w+.48].map(o=>[n.x+n.rx*o,n.z+n.rz*o]),
      curbSides,
      wear:[0,1,2].map(k=>{
        const s=(random()-.5)*track.width*.95,len=.18+random()*1.5;
        return [track.point(n.at+random()*.4,s),track.point(n.at+len,s+.04+random()*.12)];
      })};
  });
  const stripes=[];
  const pitPoint=(s,o)=>track.point(s,o*pit.side);
  const pitSign=pitPoint(pit.end,pit.outer+1);
  const pitInner=track.width/2;
  for(let s=pit.start;s<pit.end;s+=1){
    const end=Math.min(s+1,pit.end);
    stripes.push({p:[pitPoint(s,pitInner),pitPoint(end,pitInner),pitPoint(end,pit.outer),pitPoint(s,pit.outer)],color:'#a5ae97'});
    stripes.push({p:[pitPoint(s,pit.outer-.16),pitPoint(end,pit.outer-.16),pitPoint(end,pit.outer),pitPoint(s,pit.outer)],color:paper});
  }
  for(const s of [pit.start+.3,pit.start+1,pit.end-1,pit.end-.3])
    stripes.push({p:[pitPoint(s,pitInner+.2),pitPoint(s+.15,pitInner+.2),pitPoint(s+.15,pit.outer-.16),pitPoint(s,pit.outer-.16)],color:paper});
  for(let row=0;row<2;row++)for(let i=0;i<16;i++){
    const left=-5+i*.625,s=row*.55;
    stripes.push({p:[track.point(s,left),track.point(s+.55,left),track.point(s+.55,left+.625),track.point(s,left+.625)],color:(row+i)%2?'#54594c':paper});
  }
  for(const s of [-5,-10,-15,-20,-25]){
    for(const side of [-1,1]){
      const x=side*2.65;
      stripes.push({p:[track.point(s,x-.75),track.point(s+.11,x-.75),track.point(s+.11,x+.75),track.point(s,x+.75)],color:'#e9e4d3'});
    }
  }
  const posts=[];
  for(let s=7;s<track.length;s+=11){
    for(const side of [-1,1]){
      if(besidePit(s,side))continue;
      const [x,z]=track.point(s,side*6.45);
      if(!track.hasCrossings||track.locate(x,z).dist>track.width/2+.5)posts.push({x,z});
    }
  }

  // Compose the overhead sketch once. Only the driver's position and heading move.
  const minX=Math.min(...track.nodes.map(n=>n.x)),maxX=Math.max(...track.nodes.map(n=>n.x));
  const minZ=Math.min(...track.nodes.map(n=>n.z)),maxZ=Math.max(...track.nodes.map(n=>n.z));
  const mapScale=Math.min(87/(maxX-minX),81/(maxZ-minZ));
  const mapPoint=(x,z)=>[(x-(minX+maxX)/2)*mapScale,((minZ+maxZ)/2-z)*mapScale];
  const outline=track.nodes.map(n=>mapPoint(n.x,n.z));
  const rivals=drivers.map(driver=>createRivalPainter(robotModel(driver)));
  const reducedMotion=window.matchMedia('(prefers-reduced-motion: reduce)');
  function map(k,w,robots){
    g.save();g.translate(w-76,63);g.rotate(.045);
    path(g,outline,null,'rgba(249,244,225,.90)',7);path(g,outline,null,'#626857',2);
    const [px,py]=mapPoint(...pitSign);
    oval(g,px,py,6,6,'#47614a',paper,1);
    g.fillStyle=paper;g.font='bold 9px Menlo';g.textAlign='center';g.fillText('P',px,py+3);
    for(const r of robots)oval(g,...mapPoint(r.x,r.z),2.6,2.6,r.color,ink,.7);
    const [x,y]=mapPoint(k.x,k.z);g.translate(x,y);g.rotate(k.angle);
    path(g,[[0,-6],[4,4],[0,2],[-4,4]],rust,paper,1.2);g.restore();
  }
  // Change only the race canvas resolution after sustained slow or fast frames.
  // The browser keeps the controls at the display resolution.
  // Each step lowers the resolution by an eighth, down to 0.75 canvas pixels per CSS pixel.
  let qualityStep=0,windowTime=0,slowTime=0,fastWindows=0;
  function pixelRatio(frameTime,racing){
    const native=Math.min(window.devicePixelRatio||1,1.5);
    const lowest=Math.max(0,Math.floor((1-.75/native)/.125+1e-9));
    if(racing&&frameTime>0){
      windowTime+=frameTime;
      if(frameTime>1/43)slowTime+=frameTime;
      if(windowTime>=1){
        if(slowTime>windowTime*.45){
          qualityStep=Math.min(lowest,qualityStep+1);fastWindows=0;
        }else if(slowTime<windowTime*.05){
          if(++fastWindows>=12){qualityStep=Math.max(0,qualityStep-1);fastWindows=0;}
        }else fastWindows=0;
        windowTime=0;slowTime=0;
      }
    }else{windowTime=0;slowTime=0;fastWindows=0;}
    qualityStep=Math.min(qualityStep,lowest);
    return native*(1-qualityStep*.125);
  }
  return function draw(kart,frameTime,race){
    const {robots,boxes,passenger,musicPads,grassDiscoveries}=race;
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(w<1||h<1)return;
    const dpr=pixelRatio(frameTime,kart.started&&!kart.paused);
    if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);}
    g.setTransform(dpr,0,0,dpr,0,0);g.lineJoin='round';g.lineCap='round';
    const hit=kart.impact;
    const recoil=!reducedMotion.matches&&hit.age<.65?
      hit.strength*Math.exp(-8*hit.age)*Math.cos(24*hit.age):0;
    const horizon=h*(.44+.022*recoil*hit.forward), f=Math.min(w*.80,h*1.26), sn=Math.sin(kart.angle), cs=Math.cos(kart.angle);
    const eye=1.07+Math.sin(kart.distance*1.8)*Math.min(.007,Math.abs(kart.speed)*.0004);
    const depth=(x,z)=>(x-kart.x)*sn+(z-kart.z)*cs;
    const side=(x,z)=>(x-kart.x)*cs-(z-kart.z)*sn;
    function project(x,y,z){const d=depth(x,z);return [w/2+f*side(x,z)/d,horizon-f*(y-eye)/d];}
    function clipped(points){
      const poly=[],near=.34;
      for(let i=0;i<points.length;i++){
        const a=points[i],b=points[(i+1)%points.length],ad=depth(a[0],a[1]),bd=depth(b[0],b[1]);
        if(ad>=near)poly.push(project(a[0],0,a[1]));
        if((ad>=near)!==(bd>=near)){const t=(near-ad)/(bd-ad);poly.push(project(a[0]+(b[0]-a[0])*t,0,a[1]+(b[1]-a[1])*t));}
      }
      return poly;
    }
    function face(points,fill,stroke=null){
      const poly=clipped(points);
      if(poly.length>=3)path(g,poly,fill,stroke,.7);
    }
    // Add a ground polygon to the current path. Shapes on the flat ground never hide
    // one another, so all shapes of one color can be filled with a single call. One
    // fill also leaves no seams between road segments, and validateLoop rejects folds.
    function addFace(points){
      const poly=clipped(points);
      if(poly.length<3)return;
      g.moveTo(poly[0][0],poly[0][1]);
      for(let i=1;i<poly.length;i++)g.lineTo(poly[i][0],poly[i][1]);
      g.closePath();
    }
    g.fillStyle=paper;g.fillRect(0,0,w,h);
    // Azimuth-locked crags and pencil hatching keep the skyline fixed as the kart turns.
    for(let layer=0;layer<2;layer++){
      const ridge=[],marks=[];
      for(let px=-8;px<=w+8;px+=6){
        const a=kart.angle+Math.atan((px-w/2)/f);
        const rock=Math.abs(Math.sin(a*3+layer*.9)*.50+Math.sin(a*6+1.3)*.27+Math.sin(a*15+.6)*.13+Math.cos(a*38)*.048+Math.sin(a*77)*.017);
        const y=horizon-h*(layer?.018+rock*.145:.075+rock*.26);
        ridge.push([px,y]);if(rock>.18)marks.push([[px,y+3],[px-7-rock*8,y+9+rock*19]]);
      }
      path(g,[...ridge,[w+8,horizon+2],[-8,horizon+2]],layer?'#d3d4bd':'#e2dfcc',null);
      g.beginPath();
      for(const [a,b] of marks){g.moveTo(a[0],a[1]);g.lineTo(b[0],b[1]);}
      g.strokeStyle=layer?'#c1c4ac':'#cdc9b5';g.lineWidth=.8;g.stroke();
      line(g,ridge,layer?'#939984':'#aba995',1.2);
    }
    g.fillStyle='#dcdcc3';g.fillRect(0,horizon,w,h-horizon);
    if(kart.lap===raceLaps&&kart.clock<7){
      const t=reducedMotion.matches?.54:kart.clock/7;
      g.save();g.translate(w*(1.16*t-.08),h*(.19-.045*Math.sin(t*Math.PI*2)));
      const size=Math.min(w/900,h/500);g.scale(size,size);g.rotate(-.12);
      path(g,[[-38,-12],[38,-4],[-21,11],[-18,2]],'#faf4de',ink,1.6);
      path(g,[[-18,2],[38,-4],[-18,17],[-22,10]],'#c2c7b2',ink,1.3);
      line(g,[[-35,-11],[-18,2],[33,-4]],'#8f927d',1.2);g.restore();
    }
    const blades=[];
    g.beginPath();
    for(const [x,z,size] of grass){
      const d=depth(x,z);if(d<.6||d>95||Math.abs(side(x,z))>d*w/(2*f)+.5)continue;
      const [u,y]=project(x,0,z),s=f*size/d;
      g.moveTo(u-s*.7,y-s*.35);g.lineTo(u,y);g.lineTo(u+s*.26,y-s*.75);
      if(s>4)blades.push(u+s*.15,y,u+s*.85,y-s*.32);
    }
    g.strokeStyle='#a7ac91';g.lineWidth=.9;g.stroke();
    g.beginPath();
    for(let i=0;i<blades.length;i+=4){g.moveTo(blades[i],blades[i+1]);g.lineTo(blades[i+2],blades[i+3]);}
    g.strokeStyle='#919a80';g.lineWidth=.8;g.stroke();
    const order=[];
    for(let i=0;i<road.length;i++){
      const a=road[i],j=(i+1)%road.length,b=road[j],d=depth(a.mid[0],a.mid[1]);
      if(d< -5||Math.abs(side(a.mid[0],a.mid[1]))>Math.max(d,0)*w/(2*f)+10)continue;
      order.push({i,j,d});
    }
    g.beginPath();
    for(const {i,j} of order){
      const a=road[i].edges,b=road[j].edges;
      addFace([a[1],b[1],b[2],a[2]]);
    }
    g.fillStyle='#cecabb';g.fill();
    for(const red of [false,true]){
      g.beginPath();
      for(const {i,j} of order){
        if((Math.floor(i/2)%2===1)!==red)continue;
        const a=road[i].edges,b=road[j].edges;
        for(const t of road[i].curbSides)addFace([a[t],b[t],b[t+1],a[t+1]]);
      }
      g.fillStyle=red?'#b16c55':'#ede6d4';g.fill();g.strokeStyle='#736e60';g.lineWidth=.7;g.stroke();
    }
    g.beginPath();
    for(const {i,d} of order){
      if(d>.6)for(const [p,q] of road[i].wear){
        if(depth(...p)>.45&&depth(...q)>.45){
          const from=project(p[0],0,p[1]),to=project(q[0],0,q[1]);
          g.moveTo(from[0],from[1]);g.lineTo(to[0],to[1]);
        }
      }
    }
    g.strokeStyle='#b5b1a2';g.lineWidth=.85;g.stroke();
    for(const stripe of stripes)face(stripe.p,stripe.color);
    for(const pad of musicPads){
      const d=depth(pad.x,pad.z);
      if(d< -4||d>110||Math.abs(side(pad.x,pad.z))>Math.max(0,d)*w/(2*f)+5)continue;
      face(pad.bar,pad.playedLap===kart.lap?'#e8e0c9':pad.color,ink);
      face(pad.note,ink);
    }
    const objects=[];
    function add(obj,x,z,type,pad){
      const d=depth(x,z);if(d>.65&&d<165&&Math.abs(side(x,z))<=d*w/(2*f)+pad)objects.push({obj,x,z,d,type});
    }
    for(const t of trees)add(t,t.x,t.z,'tree',4);
    for(const box of boxes)if(box.collectedLap!==kart.lap)add(box,box.x,box.z,'item',1);
    if(passenger&&passenger.boardedAt===null)add(passenger,passenger.x,passenger.z,'passenger',1.5);
    for(const site of grassDiscoveries)add(site,site.x,site.z,'discovery',2);
    add(null,...pitSign,'pit',2);
    for(const p of posts)add(p,p.x,p.z,'post',1);
    robots.forEach((r,i)=>add(i,r.x,r.z,'robot',1.4));
    add(null,track.nodes[0].x,track.nodes[0].z,'gate',8);objects.sort((a,b)=>b.d-a.d);
    for(const {obj,x,z,d,type} of objects){
      const [u,y]=project(x,0,z);
      if(type==='robot'){
        rivals[obj](g,robots[obj],depth,project,f,d,u,y,kart.angle,(u-w/2)/f,dpr);
      }else if(type==='discovery'){
        const scale=f/d*.036;
        g.save();g.translate(u,y);g.scale(scale,scale);
        drawGrassDiscovery(g,obj.kind,obj.foundAt===null?null:race.clock-obj.foundAt,reducedMotion.matches);
        g.restore();
      }else if(type==='passenger'){
        const size=f/d*.019;
        g.drawImage(waitingPip,u-48*size,y-94*size,140*size,100*size);
      }else if(type==='item'){
        const scale=f/d;
        g.save();g.translate(u,y);g.scale(scale,scale);
        oval(g,0,0,.51,.075,'rgba(73,66,46,.21)',null);
        g.translate(0,-.72+(reducedMotion.matches?0:.07*Math.sin(kart.distance*.16+obj.at)));
        path(g,[[-.5,-.38],[.25,-.29],[.25,.45],[-.5,.36]],'#e1b650',ink,.035);
        path(g,[[.25,-.29],[.52,-.48],[.52,.26],[.25,.45]],'#b78543',ink,.03);
        path(g,[[-.5,-.38],[-.22,-.57],[.52,-.48],[.25,-.29]],'#f5dea0',ink,.03);
        g.fillStyle=ink;g.textAlign='center';g.font='bold .68px Georgia';g.fillText('?',-.12,.24);g.restore();
      }else if(type==='tree'){
        const s=f*obj.h/d;
        const width=s*110/179,pixels=width*dpr;
        const row=pineRows.find(r=>r.width<=pixels)||pineRows[pineRows.length-1];
        // Nearest sampling is much cheaper than filtering and keeps a small enlargement crisp.
        const sharp=pixels>=row.width&&pixels<row.width*1.2;
        if(sharp)g.imageSmoothingEnabled=false;
        g.drawImage(forestImage,...pineCell(row,obj.variant),u-width/2,y-s,width,s*186/179);
        if(sharp)g.imageSmoothingEnabled=true;
      }else if(type==='pit'){
        const s=f/d;
        g.save();g.translate(u,y);g.scale(s,s);
        line(g,[[0,0],[0,-2.45]],ink,.09);
        path(g,[[-.8,-2.65],[.8,-2.65],[.8,-1.95],[-.8,-1.95]],'#47614a',ink,.045);
        g.fillStyle=paper;g.textAlign='center';g.font='bold .46px Menlo';g.fillText('PIT',0,-2.13);
        for(let i=0;i<3;i++){
          oval(g,.58,-.12-i*.19,.48,.165,'#50564b',ink,.035);
          oval(g,.58,-.18-i*.19,.40,.085,'#777b6c',ink,.025);
          oval(g,.58,-.19-i*.19,.23,.05,ink,null);
        }
        g.restore();
      }else if(type==='post'){
        const s=f/d;line(g,[[u,y],[u-.01*s,y-.64*s]],ink,Math.max(.9,s*.075));
        line(g,[[u-.01*s,y-.51*s],[u-.01*s,y-.65*s]],'#ba6049',Math.max(1,s*.09));
      }else{
        const left=track.point(0,-6),right=track.point(0,6);
        for(const p of [left,right])if(depth(...p)>.45){
          const base=project(p[0],0,p[1]),top=project(p[0],4.75,p[1]),sw=Math.max(1,f*.12/depth(...p));
          line(g,[base,top],ink,sw+1.5);line(g,[base,top],'#9f9986',sw);
        }
        if(Math.min(depth(...left),depth(...right))>1){
          const uv=(o,y)=>{const p=track.point(0,o);return project(p[0],y,p[1]);};
          path(g,[uv(-6,4.75),uv(6,4.75),uv(6,3.72),uv(-6,3.72)],'#f1e9d4',ink,1.5);
          for(const sign of [-1,1])for(let r=0;r<2;r++)for(let k=0;k<4;k++)if((k+r)%2===0){
            const a=sign*(3.8+k*.50),b=sign*(4.3+k*.50),y=4.68-r*.44;
            path(g,[uv(a,y),uv(b,y),uv(b,y-.44),uv(a,y-.44)],'#646757',null);
          }
          const a=uv(-3.45,3.94),b=uv(3.45,3.94),span=Math.hypot(b[0]-a[0],b[1]-a[1]);
          if(span>8){
            g.save();g.translate((a[0]+b[0])/2,(a[1]+b[1])/2);let tilt=Math.atan2(b[1]-a[1],b[0]-a[0]);
            if(Math.abs(tilt)>Math.PI/2)tilt+=Math.PI;
            g.rotate(tilt);g.fillStyle=ink;g.textAlign='center';g.font='italic bold '+Math.max(2,span*.132)+'px Georgia';g.fillText(track.name,0,0,span*.98);g.restore();
          }
        }
      }
    }
    const scale=Math.min(w/950,h/445),bounce=Math.sin(kart.distance*1.8)*Math.min(.85,Math.abs(kart.speed)*.04);
    g.save();g.translate(w/2+recoil*hit.side*20*scale,h+10+(bounce-recoil*hit.forward*10)*scale);
    g.rotate(-recoil*hit.side*.042);g.scale(scale,scale);
    cockpit(kart,frameTime,design,driver);
    if(passenger&&passenger.boardedAt!==null){
      g.save();g.translate(-72,-68);
      if(!reducedMotion.matches)g.rotate(.06*kart.steer);
      g.drawImage(ridingPip,-36,-70.5,105,75);g.restore();
    }
    g.restore();map(kart,w,robots);
  };
}
