'use strict';

for(const button of document.querySelectorAll('#drivingPads button')){
  let held=null;
  button.addEventListener('pointerdown',event=>{
    if(held!==null||event.button!==0||kart.paused||race.result)return;
    event.preventDefault();
    held=event.pointerId;button.setPointerCapture(held);
    button.classList.add('held');key(button.dataset.key,true,false);
  });
  function release(event){
    if(event.pointerId!==held)return;
    held=null;button.classList.remove('held');key(button.dataset.key,false,false);
  }
  for(const event of ['pointerup','pointercancel','lostpointercapture'])button.addEventListener(event,release);
}

// Start Web Audio inside the input gesture, including on mobile Safari.
function unlockSound(){
  if(!sound.available||sound.muted)return;
  try{
    if(!sound.context)sound.build();
    if(sound.context.state!=='running')sound.context.resume().catch(()=>{});
  }catch(e){sound.available=false;}
}
window.addEventListener('keydown',e=>{if(!editing&&codes.includes(e.code))unlockSound();});
window.addEventListener('pointerdown',e=>{if(!editing&&e.target.closest('button'))unlockSound();});
document.addEventListener('visibilitychange',()=>{if(document.hidden)suspend();});

function photographTrack(){
  const dialog=document.getElementById('cameraDialog'),video=document.getElementById('cameraVideo');
  const shutter=document.getElementById('cameraTake'),hint=document.getElementById('cameraHint');
  return new Promise(resolve=>{
    let stream=null,closed=false,failed=false;
    function stop(){
      if(stream)for(const track of stream.getTracks())track.stop();
      stream=null;video.srcObject=null;
    }
    function finish(image){
      if(closed)return;
      closed=true;stop();window.removeEventListener('pagehide',cancel);
      dialog.oncancel=null;video.onloadeddata=null;shutter.onclick=null;
      dialog.close();resolve(image);
    }
    function cancel(){finish(null);}
    function problem(message){
      stop();failed=true;hint.textContent=message;shutter.textContent='Try again';shutter.disabled=false;
    }
    async function start(){
      failed=false;shutter.textContent='Take photo';shutter.disabled=true;
      hint.textContent='Allow camera access to preview your drawing.';
      try{
        const next=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:1280}}});
        if(closed){next.getTracks().forEach(t=>t.stop());return;}
        stream=next;video.srcObject=next;
        next.getVideoTracks()[0].onended=()=>{if(!closed)problem('Camera disconnected. Reconnect it and try again.');};
        await video.play();
      }catch(error){
        if(!closed)problem(error.name==='NotAllowedError'?'Allow camera access in this browser, or cancel and import a photo.':'Camera unavailable. Reconnect it or import a photo.');
      }
    }
    video.onloadeddata=()=>{if(!closed&&stream){shutter.disabled=false;hint.textContent='Fit the entire loop in the frame.';}};
    shutter.onclick=()=>{
      if(failed){start();return;}
      if(!video.videoWidth)return;
      const scale=Math.min(1,1280/Math.max(video.videoWidth,video.videoHeight));
      const frame=surface(Math.round(video.videoWidth*scale),Math.round(video.videoHeight*scale));
      frame.getContext('2d').drawImage(video,0,0,frame.width,frame.height);
      shutter.disabled=true;frame.toBlob(blob=>{if(closed)return;if(blob)finish(blob);else problem('Could not read that frame. Try again.');},'image/jpeg',.92);
    };
    dialog.oncancel=e=>{e.preventDefault();cancel();};document.getElementById('cameraCancel').onclick=cancel;
    window.addEventListener('pagehide',cancel);dialog.showModal();start();
  });
}
