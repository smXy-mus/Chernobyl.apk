import assert from "node:assert/strict";
import * as THREE from "../app/src/main/assets/lib/three.module.js";
import { ViewModel } from "../app/src/main/assets/game/engine/viewmodel.js";

const camera=new THREE.PerspectiveCamera(80,0.48,.08,140);
const player={weapon:null,weaponVisible:true,grounded:true,sprinting:false,aiming:false,allowMotion:true};
const before=camera.children.length;
const viewModel=new ViewModel({camera,player,quality:"low",enabled:true,scale:.9});
assert.equal(viewModel.root.parent,camera,"viewmodel must be attached to the first-person camera");
let diag=viewModel.getDiagnostics();
assert.ok(diag.meshes>=12&&diag.meshes<=26,"viewmodel mesh count must stay inside the mobile budget");
assert.ok(diag.triangles<1800,"viewmodel triangle count must stay inside the mobile budget");
assert.ok(diag.visible,"viewmodel should be visible when enabled");
let reloadSeen=false,kickSeen=false;
const ids=["pistol","rifle","smg","shotgun","marksman"];
let weapon="pistol";
const started=performance.now();
for(let frame=0;frame<60;frame++){
  if(frame%12===0)weapon=ids[Math.floor(frame/12)];
  player.sprinting=frame>30;player.aiming=frame>45;
  viewModel.update(1/60,{moveX:.25,moveY:-.8,sprint:player.sprinting},{
    getWeapon:()=>weapon,
    ammoState:()=>({mag:frame<35?30:29,reloading:frame>=10&&frame<35})
  });
  reloadSeen=reloadSeen||viewModel.reloadActive;
  kickSeen=kickSeen||viewModel.kick>0;
  diag=viewModel.getDiagnostics();
  assert.ok(diag.meshes>=12&&diag.meshes<=26,"weapon switch exceeded mesh budget: "+weapon);
  assert.ok(diag.triangles<1800,"weapon switch exceeded triangle budget: "+weapon);
}
const elapsedMs=performance.now()-started;
assert.ok(reloadSeen,"reload animation state should be exercised");
assert.ok(kickSeen,"recoil animation state should be exercised");
assert.equal(viewModel.weaponId,"marksman","all five weapon models should be switchable");
assert.ok(Number.isFinite(viewModel.root.position.x)&&Number.isFinite(viewModel.pivot.rotation.x),"animation transforms must remain finite");
viewModel.setEnabled(false);
assert.equal(viewModel.root.visible,false,"visibility setting should hide the viewmodel");
viewModel.setEnabled(true);
assert.equal(viewModel.root.visible,true,"visibility setting should restore the viewmodel");
viewModel.dispose();
assert.equal(viewModel.root.parent,null,"dispose should detach the viewmodel from the camera");
assert.equal(viewModel.geometries.length,0,"dispose should release geometries");
assert.equal(viewModel.materials.length,0,"dispose should release materials");
assert.equal(camera.children.length,before,"dispose should restore the camera child count");
assert.ok(elapsedMs<500,"60 animation updates should complete within the smoke-test budget");
console.log("ViewModel smoke test: PASS · "+diag.meshes+" meshes · "+diag.triangles+" triangles · "+elapsedMs.toFixed(2)+" ms");
