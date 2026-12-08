'use strict';

(()=>{
  const byId=id=>document.getElementById(id), book=byId('book'), paper=byId('sheet');
  const ctx=paper.getContext('2d'), paintCockpit=createCockpitRenderer(ctx);
  const visitor=createSheetVisitor(byId('sheetVisitor'),metrics);
  const previewKart=new Kart(circuit);
  const stockRoute=circuit.nodes.map(n=>[255+n.x*2.12,240-n.z*2.12]);
  const factoryResult={track:circuit,route:stockRoute,message:'Pine Hollow · '+Math.round(circuit.length)+' m'};
  let tab='track', tool='outline', color=pencils[1], loop=null, design=stockDesign(), result=factoryResult;
  let stroke=null, pointer=null, oldLoops=[], oldBodies=[], artHint='', correctionHint='', drawQueued=false;
  let correcting=null;
  let photo=null,photoRequest=0,photoLoading=false,handle=null;
  let driver=stockDriver();
  const nativeBook=window.webkit&&window.webkit.messageHandlers&&window.webkit.messageHandlers.sketchbook;
  const cameraAvailable=Boolean(navigator.mediaDevices&&navigator.mediaDevices.getUserMedia&&typeof document.getElementById('cameraDialog').showModal==='function');
  const isTrack=()=>tab==='track';
  function refresh(){
    const choosing=tab==='driver',drawingKart=tab==='kart';
    const reviewing=isTrack()&&Boolean(photo);
    byId('trackTab').setAttribute('aria-pressed',String(isTrack()));
    byId('kartTab').setAttribute('aria-pressed',String(drawingKart));
    byId('driverTab').setAttribute('aria-pressed',String(choosing));
    byId('artTools').hidden=!drawingKart;byId('driverTools').hidden=!choosing;
    byId('drawingActions').hidden=choosing||reviewing;book.classList.toggle('driverSheet',choosing);
    byId('paperTools').hidden=!reviewing;byId('importPaper').hidden=!isTrack();
    byId('takePhoto').hidden=!isTrack()||!cameraAvailable;byId('takePhoto').disabled=photoLoading;
    byId('importPaper').disabled=photoLoading;byId('reverseTrace').disabled=!photo||photo.manual;
    byId('useTrace').disabled=!photo||photo.manual||!photo.check.track;
    byId('retrace').hidden=!photo||photo.manual;
    if(choosing){
      if(byId('driverName').value!==driver.name)byId('driverName').value=driver.name;
      for(const b of byId('roster').children)b.setAttribute('aria-pressed',String(b.dataset.kind===driver.kind));
      for(const key of ['suit','scarf'])for(const b of byId(key+'Colors').children)
        b.setAttribute('aria-pressed',String(b.dataset.color===driver[key]));
    }
    byId('outlineTool').setAttribute('aria-pressed',String(tool==='outline'));
    byId('pencilTool').setAttribute('aria-pressed',String(tool==='pencil'));
    for(const b of byId('palette').children)b.setAttribute('aria-pressed',String(b.dataset.color===color));
    label(byId('sheetTitle'),choosing?'Choose your driver':isTrack()?'Draw a circuit':'Draw your kart');
    byId('directions').hidden=choosing;
    label(byId('directions'),isTrack()?'Draw one lap and finish inside the start ring. You can cross your line to make a figure eight. Race through each crossing in the order you drew it.':
      tool==='outline'?'Pick a body color and trace its silhouette between the wheels. Release to fill the shape.':'Draw stripes, numbers, or details on the body. Change pencil colors between strokes.');
    if(reviewing){
      label(byId('sheetTitle'),'Paper track');
      label(byId('directions'),photo.manual?'Trace one lap over the photo and finish where you started.':'Click a dot to set the start. Drag dots to adjust the route, then check the arrow for racing direction.');
    }
    label(byId('useStock'),isTrack()?'Use Pine Hollow':'Factory body');
    byId('useStock').disabled=isTrack()?loop===null:!design.outline&&!design.marks.length;
    byId('undoSketch').disabled=(isTrack()?oldLoops:oldBodies).length===0;
    byId('correctSketch').hidden=!isTrack()||!result.repair;
    byId('correctSketch').disabled=stroke!==null||Boolean(correcting)||Boolean(correctionHint);
    label(byId('correctSketch'),correcting?'Correcting…':'Auto-correct');
    byId('raceSketch').disabled=!result.track||stroke!==null||Boolean(photo)||photoLoading;
    let message=isTrack()?(correctionHint||result.message):!result.track?'Fix the loop on the Track sheet before racing.':(drawingKart&&artHint)||'Ready to race · '+result.track.name;
    if(photoLoading)message='Preparing the paper track…';
    if(photo)message=reviewing?photo.check.message:'Finish your paper import on the Track sheet.';
    label(byId('validation'),message);
    byId('validation').classList.toggle('problem',reviewing?!photo.check.track:!result.track||(drawingKart&&Boolean(artHint)));
    redraw();
  }
  function chooseTab(next){visitor.clear();correcting=null;abortStroke();tab=next;refresh();}
  function startEditor(){
    suspend();editing=true;loop=setup.loop;design=setup.design;driver={...setup.driver};
    if(nativeBook)nativeBook.postMessage(true);
    result=loop?validateLoop(loop):factoryResult;tab='track';oldLoops=[];oldBodies=[];artHint='';correctionHint='';
    document.body.classList.add('editing');book.hidden=false;refresh();byId('trackTab').focus();
  }
  function leave(){
    visitor.clear();
    photoRequest++;photoLoading=false;photo=null;
    correcting=null;abortStroke();editing=false;book.hidden=true;document.body.classList.remove('editing');
    if(nativeBook)nativeBook.postMessage(false);
    prev=0;requestRaceFrame();byId('customize').focus();
  }
  function setLoop(next,checked){
    photoRequest++;photoLoading=false;
    correcting=null;oldLoops.push(loop);if(oldLoops.length>24)oldLoops.shift();
    loop=next;result=checked||(loop?validateLoop(loop):factoryResult);correctionHint='';
    visitor.clear();
    if(loop&&result.track){
      visitor.show(result.crossing?{kind:'moth',point:result.crossing}:{kind:'mouse',track:result.track});
    }
  }
  function setBody(next){
    visitor.clear();
    oldBodies.push(design);if(oldBodies.length>24)oldBodies.shift();
    design=next;artHint='';
  }
  byId('customize').onclick=startEditor;byId('leaveBook').onclick=leave;
  byId('importPaper').onclick=()=>byId('photoFile').click();
  function checkTrace(){
    photo.check=validateLoop(photo.points.concat([photo.points[0]]));
  }
  function beginImport(){
    visitor.clear();
    photoLoading=true;correcting=null;correctionHint='';refresh();return ++photoRequest;
  }
  async function loadPhoto(source,request){
    try{
      const next=await readPaper(source);
      if(request!==photoRequest)return;
      photo=next;
      if(photo.manual)photo.check={message:'No closed line found. Trace the loop over your photo.'};
      else checkTrace();
    }catch(err){
      if(request===photoRequest)correctionHint=err.message||'Try a JPEG or PNG photo.';
    }finally{if(request===photoRequest){photoLoading=false;refresh();}}
  }
  byId('photoFile').onchange=e=>{
    const file=e.target.files[0];e.target.value='';
    if(file&&editing&&isTrack())loadPhoto(file,beginImport());
  };
  byId('takePhoto').onclick=async()=>{
    const request=beginImport();
    const image=await photographTrack();
    if(request!==photoRequest||!editing)return;
    if(image)await loadPhoto(image,request);
    else{photoLoading=false;refresh();}
  };
  byId('reverseTrace').onclick=()=>{photo.points=[photo.points[0],...photo.points.slice(1).reverse()];checkTrace();refresh();};
  byId('retrace').onclick=()=>{photo.manual=true;photo.check={message:'Draw over the photo in racing order.'};refresh();};
  byId('useTrace').onclick=()=>{
    if(!photo||photo.manual||!photo.check.track)return;
    setLoop(photo.points.concat([photo.points[0]]),photo.check);photo=null;refresh();
  };
  byId('cancelTrace').onclick=()=>{abortStroke();photo=null;refresh();};
  byId('raceSketch').onclick=()=>{
    if(!result.track||stroke||photo||photoLoading)return;
    raceSetup(loop,result.track,design,{...driver,name:driver.name.trim()||racers[driver.kind].name});leave();
  };
  byId('trackTab').onclick=()=>chooseTab('track');byId('kartTab').onclick=()=>chooseTab('kart');
  byId('driverTab').onclick=()=>chooseTab('driver');
  byId('driverName').oninput=e=>{driver.name=e.target.value;redraw();};
  for(const [kind,character] of Object.entries(racers)){
    const b=document.createElement('button'),icon=surface(90,96);
    driverIcon(icon,{...stockDriver(),kind});icon.setAttribute('aria-hidden','true');
    b.dataset.kind=kind;b.append(icon,character.label);byId('roster').appendChild(b);
    b.onclick=()=>{
      if(!driver.name.trim()||driver.name===racers[driver.kind].name)driver.name=character.name;
      driver.kind=kind;refresh();
    };
  }
  byId('outlineTool').onclick=()=>{tool='outline';artHint='';refresh();};
  byId('pencilTool').onclick=()=>{tool='pencil';artHint='';refresh();};
  const names=['Graphite','Brick','Ochre','Pine','Slate blue','Cream'];
  for(const palette of ['palette','suit','scarf']){
    const group=byId(palette==='palette'?palette:palette+'Colors');
    pencils.forEach((shade,i)=>{
      const b=document.createElement('button');b.className='swatch';b.style.backgroundColor=shade;
      b.title=names[i];b.setAttribute('aria-label',names[i]);b.dataset.color=shade;
      b.onclick=()=>{if(palette==='palette')color=shade;else driver[palette]=shade;refresh();};
      group.appendChild(b);
    });
  }
  byId('correctSketch').onclick=async()=>{
    if(!isTrack()||stroke||correcting||!result.repair)return;
    const request={};correcting=request;refresh();
    const fixed=await correctLoop(loop,result,()=>correcting===request);
    if(correcting!==request)return;
    correcting=null;
    if(fixed){
      setLoop(fixed.loop,fixed.result);
      correctionHint='Corrected · '+result.message;
    }else{
      correctionHint='Please redraw the marked area. '+result.message;
    }
    refresh();
  };
  byId('useStock').onclick=()=>{if(isTrack())setLoop(null);else setBody(stockDesign());refresh();};
  byId('undoSketch').onclick=()=>{
    visitor.clear();
    if(isTrack()&&oldLoops.length){correcting=null;correctionHint='';loop=oldLoops.pop();result=loop?validateLoop(loop):factoryResult;}
    if(!isTrack()&&oldBodies.length){design=oldBodies.pop();artHint='';}
    refresh();
  };
  window.addEventListener('keydown',e=>{
    if(editing&&!byId('cameraDialog').open&&e.key==='Escape'){e.preventDefault();if(stroke||handle){abortStroke();refresh();}else if(photo&&isTrack()){photo=null;refresh();}else leave();}
  });

  function metrics(){
    const w=paper.clientWidth,h=paper.clientHeight,scale=Math.min(w/sheet.w,h/sheet.h);
    return {w,h,scale,left:(w-scale*sheet.w)/2,top:(h-scale*sheet.h)/2};
  }
  function drawSheet(){
    drawQueued=false;if(!editing)return;
    const {w,h,scale,left,top}=metrics();if(!scale)return;
    const dpr=Math.min(window.devicePixelRatio||1,2);
    if(paper.width!==Math.round(w*dpr)||paper.height!==Math.round(h*dpr)){paper.width=Math.round(w*dpr);paper.height=Math.round(h*dpr);}
    ctx.setTransform(dpr,0,0,dpr,0,0);ctx.fillStyle='#f8f4e6';ctx.fillRect(0,0,w,h);
    ctx.translate(left,top);ctx.scale(scale,scale);ctx.lineJoin='round';ctx.lineCap='round';
    ctx.beginPath();
    for(let x=0;x<=sheet.w;x+=20){ctx.moveTo(x,0);ctx.lineTo(x,sheet.h);}
    for(let y=0;y<=sheet.h;y+=20){ctx.moveTo(0,y);ctx.lineTo(sheet.w,y);}
    ctx.lineWidth=.65;ctx.strokeStyle='#dedecd';ctx.stroke();
    if(isTrack()&&photo){
      ctx.save();ctx.globalAlpha=.58;ctx.drawImage(photo.canvas,0,0);ctx.restore();
      if(stroke){oval(ctx,...stroke[0],22,22,null,'#92503c',1);line(ctx,stroke,'#a64930',3);return;}
      if(photo.manual)return;
      const pts=photo.points;
      if(!handle&&photo.check.route)path(ctx,photo.check.route,null,'rgba(88,127,85,.23)',photo.check.track.width/sheet.metresPerUnit);
      path(ctx,pts,null,'#a64930',2.5);
      for(const p of pts)oval(ctx,...p,3,3,'#f8eed6','#92503c',1);
      const a=pts[0],b=pts[1],angle=Math.atan2(b[1]-a[1],b[0]-a[0]);
      ctx.save();ctx.translate(...a);ctx.rotate(angle);
      path(ctx,[[-5,-6],[9,0],[-5,6]],'#3f694e','#fff4db',1.5);ctx.restore();
      if(photo.check.spot)oval(ctx,...photo.check.spot,11,11,null,'#92422e',2);
      return;
    }
    if(isTrack()){
      const route=stroke||result.route||loop;
      if(!route||!route.length)return;
      if(!stroke&&result.track){
        const width=loop?result.track.width/sheet.metresPerUnit:result.track.width*2.12;
        path(ctx,route,null,'#626b5c',width+2);path(ctx,route,null,'#d4d0bb',width);
        ctx.setLineDash([6,7]);path(ctx,route,null,'#898d79',1.4);ctx.setLineDash([]);
        const a=route[0],b=route[1],heading=Math.atan2(b[1]-a[1],b[0]-a[0]);
        ctx.save();ctx.translate(a[0],a[1]);ctx.rotate(heading);
        for(let j=0;j<6;j++)for(let k=0;k<2;k++){
          ctx.fillStyle=(k+j)%2?'#f6f1de':'#41483b';ctx.fillRect(k*3.5-3.5,(j-3)*width/6,3.5,width/6);
        }
        ctx.restore();
        for(let i=Math.floor(route.length*.12);i<route.length;i+=Math.max(1,Math.floor(route.length/3))){
          const a=route[i],b=route[(i+1)%route.length];
          ctx.save();ctx.translate(a[0],a[1]);ctx.rotate(Math.atan2(b[1]-a[1],b[0]-a[0]));
          path(ctx,[[-4,-4],[4,0],[-4,4]],null,'#596749',2,false);ctx.restore();
        }
      }else{
        ctx.setLineDash([4,4]);oval(ctx,...route[0],22,22,null,'#a45c43',1.7);ctx.setLineDash([]);
        line(ctx,route,stroke?'#41493e':'#945842',3.8);oval(ctx,...route[0],3.5,3.5,'#a45c43',null);
        if(!stroke){oval(ctx,...route[route.length-1],4,4,'#945842',null);
          if(result.spot)oval(ctx,...result.spot,12,12,null,'#a44631',2);}
      }
    }else if(tab==='driver'){
      ctx.save();ctx.translate(360,184);ctx.scale(1.95,1.95);drawDriver(ctx,driver);ctx.restore();
      ctx.fillStyle='#393d33';ctx.textAlign='center';ctx.font='italic bold 28px Georgia';
      ctx.fillText(driver.name.trim()||racers[driver.kind].name,360,378,600);
    }else{
      ctx.save();ctx.translate(360,315);ctx.scale(1.45,1.45);
      paintCockpit(previewKart,0,design,driver);ctx.restore();
      if(stroke){
        ctx.save();
        if(tool==='pencil'){
          const outline=(design.outline||stockBody).map(([x,y])=>[360+x*1.45,315+y*1.45]);
          path(ctx,outline,null,null);ctx.clip();
        }
        line(ctx,stroke,color,tool==='outline'?3:7);
        if(stroke.length===1)oval(ctx,...stroke[0],3,3,color,null);
        ctx.restore();
      }
      const seatEdge=302;
      ctx.fillStyle='rgba(248,244,230,.62)';ctx.fillRect(0,seatEdge,sheet.w,sheet.h-seatEdge);
      ctx.setLineDash([5,5]);line(ctx,[[0,seatEdge],[sheet.w,seatEdge]],'#949584',1);ctx.setLineDash([]);
      ctx.font='italic 13px Georgia';ctx.fillStyle='#656b5b';ctx.textAlign='right';
      ctx.fillText('Bottom of race view',sheet.w-10,seatEdge+19);
    }
  }
  function redraw(){if(!drawQueued){drawQueued=true;requestAnimationFrame(drawSheet);}}
  window.addEventListener('resize',()=>{if(editing)redraw();});
  function position(e,bounded){
    const rect=paper.getBoundingClientRect(),m=metrics();
    const x=(e.clientX-rect.left-m.left)/m.scale,y=(e.clientY-rect.top-m.top)/m.scale;
    if(!bounded&&(x<0||x>sheet.w||y<0||y>sheet.h))return null;
    return [clamp(x,0,sheet.w),clamp(y,0,sheet.h)];
  }
  function begin(e){
    if(!editing||tab==='driver'||stroke||handle||photoLoading||e.button!==0)return;
    const p=position(e,false);if(!p)return;
    visitor.clear();e.preventDefault();correcting=null;pointer=e.pointerId;
    if(isTrack()&&photo&&!photo.manual){
      const index=photo.points.reduce((best,q,i)=>distance2D(q,p)<distance2D(photo.points[best],p)?i:best,0);
      if(distance2D(photo.points[index],p)>12){pointer=null;return;}
      handle={index,start:p,original:photo.points[index],moved:false};
      byId('useTrace').disabled=true;
    }else{
      const extend=isTrack()&&!photo&&loop&&!result.track&&distance2D(loop[0],loop[loop.length-1])>22&&distance2D(loop[loop.length-1],p)<18;
      stroke=extend?loop.slice():[p];
    }
    if(paper.setPointerCapture&&pointer!=null){try{paper.setPointerCapture(pointer);}catch(e){}}
    byId('correctSketch').disabled=true;byId('raceSketch').disabled=true;redraw();
  }
  function move(e){
    if(handle&&e.pointerId===pointer){
      const p=position(e,true);
      if(distance2D(p,handle.start)>2)handle.moved=true;
      if(handle.moved){photo.points[handle.index]=p;redraw();}
      return;
    }
    if(!stroke||e.pointerId!==pointer)return;
    const p=position(e,true);
    if(distance2D(stroke[stroke.length-1],p)>=2.0&&stroke.length<1999){stroke.push(p);redraw();}
  }
  function end(e){
    if(handle&&e.pointerId===pointer){
      move(e);
      const {index,moved}=handle;handle=null;abortStroke();
      if(!moved)photo.points=photo.points.slice(index).concat(photo.points.slice(0,index));
      checkTrace();refresh();return;
    }
    if(!stroke||e.pointerId!==pointer)return;
    const pts=stroke,p=position(e,true);if(distance2D(pts[pts.length-1],p)>.2)pts.push(p);
    abortStroke();
    if(isTrack()&&photo){
      if(pts.length<4||distance2D(pts[0],pts[pts.length-1])>22)photo.check={message:'Finish your stroke inside the start ring.'};
      else{
        photo.points=importHandles(pts);photo.manual=photo.points.length<4;
        if(!photo.manual)checkTrace();
      }
    }else if(isTrack())setLoop(pts);
    else{
      const art=pts.map(paperToKart);
      if(tool==='outline'){
        if(art.length<3||polygonArea(art)<180)artHint='Draw a larger body outline between the wheels.';
        else if(art.every(p=>p[1]>=-10))artHint='Draw the body higher so you can see it from the seat.';
        else setBody({outline:art,fill:color,marks:[]});
      }else{
        const previousColors=new Set(design.marks.map(mark=>mark.color));
        setBody({...design,marks:[...design.marks,{points:art,color}]});
        if(previousColors.size===2&&!previousColors.has(color)){
          visitor.show({kind:'chameleon',point:pts[pts.length-1],colors:[...previousColors,color]});
        }
      }
    }
    refresh();
  }
  function abortStroke(){
    if(handle&&photo)photo.points[handle.index]=handle.original;
    handle=null;
    const id=pointer;pointer=null;stroke=null;
    if(id!=null&&paper.hasPointerCapture&&paper.hasPointerCapture(id))paper.releasePointerCapture(id);
  }
  const events=window.PointerEvent?['pointerdown','pointermove','pointerup']:['mousedown','mousemove','mouseup'];
  paper.addEventListener(events[0],begin);window.addEventListener(events[1],move);window.addEventListener(events[2],end);
  function cancel(){if(stroke||handle){abortStroke();refresh();}}
  window.addEventListener('blur',cancel);paper.addEventListener('pointercancel',cancel);paper.addEventListener('lostpointercapture',e=>{if(e.pointerId===pointer)cancel();});
})();
