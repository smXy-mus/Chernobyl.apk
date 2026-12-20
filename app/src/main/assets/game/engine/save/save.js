const PREFIX="chernobyl-save-v1";
function safeParse(raw){try{return raw?JSON.parse(raw):null;}catch(_){return null;}}
function storageGet(key){try{return localStorage.getItem(key);}catch(_){return null;}}
function now(){return new Date().toISOString();}
function isRecord(value){return !!value&&typeof value==="object"&&!Array.isArray(value);}
function finite(value,fallback,min=-Infinity,max=Infinity){const n=Number(value);return Number.isFinite(n)?Math.max(min,Math.min(max,n)):fallback;}
export class SaveManager {
  constructor({getState,loadState,onSlotsChanged=()=>{}}){this.getState=getState;this.loadState=loadState;this.onSlotsChanged=onSlotsChanged;this.timer=0;this.slots=["slot1","slot2","slot3","auto"];}
  _key(slot){return PREFIX+":"+slot;}
  _makeSnapshot(location="Неизвестная зона"){const state=this.getState()||{};return {version:1,updatedAt:now(),location,gameTime:state.gameTime||0,completion:Math.max(0,Math.min(100,state.completion||0)),player:state.player||{},health:state.health??100,radiation:state.radiation??0,inventory:state.inventory||[],questFlags:state.questFlags||{},story:state.story||{},gameTimeSeconds:state.gameTimeSeconds||0,combat:state.combat??null,environment:state.environment??null};}
  save(slot="auto",location){if(!this.slots.includes(slot))throw new Error("Неизвестный слот сохранения.");const snapshot=this._makeSnapshot(location);try{localStorage.setItem(this._key(slot),JSON.stringify(snapshot));this.onSlotsChanged(this.list());return snapshot;}catch(e){throw new Error("Не удалось сохранить игру: "+(e.message||e));}}
  load(slot){
    if(!this.slots.includes(slot))throw new Error("Неизвестный слот сохранения.");
    const data=safeParse(storageGet(this._key(slot)));
    if(!isRecord(data))return null;
    if(data.version!==1)throw new Error("Версия сохранения не поддерживается.");
    const snapshot=Object.assign({},data);
    snapshot.location=typeof data.location==="string"?data.location.slice(0,120):"Неизвестная зона";
    snapshot.player=isRecord(data.player)?Object.assign({},data.player):{};
    if(Array.isArray(data.player?.position)&&data.player.position.length===3&&data.player.position.every(Number.isFinite))
      snapshot.player.position=data.player.position.map(value=>finite(value,0,-10000,10000));
    else delete snapshot.player.position;
    snapshot.player.yaw=finite(data.player?.yaw,0,-Math.PI*100,Math.PI*100);
    snapshot.player.pitch=finite(data.player?.pitch,0,-1.35,1.35);
    snapshot.player.height=finite(data.player?.height,1.7,1.1,2.2);
    snapshot.player.stamina=finite(data.player?.stamina,100,0,100);
    snapshot.player.flashlightOn=data.player?.flashlightOn===true;
    snapshot.health=finite(data.health,100,0,100);
    snapshot.radiation=finite(data.radiation,0,0,1000000);
    snapshot.inventory=Array.isArray(data.inventory)?data.inventory.filter(item=>typeof item==="string").slice(0,128):[];
    snapshot.questFlags=isRecord(data.questFlags)?data.questFlags:{};
    snapshot.story=isRecord(data.story)?Object.assign({},data.story):{};
    if(isRecord(snapshot.story.questState)){
      snapshot.story.questState=Object.assign({},snapshot.story.questState);
      snapshot.story.questState.completed=isRecord(snapshot.story.questState.completed)?snapshot.story.questState.completed:{};
      snapshot.story.questState.stageIndex=finite(snapshot.story.questState.stageIndex,0,0,1000)|0;
      if(typeof snapshot.story.questState.activeQuest!=="string")snapshot.story.questState.activeQuest=null;
    }else snapshot.story.questState={};
    snapshot.story.discoveries=isRecord(snapshot.story.discoveries)?snapshot.story.discoveries:{};
    snapshot.gameTimeSeconds=finite(data.gameTimeSeconds,finite(data.gameTime,0,0,1e12)*60,0,1e12);
    snapshot.gameTime=snapshot.gameTimeSeconds;
    snapshot.completion=finite(data.completion,0,0,100);
    snapshot.combat=isRecord(data.combat)?data.combat:null;
    snapshot.environment=isRecord(data.environment)?data.environment:null;
    this.loadState(snapshot);
    return snapshot;
  }
  list(){return this.slots.map(slot=>{const data=safeParse(storageGet(this._key(slot)));return {slot,data,exists:!!data};});}
  delete(slot){if(!this.slots.includes(slot))return false;if(!window.confirm("Удалить сохранение "+slot+"? Это действие нельзя отменить."))return false;try{localStorage.removeItem(this._key(slot));}catch(e){throw new Error("Не удалось удалить сохранение: "+(e.message||e));}this.onSlotsChanged(this.list());return true;}
  quickSave(location){return this.save("auto",location);}
  startAutosave(getLocation){this.stopAutosave();this.timer=window.setInterval(()=>{try{this.save("auto",getLocation());}catch(e){console.warn("[Save] autosave failed",e);}},30000);}
  stopAutosave(){if(this.timer)clearInterval(this.timer);this.timer=0;}
  formatSlot(slot){if(!slot.exists)return slot.slot.toUpperCase()+" · ПУСТО";const d=slot.data;const date=new Date(d.updatedAt);const dateText=Number.isNaN(date.getTime())?"дата неизвестна":date.toLocaleString("ru-RU");return slot.slot.toUpperCase()+" · "+dateText+" · "+d.location+" · "+Math.floor(d.gameTime/60)+":"+String(Math.floor(d.gameTime%60)).padStart(2,"0")+" · "+d.completion+"%";}
}
