'use strict';

// All sketches use a fixed sheet, independently of window size and Retina scale.
const sheet={w:720,h:420,metresPerUnit:.52};
const pencils=['#363b32','#b9614a','#d3a149','#71866a','#68879a','#eee4cc'];
const stockBody=[[-151,8],[-126,-32],[-85,-69],[-55,-101],[-36,-118],[39,-118],[59,-103],[86,-68],[129,-30],[151,8]];
const stockDesign=()=>({outline:null,fill:pencils[1],marks:[]});
const distance2D=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);

// In the grid of sample pairs, each crossing has a connected patch where
// the two road ribbons meet. Only that patch is exempt from road clearance.
function roadClearance(points,at,clearance,minAlong){
  const count=points.length,close=new Set(),junction=[];
  let crossing=null;
  const key=(i,j)=>Math.min(i,j)*count+Math.max(i,j);
  for(let i=0;i<count;i++){
    const a=points[i],b=points[(i+1)%count];
    for(let j=i+1;j<count;j++){
      const along=at[j]-at[i];
      if(along<minAlong||at[count]-along<minAlong)continue;
      const c=points[j],dx=c[0]-a[0],dy=c[1]-a[1];
      if(dx*dx+dy*dy>=clearance*clearance)continue;
      const id=key(i,j);
      close.add(id);
      const d=points[(j+1)%count],ux=b[0]-a[0],uy=b[1]-a[1],vx=d[0]-c[0],vy=d[1]-c[1];
      const det=ux*vy-uy*vx;
      if(Math.abs(det)<1e-9)continue;
      const t=(dx*vy-dy*vx)/det,u=(dx*uy-dy*ux)/det;
      if(t>=0&&t<=1&&u>=0&&u<=1){
        junction.push(id);
        if(!crossing)crossing=[a[0]+t*ux,a[1]+t*uy];
      }
    }
  }
  for(const id of junction)close.delete(id);
  while(junction.length){
    const id=junction.pop(),i=Math.floor(id/count),j=id%count;
    for(let di=-1;di<=1;di++)for(let dj=-1;dj<=1;dj++){
      const neighbor=key((i+di+count)%count,(j+dj+count)%count);
      if(close.delete(neighbor))junction.push(neighbor);
    }
  }
  return {crossing,crowded:close};
}
function polygonArea(points){
  let area=0;
  points.forEach((p,i)=>{const q=points[(i+1)%points.length];area+=p[0]*q[1]-q[0]*p[1];});
  return Math.abs(area)/2;
}
function validPoints(points,max){
  return Array.isArray(points)&&points.length>0&&points.length<=max&&points.every(p=>
    Array.isArray(p)&&p.length===2&&p.every(Number.isFinite));
}
function sampleLoop(p,lens,total,count){
  const samples=[];
  let i=0,start=0;
  for(let k=0;k<count;k++){
    const at=k*total/count;
    while(i<p.length-1&&start+lens[i]<at)start+=lens[i++];
    const t=(at-start)/lens[i],a=p[i],b=p[(i+1)%p.length];
    samples.push([0,1].map(axis=>a[axis]+(b[axis]-a[axis])*t));
  }
  return samples;
}
function validateLoop(raw){
  const issue=(message,spot=null,repair=null)=>({message,spot,repair});
  if(!validPoints(raw,2000)||raw.length<4)return issue('Draw a full lap in one stroke.');
  if(raw.some(([x,y])=>x<0||x>sheet.w||y<0||y>sheet.h))return issue('Keep the loop on the sheet.');
  const first=raw[0];
  const gap=distance2D(first,raw[raw.length-1]);
  if(gap>22)return issue('Bring the end back into the start circle.',first,gap<=65?'gap':null);
  const p=raw.filter((pt,i)=>!i||distance2D(pt,raw[i-1])>.01);
  while(p.length>1&&distance2D(first,p[p.length-1])<22)p.pop();
  const lens=p.map((pt,i)=>distance2D(pt,p[(i+1)%p.length]));
  const total=lens.reduce((a,b)=>a+b,0);
  if(total*sheet.metresPerUnit<90)
    return issue('Make the loop larger so the kart has room to turn.');
  // Fit controls at even arc lengths so a slow mouse stroke has the same shape as a fast one.
  const count=Math.max(12,Math.round(total*sheet.metresPerUnit/7));
  if(count>180)return issue('Simplify the loop or draw fewer bends.');
  let controls=sampleLoop(p,lens,total,count);
  for(let pass=0;pass<3;pass++){
    controls=controls.map((a,i)=>[0,1].map(k=>.25*controls[(i+count-1)%count][k]+.5*a[k]+.25*controls[(i+1)%count][k]));
  }
  const world=controls.map(([x,y])=>[(x-sheet.w/2)*sheet.metresPerUnit,(sheet.h/2-y)*sheet.metresPerUnit]);
  const track=makeCircuit({name:'Sketch Circuit',width:10,points:world,spacing:1.6});
  const nodes=track.nodes;
  const toSheet=(x,z)=>[sheet.w/2+x/sheet.metresPerUnit,sheet.h/2-z/sheet.metresPerUnit];
  // Reject folds in the actual smoothed ribbon, including bends sharper than its inside edge.
  for(let i=0;i<nodes.length;i++){
    const a=nodes[i],b=nodes[(i+1)%nodes.length];
    const tanChange=Math.hypot(a.dx/a.len-b.dx/b.len,a.dz/a.len-b.dz/b.len);
    if(!Number.isFinite(tanChange)||tanChange*(track.width/2+.5)>(a.len+b.len)/2)
      return issue('Round out this tight bend so the road can fit.',toSheet(b.x,b.z),'bend');
  }
  const at=nodes.map(n=>n.at).concat(track.length);
  const {crossing,crowded}=roadClearance(nodes.map(n=>[n.x,n.z]),at,track.width+1.5,track.width*1.8);
  // Oppositely wound lobes can cancel in a figure eight's signed area.
  if(!crossing&&polygonArea(p)*sheet.metresPerUnit**2<220)
    return issue('Make the loop larger so the kart has room to turn.');
  for(const pair of crowded){
    const a=nodes[Math.floor(pair/nodes.length)],b=nodes[pair%nodes.length];
    return issue('These stretches are too close. Leave more space or cross them.',toSheet((a.x+b.x)/2,(a.z+b.z)/2),'clearance');
  }
  track.hasCrossings=Boolean(crossing);
  return {track,crossing:crossing&&toSheet(...crossing),route:nodes.map(n=>toSheet(n.x,n.z)),message:'Ready to race · '+Math.round(track.length)+' m'};
}
function validDesign(d){
  const validArt=p=>validPoints(p,2000)&&p.every(([x,y])=>Math.abs(x)<=260&&y>=-225&&y<=75);
  return d&&pencils.includes(d.fill)&&(d.outline===null||(validArt(d.outline)&&d.outline.length>=3))&&
    Array.isArray(d.marks)&&d.marks.every(m=>m&&pencils.includes(m.color)&&validArt(m.points));
}
const paperToKart=([x,y])=>[(x-360)/1.45,(y-315)/1.45];

// Relax only overcrowded stretches and corners, at a uniform spacing on the sheet.
// Keep the sample order and bound movement so a correction still follows the sketch.
async function correctLoop(raw,issue,stillCurrent=()=>true){
  if(!issue.repair)return null;
  function close(points){return points.concat([points[0]]);}
  // At the input limit, join to the start using the last available sample.
  const closed=issue.repair==='gap'?close(raw.slice(0,1999)):raw;
  const firstCheck=issue.repair==='gap'?validateLoop(closed):issue;
  if(firstCheck.track)return {loop:closed,result:firstCheck};
  if(firstCheck.repair!=='bend'&&firstCheck.repair!=='clearance')return null;

  const points=closed.filter((p,i)=>!i||distance2D(p,closed[i-1])>.01);
  while(points.length>1&&distance2D(points[0],points[points.length-1])<.1)points.pop();
  const lengths=points.map((p,i)=>distance2D(p,points[(i+1)%points.length]));
  const total=lengths.reduce((sum,n)=>sum+n,0);
  const count=Math.ceil(total/8), original=sampleLoop(points,lengths,total,count);
  let samples=original;
  const maxMove=35;
  for(let pass=0;pass<40;pass++){
    if(pass%4===0){
      await new Promise(resolve=>setTimeout(resolve,0));
      if(!stillCurrent())return null;
    }
    const clearance=Math.min(46,27+pass*1.6),minRadius=Math.min(24,17+pass*.7);
    const shifts=samples.map(()=>[0,0]),at=[0];
    for(let i=0;i<count;i++)at.push(at[i]+distance2D(samples[i],samples[(i+1)%count]));
    for(let i=0;i<count;i++){
      const p=samples[i],prev=samples[(i+count-1)%count],next=samples[(i+1)%count];
      const before=Math.max(.01,distance2D(prev,p)),after=Math.max(.01,distance2D(next,p));
      const bx=(prev[0]-p[0])/before+(next[0]-p[0])/after;
      const by=(prev[1]-p[1])/before+(next[1]-p[1])/after;
      if(Math.hypot(bx,by)*minRadius>(before+after)/2){
        const weight=.45*Math.min(before,after);
        shifts[i][0]+=bx*weight;shifts[i][1]+=by*weight;
      }
    }
    const {crowded}=roadClearance(samples,at,clearance,clearance+6);
    for(const pair of crowded){
      const i=Math.floor(pair/count),j=pair%count;
      const dx=samples[i][0]-samples[j][0],dy=samples[i][1]-samples[j][1],dist=Math.hypot(dx,dy);
      if(dist<.01)continue;
      const push=.17*(clearance-dist)/dist;
      shifts[i][0]+=dx*push;shifts[i][1]+=dy*push;
      shifts[j][0]-=dx*push;shifts[j][1]-=dy*push;
    }
    samples=samples.map((p,i)=>{
      const [dx,dy]=shifts[i],step=Math.min(1,3/Math.max(.01,Math.hypot(dx,dy)));
      const x=p[0]+dx*step-original[i][0],y=p[1]+dy*step-original[i][1];
      const limit=Math.min(1,maxMove/Math.max(.01,Math.hypot(x,y)));
      return [clamp(original[i][0]+x*limit,0,sheet.w),clamp(original[i][1]+y*limit,0,sheet.h)];
    });
    if(pass%4===3){
      const loop=close(samples),result=validateLoop(loop);
      if(result.track)return {loop,result};
    }
  }
  return null;
}
