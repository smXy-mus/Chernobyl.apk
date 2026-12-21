import * as THREE from "../../lib/three.module.js";
import { createRenderer, } from "./core/renderer.js";
import { getQuality } from "./core/quality.js";
import { WebGLContextLifecycle } from "./core/webgl-lifecycle.js";
import { FixedLoop } from "./core/loop.js";
import { World } from "./world/world.js";
import { DiscoveryManager } from "./world/discovery-manager.js";
import { Player } from "./player/player.js";
import { Input } from "./input/input.js";
import { SaveManager } from "./save/save.js";
import { QuestManager } from "./quest/quest-manager.js";
import { AutoTest } from "./test/auto-test.js";
import { AudioMixer } from "./audio/audio-mixer.js";
import { PerformanceMonitor } from "./core/performance.js";
import { createCombatBridge } from "./combat-bridge.js";
import { createViewModelBridge } from "./viewmodel-bridge.js";
import { EnvironmentalInteractions } from "./environmental-interactions.js";

const INTERACTION_WORLD_POINT = new THREE.Vector3();
function findNearestInteractable(items, player, maxDistance = 2.8) {
  let nearest = null;
  let nearestDistanceSq = maxDistance * maxDistance;
  const px = player.position.x, pz = player.position.z;
  const fx = player.forward.x, fz = player.forward.z;
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    item.getWorldPosition(INTERACTION_WORLD_POINT);
    const dx = INTERACTION_WORLD_POINT.x - px;
    const dz = INTERACTION_WORLD_POINT.z - pz;
    const distanceSq = dx * dx + dz * dz;
    if (distanceSq <= 1e-6 || distanceSq >= nearestDistanceSq) continue;
    const distance = Math.sqrt(distanceSq);
    if ((fx * dx + fz * dz) / distance > 0.35) {
      nearest = item;
      nearestDistanceSq = distanceSq;
    }
  }
  return nearest;
}

function readSettings(){
  let stored={};try{stored=JSON.parse(localStorage.getItem("chernobyl-settings")||"{}")||{};}catch(_){}
  if(!stored||typeof stored!=="object"||Array.isArray(stored))stored={};
  const number=(value,fallback,min,max)=>{const n=Number(value);return Number.isFinite(n)?Math.max(min,Math.min(max,n)):fallback;};
  return {
    quality:["low","medium","high"].includes(stored.quality)?stored.quality:"low",
    fov:number(stored.fov,80,75,85),cameraHeight:number(stored.cameraHeight,1.7,1.65,1.75),
    sensitivity:number(stored.sensitivity,1,.3,2.5),invertY:stored.invertY===true,
    reduceMotion:stored.reduceMotion===true,showPerformance:stored.showPerformance===true,
    viewModelEnabled:stored.viewModelEnabled!==false,viewModelScale:number(stored.viewModelScale,.9,.75,1.2),
    audio:stored.audio&&typeof stored.audio==="object"&&!Array.isArray(stored.audio)?stored.audio:{}
  };
}
function writeSettings(settings){try{localStorage.setItem("chernobyl-settings",JSON.stringify(settings));}catch(e){console.warn("[Settings] save failed",e);}}
export class GameEngine {
  constructor({canvas,joystick,stick,ui,manifest=window.ASSET_MANIFEST,debugEnabled=true}){
    this.canvas=canvas;this.joystick=joystick;this.stick=stick;this.ui=ui||{};this.manifest=manifest;this.zoneDefinitions=new Map((this.manifest.zones||[]).map(zone=>[zone.id,zone]));this.debugEnabled=debugEnabled===true;this.settings=readSettings();this.quality=getQuality(this.settings.quality);
    this.scene=new THREE.Scene();this.scene.background=new THREE.Color(0x697267);this.camera=new THREE.PerspectiveCamera(this.settings.fov,1,.08,1500);
    this.renderContext=createRenderer(canvas,this.settings.quality);this.renderer=this.renderContext.renderer;this.performanceMonitor=new PerformanceMonitor({renderer:this.renderer,renderContext:this.renderContext,element:this.ui.performance,enabled:this.settings.showPerformance});this.scene.background=this.renderContext.sky.background;this.scene.environment=this.renderContext.sky.environment;
    this.world=new World({scene:this.scene,renderer:this.renderer,manifest:this.manifest,quality:this.quality});
    this.world.sun.castShadow=this.quality.shadows;this.renderer.shadowMap.enabled=this.quality.shadows;this.renderer.shadowMap.autoUpdate=false;this.renderer.shadowMap.needsUpdate=this.quality.shadows;this.world.sun.shadow.mapSize.set(this.quality.shadowMap,this.quality.shadowMap);
    this.player=new Player({scene:this.scene,camera:this.camera,settings:this.settings,quality:this.quality});
    this.input=new Input({canvas,joystick,stick,buttons:ui.buttons,settings:this.settings});this.input.onLookCallback=(dx,dy,invert)=>this.player.look(dx,dy,.002,invert);
    this.gameState={health:100,radiation:0,inventory:[],questFlags:{},story:{},gameTimeSeconds:0,completion:0};this._createQuestManager();this._createDiscoveryManager();
    this.saves=new SaveManager({getState:()=>this._snapshot(),loadState:data=>this._restore(data),onSlotsChanged:()=>this._renderSlots()});
    this.audio=new AudioMixer(this.settings.audio||{});
    this.environment=new EnvironmentalInteractions({scene:this.scene,world:this.world,notify:message=>this._notify(message)});
    this.combatBridge=createCombatBridge({scene:this.scene,camera:this.camera,player:this.player,gameState:this.gameState,audio:this.audio,world:this.world,ui:{ammo:this.ui.ammo,hitMarker:()=>this._notify("ПОПАДАНИЕ"),killMarker:()=>this._notify("ЦЕЛЬ УСТРАНЕНА"),hurt:()=>this._notify("ВЫ ПОЛУЧИЛИ УРОН"),playerDied:()=>this._notify("СОСТОЯНИЕ КРИТИЧЕСКОЕ"),weaponChanged:()=>this._notify("ОРУЖИЕ ПЕРЕКЛЮЧЕНО"),weaponFound:name=>this._notify("НАЙДЕНО ОРУЖИЕ: "+name)}});
    this.combatBridge.init();
    this.viewModelBridge=createViewModelBridge({camera:this.camera,player:this.player,combatBridge:this.combatBridge,settings:this.settings});
    this.tests=new AutoTest({world:this.world,player:this.player,saveManager:this.saves,viewModelBridge:this.viewModelBridge,audioState:()=>this.audio.getState(),quality:this.quality,renderSize:()=>this.renderContext.getSize(),performanceStats:()=>this.performanceMonitor.getStats()});
    this.loop=new FixedLoop({hz:60,renderHz:this.settings.quality==="high"?60:this.settings.quality==="medium"?45:30,update:dt=>this._update(dt),render:(alpha,now)=>this._render(alpha,now),onError:error=>{console.error("[Engine] frame loop stopped",error);this.pause();this._notify("ОШИБКА ДВИЖКА · "+(error&&error.message?error.message:"неизвестная ошибка"));}});
    this.started=false;this.contextLifecycle=new WebGLContextLifecycle({canvas,onLost:()=>{this.contextWasRunning=this.started;this.pause();this._notify("ГРАФИКА ПРИОСТАНОВЛЕНА · ОЖИДАНИЕ ВОССТАНОВЛЕНИЯ WEBGL");},onRestored:()=>{this.renderContext.resize();this.camera.aspect=window.innerWidth/Math.max(1,window.innerHeight);this.camera.updateProjectionMatrix();this.world.shadowCameraInitialized=false;this.renderer.shadowMap.needsUpdate=this.quality.shadows;if(this.started)this.resume();this._notify("ГРАФИКА WEBGL ВОССТАНОВЛЕНА");}});this.lastInteraction=0;this.interactionPromptLast="";this.interactionPromptTimer=0;this.interactionPromptInterval=.1;this.lastStaminaHudPercent=-1;this.lastStaminaHudLow=null;this.lastStaminaHudActive=null;this.stepTimer=0;this.creakTimer=0;this.fireSoundTimer=0;this.location="ПРИПЯТЬ · ОКРАИНА";this.currentZoneId="zone-start";this.debugAccumulator=0;this.debugOpen=false;this._bindUI();this._renderSlots();this._renderInventory();this.renderContext.resize();this.camera.aspect=window.innerWidth/Math.max(1,window.innerHeight);this.camera.updateProjectionMatrix();
    window.addEventListener("resize",this._onResize=()=>{this.renderContext.resize();this.camera.aspect=window.innerWidth/window.innerHeight;this.camera.updateProjectionMatrix();});
  }
  _createQuestManager(){this.quests=new QuestManager({state:this.gameState.story.questState||{},onChange:event=>{const definitions=this.quests?.definitions||[];const total=definitions.reduce((sum,q)=>sum+q.stages.length,0);const finished=definitions.reduce((sum,q)=>sum+(this.quests.state.completed[q.id]?q.stages.length:0),0)+(this.quests.state.activeQuest?this.quests.state.stageIndex:0);this.gameState.completion=total?Math.round(finished/total*100):0;this.gameState.story.questState=this.quests.state;this._renderQuestObjective();this._notify(event.allCompleted?"ИСТОРИЯ ПРОЙДЕНА":event.completed?"ГЛАВА ЗАВЕРШЕНА · "+event.objective:"ЭТАП ВЫПОЛНЕН · "+event.objective);if(event.completed)this.audio?.playQuestComplete();else this.audio?.playInteraction(true);}});this.gameState.story.questState=this.quests.state;this._updateStoryCompletion();this._renderQuestObjective();}
  _updateStoryCompletion(){const definitions=this.quests?.definitions||[];const total=definitions.reduce((sum,q)=>sum+q.stages.length,0);const finished=definitions.reduce((sum,q)=>sum+(this.quests.state.completed[q.id]?q.stages.length:0),0)+(this.quests.state.activeQuest?this.quests.state.stageIndex:0);this.gameState.completion=total?Math.round(finished/total*100):0;}
  _createDiscoveryManager(){this.discoveries=new DiscoveryManager({landmarks:this.world.landmarks||[],state:this.gameState.story.discoveries||{},onDiscover:event=>{this.gameState.story.discoveries=this.discoveries.state;this._renderDiscoveryProgress();this._notify("МЕСТО ОБНАРУЖЕНО · "+event.name);this.audio?.playInteraction(true);}});this.gameState.story.discoveries=this.discoveries.state;this._renderDiscoveryProgress();}
  _renderDiscoveryProgress(){if(!this.ui.discoveryProgress||!this.discoveries)return;const progress=this.discoveries.getProgress();this.ui.discoveryProgress.textContent="ОБНАРУЖЕНО: "+progress.visited+"/"+progress.total;}
  _renderQuestObjective(){if(!this.ui.questObjective||!this.quests)return;const current=this.quests.getCurrent();this.ui.questObjective.textContent=current?current.title+" · "+current.index+"/"+current.total+"\n"+current.objective:"ЗАДАНИЕ ВЫПОЛНЕНО · НОВЫХ ЦЕЛЕЙ НЕТ";this.ui.questObjective.classList.toggle("completed",!current);}
  _snapshot(){return {player:this.player.getState(),health:this.gameState.health,radiation:this.gameState.radiation,inventory:this.gameState.inventory,questFlags:this.gameState.questFlags,story:this.gameState.story,gameTime:this.gameState.gameTimeSeconds,gameTimeSeconds:this.gameState.gameTimeSeconds,completion:this.gameState.completion,combat:this.combatBridge.serialize(),environment:this.environment.serialize()};}
  _restore(data){this.player.loadState(data.player);this.gameState.health=data.health??100;this.gameState.radiation=data.radiation??0;this.gameState.inventory=data.inventory||[];this.gameState.questFlags=data.questFlags||{};this.gameState.story=data.story||{};this._createQuestManager();this._createDiscoveryManager();this.gameState.gameTimeSeconds=data.gameTimeSeconds||data.gameTime*60||0;this._updateStoryCompletion();this.combatBridge.deserialize(data.combat);this.environment.deserialize(data.environment);this.location=data.location||this.location;this._renderInventory();}
  _bindUI(){
    const q=this.ui.quality;if(q){q.value=this.settings.quality;q.addEventListener("change",()=>{this.settings.quality=q.value;writeSettings(this.settings);window.location.reload();});}
    const bindRange=(el,key,parse,apply)=>{if(!el)return;el.value=String(this.settings[key]);el.addEventListener("input",()=>{this.settings[key]=parse(el.value);writeSettings(this.settings);apply&&apply(this.settings[key]);});};
    bindRange(this.ui.fov,"fov",v=>Math.max(75,Math.min(85,Number(v))),v=>{this.camera.fov=v;this.camera.updateProjectionMatrix();});
    bindRange(this.ui.height,"cameraHeight",v=>Math.max(1.65,Math.min(1.75,Number(v))),v=>this.player.setSettings({cameraHeight:v}));
    bindRange(this.ui.sensitivity,"sensitivity",v=>Math.max(.3,Math.min(2.5,Number(v))),v=>{this.input.settings.sensitivity=v;});
    if(this.ui.invert){this.ui.invert.checked=this.settings.invertY;this.ui.invert.addEventListener("change",()=>{this.settings.invertY=this.ui.invert.checked;this.input.settings.invertY=this.settings.invertY;writeSettings(this.settings);});}
    if(this.ui.reduceMotion){this.ui.reduceMotion.checked=this.settings.reduceMotion;this.ui.reduceMotion.addEventListener("change",()=>{this.settings.reduceMotion=this.ui.reduceMotion.checked;this.player.setSettings({reduceMotion:this.settings.reduceMotion});writeSettings(this.settings);});}
    if(this.ui.performanceToggle){this.ui.performanceToggle.checked=this.settings.showPerformance;this.ui.performanceToggle.addEventListener("change",()=>{this.settings.showPerformance=this.ui.performanceToggle.checked;this.performanceMonitor.setEnabled(this.settings.showPerformance);writeSettings(this.settings);});}
    if(this.ui.viewModelToggle){this.ui.viewModelToggle.checked=this.settings.viewModelEnabled;this.ui.viewModelToggle.addEventListener("change",()=>{this.settings.viewModelEnabled=this.ui.viewModelToggle.checked;this.viewModelBridge.setEnabled(this.settings.viewModelEnabled);writeSettings(this.settings);});}
    bindRange(this.ui.viewModelScale,"viewModelScale",v=>Math.max(.75,Math.min(1.2,Number(v))),v=>this.viewModelBridge.setScale(v));
    if(this.ui.inventoryOpen)this.ui.inventoryOpen.addEventListener("click",()=>{this._renderInventory();this.ui.inventoryPanel?.classList.add("visible");});
    if(this.ui.inventoryClose)this.ui.inventoryClose.addEventListener("click",()=>this.ui.inventoryPanel?.classList.remove("visible"));
    if(this.ui.saveQuick)this.ui.saveQuick.addEventListener("click",()=>this._save("auto"));
    if(this.ui.saveOpen)this.ui.saveOpen.addEventListener("click",()=>this.ui.savePanel?.classList.toggle("visible"));
    if(this.ui.slots){this.ui.slots.addEventListener("click",e=>{const b=e.target.closest("[data-save-action]");if(!b)return;const slot=b.dataset.slot,action=b.dataset.saveAction;try{if(action==="save")this._save(slot);if(action==="load"){const d=this.saves.load(slot);if(d)this._notify("Загружено: "+d.location);}if(action==="delete")this.saves.delete(slot);this._renderSlots();}catch(err){this._notify(err.message);}});}
    if(this.debugEnabled){
      if(this.ui.debugOpen)this.ui.debugOpen.addEventListener("click",()=>this._setDebugOpen(!this.debugOpen));
      if(this.ui.debugClose)this.ui.debugClose.addEventListener("click",()=>this._setDebugOpen(false));
      if(this.ui.debugSave)this.ui.debugSave.addEventListener("click",()=>this._save("auto"));
      if(this.ui.debugReloadZone)this.ui.debugReloadZone.addEventListener("click",()=>this._reloadDebugZone());
      window.addEventListener("keydown",this._onDebugKey=e=>{if(e.code==="F2"){e.preventDefault();this._setDebugOpen(!this.debugOpen);}else if(e.code==="Escape"&&this.debugOpen){e.preventDefault();this._setDebugOpen(false);}});
      if(this.ui.testRun)this.ui.testRun.addEventListener("click",()=>this.tests.run().then(r=>this._notify("Автотест: "+r.passed+" PASS / "+r.failed+" FAIL")));
    }
  }
  _setDebugOpen(open){
    if(!this.debugEnabled)return;
    this.debugOpen=!!open;
    this.ui.debugPanel?.classList.toggle("visible",this.debugOpen);
    this.ui.debugPanel?.setAttribute("aria-hidden",this.debugOpen?"false":"true");
    if(this.debugOpen)this._renderDebugStats(true);
  }
  _renderDebugStats(force=false){
    if(!this.ui.debugStats||(!this.debugOpen&&!force))return;
    const p=this.performanceMonitor.getStats(),mem=this.getAssetMemoryStats(),v=this.player.position;
    const heap=p.jsHeapBytes==null?"—":(p.jsHeapBytes/1048576).toFixed(1)+" MiB";
    this.ui.debugStats.textContent=[
      "BUILD: DEBUG MENU ACTIVE","ZONE: "+this.currentZoneId+" · "+this.location,
      "PLAYER: X "+v.x.toFixed(2)+" / Y "+v.y.toFixed(2)+" / Z "+v.z.toFixed(2),
      "FPS: "+(p.fps?p.fps.toFixed(1):"сбор…")+" · FRAME: "+(p.frameMs?p.frameMs.toFixed(1)+" ms":"—"),
      "DRAW CALLS: "+p.drawCalls+" · TRIANGLES: "+p.triangles,
      "GEOMETRIES: "+p.geometries+" · TEXTURES: "+p.textures,"JS HEAP: "+heap,
      "VIEWMODEL: "+JSON.stringify(this.viewModelBridge.getDiagnostics()),
      "RENDER: "+p.width+" × "+p.height+" · QUALITY: "+this.settings.quality.toUpperCase(),
      "ASSET MEMORY: "+(mem?JSON.stringify(mem):"нет данных")
    ].join("\n");
  }
  async _reloadDebugZone(){
    const button=this.ui.debugReloadZone;if(button)button.disabled=true;
    try{await this.world.loadZone(this.currentZoneId||"zone-start");this._notify("ЗОНА ПЕРЕЗАГРУЖЕНА");}
    catch(error){this._notify("ОШИБКА ЗАГРУЗКИ ЗОНЫ · "+(error.message||error));}
    finally{if(button)button.disabled=false;this._renderDebugStats(true);}
  }
  _notify(message){if(this.ui.notice){this.ui.notice.textContent=message;this.ui.notice.classList.add("visible");clearTimeout(this.noticeTimer);this.noticeTimer=setTimeout(()=>this.ui.notice.classList.remove("visible"),2600);}else console.info(message);}
  _renderSlots(){if(!this.ui.slots)return;const slots=this.saves?this.saves.list():[];this.ui.slots.innerHTML=slots.map(s=>{const label=s.exists?this.saves.formatSlot(s):s.slot.toUpperCase()+" · ПУСТО";return '<div class="save-row"><span>'+label.replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]))+'</span><div><button data-save-action="save" data-slot="'+s.slot+'">СОХР.</button><button data-save-action="load" data-slot="'+s.slot+'" '+(s.exists?"":"disabled")+'>ЗАГР.</button>'+(s.slot!=="auto"?'<button data-save-action="delete" data-slot="'+s.slot+'" '+(s.exists?"":"disabled")+'>УДАЛ.</button>':"")+'</div></div>';}).join("");}
  _renderInventory(){
    const list=this.ui.inventoryItems;if(!list)return;
    list.replaceChildren();
    const descriptions={"Записка":"Листок, оставленный возле жилого дома. Бумага выцвела, но запись сохранилась.","Расписание":"Старое расписание автобусов на остановке. Несколько маршрутов больше не читаются.","Диктофонная запись":"Старая запись с портативного диктофона. Факт её обнаружения сохранён.","Страница журнала":"Страница из больничного журнала. Запись сохранена среди найденных документов.","Афиша «Прометей»":"Выцветшая афиша последнего кинопоказа в городском кинотеатре.","Схема парка":"Старая схема парка аттракционов с отмеченными закрытыми дорожками."};
    const items=Array.isArray(this.gameState.inventory)?this.gameState.inventory:[];
    if(!items.length){const empty=document.createElement("div");empty.className="inventory-empty";empty.textContent="Пока ничего не найдено. Осматривайте заметные предметы и документы.";list.appendChild(empty);return;}
    for(const item of items){const entry=document.createElement("div");entry.className="inventory-entry";const title=document.createElement("strong");title.textContent=String(item);const detail=document.createElement("div");detail.textContent=descriptions[item]||"Предмет добавлен в журнал находок.";entry.append(title,detail);list.appendChild(entry);}
  }
  _save(slot){try{this.saves.save(slot,this.location);this._notify("Игра сохранена.");}catch(e){this._notify(e.message);}}
  async start(){
    if(this.started)return;
    this.started=true;
    const audioReady=this.audio.resume().catch(error=>{console.warn("[Audio] resume failed",error);return false;});
    try{
      const startZone=await this.world.loadZone("zone-start");this.currentZoneId="zone-start";
      if(startZone.warnings&&startZone.warnings.length){
        console.warn("[Engine] start zone loaded with optional asset fallbacks:",startZone.warnings);
        this._notify("МИР ЗАГРУЖЕН · пропущено необязательных ресурсов: "+startZone.warnings.length);
      }
    }catch(error){
      this.started=false;
      this.loop.stop();
      this.saves.stopAutosave();
      throw new Error("Не удалось загрузить обязательную стартовую зону: "+(error.message||error));
    }
    audioReady.then(()=>{this.audio.startAmbience();this.audio.setAmbienceZone(this.currentZoneId);}).catch(error=>console.warn("[Audio] ambience start failed",error));
    if(this.combatBridge.enemyCount===0)this.combatBridge.init();
    if(!this.contextLifecycle.isLost())this.loop.start();
    this.saves.startAutosave(()=>this.location);
    this._notify("СЦЕНА АКТИВНА · "+this.location+" · "+this.quests.getObjective());
  }
  _update(dt){this.debugAccumulator+=dt;if(this.debugAccumulator>=.25){this.debugAccumulator=0;this._renderDebugStats();}const input=this.input.sample();if(this.debugOpen){this.input.reset();return;}this.player.update(dt,input,this.world);this.combatBridge.update(dt,input);this.viewModelBridge.update(dt,input);if(this.ui.staminaFill){
      const percent=(this.player.stamina/this.player.maxStamina*100).toFixed(1);
      if(percent!==this.lastStaminaHudPercent){this.ui.staminaFill.style.width=percent+"%";this.lastStaminaHudPercent=percent;}
      const low=this.player.stamina<25;
      if(low!==this.lastStaminaHudLow){this.ui.staminaFill.classList.toggle("low",low);this.lastStaminaHudLow=low;}
      const active=this.player.sprinting||this.player.stamina<this.player.maxStamina;
      if(active!==this.lastStaminaHudActive){this.ui.staminaFill.parentElement?.classList.toggle("active",active);this.lastStaminaHudActive=active;}
    }this.world.update(dt,this.player);const nextZone=this.world.activeZone||this.currentZoneId;if(nextZone!==this.currentZoneId){this.currentZoneId=nextZone;this.audio.setAmbienceZone(nextZone);}const activeZone=this.zoneDefinitions.get(this.currentZoneId);if(activeZone&&activeZone.name&&activeZone.name!==this.location)this.setLocation(activeZone.name);this.environment.update(dt);this._updateFireAudio(dt);this._updateInteractionPrompt(dt);if(this.quests.update(this.player.position,this.world.landmarks||[])){}this.discoveries.update(this.player.position);this.gameState.gameTimeSeconds+=dt;const moving=Math.hypot(input.moveX,input.moveY)>.18;if(this.player.grounded&&moving){this.stepTimer+=dt;const interval=this.player.sprinting ? .36 : this.player.crouched ? .78 : this.player.aiming ? .62 : .52;if(this.stepTimer>=interval){this.stepTimer-=interval;this.audio.playFootstep(this.world.getSurfaceAt(this.player.position.x,this.player.position.z));}}else this.stepTimer=0;this.creakTimer+=dt;if(this.creakTimer>31){this.creakTimer=0;this.audio.playDistantCreak();}
    if(input.flashlightPressed)this._notify(this.player.flashlightOn?"Фонарь включён":"Фонарь выключен");
    if(input.weaponPressed)this._notify("Снаряжение готово");
    if(input.interactPressed)this._interact();
  }
  _updateFireAudio(dt){const fire=this.world.fireLight;if(!fire||!this.audio?.available)return;this.fireSoundTimer+=dt;if(this.fireSoundTimer<2.2)return;this.fireSoundTimer%=2.2;const dx=this.player.position.x-fire.position.x,dz=this.player.position.z-fire.position.z;if(dx*dx+dz*dz<=196)this.audio.playFireCrackle();}
  _updateInteractionPrompt(dt){
    const element=this.ui.interactionPrompt;if(!element)return;
    this.interactionPromptTimer+=Math.max(0,Number(dt)||0);
    if(this.interactionPromptTimer<this.interactionPromptInterval)return;
    this.interactionPromptTimer%=this.interactionPromptInterval;
    let prompt=this.environment.getPrompt(this.player);
    if(!prompt&&findNearestInteractable(this.world.interactables||[],this.player))prompt="E · ОСМОТРЕТЬ";
    if(prompt!==this.interactionPromptLast){element.textContent=prompt;element.classList.toggle("visible",!!prompt);this.interactionPromptLast=prompt;}
  }
  _interact(){const now=performance.now();if(now-this.lastInteraction<300)return;this.lastInteraction=now;if(this.environment.interact(this.player))return;const nearest=findNearestInteractable(this.world.interactables||[],this.player);if(nearest){nearest.getWorldPosition(INTERACTION_WORLD_POINT);this.player.lookAt(INTERACTION_WORLD_POINT);const target=nearest.userData.questTarget||nearest.name;this.gameState.questFlags[nearest.userData.flag||target]=true;if(target==="field-note"&&!this.gameState.inventory.includes("Записка"))this.gameState.inventory.push("Записка");if(target==="bus-stop-timetable"&&!this.gameState.inventory.includes("Расписание"))this.gameState.inventory.push("Расписание");if(target==="radio-log"){if(!this.gameState.inventory.includes("Диктофонная запись"))this.gameState.inventory.push("Диктофонная запись");this.audio.playRadioStatic();}if(target==="hospital-register"&&!this.gameState.inventory.includes("Страница журнала"))this.gameState.inventory.push("Страница журнала");if(target==="cinema-poster"&&!this.gameState.inventory.includes("Афиша «Прометей»"))this.gameState.inventory.push("Афиша «Прометей»");if(target==="park-map"&&!this.gameState.inventory.includes("Схема парка"))this.gameState.inventory.push("Схема парка");this._renderInventory();const advanced=this.quests.onInteract(target);if(!advanced){this.audio.playInteraction(false);this._notify(nearest.userData.message||"Вы осмотрели объект.");}}else this._notify("Посмотрите на объект поблизости и подойдите ближе.");}
  _render(alpha,now){this.player.interpolate(alpha);this.combatBridge.applyCameraShake(this.camera,1/60);this.renderContext.render(this.scene,this.camera,now);this.performanceMonitor.frame(now);}
  pause(){
    this.input.reset();
    this.audio.suspend().catch(error=>console.warn("[Audio] suspend failed",error));
    this.loop.stop();
    this.saves.stopAutosave();
    if(this.started){
      try{this.saves.quickSave(this.location);}
      catch(error){console.warn("[Save] pause checkpoint failed",error);}
    }
  }
  resume(){if(!this.started||this.contextLifecycle.isLost())return;this.audio.resume().catch(error=>console.warn("[Audio] resume failed",error));this.loop.start();this.saves.startAutosave(()=>this.location);}
  setLocation(location){if(location!==this.location){this.location=location;this._save("auto");}}
  async loadZone(id,location){await this.world.loadZone(id);this.currentZoneId=id;if(location)this.setLocation(location);this._renderDebugStats(true);}
  getAssetMemoryStats(){return window.AssetRuntime?.getStats()||null;}
  getAssetProgress(){return window.AssetManager?.getProgress()||null;}
  getPerformanceStats(){return this.performanceMonitor.getStats();}
  dispose(){window.removeEventListener("keydown",this._onDebugKey);this.contextLifecycle.dispose();this.pause();this.tests.dispose();this.input.dispose();this.combatBridge.dispose();this.viewModelBridge.dispose();this.environment.dispose();this.player.dispose();this.world.dispose();this.audio.dispose();this.renderContext.dispose();window.removeEventListener("resize",this._onResize);}
}
