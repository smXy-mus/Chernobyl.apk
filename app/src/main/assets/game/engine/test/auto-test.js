export class AutoTest {
  constructor({world,player,saveManager,viewModelBridge=null,assetManager=window.AssetManager,audioState=()=>({}),quality=null,renderSize=()=>null,performanceStats=()=>null}){
    this.world=world;this.player=player;this.saves=saveManager;this.viewModelBridge=viewModelBridge;this.assets=assetManager;this.audioState=audioState;this.quality=quality;this.renderSize=renderSize;this.performanceStats=performanceStats;
    this.results=[];this.overlay=null;this.hotspot=null;this.holdTimer=0;this.hotspotHandlers=null;this._installHotspot();
  }
  _installHotspot(){
    this.hotspot=document.getElementById("test-hotspot");if(!this.hotspot)return;
    const start=()=>{if(this.holdTimer)clearTimeout(this.holdTimer);this.holdTimer=window.setTimeout(()=>this.show(),900);};
    const cancel=()=>{if(this.holdTimer)clearTimeout(this.holdTimer);this.holdTimer=0;};
    this.hotspotHandlers={start,cancel};
    this.hotspot.addEventListener("pointerdown",start);
    ["pointerup","pointercancel","pointerleave"].forEach(type=>this.hotspot.addEventListener(type,cancel));
  }
  _record(name,ok,detail){this.results.push({name,ok:!!ok,skip:false,detail:String(detail||"")});const method=ok?"log":"error";console[method]("[CHERNOBYL TEST] "+(ok?"PASS":"FAIL")+" · "+name+" · "+detail);}
  _skip(name,detail){this.results.push({name,ok:true,skip:true,detail:String(detail||"")});console.info("[CHERNOBYL TEST] SKIP · "+name+" · "+detail);}
  async run(){
    this.results.length=0;
    const renderSize=this.renderSize();
    if(this.quality&&renderSize){
      const withinBudget=renderSize.width>0&&renderSize.height>0&&renderSize.width<=this.quality.maxWidth&&renderSize.height<=this.quality.maxHeight&&renderSize.width*renderSize.height<=this.quality.maxPixels;
      this._record("renderer-pixel-budget",withinBudget,renderSize.width+"×"+renderSize.height+" · max "+this.quality.maxWidth+"×"+this.quality.maxHeight);
    }else this._skip("renderer-pixel-budget","Render target metrics are not attached.");
    const performance=this.performanceStats()||{};
    if(Number.isFinite(performance.fps)&&performance.fps>0&&Number.isFinite(performance.drawCalls)){
      this._record("draw-call-budget",performance.drawCalls<=200,"draw calls "+performance.drawCalls+" / 200 · "+performance.fps.toFixed(1)+" FPS");
    }else this._skip("draw-call-budget","Wait for a valid renderer performance sample.");
    this._record("scene",!!(this.world&&this.world.scene&&this.world.scene.isScene),"Three.js scene available");
    const zoneDefs=this.world.manifest&&this.world.manifest.zones||[];
    const populatedZone=zoneDefs.find(zone=>Array.isArray(zone.assets)&&zone.assets.length>0);
    if(populatedZone){
      const previousZone=this.world.activeZone;let zoneOk=false,detail="";
      try{
        const zone=await this.world.loadZone(populatedZone.id);
        zoneOk=!!(zone&&zone.loaded&&(zone.objects.length+zone.textures.length)>0);
        detail="loaded "+populatedZone.id+" · models "+(zone?.objects.length||0)+" · textures "+(zone?.textures.length||0);
      }catch(error){detail=error.message||String(error);}
      finally{if(this.world.activeZone)this.world.releaseZone(this.world.activeZone);if(previousZone)try{await this.world.loadZone(previousZone);}catch(error){detail+=" · restore failed: "+(error.message||error);zoneOk=false;}}
      this._record("zone-streaming",zoneOk,detail);
    }else this._skip("zone-streaming","No populated runtime zone is configured yet.");
    const manifestAssets=this.world.manifest&&this.world.manifest.assets||[];
    const required=manifestAssets.filter(asset=>asset.required&&asset.enabled!==false);
    this._record("asset-manager",!!(this.assets&&typeof this.assets.getProgress==="function"),"AssetManager progress API");
    if(required.length){
      try{await this.assets.get(required[0].id);this._record("asset-load",true,"loaded required asset "+required[0].id);}
      catch(error){this._record("asset-load",false,error.message||String(error));}
    }else this._skip("asset-load","No required runtime assets are present in runtime-assets.json.");
    const player=this.player;
    this._record("player-spawn",!!(player&&Number.isFinite(player.position.x)&&Number.isFinite(player.position.y)&&Number.isFinite(player.position.z)),player?"spawn="+player.position.toArray().join(","):"player missing");
    if(this.viewModelBridge){const report=this.viewModelBridge.selfTest();this._record("viewmodel-load-geometry",report.meshOk,"meshes/triangles within mobile budget · "+JSON.stringify(report.active));this._record("viewmodel-animation",report.animationOk,"60-frame movement/recoil state simulation");this._record("viewmodel-cleanup",report.cleanupOk,"temporary viewmodel resources detached and disposed");this._record("viewmodel-performance",report.performanceOk,"60 updates in "+report.elapsedMs+" ms (target < 150 ms)");}else this._skip("viewmodel","ViewModel bridge not attached.");
    let storageOk=false;
    try{const old=localStorage.getItem("__chernobyl_test__");localStorage.setItem("__chernobyl_test__",JSON.stringify({ok:true}));storageOk=JSON.parse(localStorage.getItem("__chernobyl_test__")).ok===true;if(old===null)localStorage.removeItem("__chernobyl_test__");else localStorage.setItem("__chernobyl_test__",old);}
    catch(error){storageOk=false;}
    this._record("save-storage",storageOk,"localStorage write/read/restore");
    let slotOk=false,slotDetail="";
    const autoKey="chernobyl-save-v1:auto";let oldAuto=null;
    try{
      oldAuto=localStorage.getItem(autoKey);
      const originalState=this.saves.getState();
      this.saves.save("auto","AUTOTEST");
      const loaded=this.saves.load("auto");
      slotOk=!!loaded&&!!this.saves.list().find(slot=>slot.slot==="auto"&&slot.exists)&&loaded.location==="AUTOTEST";
      if(originalState)this.saves.loadState(originalState);
      slotDetail="auto slot save/load round-trip";
    }catch(error){slotDetail=error.message||String(error);}
    finally{
      try{if(oldAuto===null)localStorage.removeItem(autoKey);else localStorage.setItem(autoKey,oldAuto);this.saves.onSlotsChanged(this.saves.list());}
      catch(error){slotOk=false;slotDetail+=" · restore failed: "+(error.message||String(error));}
    }
    this._record("save-manager",slotOk,slotDetail);
    const progress=this.assets&&this.assets.getProgress?this.assets.getProgress():null;
    this._record("asset-progress",!!progress,progress?"files "+progress.completedFiles+"/"+progress.totalFiles:"no progress API");
    const volume=this.audioState()||{};
    const volumeOk=volume.available===true&&volume.gainGraphConnected===true&&["masterVolume","effectsVolume","musicVolume"].every(key=>Number.isFinite(volume[key])&&volume[key]>=0&&volume[key]<=1);
    this._record("volume-report",volumeOk,JSON.stringify(volume));
    return {passed:this.results.filter(result=>result.ok&&!result.skip).length,failed:this.results.filter(result=>!result.ok).length,skipped:this.results.filter(result=>result.skip).length,results:this.results.slice()};
  }
  show(){
    if(!this.overlay){
      this.overlay=document.createElement("section");this.overlay.id="test-overlay";
      this.overlay.innerHTML='<div class="test-card"><h2>АВТОТЕСТ CHERNOBYL</h2><pre id="test-output"></pre><button id="test-run" type="button">ЗАПУСТИТЬ</button><button id="test-close" type="button">ЗАКРЫТЬ</button></div>';
      document.body.appendChild(this.overlay);
      this.overlay.querySelector("#test-close").addEventListener("click",()=>this.overlay.classList.remove("visible"));
      this.overlay.querySelector("#test-run").addEventListener("click",()=>this.run().then(report=>this._display(report)));
    }
    this.overlay.classList.add("visible");this.run().then(report=>this._display(report));
  }
  _display(report){
    const output=this.overlay&&this.overlay.querySelector("#test-output");if(!output)return;
    output.textContent=report.results.map(result=>(result.skip?"SKIP":result.ok?"PASS":"FAIL")+" · "+result.name+" · "+result.detail).join("\n")+"\n\nИТОГО: "+report.passed+" PASS / "+report.failed+" FAIL / "+report.skipped+" SKIP";
  }
  dispose(){
    if(this.holdTimer)clearTimeout(this.holdTimer);
    if(this.hotspot&&this.hotspotHandlers){
      this.hotspot.removeEventListener("pointerdown",this.hotspotHandlers.start);
      ["pointerup","pointercancel","pointerleave"].forEach(type=>this.hotspot.removeEventListener(type,this.hotspotHandlers.cancel));
    }
    if(this.overlay)this.overlay.remove();
  }
}
