function clamp(value){return Math.max(0,Math.min(1,Number(value)||0));}
export class AudioMixer {
  constructor(settings={}){
    this.levels={master:clamp(settings.masterVolume??1),effects:clamp(settings.effectsVolume??1),music:clamp(settings.musicVolume??1)};
    this.context=null;this.masterNode=null;this.effectsNode=null;this.musicNode=null;this.available=false;this.error="";
    this.ambienceNodes=[];this.ambienceActive=false;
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
  startAmbience(){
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
  getState(){return {masterVolume:this.levels.master,effectsVolume:this.levels.effects,musicVolume:this.levels.music,available:this.available,contextState:this.context?this.context.state:"unavailable",gainGraphConnected:!!(this.masterNode&&this.effectsNode&&this.musicNode&&this.masterNode.numberOfOutputs>0&&this.effectsNode.numberOfOutputs>0&&this.musicNode.numberOfOutputs>0),ambienceActive:this.ambienceActive};}
  dispose(){
    for(const node of this.ambienceNodes){try{if(typeof node.stop==="function")node.stop();}catch(_){}try{node.disconnect();}catch(_){}}
    this.ambienceNodes.length=0;this.ambienceActive=false;
    if(this.context){const context=this.context;this.context=null;this.available=false;context.close().catch(()=>{});}
    this.masterNode=this.effectsNode=this.musicNode=null;
  }
}
