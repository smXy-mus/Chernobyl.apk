function clamp(value){return Math.max(0,Math.min(1,Number(value)||0));}
export class AudioMixer {
  constructor(settings={}){
    this.levels={master:clamp(settings.masterVolume??1),effects:clamp(settings.effectsVolume??1),music:clamp(settings.musicVolume??1)};
    this.context=null;this.masterNode=null;this.effectsNode=null;this.musicNode=null;this.available=false;this.error="";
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
  getState(){return {masterVolume:this.levels.master,effectsVolume:this.levels.effects,musicVolume:this.levels.music,available:this.available,contextState:this.context?this.context.state:"unavailable",gainGraphConnected:!!(this.masterNode&&this.effectsNode&&this.musicNode&&this.masterNode.numberOfOutputs>0&&this.effectsNode.numberOfOutputs>0&&this.musicNode.numberOfOutputs>0)};}
  dispose(){if(this.context){const context=this.context;this.context=null;this.available=false;context.close().catch(()=>{});}this.masterNode=this.effectsNode=this.musicNode=null;}
}
