const PREFIX="chernobyl-save-v1";
function safeParse(raw){try{return raw?JSON.parse(raw):null;}catch(_){return null;}}
function storageGet(key){try{return localStorage.getItem(key);}catch(_){return null;}}
function now(){return new Date().toISOString();}
export class SaveManager {
  constructor({getState,loadState,onSlotsChanged=()=>{}}){this.getState=getState;this.loadState=loadState;this.onSlotsChanged=onSlotsChanged;this.timer=0;this.slots=["slot1","slot2","slot3","auto"];}
  _key(slot){return PREFIX+":"+slot;}
  _makeSnapshot(location="Неизвестная зона"){const state=this.getState()||{};return {version:1,updatedAt:now(),location,gameTime:state.gameTime||0,completion:Math.max(0,Math.min(100,state.completion||0)),player:state.player||{},health:state.health??100,radiation:state.radiation??0,inventory:state.inventory||[],questFlags:state.questFlags||{},story:state.story||{},gameTimeSeconds:state.gameTimeSeconds||0,combat:state.combat??null,environment:state.environment??null};}
  save(slot="auto",location){if(!this.slots.includes(slot))throw new Error("Неизвестный слот сохранения.");const snapshot=this._makeSnapshot(location);try{localStorage.setItem(this._key(slot),JSON.stringify(snapshot));this.onSlotsChanged(this.list());return snapshot;}catch(e){throw new Error("Не удалось сохранить игру: "+(e.message||e));}}
  load(slot){if(!this.slots.includes(slot))throw new Error("Неизвестный слот сохранения.");const data=safeParse(storageGet(this._key(slot)));if(!data)return null;if(data.version!==1)throw new Error("Версия сохранения не поддерживается.");this.loadState(data);return data;}
  list(){return this.slots.map(slot=>{const data=safeParse(storageGet(this._key(slot)));return {slot,data,exists:!!data};});}
  delete(slot){if(!this.slots.includes(slot))return false;if(!window.confirm("Удалить сохранение "+slot+"? Это действие нельзя отменить."))return false;try{localStorage.removeItem(this._key(slot));}catch(e){throw new Error("Не удалось удалить сохранение: "+(e.message||e));}this.onSlotsChanged(this.list());return true;}
  quickSave(location){return this.save("auto",location);}
  startAutosave(getLocation){this.stopAutosave();this.timer=window.setInterval(()=>{try{this.save("auto",getLocation());}catch(e){console.warn("[Save] autosave failed",e);}},30000);}
  stopAutosave(){if(this.timer)clearInterval(this.timer);this.timer=0;}
  formatSlot(slot){if(!slot.exists)return slot.slot.toUpperCase()+" · ПУСТО";const d=slot.data;const date=new Date(d.updatedAt);const dateText=Number.isNaN(date.getTime())?"дата неизвестна":date.toLocaleString("ru-RU");return slot.slot.toUpperCase()+" · "+dateText+" · "+d.location+" · "+Math.floor(d.gameTime/60)+":"+String(Math.floor(d.gameTime%60)).padStart(2,"0")+" · "+d.completion+"%";}
}
