import * as THREE from "../lib/three.module.js";
import { GameEngine } from "./engine/index.js";
window.THREE=THREE;
(function(){
  "use strict";
  const $=id=>document.getElementById(id);
  const canvas=$("game-canvas"),boot=$("boot"),status=$("boot-status"),errorPanel=$("error"),errorMessage=$("error-message"),errorRetry=$("error-retry");
  const mainMenu=$("main-menu"),assetStatus=$("asset-status"),assetDetail=$("asset-detail"),assetEstimate=$("asset-estimate");
  const assetBytesBar=$("asset-bytes-bar"),assetFilesBar=$("asset-files-bar"),assetFiles=$("asset-files"),assetEta=$("asset-eta");
  const retryAssets=$("retry-assets"),startGame=$("start-game"),simulateOffline=$("simulate-offline"),clearAssetCache=$("clear-asset-cache");
  let engine=null,initBusy=false;
  function fail(message){boot.classList.add("hidden");errorMessage.textContent=message;errorPanel.classList.remove("hidden");}
  function webgl2Available(){try{const probe=document.createElement("canvas"),gl=probe.getContext("webgl2",{alpha:false,antialias:false});if(gl){const ext=gl.getExtension("WEBGL_lose_context");if(ext)ext.loseContext();}return !!gl;}catch(_){return false;}}
  function formatBytes(value){if(!value)return "0 Б";if(value<1024)return value+" Б";if(value<1048576)return (value/1024).toFixed(1)+" КБ";return (value/1048576).toFixed(1)+" МБ";}
  function showAssetProgress(p){assetBytesBar.style.width=(p.bytesPercent||0).toFixed(1)+"%";assetFilesBar.style.width=(p.filesPercent||0).toFixed(1)+"%";assetFiles.textContent="Файлы: "+p.completedFiles+" / "+p.totalFiles;assetEta.textContent=p.etaSeconds==null?"ETA: —":"ETA: "+p.etaSeconds+" с";assetDetail.textContent=p.warning||(formatBytes(p.loadedBytes)+" / "+formatBytes(p.totalBytes)+" · "+(p.active?"загрузка…":"проверка кэша"));}
  function runAssetInit(){if(initBusy)return Promise.resolve();initBusy=true;assetStatus.textContent="ПОДГОТОВКА РЕСУРСОВ…";const planned=AssetManager.getPackagedBytes();assetEstimate.textContent="Встроенные игровые ресурсы: "+formatBytes(planned)+" / 1 ГиБ";assetEstimate.classList.toggle("warning",planned>1024*1048576);startGame.disabled=true;retryAssets.classList.add("hidden");
    return AssetManager.init({onProgress:showAssetProgress}).then(()=>{const p=AssetManager.getProgress();showAssetProgress(p);if(p.errors.length){const e=p.errors[0];assetStatus.textContent=e.code==="OFFLINE_MISS"?"РЕСУРС ОТСУТСТВУЕТ В APK":"Ошибка проверки локальных ресурсов";assetDetail.textContent=e.message+" Скачивание в игре отключено: добавьте файл в app/src/main/assets и пересоберите APK.";retryAssets.classList.remove("hidden");return;}
      assetStatus.textContent=planned===0?"ЯДРО ГОТОВО · ИГРОВЫЕ АССЕТЫ ЕЩЁ НЕ ДОБАВЛЕНЫ":"ОБЯЗАТЕЛЬНЫЕ РЕСУРСЫ ПРОВЕРЕНЫ · ОФЛАЙН";
      if(planned===0)assetDetail.textContent="Runtime-пакет пока пуст. Добавьте оптимизированные GLB/KTX2/OGG в app/src/main/assets и пересоберите APK.";else if(p.warning)assetDetail.textContent=p.warning;
      startGame.disabled=false;
    }).catch(e=>{assetStatus.textContent=e.code==="OFFLINE_MISS"?"РЕСУРС ОТСУТСТВУЕТ В APK":"Ошибка проверки локальных ресурсов";assetDetail.textContent=(e.message||"Не удалось проверить ресурсы.")+" Скачивание в игре отключено: добавьте файл в app/src/main/assets и пересоберите APK.";retryAssets.classList.remove("hidden");}).finally(()=>{initBusy=false;});}
  function saveSettingsFromMenu(){const value={};try{Object.assign(value,JSON.parse(localStorage.getItem("chernobyl-settings")||"{}"));}catch(_){}value.quality=$("quality").value;value.fov=Number($("fov").value);value.cameraHeight=Number($("camera-height").value);value.sensitivity=Number($("sensitivity").value);value.invertY=$("invert-y").checked;value.reduceMotion=$("reduce-motion").checked;value.showPerformance=$("show-performance").checked;try{localStorage.setItem("chernobyl-settings",JSON.stringify(value));}catch(_){}return value;}
  function makeEngine(){const settings=saveSettingsFromMenu();$("quality-label").textContent=settings.quality.toUpperCase()+" · WEBGL2";const buttonMap={};document.querySelectorAll("#touch-controls [data-action]").forEach(el=>buttonMap[el.dataset.action]=el);
    engine=new GameEngine({canvas,joystick:$("joystick"),stick:$("stick"),ui:{buttons:buttonMap,quality:$("quality"),fov:$("fov"),height:$("camera-height"),sensitivity:$("sensitivity"),invert:$("invert-y"),reduceMotion:$("reduce-motion"),performanceToggle:$("show-performance"),performance:$("performance-label"),questObjective:$("quest-objective"),discoveryProgress:$("discovery-progress"),interactionPrompt:$("interaction-prompt"),debugPanel:$("debug-panel"),debugStats:$("debug-stats"),debugOpen:$("debug-open"),debugClose:$("debug-close"),debugSave:$("debug-save"),debugReloadZone:$("debug-reload-zone"),staminaFill:$("stamina-fill"),inventoryOpen:$("open-inventory"),inventoryClose:$("close-inventory"),inventoryPanel:$("inventory-panel"),inventoryItems:$("inventory-items"),saveQuick:$("quick-save"),saveOpen:$("open-saves"),savePanel:$("save-panel"),slots:$("save-slots"),notice:$("notice"),ammo:$("ammo-hud")}});
    $("close-saves").addEventListener("click",()=>$("save-panel").classList.remove("visible"));
    window.GameApp={onNativeReady(){},onNativePause(){engine&&engine.pause();},onNativeResume(){engine&&engine.resume();},onAndroidBack(){if($("inventory-panel").classList.contains("visible")){$("inventory-panel").classList.remove("visible");return true;}if($("save-panel").classList.contains("visible")){$("save-panel").classList.remove("visible");return true;}return false;},pause(){engine&&engine.pause();},resume(){engine&&engine.resume();},quality:engine.quality,preloadZone(id){return engine.loadZone(id);},releaseZone(id){engine.world.releaseZone(id);},getAssetProgress(){return engine.getAssetProgress();},getAssetMemoryStats(){return engine.getAssetMemoryStats();},runTests(){return engine.tests.run();},save(slot="auto"){return engine.saves.save(slot,engine.location);}};
    return engine.start();
  }
  function setup(){if(errorRetry)errorRetry.addEventListener("click",()=>window.location.reload());if(!window.THREE||!window.AssetManager){fail("Не найдены локальные модули Three.js или AssetManager.");return;}if(!webgl2Available()){fail("WebGL 2 не поддерживается или отключён в Android System WebView. Обновите WebView и проверьте поддержку GPU.");return;}
    status.textContent="ДВИЖОК ГОТОВ";boot.classList.add("hidden");
    simulateOffline.addEventListener("change",()=>{AssetManager.setSimulateOffline(simulateOffline.checked);assetDetail.textContent=simulateOffline.checked?"Офлайн-режим включён. Новые сетевые загрузки запрещены.":"Симуляция офлайна выключена.";});
    retryAssets.addEventListener("click",()=>{retryAssets.classList.add("hidden");runAssetInit();});
    clearAssetCache.addEventListener("click",()=>{clearAssetCache.disabled=true;AssetManager.clearCache().then(()=>{assetStatus.textContent="КЭШ ОЧИЩЕН";return runAssetInit();}).catch(e=>{assetDetail.textContent=e.message||"Не удалось очистить кэш.";}).finally(()=>clearAssetCache.disabled=false);});
    startGame.addEventListener("click",()=>{if(engine)return;mainMenu.classList.add("hidden");try{makeEngine().catch(e=>{const failed=engine;engine=null;if(failed){try{failed.dispose();}catch(cleanupError){console.error("[Engine] startup cleanup failed",cleanupError);}}fail("Ошибка запуска мира: "+(e.message||e));});}catch(e){const failed=engine;engine=null;if(failed){try{failed.dispose();}catch(cleanupError){console.error("[Engine] startup cleanup failed",cleanupError);}}fail("Ошибка запуска 3D: "+(e.message||e));}});
    runAssetInit();
  }
  document.addEventListener("visibilitychange",()=>{if(!engine)return;if(document.hidden)engine.pause();else engine.resume();});
  setup();
}());
