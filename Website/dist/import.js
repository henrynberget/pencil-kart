'use strict';

// Sample the brighter paper on opposite sides of the pencil line. This keeps
// gradual shadows and the single dark edge of a photographed page out of the trace.
function paperInk({data,width:w,height:h}){
  const gray=new Uint8Array(w*h),ink=new Uint8Array(w*h);
  for(let p=0;p<gray.length;p++)gray[p]=(data[4*p]*3+data[4*p+1]*6+data[4*p+2])/10;
  const offsets=[10,10*w,7*w+7,7*w-7,17,17*w,12*w+12,12*w-12];
  for(let y=17;y<h-17;y++)for(let x=17;x<w-17;x++){
    const p=y*w+x,t=gray[p]+19;
    for(const offset of offsets){
      if(gray[p+offset]>t&&gray[p-offset]>t){ink[p]=1;break;}
    }
  }
  return ink;
}

// Thin the stroke from alternating sides, preserving connectivity at crossings.
function thinInk(ink,w){
  let pixels=[];
  for(let p=0;p<ink.length;p++)if(ink[p])pixels.push(p);
  let changed;
  do{
    changed=false;
    for(let side=0;side<2;side++){
      const remove=[];
      for(const p of pixels){
        const n=ink[p-w],e=ink[p+1],s=ink[p+w],west=ink[p-1];
        if(side===0?(n*e*s||e*s*west):(n*e*west||n*s*west))continue;
        const ring=[n,ink[p-w+1],e,ink[p+w+1],s,ink[p+w-1],west,ink[p-w-1]];
        let count=0,rises=0;
        for(let k=0;k<8;k++){count+=ring[k];if(!ring[k]&&ring[(k+1)%8])rises++;}
        if(count>=2&&count<=6&&rises===1)remove.push(p);
      }
      if(remove.length){changed=true;for(const p of remove)ink[p]=0;pixels=pixels.filter(p=>ink[p]);}
    }
  }while(changed);
  return pixels;
}

function tracePaper(image){
  const w=image.width,ink=paperInk(image),pixels=thinInk(ink,w),graph=new Map();
  for(const p of pixels){
    const links=[];
    for(const dx of [-1,0,1])for(const dy of [-w,0,w]){
      if((!dx&&!dy)||!ink[p+dx+dy])continue;
      if(dx&&dy&&(ink[p+dx]||ink[p+dy]))continue;
      links.push(p+dx+dy);
    }
    graph.set(p,links);
  }
  // Remove stray whiskers before looking for a closed circuit.
  const ends=pixels.filter(p=>graph.get(p).length<2);
  while(ends.length){
    const p=ends.pop(),links=graph.get(p);
    if(!links)continue;
    graph.delete(p);
    for(const q of links){
      const rest=graph.get(q).filter(n=>n!==p);graph.set(q,rest);
      if(rest.length<2)ends.push(q);
    }
  }
  const seen=new Set();
  let largest=[];
  for(const p of graph.keys()){
    if(seen.has(p))continue;
    const group=[p];seen.add(p);
    for(let i=0;i<group.length;i++)for(const q of graph.get(group[i])){
      if(!seen.has(q)){group.push(q);seen.add(q);}
    }
    if(group.length>largest.length)largest=group;
  }
  if(largest.length<80)return [];
  const xy=p=>[p%w+.5,Math.floor(p/w)+.5];
  // Collapse the few pixels at a thick crossing to a single junction.
  const hubs=largest.filter(p=>graph.get(p).length>2);
  const junctionRadius=hubs.length?13:1;
  if(!hubs.length)hubs.push(largest[0]);
  const hubOf=new Map(),junctions=[];
  for(const p of hubs){
    if(hubOf.has(p))continue;
    const hub={point:xy(p),roads:[]};junctions.push(hub);
    const nearby=[p];hubOf.set(p,hub);
    for(let i=0;i<nearby.length;i++)for(const q of graph.get(nearby[i])){
      if(hubOf.has(q)||distance2D(xy(q),hub.point)>junctionRadius)continue;
      hubOf.set(q,hub);nearby.push(q);
    }
  }
  const walked=new Set();
  let roadCount=0;
  for(const [p,start] of hubOf)for(const q of graph.get(p)){
    if(hubOf.has(q)||walked.has(q))continue;
    let prev=p,cur=q;
    const road=[start.point];
    while(!hubOf.has(cur)){
      if(walked.has(cur))return [];
      walked.add(cur);road.push(xy(cur));
      const next=graph.get(cur).find(n=>n!==prev);prev=cur;cur=next;
    }
    const end=hubOf.get(cur);road.push(end.point);
    const edge={used:false};roadCount++;
    start.roads.push({edge,points:road,end});end.roads.push({edge,points:road.slice().reverse(),end:start});
  }
  // At a figure eight, follow the outgoing stroke that continues straightest.
  const start=junctions[0],route=[];let hub=start;
  for(let i=0;i<roadCount;i++){
    let best=null,bestScore=-Infinity;
    const last=route[Math.max(0,route.length-8)]||hub.point;
    for(const road of hub.roads){
      if(road.edge.used)continue;
      const ahead=road.points[Math.min(8,road.points.length-1)];
      const dx=ahead[0]-hub.point[0],dy=ahead[1]-hub.point[1];
      const score=((hub.point[0]-last[0])*dx+(hub.point[1]-last[1])*dy)/Math.max(.1,Math.hypot(dx,dy));
      if(score>bestScore){bestScore=score;best=road;}
    }
    if(!best)return [];
    best.edge.used=true;
    for(let k=0;k<best.points.length-1;k++)route.push(best.points[k]);
    hub=best.end;
  }
  return hub===start?route:[];
}

function importHandles(route){
  if(route.length<4)return [];
  const clean=route.filter((p,i)=>!i||distance2D(p,route[i-1])>.01);
  while(clean.length>1&&distance2D(clean[0],clean[clean.length-1])<.01)clean.pop();
  if(clean.length<4)return [];
  const lengths=clean.map((p,i)=>distance2D(p,clean[(i+1)%clean.length]));
  const total=lengths.reduce((a,b)=>a+b,0);
  return sampleLoop(clean,lengths,total,clamp(Math.ceil(total/16),16,145));
}

async function readPaper(source){
  const file=typeof source!=='string';
  const url=file?URL.createObjectURL(source):source;
  try{
    const image=new Image();
    await new Promise((resolve,reject)=>{image.onload=resolve;image.onerror=()=>reject(new Error('This image could not be opened. Try a JPEG or PNG.'));image.src=url;});
    const canvas=surface(sheet.w,sheet.h),g=canvas.getContext('2d');
    const scale=Math.min((sheet.w-36)/image.naturalWidth,(sheet.h-36)/image.naturalHeight);
    const w=image.naturalWidth*scale,h=image.naturalHeight*scale;
    g.fillStyle='white';g.fillRect(0,0,sheet.w,sheet.h);
    g.drawImage(image,(sheet.w-w)/2,(sheet.h-h)/2,w,h);
    const points=importHandles(tracePaper(g.getImageData(0,0,sheet.w,sheet.h)));
    return {canvas,points,manual:!points.length};
  }finally{if(file)URL.revokeObjectURL(url);}
}
