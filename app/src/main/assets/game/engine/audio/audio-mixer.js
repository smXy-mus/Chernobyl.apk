function clamp(value){return Math.max(0,Math.min(1,Number(value)||0));}
export class AudioMixer {
  constructor(settings={}){
    this.levels={master:clamp(settings.masterVolume??1),effects:clamp(settings.effectsVolume??1),music:clamp(settings.musicVolume??1)};
    this.context=null;this.masterNode=null;this.effectsNode=null;this.musicNode=null;this.available=false;this.error="";
    this.ambienceNodes=[];this.zoneAmbienceNodes=[];this.ambienceZone="";this.ambienceRequest=0;this.ambienceActive=false;
    const AudioContextClass=window.AudioContext||window.webkitAudioContext;
    if(!AudioContextClass){this.error="Web Audio API недоступен";return;}
    try{
      this.context=new AudioContextClass();
      this.masterNode=this.context.createGain();this.effectsNode=this.context.createGain();this.musicNode=this.context.createGain();
      this.effectsNode.connect(this.masterNode);this.musicNode.connect(this.masterNode);this.masterNode.connect(this.context.destination);
      this.available=true;this._apply();
    }catch(error){this.error=error&&error.message?error.message:String(error);this.dispose();}
  }
  _apply(){
    if(!this.available)return;
    const now=this.context.currentTime;
    this.masterNode.gain.setTargetAtTime(this.levels.master,now,.015);
    this.effectsNode.gain.setTargetAtTime(this.levels.effects,now,.015);
    this.musicNode.gain.setTargetAtTime(this.levels.music,now,.015);
  }
  setVolume(bus,value){if(!Object.prototype.hasOwnProperty.call(this.levels,bus))throw new Error("Unknown audio bus: "+bus);this.levels[bus]=clamp(value);this._apply();return this.levels[bus];}
  async resume(){if(this.context&&this.context.state==="suspended")await this.context.resume();}
  async suspend(){if(this.context&&this.context.state==="running")await this.context.suspend();}
  startAmbience(){
    if(!this.available||this.ambienceActive)return this.ambienceActive;
    if(!this._startProceduralAmbience())return false;
    this._loadBundledAmbience();
    return true;
  }
  async _loadBundledAmbience(){
    try{
      const runtime=window.AssetRuntime;
      if(!runtime||typeof runtime.decodeAudio!=="function")return false;
      const buffer=await runtime.decodeAudio("audio_ambience_pripyat-wind_ogg",this.context);
      if(!this.available||!this.ambienceActive)return false;
      const ctx=this.context,now=ctx.currentTime,source=ctx.createBufferSource(),gain=ctx.createGain();
      source.buffer=buffer;source.loop=true;gain.gain.setValueAtTime(0,now);gain.gain.linearRampToValueAtTime(.22,now+.45);
      source.connect(gain);gain.connect(this.musicNode);source.start();
      const previous=this.ambienceNodes.slice();
      for(const node of previous){
        if(node.gain&&typeof node.gain.setTargetAtTime==="function")node.gain.setTargetAtTime(0,now,.08);
      }
      if(previous.length)window.setTimeout(()=>{for(const node of previous){try{if(typeof node.stop==="function")node.stop();}catch(_){}try{node.disconnect();}catch(_){}}},600);
      this.ambienceNodes=[source,gain];this.ambienceSource="bundled";return true;
    }catch(error){this.error=error&&error.message?error.message:String(error);console.warn("[Audio] bundled ambience unavailable; procedural fallback remains active.",error);return false;}
  }
  async setAmbienceZone(zoneId){
    if(!this.available||!this.ambienceActive||this.ambienceZone===zoneId)return false;
    const profiles={
      "zone-woodland":[["audio_ambience_woodland-birds-loop_ogg",.075],["audio_ambience_dry-leaves-loop_ogg",.035]],
      "zone-industrial":[["audio_ambience_transformer-hum-loop_ogg",.055],["audio_ambience_metal-creak-loop_ogg",.025]],
      "zone-village":[["audio_ambience_wind-gust-loop_ogg",.055],["audio_ambience_woodland-birds-loop_ogg",.025]],
      "zone-railway":[["audio_ambience_railway-distant-hum-loop_ogg",.06]],
      "zone-drainage":[["audio_ambience_water-drips-loop_ogg",.06]],
      "zone-estate":[["audio_ambience_abandoned-room-tone-loop_ogg",.05],["audio_ambience_dry-leaves-loop_ogg",.025]]
    };
    const selected=profiles[zoneId]||[],request=++this.ambienceRequest;
    const runtime=window.AssetRuntime;
    if(selected.length&&(!runtime||typeof runtime.decodeAudio!=="function"))return false;
    const decoded=await Promise.all(selected.map(async ([id,level])=>{
      try{return {buffer:await runtime.decodeAudio(id,this.context),level};}
      catch(error){console.warn("[Audio] zone ambience unavailable:",id,error);return null;}
    }));
    if(request!==this.ambienceRequest||!this.available||!this.ambienceActive)return false;
    const ctx=this.context,now=ctx.currentTime,previous=this.zoneAmbienceNodes.slice(),next=[];
    for(const item of decoded){
      if(!item)continue;
      const source=ctx.createBufferSource(),gain=ctx.createGain();
      source.buffer=item.buffer;source.loop=true;gain.gain.setValueAtTime(0,now);
      gain.gain.linearRampToValueAtTime(item.level,now+.9);
      source.connect(gain);gain.connect(this.musicNode);source.start();
      next.push(source,gain);
    }
    for(const node of previous){
      if(node.gain&&typeof node.gain.setTargetAtTime==="function")node.gain.setTargetAtTime(0,now,.18);
    }
    if(previous.length)window.setTimeout(()=>{
      for(const node of previous){try{if(typeof node.stop==="function")node.stop();}catch(_){}try{node.disconnect();}catch(_){}}
    },1100);
    this.zoneAmbienceNodes=next;this.ambienceZone=zoneId;return true;
  }
  _startProceduralAmbience(){
    if(!this.available||this.ambienceActive)return this.ambienceActive;
    try{
      const ctx=this.context,buffer=ctx.createBuffer(1,Math.max(1,ctx.sampleRate*2),ctx.sampleRate),data=buffer.getChannelData(0);
      for(let i=0;i<data.length;i++)data[i]=(Math.random()*2-1)*.32;
      const wind=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),windGain=ctx.createGain();
      wind.buffer=buffer;wind.loop=true;filter.type="lowpass";filter.frequency.value=520;filter.Q.value=.55;windGain.gain.value=.075;
      wind.connect(filter);filter.connect(windGain);windGain.connect(this.musicNode);
      const drone=ctx.createOscillator(),droneFilter=ctx.createBiquadFilter(),droneGain=ctx.createGain();
      drone.type="sine";drone.frequency.value=47;droneFilter.type="lowpass";droneFilter.frequency.value=95;droneGain.gain.value=.018;
      drone.connect(droneFilter);droneFilter.connect(droneGain);droneGain.connect(this.musicNode);
      wind.start();drone.start();this.ambienceNodes=[wind,filter,windGain,drone,droneFilter,droneGain];this.ambienceActive=true;return true;
    }catch(error){this.error=error&&error.message?error.message:String(error);return false;}
  }
  _noiseBurst(duration,cutoff,volume,type="lowpass"){
    if(!this.available)return false;
    try{
      const ctx=this.context,frames=Math.max(1,Math.floor(ctx.sampleRate*duration)),buffer=ctx.createBuffer(1,frames,ctx.sampleRate),data=buffer.getChannelData(0);
      for(let i=0;i<frames;i++)data[i]=(Math.random()*2-1)*.7;
      const source=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain(),now=ctx.currentTime;
      source.buffer=buffer;filter.type=type;filter.frequency.setValueAtTime(cutoff,now);filter.Q.value=type==="bandpass"?1.1:.7;
      gain.gain.setValueAtTime(.0001,now);gain.gain.exponentialRampToValueAtTime(Math.max(.001,volume),now+.012);gain.gain.exponentialRampToValueAtTime(.0001,now+duration);
      source.connect(filter);filter.connect(gain);gain.connect(this.effectsNode);source.start(now);source.stop(now+duration+.01);
      source.onended=()=>{source.disconnect();filter.disconnect();gain.disconnect();};return true;
    }catch(_){return false;}
  }
  playFootstep(surface="concrete"){
    if(surface==="water")return this._noiseBurst(.22,720,.09,"bandpass");
    if(surface==="dirt"||surface==="grass")return this._noiseBurst(.14,430,.075,"lowpass");
    if(surface==="gravel")return this._noiseBurst(.16,980,.085,"highpass");
    return this._noiseBurst(.17,260,.105,"lowpass");
  }
  playRadioStatic(){return this._noiseBurst(.72,1450,.075,"bandpass");}
  playDistantCreak(){
    if(!this.available)return false;
    try{
      const ctx=this.context,now=ctx.currentTime,osc=ctx.createOscillator(),filter=ctx.createBiquadFilter(),gain=ctx.createGain();
      osc.type="triangle";osc.frequency.setValueAtTime(92,now);osc.frequency.linearRampToValueAtTime(68,now+.8);osc.frequency.linearRampToValueAtTime(104,now+1.6);
      filter.type="lowpass";filter.frequency.value=260;gain.gain.setValueAtTime(.0001,now);gain.gain.exponentialRampToValueAtTime(.028,now+.2);gain.gain.exponentialRampToValueAtTime(.0001,now+1.8);
      osc.connect(filter);filter.connect(gain);gain.connect(this.musicNode);osc.start(now);osc.stop(now+1.82);osc.onended=()=>{osc.disconnect();filter.disconnect();gain.disconnect();};return true;
    }catch(_){return false;}
  }
  _getNoiseBuffer(duration=.24){
    if(this.noiseBuffer&&this.noiseBuffer.duration>=duration)return this.noiseBuffer;
    const length=Math.max(1,Math.floor(this.context.sampleRate*duration)),buffer=this.context.createBuffer(1,length,this.context.sampleRate),data=buffer.getChannelData(0);
    for(let i=0;i<length;i++){const fade=1-i/length;data[i]=(Math.random()*2-1)*fade;}
    this.noiseBuffer=buffer;return buffer;
  }
  playWeaponShot(id="pistol"){
    if(!this.available)return false;
    try{
      const ctx=this.context,now=ctx.currentTime,profiles={pistol:[.19,112,1850],rifle:[.24,82,2850],smg:[.14,138,2350],shotgun:[.3,58,1500],marksman:[.27,68,2550]};
      const p=profiles[id]||profiles.pistol,variation=.94+Math.random()*.12,duration=p[0]*variation,master=ctx.createGain();
      master.gain.setValueAtTime(.0001,now);master.gain.exponentialRampToValueAtTime(.66,now+.003);master.gain.exponentialRampToValueAtTime(.0001,now+duration);master.connect(this.effectsNode);
      const thump=ctx.createOscillator(),thumpGain=ctx.createGain();thump.type="sine";thump.frequency.setValueAtTime(p[1]*2.15*variation,now);thump.frequency.exponentialRampToValueAtTime(p[1]*.52,now+.105);thumpGain.gain.setValueAtTime(.38,now);thumpGain.gain.exponentialRampToValueAtTime(.0001,now+.15);thump.connect(thumpGain);thumpGain.connect(master);thump.start(now);thump.stop(now+.16);
      const crack=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),crackGain=ctx.createGain();crack.buffer=this._getNoiseBuffer(.24);filter.type="highpass";filter.frequency.setValueAtTime(p[2]*variation,now);filter.Q.value=.7;crackGain.gain.setValueAtTime(.72,now);crackGain.gain.exponentialRampToValueAtTime(.0001,now+duration);crack.connect(filter);filter.connect(crackGain);crackGain.connect(master);crack.start(now);crack.stop(now+duration);
      const tail=ctx.createOscillator(),tailGain=ctx.createGain();tail.type="triangle";tail.frequency.setValueAtTime(p[1]*1.45,now+.012);tail.frequency.exponentialRampToValueAtTime(34,now+duration);tailGain.gain.setValueAtTime(.11,now+.012);tailGain.gain.exponentialRampToValueAtTime(.0001,now+duration);tail.connect(tailGain);tailGain.connect(master);tail.start(now+.012);tail.stop(now+duration+.01);
      const echo=ctx.createDelay(.12),echoGain=ctx.createGain(),echoFilter=ctx.createBiquadFilter();echo.delayTime.value=.045+Math.random()*.025;echoGain.gain.value=.12;echoFilter.type="lowpass";echoFilter.frequency.value=1050;master.connect(echo);echo.connect(echoFilter);echoFilter.connect(echoGain);echoGain.connect(this.effectsNode);
      const cleanup=()=>{for(const n of [master,echo,echoGain,echoFilter])try{n.disconnect();}catch(_){}};crack.onended=cleanup;return true;
    }catch(_){return false;}
  }
  playReload(id="pistol"){
    if(!this.available)return false;
    try{
      const ctx=this.context,now=ctx.currentTime,steps=id==="shotgun"?[0,.34,.68,1.02]:[0,.18,.52,.78],freq=id==="shotgun"?[720,420,860,520]:[980,560,760,430];
      steps.forEach((offset,i)=>{const osc=ctx.createOscillator(),gain=ctx.createGain();osc.type=i%2?"triangle":"square";osc.frequency.setValueAtTime(freq[i],now+offset);osc.frequency.exponentialRampToValueAtTime(freq[i]*.62,now+offset+.045);gain.gain.setValueAtTime(.0001,now+offset);gain.gain.exponentialRampToValueAtTime(.055,now+offset+.004);gain.gain.exponentialRampToValueAtTime(.0001,now+offset+.065);osc.connect(gain);gain.connect(this.effectsNode);osc.start(now+offset);osc.stop(now+offset+.07);osc.onended=()=>{osc.disconnect();gain.disconnect();};});return true;
    }catch(_){return false;}
  }
  playWeaponSwitch(){
    if(!this.available)return false;
    try{const ctx=this.context,now=ctx.currentTime,osc=ctx.createOscillator(),gain=ctx.createGain();osc.type="square";osc.frequency.setValueAtTime(520,now);osc.frequency.exponentialRampToValueAtTime(210,now+.075);gain.gain.setValueAtTime(.0001,now);gain.gain.exponentialRampToValueAtTime(.045,now+.006);gain.gain.exponentialRampToValueAtTime(.0001,now+.09);osc.connect(gain);gain.connect(this.effectsNode);osc.start(now);osc.stop(now+.1);osc.onended=()=>{osc.disconnect();gain.disconnect();};return true;}catch(_){return false;}
  }
  playEnemyAttack(type="stalker"){
    if(!this.available)return false;
    try{const ctx=this.context,now=ctx.currentTime,base=type==="brute"?72:type==="crawler"?165:type==="mutant"?105:125,osc=ctx.createOscillator(),noise=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain();noise.buffer=this._getNoiseBuffer(.16);filter.type="bandpass";filter.frequency.value=base*7;filter.Q.value=.8;osc.type="sawtooth";osc.frequency.setValueAtTime(base,now);osc.frequency.exponentialRampToValueAtTime(base*.58,now+.19);gain.gain.setValueAtTime(.0001,now);gain.gain.exponentialRampToValueAtTime(type==="brute"?.075:.045,now+.025);gain.gain.exponentialRampToValueAtTime(.0001,now+.23);osc.connect(gain);noise.connect(filter);filter.connect(gain);gain.connect(this.effectsNode);osc.start(now);noise.start(now);osc.stop(now+.24);noise.stop(now+.17);osc.onended=()=>{osc.disconnect();noise.disconnect();filter.disconnect();gain.disconnect();};return true;}catch(_){return false;}
  }
  playEnemyDeath(type="stalker"){
    if(!this.available)return false;
    try{const ctx=this.context,now=ctx.currentTime,base=type==="brute"?62:type==="crawler"?145:92,osc=ctx.createOscillator(),filter=ctx.createBiquadFilter(),gain=ctx.createGain();osc.type="triangle";osc.frequency.setValueAtTime(base*1.25,now);osc.frequency.exponentialRampToValueAtTime(base*.42,now+.48);filter.type="lowpass";filter.frequency.value=type==="brute"?420:680;gain.gain.setValueAtTime(.0001,now);gain.gain.exponentialRampToValueAtTime(.055,now+.035);gain.gain.exponentialRampToValueAtTime(.0001,now+.5);osc.connect(filter);filter.connect(gain);gain.connect(this.effectsNode);osc.start(now);osc.stop(now+.52);osc.onended=()=>{osc.disconnect();filter.disconnect();gain.disconnect();};return true;}catch(_){return false;}
  }
  playEnemyImpact(type="stalker"){
    if(!this.available)return false;
    try{const ctx=this.context,now=ctx.currentTime,osc=ctx.createOscillator(),gain=ctx.createGain();osc.type="sine";osc.frequency.setValueAtTime(type==="brute"?92:145,now);osc.frequency.exponentialRampToValueAtTime(42,now+.075);gain.gain.setValueAtTime(.0001,now);gain.gain.exponentialRampToValueAtTime(.065,now+.003);gain.gain.exponentialRampToValueAtTime(.0001,now+.09);osc.connect(gain);gain.connect(this.effectsNode);osc.start(now);osc.stop(now+.1);osc.onended=()=>{osc.disconnect();gain.disconnect();};return true;}catch(_){return false;}
  }
  playEnemyReact(type="stalker",down=false){
    if(!this.available)return false;
    try{
      const ctx=this.context,now=ctx.currentTime,base=type==="brute"?54:type==="crawler"?118:type==="mutant"?72:88,osc=ctx.createOscillator(),filter=ctx.createBiquadFilter(),gain=ctx.createGain();
      osc.type="sawtooth";osc.frequency.setValueAtTime(base*(down?.72:1),now);osc.frequency.exponentialRampToValueAtTime(base*.48,now+.22);filter.type="lowpass";filter.frequency.value=down?380:620;gain.gain.setValueAtTime(.0001,now);gain.gain.exponentialRampToValueAtTime(down?.045:.028,now+.025);gain.gain.exponentialRampToValueAtTime(.0001,now+.25);osc.connect(filter);filter.connect(gain);gain.connect(this.effectsNode);osc.start(now);osc.stop(now+.26);osc.onended=()=>{osc.disconnect();filter.disconnect();gain.disconnect();};return true;
    }catch(_){return false;}
  }
  playInteraction(important=false){
    if(!this.available)return false;
    try{
      const ctx=this.context,osc=ctx.createOscillator(),gain=ctx.createGain(),now=ctx.currentTime;
      osc.type="sine";osc.frequency.setValueAtTime(important?740:480,now);osc.frequency.exponentialRampToValueAtTime(important?980:360,now+.075);
      gain.gain.setValueAtTime(.0001,now);gain.gain.exponentialRampToValueAtTime(important?.11:.065,now+.012);gain.gain.exponentialRampToValueAtTime(.0001,now+.13);
      osc.connect(gain);gain.connect(this.effectsNode);osc.start(now);osc.stop(now+.14);osc.onended=()=>{osc.disconnect();gain.disconnect();};return true;
    }catch(_){return false;}
  }
  playQuestComplete(){
    if(!this.available)return false;
    try{
      const ctx=this.context,now=ctx.currentTime,notes=[523.25,659.25,783.99];
      notes.forEach((frequency,index)=>{
        const osc=ctx.createOscillator(),gain=ctx.createGain(),start=now+index*.105;
        osc.type="sine";osc.frequency.value=frequency;gain.gain.setValueAtTime(.0001,start);gain.gain.exponentialRampToValueAtTime(.095,start+.018);gain.gain.exponentialRampToValueAtTime(.0001,start+.24);
        osc.connect(gain);gain.connect(this.effectsNode);osc.start(start);osc.stop(start+.25);osc.onended=()=>{osc.disconnect();gain.disconnect();};
      });return true;
    }catch(_){return false;}
  }
  getState(){return {masterVolume:this.levels.master,effectsVolume:this.levels.effects,musicVolume:this.levels.music,available:this.available,contextState:this.context?this.context.state:"unavailable",gainGraphConnected:!!(this.masterNode&&this.effectsNode&&this.musicNode&&this.masterNode.numberOfOutputs>0&&this.effectsNode.numberOfOutputs>0&&this.musicNode.numberOfOutputs>0),ambienceActive:this.ambienceActive,ambienceZone:this.ambienceZone,zoneAmbienceLayers:this.zoneAmbienceNodes.length/2};}
  dispose(){
    for(const node of this.ambienceNodes){try{if(typeof node.stop==="function")node.stop();}catch(_){}try{node.disconnect();}catch(_){}}
    this.ambienceNodes.length=0;this.ambienceRequest++;this.ambienceActive=false;
    for(const node of this.zoneAmbienceNodes){try{if(typeof node.stop==="function")node.stop();}catch(_){}try{node.disconnect();}catch(_){}}
    this.zoneAmbienceNodes.length=0;this.ambienceZone="";
    if(this.context){const context=this.context;this.context=null;this.available=false;context.close().catch(()=>{});}
    this.masterNode=this.effectsNode=this.musicNode=null;
  }
}
