'use strict';

class KartSound {
  constructor(){
    this.context=null;
    this.active=false;
    this.bells=new Set();
    this.available=!!(window.AudioContext||window.webkitAudioContext);
    this.muted=false;
    try{this.muted=localStorage.getItem('pencilKart.muted')==='yes';}catch(e){}
  }

  build(){
    const Audio=window.AudioContext||window.webkitAudioContext;
    const ctx=this.context=new Audio();
    function gain(value,output){
      const node=ctx.createGain();node.gain.value=value;node.connect(output);return node;
    }
    function filter(type,hz,q,output){
      const node=ctx.createBiquadFilter();
      node.type=type;node.frequency.value=hz;node.Q.value=q;node.connect(output);return node;
    }
    function oscillator(type,hz,output){
      const node=ctx.createOscillator();
      node.type=type;node.frequency.value=hz;node.connect(output);node.start();return node;
    }

    this.master=gain(0,ctx.destination);
    this.engine=gain(0,this.master);
    const exhaust=filter('lowpass',850,.65,this.engine);
    this.exhaustCutoff=exhaust.frequency;
    // A short firing pulse followed by a weaker exhaust pulse each revolution.
    const real=new Float32Array(24), imag=new Float32Array(24);
    for(let n=1;n<real.length;n++){
      const level=Math.exp(-n*.12);
      real[n]=level*(1+.38*Math.cos(n*1.35));
      imag[n]=level*.38*Math.sin(n*1.35);
    }
    this.motor=ctx.createOscillator();
    this.motor.setPeriodicWave(ctx.createPeriodicWave(real,imag));
    this.motor.frequency.value=34;this.motor.connect(exhaust);this.motor.start();
    oscillator('sine',7.1,gain(6,this.motor.detune));

    const noise=ctx.createBuffer(1,Math.round(ctx.sampleRate*2.37),ctx.sampleRate);
    const samples=noise.getChannelData(0);
    for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1;
    function noiseLoop(output,offset){
      const source=ctx.createBufferSource();
      source.buffer=noise;source.loop=true;source.connect(output);source.start(0,offset);
    }
    const breath=gain(.085,exhaust);
    this.motor.connect(gain(.085,breath.gain));
    noiseLoop(filter('highpass',300,.6,breath),0);

    this.tires=gain(0,this.master);
    this.scrubBand=filter('bandpass',1100,2.5,this.tires);
    noiseLoop(this.scrubBand,.7);
    noiseLoop(filter('bandpass',1950,6,gain(.42,this.tires)),1.2);

    this.bump=gain(0,this.master);
    this.thud=oscillator('sine',92,this.bump);
    this.clack=gain(0,this.master);
    noiseLoop(filter('bandpass',1450,1.1,this.clack),.45);
    this.grass=gain(0,this.master);
    const roughness=gain(.66,this.grass);
    this.rattle=oscillator('sine',18,gain(.30,roughness.gain));
    noiseLoop(filter('lowpass',520,.9,roughness),1.6);
    noiseLoop(filter('bandpass',1700,.7,gain(.19,roughness)),.32);
  }

  toggle(){
    this.muted=!this.muted;
    try{localStorage.setItem('pencilKart.muted',this.muted?'yes':'no');}catch(e){}
    if(this.muted)this.quiet();
  }
  quiet(){
    if(!this.active)return;
    this.active=false;
    const ctx=this.context;
    this.master.gain.setTargetAtTime(0,ctx.currentTime,.012);
    for(const node of [this.bump,this.clack]){
      node.gain.cancelScheduledValues(ctx.currentTime);
      node.gain.setTargetAtTime(0,ctx.currentTime,.01);
    }
    for(const envelope of this.bells){
      envelope.gain.cancelScheduledValues(ctx.currentTime);
      envelope.gain.setTargetAtTime(.0001,ctx.currentTime,.01);
    }
    this.sleepTimer=setTimeout(()=>{if(!this.active)ctx.suspend().catch(()=>{});},160);
  }
  bell(pitch=880){
    const ctx=this.context, now=ctx.currentTime;
    for(const [hz,volume,decay] of [[880,.13,.40],[1320,.055,.27],[2117,.022,.19]]){
      const tone=ctx.createOscillator(), envelope=ctx.createGain();
      tone.frequency.value=hz*pitch/880;
      envelope.gain.setValueAtTime(.0001,now);
      envelope.gain.exponentialRampToValueAtTime(volume,now+.006);
      envelope.gain.exponentialRampToValueAtTime(.0001,now+decay);
      tone.connect(envelope);envelope.connect(this.master);
      tone.onended=()=>{tone.disconnect();envelope.disconnect();this.bells.delete(envelope);};
      tone.start(now);tone.stop(now+decay+.01);this.bells.add(envelope);
    }
  }
  update(kart,finishedLap,notePitch){
    const impact=kart.impact.sound;
    kart.impact.sound=0;
    if(!kart.started||kart.paused||this.muted||!this.available){this.quiet();return;}
    if(!this.active){
      clearTimeout(this.sleepTimer);
      try{
        if(!this.context)this.build();
        this.context.resume().catch(()=>{});
      }catch(e){
        this.available=false;
        if(this.context)this.context.close().catch(()=>{});
        return;
      }
      this.active=true;
      this.master.gain.setTargetAtTime(.63,this.context.currentTime,.025);
    }
    const now=this.context.currentTime, speed=Math.abs(kart.speed);
    const gas=kart.keys.has('KeyW')||kart.keys.has('ArrowUp');
    const brake=kart.keys.has('KeyS')||kart.keys.has('ArrowDown');
    const power=Number(kart.speed<-.2?brake:gas);
    this.motor.frequency.setTargetAtTime(33+speed*4.4+power*15,now,power ? .085 : .15);
    this.engine.gain.setTargetAtTime(.22+power*.23+speed*.003,now,.045);
    this.exhaustCutoff.setTargetAtTime(530+speed*31+power*680,now,.075);

    const corner=clamp((speed*Math.abs(kart.steer)-4)/8,0,1);
    const braking=brake&&kart.speed>0?clamp((speed-6)/10,0,1)*.6:0;
    const skid=clamp((Math.abs(kart.slip)+Math.abs(kart.spin)*.7)/5,0,1);
    const scrub=kart.onGrass?0:Math.max(corner,braking,skid);
    this.tires.gain.setTargetAtTime(scrub*.40,now,.065);
    this.scrubBand.frequency.setTargetAtTime(850+scrub*520+speed*7,now,.09);
    this.grass.gain.setTargetAtTime(kart.onGrass?Math.min(speed/9,1)*.64:0,now,.055);
    this.rattle.frequency.setTargetAtTime(12+speed*2.8,now,.075);
    if(impact>0){
      const duration=.08+impact*.19;
      this.thud.frequency.cancelScheduledValues(now);
      this.thud.frequency.setValueAtTime(105+impact*40,now);
      this.thud.frequency.exponentialRampToValueAtTime(42,now+duration);
      for(const [node,level,tail] of [[this.bump,.76,duration],[this.clack,.85,duration*.42]]){
        node.gain.cancelScheduledValues(now);
        node.gain.setValueAtTime(.0001,now);
        node.gain.linearRampToValueAtTime(level*impact,now+.003);
        node.gain.exponentialRampToValueAtTime(.0001,now+tail);
        node.gain.setValueAtTime(0,now+tail+.002);
      }
    }
    if(notePitch)this.bell(notePitch);
    if(finishedLap)this.bell();
  }
}
