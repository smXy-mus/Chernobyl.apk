import assert from "node:assert/strict";
globalThis.window = { AssetManager: null, AssetRuntime: null, confirm: () => true };
class MemoryStorage {
  constructor(){this.data=new Map();}
  getItem(k){return this.data.has(k)?this.data.get(k):null;}
  setItem(k,v){this.data.set(k,String(v));}
  removeItem(k){this.data.delete(k);}
}
globalThis.localStorage = new MemoryStorage();
const THREE = await import("../app/src/main/assets/lib/three.module.js");
const { World } = await import("../app/src/main/assets/game/engine/world/world.js");
const { Player } = await import("../app/src/main/assets/game/engine/player/player.js");
const { SaveManager } = await import("../app/src/main/assets/game/engine/save/save.js");
const scene = new THREE.Scene();
const world = new World({scene,renderer:{},assetRuntime:null,manifest:{assets:[],zones:[]},quality:{id:"low",farLod:42,particles:.45,textureScale:.5}});
assert.ok(world.instanced.length >= 4, "instanced vegetation/props missing");
assert.ok(world.collides(new THREE.Vector3(31,0,-24),.3,1.7), "Hotel Polissya AABB collision failed");
assert.ok(world.landmarks.some(x=>x.id==="fairground") && world.landmarks.some(x=>x.id==="energetik"), "Pripyat landmark metadata missing");
assert.ok(world.interactables.some(x=>x.userData.questTarget==="field-note"), "field note quest interaction missing");
assert.ok(world.interactables.some(x=>x.userData.questTarget==="bus-stop-timetable"), "bus timetable quest interaction missing");
assert.ok(scene.getObjectByName("ferris-wheel-rim"), "Pripyat fairground Ferris wheel blockout missing");
assert.ok(scene.getObjectByName("abandoned-playground"), "residential playground missing");
assert.ok(scene.getObjectByName("courtyard-west-worn-paving"), "residential courtyard paving missing");
assert.ok(scene.getObjectByName("soviet-sedan-fleet-bodies"), "parked Soviet-era car blockout missing");
assert.ok(scene.getObjectByName("avenue-lamp-poles"), "avenue street furniture missing");
assert.ok(scene.getObjectByName("hotel-polissya-rainwater-pipes"), "apartment facade detail missing");
assert.ok(!world.collides(new THREE.Vector3(0,0,4),.3,1.7), "spawn unexpectedly blocked");
assert.equal(world.getGroundHeight(3,-17), 0, "flat Pripyat street grade changed unexpectedly");
const camera = new THREE.PerspectiveCamera(80,1,.1,100);
const player = new Player({scene,camera,settings:{cameraHeight:1.7}});
assert.ok(scene.children.includes(camera),"first-person camera was not attached to scene");
assert.ok(camera.children.includes(player.weapon),"weapon was not attached to first-person camera");
const startZ=player.position.z;
player.update(1/60,{moveX:0,moveY:-1,crouch:false,sprint:false,aim:false},world);
assert.ok(player.position.z<startZ,"forward movement failed");
player.update(1/60,{moveX:0,moveY:0,jumpPressed:true,crouch:false,sprint:false,aim:false},world);
assert.ok(player.position.y>0,"jump impulse failed");
player.update(1/60,{moveX:0,moveY:0,crouch:true,sprint:false,aim:false},world);
assert.equal(player.height,1.12,"crouch camera height failed");
player.interpolate(.5);
assert.ok(Math.abs((camera.position.y-player.renderPosition.y)-((player.previousCameraOffsetY+player.cameraOffsetY)*.5))<1e-6,"crouch camera height interpolation failed");
world.updateLOD(new THREE.Vector3(100,0,100),42);
world.updateLOD(new THREE.Vector3(100,0,100),42);
assert.ok(world.lodGroups.length>0 && world.lodGroups[0].current===2,"far vegetation LOD transition failed");
player.position.set(19.3,0,-17.9);player.velocity.set(0,0,0);player.grounded=true;
for(let i=0;i<12;i++)player.update(1/60,{moveX:1,moveY:1,crouch:false,sprint:false,aim:false},world);
assert.ok(player.position.x<=19.5,"axis-separated collision did not block horizontal penetration");
assert.ok(player.position.z>-17.9,"axis-separated collision did not allow sliding along the wall");
const state={player:player.getState(),health:76,radiation:2,inventory:["dosimeter"],questFlags:{note:true},story:{chapter:1},gameTime:125,gameTimeSeconds:7500,completion:12};
let restored=null;
const saves=new SaveManager({getState:()=>state,loadState:data=>{restored=data;}});
saves.save("slot1","Pripyat");
assert.equal(saves.list().filter(x=>x.exists).length,1,"manual save slot write failed");
assert.equal(saves.load("slot1").location,"Pripyat","save slot read failed");
assert.equal(restored.health,76,"health state was not restored");
saves.save("auto","Pripyat");assert.ok(saves.list().find(x=>x.slot==="auto").exists,"auto slot missing");
assert.ok(saves.delete("slot1"),"confirmed slot deletion failed");
assert.equal(saves.formatSlot({slot:"slot1",exists:true,data:{updatedAt:"2026-01-01T00:00:00.000Z",location:"Pripyat",gameTime:125,completion:12}}).includes("2:05"),true,"save slot game-time formatting failed");
const zone=await world.loadZone("smoke-zone");assert.ok(zone.loaded,"zone lazy load failed");world.releaseZone("smoke-zone");
player.dispose();world.dispose();
console.log("World collision/ramps/instancing, player movement/jump/crouch, saves and zone lifecycle: PASS");
