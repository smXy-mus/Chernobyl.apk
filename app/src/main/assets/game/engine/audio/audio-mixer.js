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
  playFireCrackle(){if(!this.available)return false;const low=this._noiseBurst(.045,1050,.022,"bandpass");const high=this._noiseBurst(.028,3200,.018,"highpass");return low||high;}
  playDistantCreak(){
    if(!this.available)return false;
    try{
      const ctx=this.context,now=ctx.currentTime,osc=ctx.createOscillator(),filter=ctx.createBiquadFilter(),gain=ctx.createGain();
      osc.type="triangle";osc.frequency.setValueAtTime(92,now);osc.frequency.linearRampToValueAtTime(68,now+.8);osc.frequency.linearRampToValueAtTime(104,now+1.6);
      filter.type="lowpass";filter.frequency.value=260;gain.gain.setValueAtTime(.0001,now);gain.gain.exponentialRampToValueAtTime(.028,now+.2);gain.gain.exponentialRampToValueAtTime(.0001,now+1.8);
      osc.connect(filter);filter.connect(gain);gain.connect(this.musicNode);osc.start(now);osc.stop(now+1.82);osc.onended=()=>{osc.disconnect();filter.disconnect();gain.disconnect();};return true;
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
    if(this.context){const context=this.context;this.context=null;this.available=false;
      const runtime=window.AssetRuntime;
      if(runtime&&typeof runtime.clearDecodedAudio==="function")runtime.clearDecodedAudio(context);
      context.close().catch(()=>{});
    }
    this.masterNode=this.effectsNode=this.musicNode=null;
  }
}
