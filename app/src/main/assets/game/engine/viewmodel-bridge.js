import { ViewModel } from "./viewmodel.js";

export function createViewModelBridge({camera,player,combatBridge,settings={}}){
  const viewModel=new ViewModel({camera,player,quality:settings.quality||"low",enabled:settings.viewModelEnabled!==false,scale:settings.viewModelScale||1});
  return {
    update(dt,input){viewModel.update(dt,input,combatBridge);},
    setEnabled(value){viewModel.setEnabled(value);},
    setScale(value){viewModel.setScale(value);},
    getDiagnostics(){return viewModel.getDiagnostics();},
    selfTest(){
      const before=camera.children.length;
      const probePlayer={weaponVisible:true,grounded:true,sprinting:false,allowMotion:true,aiming:false,weapon:null};
      const probe=new ViewModel({camera,player:probePlayer,quality:"low",enabled:false,scale:.9});
      let animationOk=false,meshOk=false,cleanupOk=false,performanceOk=false,reloadSeen=false,kickSeen=false,elapsedMs=0;
      try{
        const initial=probe.getDiagnostics();meshOk=initial.meshes>=12&&initial.meshes<=32&&initial.triangles<1800;
        const started=performance.now();for(let i=0;i<60;i++){probePlayer.sprinting=i>30;probePlayer.aiming=i>45;probe.update(1/60,{moveX:.2,moveY:-.8,sprint:probePlayer.sprinting},{getWeapon:()=>"rifle",ammoState:()=>({mag:i<35?30:29,reloading:i>=10&&i<35})});reloadSeen=reloadSeen||probe.reloadActive;kickSeen=kickSeen||probe.kick>0;}elapsedMs=performance.now()-started;
        const after=probe.getDiagnostics();animationOk=Number.isFinite(probe.root.position.x)&&Number.isFinite(probe.pivot.rotation.x)&&after.weapon==="rifle"&&reloadSeen&&kickSeen&&probePlayer.aiming;meshOk=meshOk&&after.meshes>=12&&after.meshes<=32&&after.triangles<1800;performanceOk=elapsedMs<150;
      }finally{probe.dispose();}
      cleanupOk=camera.children.length===before&&probe.root.parent===null&&probe.geometries.length===0&&probe.materials.length===0;
      return {ok:meshOk&&animationOk&&cleanupOk&&performanceOk,meshOk,animationOk,cleanupOk,performanceOk,elapsedMs:Number(elapsedMs.toFixed(2)),active:viewModel.getDiagnostics()};
    },
    dispose(){viewModel.dispose();},
    getDiagnostics(){return viewModel.getDiagnostics();}
  };
}
