import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
globalThis.window = { AssetManager: null, AssetRuntime: null, confirm: () => true };

const bundledShed = JSON.parse(await readFile(
  new URL("../app/src/main/assets/models/environment/village-yard-shed-kit.gltf", import.meta.url),
  "utf8"
));
const bundledShedCollisionIndex = bundledShed.nodes.findIndex(
  node => node.name === "village-yard-shed-kit-collision-root"
);
assert.ok(bundledShedCollisionIndex >= 0,
          "checked-in village shed GLTF must contain its collision root");
assert.deepEqual(bundledShed.scenes[0].nodes, [bundledShedCollisionIndex],
                 "checked-in village shed scene must be rooted at its collider node");
assert.deepEqual(bundledShed.nodes[bundledShedCollisionIndex].extras.collider, {
  type: "aabb", min: [-2.42, 0, -2.2], max: [3.2, 3.27, 2.26]
}, "checked-in village shed GLTF collider bounds drifted");
class MemoryStorage {
  constructor(){this.data=new Map();}
  getItem(k){return this.data.has(k)?this.data.get(k):null;}
  setItem(k,v){this.data.set(k,String(v));}
  removeItem(k){this.data.delete(k);}
}
globalThis.localStorage = new MemoryStorage();
const THREE = await import("../app/src/main/assets/lib/three.module.js");
const { World } = await import("../app/src/main/assets/game/engine/world/world.js");
const { DiscoveryManager } = await import("../app/src/main/assets/game/engine/world/discovery-manager.js");
const { Player } = await import("../app/src/main/assets/game/engine/player/player.js");
const { SaveManager } = await import("../app/src/main/assets/game/engine/save/save.js");
const { EnvironmentalInteractions } = await import("../app/src/main/assets/game/engine/environmental-interactions.js");
const { WebGLContextLifecycle } = await import("../app/src/main/assets/game/engine/core/webgl-lifecycle.js");
const { QUALITY_PRESETS, getRenderSize } = await import("../app/src/main/assets/game/engine/core/quality.js");
class FakeCanvas {
  constructor(){this.listeners=new Map();}
  addEventListener(type,listener){if(!this.listeners.has(type))this.listeners.set(type,new Set());this.listeners.get(type).add(listener);}
  removeEventListener(type,listener){this.listeners.get(type)?.delete(listener);}
  dispatch(type,event={}){for(const listener of this.listeners.get(type)||[])listener(event);}
}
const contextCanvas=new FakeCanvas();let lostEvents=0,restoredEvents=0,prevented=false;
const contextLifecycle=new WebGLContextLifecycle({canvas:contextCanvas,onLost:()=>lostEvents++,onRestored:()=>restoredEvents++});
contextCanvas.dispatch("webglcontextlost",{preventDefault(){prevented=true;}});
contextCanvas.dispatch("webglcontextlost",{preventDefault(){}});
assert.equal(prevented,true,"WebGL context loss must be prevented so restoration can run");
assert.equal(contextLifecycle.isLost(),true,"WebGL context loss state was not recorded");
assert.equal(lostEvents,1,"duplicate context-loss events must not pause twice");
contextCanvas.dispatch("webglcontextrestored");
assert.equal(contextLifecycle.isLost(),false,"WebGL context restore did not clear the lost state");
assert.equal(restoredEvents,1,"WebGL restore callback did not run exactly once");
contextLifecycle.dispose();
contextCanvas.dispatch("webglcontextlost",{preventDefault(){}});
assert.equal(lostEvents,1,"disposed WebGL lifecycle still handled events");
assert.equal(QUALITY_PRESETS.low.shadows,false,"Low must not render dynamic shadows");
assert.equal(QUALITY_PRESETS.low.postEffects,false,"Low must not run a full-screen post pass");
assert.equal(QUALITY_PRESETS.medium.postEffects,false,"Medium must not run a full-screen post pass");
assert.equal(QUALITY_PRESETS.high.shadowMap,2048,"High shadow map must be 2048");
assert.equal(QUALITY_PRESETS.low.maxWidth,1280,"Low render width must target 720p");
assert.equal(QUALITY_PRESETS.low.maxHeight,720,"Low render height must target 720p");
assert.equal(QUALITY_PRESETS.low.textureMaxDimension,1280,"Low texture cap must target 720p assets");
assert.equal(QUALITY_PRESETS.medium.maxWidth,1280,"Medium render width must target 720p");
assert.equal(QUALITY_PRESETS.medium.maxHeight,720,"Medium render height must target 720p");
assert.equal(QUALITY_PRESETS.medium.textureMaxDimension,1280,"Medium texture cap must target 720p assets");
assert.equal(QUALITY_PRESETS.high.maxWidth,1920,"High render width must target 1080p");
assert.equal(QUALITY_PRESETS.high.maxHeight,1080,"High render height must target 1080p");
assert.equal(QUALITY_PRESETS.high.textureMaxDimension,1920,"High texture cap must target 1080p assets");
const lowSize=getRenderSize(1920,1080,"low",2);
assert.equal(lowSize.width,1280,"Low must render at 720p width on a 1080p source");
assert.equal(lowSize.height,720,"Low must render at 720p height on a 1080p source");
const mediumSize=getRenderSize(1920,1080,"medium",2);
assert.equal(mediumSize.width,1280,"Medium must render at 720p width on a 1080p source");
assert.equal(mediumSize.height,720,"Medium must render at 720p height on a 1080p source");
const highSize=getRenderSize(1920,1080,"high",2);
assert.equal(highSize.width,1920,"High must render at 1080p width");
assert.equal(highSize.height,1080,"High must render at 1080p height");
assert.ok(highSize.width*highSize.height<=QUALITY_PRESETS.high.maxPixels,"High exceeded its 1080p pixel budget");
const scene = new THREE.Scene();
const world = new World({scene,renderer:{},assetRuntime:null,manifest:{assets:[],zones:[]},quality:{id:"low",farLod:42,particles:.45,textureScale:.5}});
assert.equal(world.powerPlant.position.x,500,"reactor landmark must be brought closer to the playable city");
assert.equal(world.powerPlant.position.z,560,"reactor landmark must remain southeast of Pripyat");
assert.ok(world.powerPlant.position.length()<800,"reactor landmark must remain visually readable from the city");
assert.ok(scene.getObjectByName("district-connector-tree-trunks"),"inter-district connector tree trunks missing");
assert.ok(scene.getObjectByName("district-connector-tree-crowns"),"inter-district connector tree crowns missing");
assert.ok(scene.getObjectByName("district-connector-understory"),"inter-district connector understory missing");
assert.equal(scene.fog.density,.004,"world fog must not erase distant landmarks");
const lodProbe=new THREE.Group();
lodProbe.position.set(0,0,0);
lodProbe.userData.level=0;
lodProbe.userData.levels=[{visible:true},{visible:false},{visible:false}];
world.lodObjects.push(lodProbe);
const lodCamera=new THREE.Vector3(14,0,0);
world.updateLOD(lodCamera,42);
assert.equal(lodProbe.userData.level,0,"LOD0 should remain active inside 15m");
lodCamera.x=15.1;world.updateLOD(lodCamera,42);
assert.equal(lodProbe.userData.level,1,"LOD0 should switch to LOD1 beyond 15m");
lodCamera.x=12.1;world.updateLOD(lodCamera,42);
assert.equal(lodProbe.userData.level,1,"LOD hysteresis should retain LOD1 above 12m");
lodCamera.x=11.9;world.updateLOD(lodCamera,42);
assert.equal(lodProbe.userData.level,0,"LOD1 should return to LOD0 below 12m");
lodCamera.x=40.1;world.updateLOD(lodCamera,42);world.updateLOD(lodCamera,42);
assert.equal(lodProbe.userData.level,2,"LOD1 should switch to LOD2 beyond 40m");
lodCamera.x=37.1;world.updateLOD(lodCamera,42);
assert.equal(lodProbe.userData.level,2,"LOD hysteresis should retain LOD2 above 37m");
lodCamera.x=36.9;world.updateLOD(lodCamera,42);
assert.equal(lodProbe.userData.level,1,"LOD2 should return to LOD1 below 37m");
lodCamera.x=43.1;world.updateLOD(lodCamera,42);
assert.equal(lodProbe.userData.level,3,"Low preset should cull far LOD beyond its draw distance");
lodCamera.x=39.9;world.updateLOD(lodCamera,42);
assert.equal(lodProbe.userData.level,2,"Culled LOD should return after 3m hysteresis");
assert.ok(world.instanced.length >= 4, "instanced vegetation/props missing");
assert.ok(world.lodGroups.some(group=>group.name==="pripyat-poplar"),"central Pripyat poplar belt missing");
assert.ok(world.lodGroups.some(group=>group.name==="woodland-dense-birch"),"woodland birch canopy group missing");
assert.ok(world.lodGroups.some(group=>group.name==="drainage-reeds-and-willows"),"drainage willow canopy group missing");
assert.ok(scene.getObjectByName("yaniv-cargo-quay-apron"),"Yaniv cargo quay ground apron missing");
assert.ok(scene.getObjectByName("yaniv-cargo-warehouse-west")&&scene.getObjectByName("yaniv-cargo-warehouse-east"),"cargo loading sheds missing");
assert.equal(world.collides(new THREE.Vector3(220,0,307),.3,1.7),true,"cargo warehouse west shell must block traversal");
assert.equal(world.collides(new THREE.Vector3(380,0,307),.3,1.7),true,"cargo warehouse east shell must block traversal");
assert.ok(scene.getObjectByName("yaniv-cargo-dock-hazard-stripes")&&scene.getObjectByName("yaniv-cargo-dock-bumpers")&&scene.getObjectByName("yaniv-cargo-warehouse-drain-grates"),"cargo dock safety markings and drainage details missing");
assert.ok(scene.getObjectByName("yaniv-cargo-containers-rust")&&scene.getObjectByName("yaniv-cargo-containers-blue")&&scene.getObjectByName("yaniv-cargo-containers-green"),"cargo container colour batches missing");
assert.ok(scene.getObjectByName("yaniv-cargo-container-corrugation"),"freight containers lack corrugated side detail");
assert.ok(scene.getObjectByName("yaniv-cargo-rail-spur-rails")&&scene.getObjectByName("yaniv-cargo-rail-spur-buffer-stops"),"cargo rail spur and buffer stops missing");
assert.ok(scene.getObjectByName("yaniv-cargo-rail-crossing-deck-north")&&scene.getObjectByName("yaniv-cargo-rail-spur-crossing-deck"),"rail crossing decks missing");
const cargoCrossingSouth=scene.getObjectByName("yaniv-cargo-rail-crossing-deck"),cargoCrossingNorth=scene.getObjectByName("yaniv-cargo-rail-crossing-deck-north");
assert.equal(cargoCrossingSouth.position.z,260,"cargo crossing must align with the southern mainline");
assert.equal(cargoCrossingNorth.position.z,225,"cargo crossing must align with the northern mainline");
const mainlineBed=scene.getObjectByName("railway-track-beds"),mainlineRails=scene.getObjectByName("railway-rails");
assert.ok(mainlineBed.geometry.parameters.width>=180&&mainlineRails.geometry.parameters.width>=180&&mainlineRails.geometry.parameters.depth<.2,"mainline rails and ballast must extend beneath the cargo road crossings");
assert.ok(scene.getObjectByName("yaniv-cargo-crossing-signal-posts")&&scene.getObjectByName("yaniv-cargo-crossing-signal-heads")&&scene.getObjectByName("yaniv-cargo-crossing-red-lenses")&&scene.getObjectByName("yaniv-cargo-crossing-amber-lenses"),"freight rail crossing signal masts and lamps missing");
assert.ok(scene.getObjectByName("yaniv-cargo-port-gatehouse"),"cargo-port gatehouse building missing");
assert.equal(world.collides(new THREE.Vector3(349.5,0,289),.3,1.7),true,"cargo-port gatehouse must block traversal");
assert.equal(world.collides(new THREE.Vector3(340,0,289),.3,1.7),false,"cargo-port gatehouse must not block the entry road");
assert.equal(world.collides(new THREE.Vector3(335,0,268),.3,1.7),false,"cargo access route must pass beyond the station platform end");
assert.ok(scene.getObjectByName("yaniv-cargo-container-end-doors")&&scene.getObjectByName("yaniv-cargo-container-lock-bars"),"freight container end doors and locking bars missing");
assert.ok(scene.getObjectByName("yaniv-cargo-quay-water")&&scene.getObjectByName("yaniv-cargo-quay-retaining-wall"),"cargo quay waterfront missing");
assert.ok(scene.getObjectByName("yaniv-cargo-quay-rubber-fenders")&&scene.getObjectByName("yaniv-cargo-quay-ladder-rails")&&scene.getObjectByName("yaniv-cargo-quay-ladder-rungs"),"cargo quay fenders and access ladders missing");
assert.ok(scene.getObjectByName("yaniv-cargo-yard-fence-side-rails")&&scene.getObjectByName("yaniv-cargo-yard-fence-cross-rails"),"cargo perimeter fence rails must follow both axes");
assert.ok(world.landmarks.some(item=>item.id==="yanivsky-zaton-cargo-port"),"cargo port discovery landmark missing");
assert.equal(world.collides(new THREE.Vector3(300,0,369.5),.3,1.7),true,"cargo quay retaining wall must block entry into water");
assert.equal(world.collides(new THREE.Vector3(300,0,385.5),.3,1.7),true,"cargo water basin must block traversal");
assert.equal(world.collides(new THREE.Vector3(300,0,358),.3,1.7),false,"cargo yard south service gate must remain passable");
assert.equal(world.collides(new THREE.Vector3(250,0,358),.3,1.7),true,"cargo yard south fence must block outside the service gate");
assert.equal(world.collides(new THREE.Vector3(300,0,280),.3,1.7),false,"cargo yard north service gate must remain passable");
assert.equal(world.collides(new THREE.Vector3(250,0,280),.3,1.7),true,"cargo yard north fence must block outside the service gate");
assert.equal(world.collides(new THREE.Vector3(244,0,296),.3,1.7),true,"cargo container must block player traversal");
assert.equal(world.collides(new THREE.Vector3(57,0,-145),.3,1.7),true,"Avangard closed entrance gate must block traversal");
assert.equal(world.collides(new THREE.Vector3(65,0,-145),.3,1.7),false,"Avangard gate must leave a route around its outer edge");
assert.equal(world.collides(new THREE.Vector3(31.5,0,-417),.3,1.7),true,"School No.1 court north fence must block traversal");
assert.equal(world.collides(new THREE.Vector3(22.6,0,-410),.3,1.7),true,"School No.1 court west fence must block traversal");
assert.equal(world.collides(new THREE.Vector3(40.4,0,-410),.3,1.7),true,"School No.1 court east fence must block traversal");
assert.equal(world.collides(new THREE.Vector3(25.0,0,-403),.3,1.7),true,"School No.1 court south fence must block outside the gate");
assert.equal(world.collides(new THREE.Vector3(31.5,0,-403),.3,1.7),false,"School No.1 court entrance gap must remain passable");
assert.equal(world.collides(new THREE.Vector3(31.5,0,-410),.3,1.7),false,"School No.1 court interior must remain traversable");
assert.equal(world.collides(new THREE.Vector3(31.5,0,-404.8),.3,1.7),true,"School No.1 basketball pole must block traversal");
assert.equal(world.collides(new THREE.Vector3(-306,0,195),.3,1.7),false,"village garden path beside the shed must remain passable");
assert.ok(Math.abs(world.getGroundHeight(0,312)-.27)<.02,"north drainage bridge ramp height is incorrect");
assert.ok(Math.abs(world.getGroundHeight(0,358)-.27)<.02,"south drainage bridge ramp height is incorrect");
assert.ok(Math.abs(world.getGroundHeight(191.5,-211.8)-.275)<.02,"industrial loading ramp height is incorrect");
assert.ok(Math.abs(world.getGroundHeight(173,268)-.2)<.02,"railway platform ramp height is incorrect");
assert.equal(world.collides(new THREE.Vector3(20,0,316),.3,1.7),true,"canal bank should block access outside bridge gaps");
assert.equal(world.collides(new THREE.Vector3(0,.54,316),.3,1.7),false,"canal bridge passage should remain clear above deck");
const discoveryLandmarks=[{id:"hotel",name:"Гостиница «Полесье»",position:[10,0,10]},{id:"hospital",name:"Больница №126",position:[40,0,40]}];
const discoveryState={visited:[]};let discovered=null;
const discovery=new DiscoveryManager({landmarks:discoveryLandmarks,state:discoveryState,radius:5,onDiscover:event=>{discovered=event;}});
assert.equal(discovery.update(new THREE.Vector3(0,0,0)),null,"landmark discovered outside radius");
const firstDiscovery=discovery.update(new THREE.Vector3(10,0,10));
assert.equal(firstDiscovery.id,"hotel","nearby landmark was not discovered");
assert.equal(discovered.visited,1,"discovery callback progress is incorrect");
assert.equal(discovery.update(new THREE.Vector3(10,0,10)),null,"same landmark discovered more than once");
const restoredDiscovery=new DiscoveryManager({landmarks:discoveryLandmarks,state:discovery.serialize(),radius:5});
assert.equal(restoredDiscovery.update(new THREE.Vector3(10,0,10)),null,"discovered landmark was not persisted");
assert.deepEqual(restoredDiscovery.getProgress(),{visited:1,total:2},"discovery progress did not restore");
assert.ok(world.collides(new THREE.Vector3(31,0,-24),.3,1.7), "Hotel Polissya AABB collision failed");
assert.ok(world.landmarks.some(x=>x.id==="fairground") && world.landmarks.some(x=>x.id==="energetik"), "Pripyat landmark metadata missing");
assert.ok(world.interactables.some(x=>x.userData.questTarget==="field-note"), "field note quest interaction missing");
assert.ok(world.interactables.some(x=>x.userData.questTarget==="bus-stop-timetable"), "bus timetable quest interaction missing");
for (const target of ["radio-log","hospital-register","cinema-poster","park-map"])
  assert.ok(world.interactables.some(x=>x.userData.questTarget===target), target+" story evidence interaction missing");
const timetable=world.interactables.find(x=>x.userData.questTarget==="bus-stop-timetable");
const timetableWorld=new THREE.Vector3();timetable.getWorldPosition(timetableWorld);
assert.ok(Math.abs(timetableWorld.x+11.25)<1e-6&&Math.abs(timetableWorld.z+7.92)<1e-6,"nested bus timetable world transform incorrect");
assert.ok(scene.getObjectByName("pripyat-ground").material.map?.isTexture,"procedural ground texture missing");
assert.ok(scene.getObjectByName("pripyat-amusement-park"), "Pripyat fairground root missing; standalone wheel asset has no placement anchor");
const streamedWheelId="pripyat-ferris-wheel-landmark-kit";
const streamedWheelGroup=new THREE.Group();
world.runtime={async loadGLB(id){assert.equal(id,streamedWheelId,"fairground GLTF id was not requested");return {scene:streamedWheelGroup};},releaseZone(){}};
world.manifest={
  zones:[{id:"zone-start",assets:[streamedWheelId]}],
  assets:[{id:streamedWheelId,type:"model",url:"models/environment/pripyat-ferris-wheel-landmark-kit.gltf",position:[21,0,-48]}]
};
const streamedWheelZone=await world.loadZone("zone-start");
assert.equal(streamedWheelZone.loaded,true,"central zone did not finish loading the Ferris wheel asset");
const streamedWheelObject=streamedWheelZone.objects[0];
assert.deepEqual(streamedWheelObject.position.toArray(),[21,0,-48],"Ferris wheel GLTF clone did not receive its manifest position");
assert.equal(streamedWheelObject.userData.runtimeAssetUrl,"models/environment/pripyat-ferris-wheel-landmark-kit.gltf","Ferris wheel did not enter the offline model runtime");
world.releaseZone("zone-start");
const streamedShedId="village-yard-shed-kit";
const streamedShedGroup=new THREE.Group();
const streamedShedColliderRoot=new THREE.Group();
streamedShedColliderRoot.userData.collider={
  type:"aabb",min:[-2.42,0,-2.20],max:[3.20,3.27,2.26]
};
streamedShedGroup.add(streamedShedColliderRoot);
world.runtime={
  async loadGLB(id){
    if(id===streamedWheelId)return {scene:streamedWheelGroup};
    assert.equal(id,streamedShedId,"village shed GLTF id was not requested");
    return {scene:streamedShedGroup};
  },
  releaseZone(){}
};
world.manifest={
  zones:[{id:"zone-village",assets:[streamedShedId]}],
  assets:[{id:streamedShedId,type:"model",url:"models/environment/village-yard-shed-kit.gltf",position:[-306,0,202]}]
};
const collidersBeforeShed=world.colliders.length;
assert.equal(world.collides(new THREE.Vector3(-306,0,202),.3,1.7),false,
             "shed collision must be owned by the streamed GLTF, not a duplicate static box");
const streamedShedZone=await world.loadZone("zone-village");
assert.equal(streamedShedZone.loaded,true,"village shed zone did not finish loading");
const streamedShedObject=streamedShedZone.objects[0];
assert.deepEqual(streamedShedObject.position.toArray(),[-306,0,202],"village shed GLTF clone did not receive its manifest position");
assert.equal(world.colliders.length,collidersBeforeShed+1,"GLTF AABB collider was not registered from node userData");
assert.equal(world.collides(new THREE.Vector3(-306,0,202),.3,1.7),true,
             "streamed village shed GLTF collider must block player traversal");
assert.equal(world.collides(new THREE.Vector3(-306,0,195),.3,1.7),false,
             "streamed village shed collider must leave the adjacent garden path clear");
const streamedShedCollider=world.colliders[world.colliders.length-1];
assert.ok(Math.abs(streamedShedCollider.min[0]+308.42)<1e-5 &&
          Math.abs(streamedShedCollider.max[0]+302.8)<1e-5 &&
          Math.abs(streamedShedCollider.min[2]-199.8)<1e-5 &&
          Math.abs(streamedShedCollider.max[2]-204.26)<1e-5,
          "village shed collider was not transformed by the manifest world position");
const streamedShedColliderId=streamedShedCollider.id;
world.releaseZone("zone-village");
assert.equal(world.colliders.some(collider=>collider.id===streamedShedColliderId),false,
             "village shed GLTF collider leaked after zone release");
assert.equal(world.collides(new THREE.Vector3(-306,0,202),.3,1.7),false,
             "village shed collider remained active after its zone was released");
assert.ok(world.powerPlant&&world.powerPlant.name==="chernobyl-npp-distant-silhouette","distant Chernobyl plant landmark missing");
const nppGround=world.powerPlant.getObjectByName("chernobyl-npp-distant-ground");
assert.ok(nppGround&&nppGround.geometry.parameters.width===300&&nppGround.geometry.parameters.height===280,
          "distant NPP landmark must have a ground patch beyond the central 900 m plane");
let nppGroundGeometryDisposed=false;
nppGround.geometry.addEventListener("dispose",()=>{nppGroundGeometryDisposed=true;});
let nppGroundMaterialDisposed=false;
nppGround.material.addEventListener("dispose",()=>{nppGroundMaterialDisposed=true;});
assert.ok(world.powerPlant.position.x>450&&world.powerPlant.position.z>500,"plant skyline must sit south-east beyond the cargo quay footprint");
const reactorShell=world.powerPlant.getObjectByName("chernobyl-reactor-4-new-safe-confinement");
assert.ok(reactorShell&&reactorShell.geometry.attributes.position.count>0,"Unit 4 confinement silhouette geometry missing");
assert.equal(reactorShell.material.fog,false,"distant reactor silhouette must remain visible beyond city fog");
assert.ok(world.powerPlant.getObjectByName("chernobyl-ventilation-stack"),"plant ventilation stack silhouette missing");
assert.ok(scene.getObjectByName("abandoned-playground"), "residential playground missing");
assert.ok(scene.getObjectByName("courtyard-west-worn-paving"), "residential courtyard paving missing");
assert.ok(scene.getObjectByName("soviet-sedan-fleet-bodies"), "parked Soviet-era car blockout missing");
assert.ok(scene.getObjectByName("soviet-sedan-fleet-bodies").count>=11,"district connector parked vehicles are missing");
assert.ok(scene.getObjectByName("avenue-lamp-poles"), "avenue street furniture missing");
assert.ok(scene.getObjectByName("hotel-polissya-rainwater-pipes"), "apartment facade detail missing");
assert.ok(!world.collides(new THREE.Vector3(0,0,4),.3,1.7), "spawn unexpectedly blocked");
assert.equal(world.getGroundHeight(3,-17), 0, "flat Pripyat street grade changed unexpectedly");
const camera = new THREE.PerspectiveCamera(80,1,.1,100);
const player = new Player({scene,camera,settings:{cameraHeight:1.7}});
assert.equal(player.camera.fov,72,"default first-person FOV must preserve a readable world scale");
const engineIndexSource=await readFile(new URL("../app/src/main/assets/game/engine/index.js",import.meta.url),"utf8");
assert.match(engineIndexSource,/fov:number\(stored\.fov,72,65,85\)/,"settings FOV bounds must match the 72 degree default");
assert.match(engineIndexSource,/Math\.max\(65,Math\.min\(85,Number\(v\)\)\)/,"FOV slider binding must allow its full 65–85 degree range");
const gameShellSource=await readFile(new URL("../app/src/main/assets/index.html",import.meta.url),"utf8");
assert.match(gameShellSource,/id="fov" type="range" min="65" max="85" step="1" value="72"/,"FOV menu range and default must match engine settings");
assert.ok(scene.children.includes(camera),"first-person camera was not attached to scene");
const envScene=new THREE.Scene(),envMessages=[];
const environment=new EnvironmentalInteractions({scene:envScene,world,notify:message=>envMessages.push(message)});
const glassPlayer={position:new THREE.Vector3(-2.2,0,-.5),forward:new THREE.Vector3(0,0,-1)};
assert.ok(environment.glassCollider&&world.colliders.includes(environment.glassCollider),"intact window glass collider was not registered");
assert.equal(environment.getPrompt(glassPlayer),"E · РАЗБИТЬ СТЕКЛО","nearby intact glass did not expose a contextual prompt");
const occludingWall=new THREE.Mesh(new THREE.BoxGeometry(1.6,2.2,.16),new THREE.MeshBasicMaterial());
occludingWall.position.set(-2.2,1.2,-1.45);envScene.add(occludingWall);
const occludingWallCollider=world.addCollider({type:"aabb",id:"smoke-interaction-occluder",min:[-3,.1,-1.53],max:[-1.4,2.3,-1.37]});
assert.equal(environment.getPrompt(glassPlayer),"","environment interaction prompt ignored an opaque wall collider");
assert.equal(environment.interact(glassPlayer),false,"environment interaction passed through an opaque wall collider");
world.removeCollider(occludingWallCollider);
envScene.remove(occludingWall);occludingWall.geometry.dispose();occludingWall.material.dispose();
assert.equal(environment.getPrompt(glassPlayer),"E · РАЗБИТЬ СТЕКЛО","visible glass did not restore its interaction prompt after obstruction removal");
assert.equal(world.collides(new THREE.Vector3(-2.2,0,-2.4),.3,1.7),true,"intact window glass did not block player movement");
assert.equal(environment.interact(glassPlayer),true,"nearby glass interaction was not detected");
assert.equal(environment.glassBroken,true,"glass state was not marked broken");
assert.equal(environment.glass.visible,false,"broken glass pane remained visible");
assert.equal(environment.glassCollider,null,"broken glass retained its collision blocker");
assert.equal(environment.getPrompt(glassPlayer),"","broken glass continued to expose an interaction prompt");
assert.equal(world.collides(new THREE.Vector3(-2.2,0,-2.4),.3,1.7),false,"broken window still blocked player movement");
assert.equal(environment.shards.length,12,"glass break did not spawn the expected visual shards");
assert.equal(environment.interact(glassPlayer),false,"already broken glass remained interactive");
assert.ok(envMessages.some(message=>message.includes("Стекло")),"glass interaction did not notify the UI");
const savedEnvironment=environment.serialize();
const restoredEnvironment=new EnvironmentalInteractions({scene:new THREE.Scene(),world});
restoredEnvironment.deserialize(savedEnvironment);
assert.equal(restoredEnvironment.glassBroken,true,"broken glass state did not restore from save data");
assert.equal(restoredEnvironment.glassCollider,null,"restored broken window recreated its collision blocker");
restoredEnvironment.dispose();
const signPlayer={position:new THREE.Vector3(2.4,0,-2.6),forward:new THREE.Vector3(0,0,-1)};
assert.equal(environment.getPrompt(signPlayer),"E · ОПРОКИНУТЬ ЗНАК","nearby road sign did not expose a contextual prompt");
assert.equal(environment.interact(signPlayer),true,"nearby road sign interaction was not detected");
assert.equal(environment.signToppled,true,"road sign state was not marked toppled");
assert.ok(environment.signCollider&&environment.signCollider.id==="interactive-road-sign-falling","falling road sign did not receive a swept collision volume");
assert.ok(world.collides(new THREE.Vector3(1.4,0,-5.2),.2,1.7),"falling road sign swept volume did not block player movement");
for(let i=0;i<80;i++)environment.update(1/60);
assert.ok(environment.signPivot.rotation.z>0.1,"road sign did not animate its fall");
assert.equal(environment.signCollider.id,"interactive-road-sign-fallen","settled road sign did not switch to its final collision shape");
assert.ok(world.collides(new THREE.Vector3(1.4,0,-5.2),.2,.3),"fallen road sign did not block the ground");
assert.equal(environment.interact(signPlayer),false,"toppled road sign remained interactive");
assert.ok(envMessages.some(message=>message.includes("знак")),"road sign interaction did not notify the UI");
const restoredSign=new EnvironmentalInteractions({scene:new THREE.Scene(),world});
restoredSign.deserialize({signToppled:true});
assert.ok(restoredSign.signCollider&&world.colliders.includes(restoredSign.signCollider),"restored fallen road sign collider was not registered");
assert.equal(restoredSign.signCollider.id,"interactive-road-sign-fallen","restored sign used the upright collision shape");
const restoredSignCollider=restoredSign.signCollider;
restoredSign.dispose();
assert.equal(world.colliders.includes(restoredSignCollider),false,"restored sign collider leaked after disposal");
assert.ok(world.colliders.includes(environment.signCollider),"disposing restored sign removed the active world sign collider");
const switchPlayer={position:new THREE.Vector3(9,0,-18.2),forward:new THREE.Vector3(0,0,-1)};
assert.ok(environment.switchCollider&&world.colliders.includes(environment.switchCollider),"alley light switch collision was not registered");
assert.equal(environment.interact(switchPlayer),true,"nearby alley light switch interaction was not detected");
assert.equal(environment.alleyLightOn,true,"alley light switch did not turn on");
for(let i=0;i<30;i++)environment.update(1/60);
assert.ok(environment.alleyLight.intensity>.5,"alley light did not fade up after switching on");
assert.equal(environment.interact(switchPlayer),true,"alley light switch could not be toggled off");
assert.equal(environment.alleyLightOn,false,"alley light switch did not turn off");
for(let i=0;i<30;i++)environment.update(1/60);
assert.ok(environment.alleyLight.intensity<.2,"alley light did not fade down after switching off");
assert.equal(environment.interact(switchPlayer),true,"alley light switch could not be toggled on again");
const switchSave=environment.serialize();
const restoredSwitch=new EnvironmentalInteractions({scene:new THREE.Scene()});
restoredSwitch.deserialize(switchSave);
assert.equal(restoredSwitch.alleyLightOn,true,"alley light switch state did not restore from save data");
assert.ok(restoredSwitch.alleyLight.intensity>1,"restored alley light did not apply its saved intensity");
restoredSwitch.deserialize({alleyLightOn:false});
assert.equal(restoredSwitch.alleyLightOn,false,"loading an older save with the light off did not switch it off");
assert.equal(restoredSwitch.alleyLight.intensity,0,"restoring the off state left the alley light active");
restoredSwitch.dispose();

const doorPlayer={position:new THREE.Vector3(-4.8,0,-2.0),forward:new THREE.Vector3(0,0,-1)};
assert.ok(environment.doorCollider&&world.colliders.includes(environment.doorCollider),"closed service door collider was not registered");
assert.equal(environment.doorFrameColliders.length,3,"service door frame colliders were not registered");
assert.equal(environment.interact(doorPlayer),true,"nearby service door interaction was not detected");
assert.equal(environment.doorOpen,true,"service door state was not marked open");
assert.ok(environment.doorCollider&&world.colliders.includes(environment.doorCollider),"opening service door removed collision before animation");
assert.equal(world.collides(new THREE.Vector3(-4.8,0,-4.5),.2,1.7),true,"opening service door stopped blocking player too early");
for(let i=0;i<30;i++)environment.update(1/60);
assert.ok(environment.doorPivot.rotation.y<-.9,"service door did not animate open");
assert.equal(environment.doorCollider,null,"opened service door retained its collision blocker");
assert.equal(world.collides(new THREE.Vector3(-4.8,0,-4.5),.2,1.7),false,"opened doorway center remained blocked");
assert.equal(world.collides(new THREE.Vector3(-5.4,0,-4.5),.2,1.7),true,"left door frame stopped blocking movement after opening");
assert.equal(world.collides(new THREE.Vector3(-4.2,0,-4.5),.2,1.7),true,"right door frame stopped blocking movement after opening");
const doorSave=environment.serialize();
const restoredDoor=new EnvironmentalInteractions({scene:new THREE.Scene()});
restoredDoor.deserialize(doorSave);
assert.equal(restoredDoor.doorOpen,true,"open service door state did not restore from save data");
assert.ok(restoredDoor.doorPivot.rotation.y<-.9,"restored service door angle was not applied");
restoredDoor.dispose();
const cabinetPlayer={position:new THREE.Vector3(6.5,0,-18.2),forward:new THREE.Vector3(0,0,-1)};
assert.ok(environment.cabinetBodyCollider&&world.colliders.includes(environment.cabinetBodyCollider),"electrical cabinet body collider was not registered");
assert.ok(environment.cabinetDoorCollider&&world.colliders.includes(environment.cabinetDoorCollider),"closed electrical cabinet door collider was not registered");
assert.equal(world.collides(new THREE.Vector3(6.5,0,-19.2),.2,1.3),true,"closed electrical cabinet did not block player movement");
assert.equal(environment.interact(cabinetPlayer),true,"nearby electrical cabinet interaction was not detected");
assert.equal(environment.cabinetOpen,true,"electrical cabinet state was not marked open");
assert.ok(environment.cabinetDoorCollider&&world.colliders.includes(environment.cabinetDoorCollider),"opening cabinet door removed collision before animation");
for(let i=0;i<40;i++)environment.update(1/60);
assert.ok(environment.cabinetPivot.rotation.y>1.2,"electrical cabinet door did not animate open");
assert.equal(environment.cabinetDoorCollider,null,"opened electrical cabinet door retained its collision blocker");
assert.ok(environment.cabinetBodyCollider&&world.colliders.includes(environment.cabinetBodyCollider),"opening cabinet door incorrectly removed the cabinet body collider");
assert.equal(world.collides(new THREE.Vector3(6.5,0,-19.2),.2,1.3),true,"opened cabinet body stopped blocking player movement");
const cabinetSave=environment.serialize();
const restoredCabinet=new EnvironmentalInteractions({scene:new THREE.Scene(),world});
restoredCabinet.deserialize(cabinetSave);
assert.equal(restoredCabinet.cabinetOpen,true,"open electrical cabinet state did not restore from save data");
assert.ok(restoredCabinet.cabinetPivot.rotation.y>1.2,"restored electrical cabinet door angle was not applied");
assert.ok(restoredCabinet.cabinetBodyCollider&&restoredCabinet.cabinetDoorCollider===null,"restored open cabinet did not preserve only its body collider");
restoredCabinet.dispose();
for(let i=0;i<50;i++)environment.update(1/30);
assert.equal(environment.shards.length,0,"expired glass shards were not cleaned up");
environment.dispose();assert.equal(environment.signCollider,null,"sign collider reference was not cleared on dispose");assert.equal(world.colliders.some(collider=>collider.id==="interactive-road-sign-fallen"||collider.id==="interactive-road-sign"||collider.id==="interactive-road-sign-falling"),false,"road sign collider remained after environment disposal");assert.equal(environment.glassCollider,null,"glass collider reference was not cleared on dispose");assert.equal(environment.doorCollider,null,"door collider reference was not cleared on dispose");
assert.equal(environment.doorFrameColliders.length,0,"door frame collider references were not cleared on dispose");
assert.equal(world.colliders.some(collider=>collider.id.startsWith("interactive-service-door-frame-")),false,"door frame collider remained in world after dispose");assert.equal(environment.cabinetBodyCollider,null,"cabinet body collider reference was not cleared on dispose");assert.equal(environment.cabinetDoorCollider,null,"cabinet door collider reference was not cleared on dispose");assert.equal(world.colliders.some(collider=>collider.id.startsWith("interactive-electrical-cabinet-")),false,"cabinet collider remained in world after dispose");assert.equal(environment.switchCollider,null,"switch collider reference was not cleared on dispose");assert.equal(world.colliders.some(collider=>collider.id==="interactive-alley-light-switch"),false,"switch collider remained in world after dispose");restoredEnvironment.dispose();
assert.equal(envScene.children.length,0,"environment interaction objects leaked after dispose");
assert.ok(camera.children.includes(player.weapon),"weapon was not attached to first-person camera");
const staminaPlayer=new Player({scene,camera:new THREE.PerspectiveCamera(80,1,.1,100),settings:{cameraHeight:1.7}});
for(let i=0;i<180;i++)staminaPlayer.update(1/60,{moveX:0,moveY:-1,sprint:true,crouch:false,aim:false},world);
assert.ok(staminaPlayer.stamina<100&&staminaPlayer.sprinting,"sprinting did not consume stamina");
const drainedStamina=staminaPlayer.stamina;
for(let i=0;i<120;i++)staminaPlayer.update(1/60,{moveX:0,moveY:0,sprint:false,crouch:false,aim:false},world);
assert.ok(staminaPlayer.stamina>drainedStamina,"stamina did not recover while resting");
staminaPlayer.loadState({position:[0,0,4],stamina:37});
assert.equal(staminaPlayer.stamina,37,"stamina was not restored from save state");
staminaPlayer.loadState({position:[0,0,4],stamina:500});
assert.equal(staminaPlayer.stamina,100,"loaded stamina was not clamped to maximum");
staminaPlayer.loadState({position:[0,0,4],stamina:37,flashlightOn:true});
assert.equal(staminaPlayer.flashlightOn,true,"flashlight state was not restored");
assert.equal(staminaPlayer.flashlight.intensity,2.1,"restored flashlight did not illuminate");
staminaPlayer.loadState({position:[0,0,4]});
assert.equal(staminaPlayer.flashlightOn,false,"legacy save did not default flashlight to off");
assert.equal(staminaPlayer.flashlight.intensity,0,"legacy save left flashlight illuminated");
staminaPlayer.dispose();
const startZ=player.position.z;
player.update(1/60,{moveX:0,moveY:-1,crouch:false,sprint:false,aim:false},world);
assert.ok(player.position.z<startZ,"forward movement failed");
player.update(1/60,{moveX:0,moveY:0,jumpPressed:true,crouch:false,sprint:false,aim:false},world);
assert.ok(player.position.y>0,"jump impulse failed");
player.update(1/60,{moveX:0,moveY:0,crouch:true,sprint:false,aim:false},world);
assert.equal(player.height,1.12,"crouch camera height failed");
world.addCollider({id:"smoke-platform",type:"aabb",min:[59,1,59],max:[61,2,61]});
const platformPlayer=new Player({scene,camera:new THREE.PerspectiveCamera(80,1,.1,100),settings:{cameraHeight:1.7}});
platformPlayer.position.set(60,3,60);platformPlayer.previousPosition.copy(platformPlayer.position);platformPlayer.grounded=false;
for(let i=0;i<90;i++)platformPlayer.update(1/60,{moveX:0,moveY:0,crouch:false,sprint:false,aim:false},world);
assert.ok(Math.abs(platformPlayer.position.y-2)<1e-5&&platformPlayer.grounded,"falling player did not land on the top of an AABB platform");
platformPlayer.position.x=63;platformPlayer.previousPosition.copy(platformPlayer.position);
platformPlayer.update(1/60,{moveX:0,moveY:0,crouch:false,sprint:false,aim:false},world);
assert.equal(platformPlayer.grounded,false,"walking off a platform incorrectly retained grounded state");
platformPlayer.dispose();
const ceilingPlayer=new Player({scene,camera:new THREE.PerspectiveCamera(80,1,.1,100),settings:{cameraHeight:1.7}});
const ceilingWorld={getGroundHeight:()=>0,collides:(p,r,h)=>p.y+h>2.05&&p.y<2.25};
let ceilingMaxY=0;
for(let i=0;i<60;i++){ceilingPlayer.update(1/60,{moveX:0,moveY:0,jumpPressed:i===0,crouch:false,sprint:false,aim:false},ceilingWorld);ceilingMaxY=Math.max(ceilingMaxY,ceilingPlayer.position.y);}
assert.ok(ceilingMaxY<0.4,"vertical collision allowed the player to pass through a low ceiling");
ceilingPlayer.loadState({position:[1,0,1],yaw:0.2,pitch:9,height:1.7});
assert.equal(ceilingPlayer.grounded,true,"loaded player must reset to grounded state");
assert.ok(Math.abs(ceilingPlayer.pitch)<=1.35,"loaded pitch was not clamped");
ceilingPlayer.dispose();
player.interpolate(.5);
assert.ok(Math.abs((camera.position.y-player.renderPosition.y)-((player.previousCameraOffsetY+player.cameraOffsetY)*.5))<1e-6,"crouch camera height interpolation failed");
const lodGroup=world.lodGroups[0],lodOrigin=lodGroup.center.clone();lodGroup.current=0;
world.updateLOD(lodOrigin.clone().add(new THREE.Vector3(0,0,19)),42);
assert.equal(lodGroup.current,1,"LOD0 should transition to LOD1 beyond 15m");
world.updateLOD(lodOrigin.clone().add(new THREE.Vector3(0,0,13)),42);
assert.equal(lodGroup.current,1,"LOD hysteresis should prevent switching back at 13m");
world.updateLOD(lodOrigin.clone().add(new THREE.Vector3(0,0,11)),42);
assert.equal(lodGroup.current,0,"LOD1 should return to LOD0 inside 12m");
world.updateLOD(lodOrigin.clone().add(new THREE.Vector3(0,0,41)),42);
world.updateLOD(lodOrigin.clone().add(new THREE.Vector3(0,0,41)),42);
assert.equal(lodGroup.current,2,"LOD1 should transition to LOD2 beyond 40m");
world.updateLOD(lodOrigin.clone().add(new THREE.Vector3(0,0,39)),42);
assert.equal(lodGroup.current,2,"Far LOD hysteresis should retain LOD2 above 37m");
world.updateLOD(lodOrigin.clone().add(new THREE.Vector3(0,0,35)),42);
assert.equal(lodGroup.current,1,"LOD2 should return to LOD1 inside 37m");
world.updateLOD(lodOrigin.clone().add(new THREE.Vector3(0,0,60)),68);
world.updateLOD(lodOrigin.clone().add(new THREE.Vector3(0,0,60)),68);
assert.ok(world.lodGroups.length>0 && world.lodGroups[0].current===2,"far vegetation LOD transition failed");
player.position.set(43.3,0,-17.9);player.velocity.set(0,0,0);player.grounded=true;
for(let i=0;i<12;i++)player.update(1/60,{moveX:1,moveY:1,crouch:false,sprint:false,aim:false},world);
assert.ok(player.position.x<=43.7,"axis-separated collision did not block horizontal penetration at the Hotel Polissya footprint");
assert.ok(player.position.z>-17.9,"axis-separated collision did not allow sliding along the Hotel Polissya wall");
const state={player:player.getState(),health:76,radiation:2,inventory:["dosimeter"],questFlags:{note:true},story:{chapter:1},gameTime:125,gameTimeSeconds:7500,completion:12};
let restored=null;
const saves=new SaveManager({getState:()=>state,loadState:data=>{restored=data;}});
saves.save("slot1","Pripyat");
assert.equal(saves.list().filter(x=>x.exists).length,1,"manual save slot write failed");
assert.equal(saves.load("slot1").location,"Pripyat","save slot read failed");
assert.equal(restored.health,76,"health state was not restored");
localStorage.setItem("chernobyl-save-v1:slot2",JSON.stringify({version:1,gameTime:125,player:{position:[0,0,0]}}));
assert.equal(saves.load("slot2").gameTimeSeconds,125,"legacy save game time must remain in seconds when restored");
saves.save("auto","Pripyat");assert.ok(saves.list().find(x=>x.slot==="auto").exists,"auto slot missing");
assert.ok(saves.delete("slot1"),"confirmed slot deletion failed");
saves.quickSave("Pause checkpoint");assert.equal(saves.load("auto").location,"Pause checkpoint","quick-save checkpoint round-trip failed");
assert.equal(saves.formatSlot({slot:"slot1",exists:true,data:{updatedAt:"2026-01-01T00:00:00.000Z",location:"Pripyat",gameTime:125,completion:12}}).includes("2:05"),true,"save slot game-time formatting failed");
const zone=await world.loadZone("smoke-zone");assert.ok(zone.loaded,"zone lazy load failed");world.releaseZone("smoke-zone");
world.manifest={assets:[],zones:[
  {id:"stream-zone-a",assets:[],center:[0,0,0],radius:20},
  {id:"stream-zone-b",assets:[],center:[100,0,0],radius:20}
]};
await world.loadZone("stream-zone-a");await world.loadZone("stream-zone-b");
world.updateZoneStreaming(new THREE.Vector3(100,0,0));
assert.equal(world.zones.has("stream-zone-a"),false,"far streamed zone was not released");
assert.equal(world.zones.has("stream-zone-b"),true,"near streamed zone was released unexpectedly");
const textureTarget=new THREE.Mesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshStandardMaterial({color:0x777777}));
textureTarget.name="texture-target";scene.add(textureTarget);
const textureTargetB=new THREE.Mesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshStandardMaterial({color:0x666666}));
textureTargetB.name="texture-target-b";scene.add(textureTargetB);
const originalTextureMaterial=textureTarget.material,originalTextureMaterialB=textureTargetB.material,testTexture=new THREE.Texture();
world.runtime={loadKTX2:async()=>testTexture,releaseZone:()=>{}};
world.manifest={assets:[{id:"test-surface",type:"texture",targets:["texture-target","texture-target-b"],slot:"map",zone:"texture-zone"}],zones:[{id:"texture-zone",assets:["test-surface"]}]};
const textureZone=await world.loadZone("texture-zone");
assert.ok(textureZone.loaded,"KTX2 test zone failed to load");
assert.notEqual(textureTarget.material,originalTextureMaterial,"zone texture mutated a shared source material");
assert.notEqual(textureTargetB.material,originalTextureMaterialB,"shared texture target B reused its source material");
assert.equal(textureTarget.material.map,testTexture,"KTX2 texture was not assigned to its first target");
assert.equal(textureTargetB.material.map,testTexture,"KTX2 texture was not assigned to its second target");
world.releaseZone("texture-zone");
assert.equal(textureTarget.material,originalTextureMaterial,"zone unload did not restore first original material");
assert.equal(textureTargetB.material,originalTextureMaterialB,"zone unload did not restore second original material");
assert.equal(originalTextureMaterial.map,null,"zone texture leaked into original shared material");
assert.equal(originalTextureMaterialB.map,null,"zone texture leaked into second original material");
testTexture.dispose();
// Decorative models and PBR maps are not allowed to prevent the procedural start zone from launching.
world.runtime={loadGLB:async()=>{throw new Error("simulated optional model failure");},loadKTX2:async()=>{throw new Error("simulated optional KTX2 failure");},releaseZone:()=>{}};
world.manifest={assets:[
  {id:"optional-model",type:"model",url:"models/optional.gltf",required:false},
  {id:"optional-texture",type:"texture",url:"textures/optional.ktx2",required:false}
],zones:[{id:"optional-fail-zone",assets:["optional-model","optional-texture"]}]};
const optionalFailZone=await world.loadZone("optional-fail-zone");
assert.equal(optionalFailZone.loaded,true,"optional asset failure must not block zone startup");
assert.deepEqual(optionalFailZone.warnings.map(item=>item.id),["optional-model","optional-texture"],"optional failures must be recorded with asset IDs");
world.releaseZone("optional-fail-zone");
world.runtime={loadGLB:async()=>{throw new Error("simulated mandatory model failure");},releaseZone:()=>{}};
world.manifest={assets:[{id:"mandatory-model",type:"model",url:"models/mandatory.gltf",required:true}],zones:[{id:"mandatory-fail-zone",assets:["mandatory-model"]}]};
await assert.rejects(world.loadZone("mandatory-fail-zone"),/mandatory-model.*simulated mandatory model failure/,"mandatory asset failure must remain fatal and identify the file");
const placementScene=new THREE.Scene();
const placementTemplate=new THREE.Group();
placementTemplate.userData.collider={type:"aabb",min:[-.5,0,-.5],max:[.5,2,.5]};
const placementSource=new THREE.Mesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshStandardMaterial({color:0x777777}));
placementSource.name="batch-source";placementSource.position.set(0,1,0);placementTemplate.add(placementSource);
const placementTestTexture=new THREE.Texture(),fallbackTestTexture=new THREE.Texture(),unmappedTestTexture=new THREE.Texture(),globalTestTexture=new THREE.Texture();
let placementTextureDisposed=false,fallbackTextureDisposed=false,unmappedTextureDisposed=false,globalTextureDisposed=false;
placementTestTexture.addEventListener("dispose",()=>{placementTextureDisposed=true;});
fallbackTestTexture.addEventListener("dispose",()=>{fallbackTextureDisposed=true;});
unmappedTestTexture.addEventListener("dispose",()=>{unmappedTextureDisposed=true;});
globalTestTexture.addEventListener("dispose",()=>{globalTextureDisposed=true;});
const placementRuntime={
  loadGLB:async()=>({scene:placementTemplate}),
  loadKTX2:async id=>id==="fallback-facade-texture"?fallbackTestTexture:id==="unmapped-facade-texture"?unmappedTestTexture:id==="global-ground-texture"?globalTestTexture:placementTestTexture,
  releaseZone:zoneId=>(zoneId==="fallback-placement-zone"?fallbackTestTexture:zoneId==="other-placement-zone"?unmappedTestTexture:zoneId==="global"?globalTestTexture:placementTestTexture).dispose()
};
const placementWorld=new World({
  scene:placementScene,renderer:{},assetRuntime:placementRuntime,
  manifest:{assets:[{
    id:"repeated-facade-kit",url:"models/repeated-facade-kit.gltf",type:"model",target:"repeated-facade-kit",batchInstances:true,
    placements:[
      {position:[10,0,0]},
      {position:[20,0,0],rotation:[0,Math.PI/2,0]},
      {position:[30,0,0],scale:[2,2,2]}
    ]
  } ,{id:"facade-test-texture",url:"textures/facade-test.ktx2",type:"texture",targetsByZone:{"facade-placement-zone":["batch-source"]},slot:"map",colorSpace:"srgb"},
    {id:"fallback-facade-kit",url:"models/fallback-facade-kit.gltf",type:"model",target:"fallback-facade-kit",position:[40,0,0]},
    {id:"fallback-facade-texture",url:"textures/fallback-facade.ktx2",type:"texture",targetsByZone:{"fallback-placement-zone":["fallback-facade-kit"]},slot:"map",colorSpace:"srgb"},
    {id:"unmapped-facade-texture",url:"textures/unmapped-facade.ktx2",type:"texture",targetsByZone:{"facade-placement-zone":["batch-source"]},slot:"map",colorSpace:"srgb"},
    {id:"global-ground-texture",url:"textures/global-ground.ktx2",type:"texture",targetsByZone:{"global":["pripyat-ground"]},slot:"map",colorSpace:"srgb"}],
    zones:[
      {id:"facade-placement-zone",assets:["repeated-facade-kit","facade-test-texture"]},
      {id:"fallback-placement-zone",assets:["fallback-facade-kit","fallback-facade-texture"]},
      {id:"other-placement-zone",assets:["repeated-facade-kit","unmapped-facade-texture"]},
      {id:"global",assets:["global-ground-texture"]}
    ]},
  quality:{id:"low",farLod:42,particles:.45,textureScale:.5}
});
const placementCollidersBefore=placementWorld.colliders.length;
const placementZone=await placementWorld.loadZone("facade-placement-zone");
assert.equal(placementZone.objects.length,1,"one source GLTF mesh must become one batched InstancedMesh");
const facadeInstances=placementZone.objects[0];
assert.ok(facadeInstances.isInstancedMesh,"repeated static GLTF placements must use InstancedMesh");
assert.equal(facadeInstances.count,3,"all manifest facade placements must be represented");
assert.ok(facadeInstances.boundingSphere&&facadeInstances.boundingSphere.radius>10,
          "batched facade bounds must include every distant instance for correct frustum culling");
assert.equal(facadeInstances.userData.runtimeAssetUrl,"models/repeated-facade-kit.gltf",
             "batched facade must retain its source asset URL for diagnostics");
assert.ok(facadeInstances.userData.assetTargets.includes("batch-source"),"batched facade must expose its source mesh name as a stable texture target alias");
assert.equal(facadeInstances.material.map,placementTestTexture,"texture overrides must resolve to batched GLTF instance targets");
assert.equal(placementZone.colliders.length,3,"batched GLTF collision proxies must be transformed for every placement");
assert.equal(new Set(placementZone.colliders.map(collider=>collider.id)).size,3,"each batched collider must receive a unique ID");
assert.deepEqual(placementZone.colliders[0].min,[9.5,0,-.5],"first batched collider must follow its instance transform");
assert.ok(placementZone.colliders[1].min.every((value,index)=>Math.abs(value-[19.5,0,-.5][index])<1e-9),"second batched collider must follow its instance transform");
const firstInstanceMatrix=new THREE.Matrix4().fromArray(Array.from(facadeInstances.instanceMatrix.array.slice(0,16)));
const firstInstancePosition=new THREE.Vector3();
firstInstanceMatrix.decompose(firstInstancePosition,new THREE.Quaternion(),new THREE.Vector3());
assert.deepEqual(firstInstancePosition.toArray(),[10,1,0],"batched GLTF transform must preserve local mesh offsets");
const thirdInstanceMatrix=new THREE.Matrix4().fromArray(Array.from(facadeInstances.instanceMatrix.array.slice(32,48)));
const thirdInstanceScale=new THREE.Vector3();
thirdInstanceMatrix.decompose(new THREE.Vector3(),new THREE.Quaternion(),thirdInstanceScale);
assert.deepEqual(thirdInstanceScale.toArray(),[2,2,2],"per-placement scale must be applied before batching");
placementWorld.releaseZone("facade-placement-zone");
assert.equal(facadeInstances.material,placementSource.material,"zone release must restore the original batched GLTF material");
assert.ok(placementTextureDisposed,"zone release must release the decoded facade texture through the runtime");
assert.equal(placementWorld.colliders.length,placementCollidersBefore,"zone release must remove all batched collision proxies without clearing static world colliders");
assert.equal(placementScene.getObjectByName(facadeInstances.name),undefined,"zone release must remove batched facade instances");
const fallbackCollidersBefore=placementWorld.colliders.length;
const fallbackZone=await placementWorld.loadZone("fallback-placement-zone");
const fallbackRoot=fallbackZone.objects[0],fallbackChild=fallbackRoot.getObjectByName("batch-source");
assert.ok(fallbackChild,"non-batched GLTF clone must retain its source mesh");
assert.equal(fallbackChild.material.map,fallbackTestTexture,
             "texture overrides must reach child meshes inside cloned GLTF assets");
placementWorld.releaseZone("fallback-placement-zone");
assert.equal(fallbackChild.material,placementSource.material,
             "zone release must restore original materials on cloned GLTF children");
assert.ok(fallbackTextureDisposed,"zone release must dispose the cloned GLTF texture");
const otherZone=await placementWorld.loadZone("other-placement-zone");
const otherZoneInstance=otherZone.objects[0];
assert.equal(otherZoneInstance.material,placementSource.material,
             "a texture target scoped to another zone must not override this zone's GLTF material");
assert.equal(otherZone.materialOverrides.length,0,"unmapped zone targets must not create material overrides");
placementWorld.releaseZone("other-placement-zone");
assert.ok(unmappedTextureDisposed,"unmapped zone texture must still be released by the runtime");
const globalGroundMesh=placementScene.getObjectByName("pripyat-ground");
assert.ok(globalGroundMesh,"the central world ground must exist before the global texture zone loads");
const originalGlobalGroundMaterial=globalGroundMesh.material;
const globalTextureZone=await placementWorld.loadZone("global");
assert.ok(globalTextureZone.loaded&&globalTextureZone.textures.length===1,
          "the global zone must load its ground PBR texture without a spatial center");
assert.equal(globalGroundMesh.material.map,globalTestTexture,
             "the always-on global ground PBR map must be applied to Pripyat ground");
placementWorld.releaseZone("global");
assert.equal(globalGroundMesh.material,originalGlobalGroundMaterial,"global zone release must restore the original ground material");
assert.ok(globalTextureDisposed,"the global ground texture must be released through the runtime");
placementWorld.manifest.zones.push({id:"zone-start",center:[0,0,0],radius:230,assets:[]});
let globalZoneRequested=false,spatialZoneRequested=false;
placementWorld.loadZone=async zoneId=>{
  if(zoneId==="global")globalZoneRequested=true;
  if(zoneId==="zone-start")spatialZoneRequested=true;
  return {id:zoneId,loaded:true};
};
placementWorld.updateZoneStreaming(new THREE.Vector3(0,0,0));
assert.ok(globalZoneRequested,"the world streamer must load global assets even though the global zone has no spatial center");
assert.ok(spatialZoneRequested,"global asset loading must not block the first spatial district from streaming concurrently");
assert.equal(placementWorld.colliders.length,fallbackCollidersBefore,
             "fallback GLTF zone release must remove its collision proxy");

const runtimePlacementManifest=JSON.parse(await readFile(new URL("../assets/manifest/runtime-assets.json",import.meta.url),"utf8"));
const sourceAssetManifest=JSON.parse(await readFile(new URL("../assets/manifest/asset-sources.json",import.meta.url),"utf8"));
const expectedManifestVersion=Math.max(runtimePlacementManifest.version,sourceAssetManifest.version);
assert.ok(runtimePlacementManifest.version>=53,"runtime placement manifest version drifted");
const generatedManifestSource=await readFile(new URL("../app/src/main/assets/manifest.js",import.meta.url),"utf8");
const generatedManifest=JSON.parse(generatedManifestSource.replace(/^.*?window\.ASSET_MANIFEST\s*=\s*/s,"").replace(/;\s*$/,""));
assert.equal(generatedManifest.version,expectedManifestVersion,"generated app manifest must use the highest source/runtime manifest version");
const plasterTargets=generatedManifest.assets.find(asset=>asset.id==="surface-plaster001-color")?.targets||[];
const rustTargets=generatedManifest.assets.find(asset=>asset.id==="surface-rust001-color")?.targets||[];
const concreteTargets=generatedManifest.assets.find(asset=>asset.id==="surface-concrete038-color")?.targets||[];
assert.ok(plasterTargets.includes("dirty-concrete")&&plasterTargets.includes("faded-cream"),
          "plaster PBR maps must target the authored residential facade materials");
assert.ok(rustTargets.includes("oxidized-steel"),
          "rust PBR maps must target the authored balcony and steel facade material");
assert.ok(concreteTargets.includes("concrete"),
          "concrete PBR maps must target the sixteen-storey tower concrete material");
const scopedPlaster=generatedManifest.assets.find(asset=>asset.id==="surface-plaster001-color")?.targetsByZone||{};
const scopedConcrete=generatedManifest.assets.find(asset=>asset.id==="surface-concrete043b-color")?.targetsByZone||{};
assert.ok(scopedPlaster["zone-start"]?.includes("dirty-concrete")&&scopedPlaster["zone-estate"]?.includes("outer-estate-slab-0-shell"),
          "plaster PBR overrides must be scoped to the zone that owns each facade");
assert.ok(scopedConcrete.global?.includes("pripyat-ground")&&!scopedConcrete["zone-start"],
          "the global ground texture must stay in the always-loaded zone, not a streamed district");
const globalManifestZone=generatedManifest.zones.find(zone=>zone.id==="global");
assert.ok(globalManifestZone?.assets.includes("surface-concrete043b-color"),
          "the global world ground PBR map must be included in the global zone");
const facadeMetadata=runtimePlacementManifest.localAssets;
for(const [path,count] of [
  ["models/environment/residential-balcony-stack-kit.gltf",16],
  ["models/environment/residential-nine-storey-balcony-grid.gltf",16],
  ["models/environment/residential-nine-storey-corner-balcony-pack.gltf",4],
  ["models/props/pripyat-street-lamp.gltf",12],
  ["models/props/pripyat-bench.gltf",8],
  ["models/environment/park-trash-bin.gltf",8],
  ["models/environment/bus-stop-shelter.gltf",4],
  ["models/environment/soviet-road-sign.gltf",6],
  ["models/environment/street-bollard.gltf",18],
  ["models/environment/woodland-dead-shrub.gltf",10],
  ["models/environment/woodland-stump-cluster.gltf",8],
  ["models/environment/utility-pole.gltf",6],
  ["models/environment/woodland-concrete-culvert.gltf",3],
  ["models/environment/electrical-transformer.gltf",2],
  ["models/environment/industrial-pipe-rack.gltf",4],
  ["models/environment/wooden-pallet.gltf",8],
  ["models/environment/broken-fence-panel.gltf",6],
  ["models/environment/industrial-cable-reel.gltf",5],
  ["models/environment/industrial-drum-stack.gltf",5],
  ["models/environment/industrial-valve-assembly.gltf",4],
  ["models/environment/industrial-damaged-cabinet.gltf",4],
  ["models/environment/industrial-concrete-pipe.gltf",6],
  ["models/environment/industrial-steel-drum.gltf",11],
  ["models/environment/village-fence-gate.gltf",12],
  ["models/environment/village-yard-gate.gltf",6],
  ["models/environment/village-well.gltf",4],
  ["models/environment/village-woodpile.gltf",6],
  ["models/environment/village-wash-tub.gltf",6],
  ["models/environment/village-yard-shed-kit.gltf",3],
  ["models/environment/railway-signal.gltf",5],
  ["models/environment/railway-platform-shelter.gltf",3],
  ["models/environment/railway-platform-bench.gltf",5],
  ["models/environment/railway-crossing-barrier.gltf",4],
  ["models/environment/railway-trackside-cabinet.gltf",4],
  ["models/environment/railway-platform-clock.gltf",3],
  ["models/environment/drainage-grate.gltf",5],
  ["models/environment/drainage-ladder.gltf",4],
  ["models/environment/drainage-concrete-steps.gltf",4],
  ["models/environment/drainage-bank-ladder.gltf",4],
  ["models/environment/riverside-reed-cluster.gltf",5],
  ["models/environment/school-desk.gltf",6],
  ["models/environment/classroom-chair.gltf",6],
  ["models/environment/school-locker.gltf",5],
  ["models/environment/school-blackboard.gltf",2],
  ["models/environment/school-corridor-door.gltf",3],
  ["models/environment/school-wall-radiator.gltf",3],
  ["models/environment/school-coat-hooks.gltf",3],
  ["models/environment/stair-handrail.gltf",4],
  ["models/environment/stairwell-window-frame.gltf",4],
  ["models/environment/apartment-stairwell-bench.gltf",2],
  ["models/environment/apartment-stairwell-mail-slot.gltf",4],
  ["models/environment/apartment-balcony-railing.gltf",11]
]){
  assert.equal(facadeMetadata[path]?.batchInstances,true,path+" must use batched static instances");
  assert.equal(facadeMetadata[path]?.placements?.length,count,path+" placement count drifted");
  const generatedAsset=generatedManifest.assets.find(asset=>asset.url===path);
  assert.equal(generatedAsset?.batchInstances,true,path+" batch flag was not copied into generated app manifest");
  assert.equal(generatedAsset?.placements?.length,count,path+" placements were not copied into generated app manifest");
}
const nineStoreyFacade=JSON.parse(await readFile(new URL("../app/src/main/assets/models/environment/residential-nine-storey-balcony-grid.gltf",import.meta.url),"utf8"));
const nineStoreyHeight=Math.max(...nineStoreyFacade.accessors.filter(accessor=>accessor.max?.length===3).map(accessor=>accessor.max[1]));
assert.ok(nineStoreyHeight>=24&&nineStoreyHeight<=25,"nine-storey facade kit must retain human-scale 24–25 m height");
const fiveStoreyFacade=JSON.parse(await readFile(new URL("../app/src/main/assets/models/environment/residential-balcony-stack-kit.gltf",import.meta.url),"utf8"));
const fiveStoreyHeight=Math.max(...fiveStoreyFacade.accessors.filter(accessor=>accessor.max?.length===3).map(accessor=>accessor.max[1]));
assert.ok(fiveStoreyHeight>=13&&fiveStoreyHeight<=14,"five-storey facade kit must retain human-scale 13–14 m height");
const towerFacade=JSON.parse(await readFile(new URL("../app/src/main/assets/models/environment/sixteen-storey-tower-facade-grid.gltf",import.meta.url),"utf8"));
const towerFacadeHeight=Math.max(...towerFacade.accessors.filter(accessor=>accessor.max?.length===3).map(accessor=>accessor.max[1]));
assert.ok(towerFacadeHeight>=43&&towerFacadeHeight<=45,"sixteen-storey facade kit must retain human-scale 43–45 m height");
const slabBalconies=facadeMetadata["models/environment/residential-balcony-stack-kit.gltf"].placements.slice(8,16);
assert.ok(slabBalconies.every(item=>item.scale?.every(value=>value===.98)),
          "balcony modules on the 30 m slabs must use a uniform fit scale");
assert.ok(Math.min(...slabBalconies.slice(0,4).map(item=>item.position[0]))-3.724>=-79&&
          Math.max(...slabBalconies.slice(0,4).map(item=>item.position[0]))+3.724<=-49,
          "west slab balcony modules must fit inside its 30 m facade");
assert.ok(Math.min(...slabBalconies.slice(4,8).map(item=>item.position[0]))-3.724>=80&&
          Math.max(...slabBalconies.slice(4,8).map(item=>item.position[0]))+3.724<=110,
          "east slab balcony modules must fit inside its 30 m facade");
const schoolBoards=facadeMetadata["models/environment/school-blackboard.gltf"].placements;
assert.ok(schoolBoards.every(item=>Math.abs(Math.abs(item.position[0])-20.8)<1e-9&&item.position[2]===-410),
          "school blackboards must sit on the side walls rather than overlap the rear locker bank");
const schoolDesks=facadeMetadata["models/environment/school-desk.gltf"].placements;
assert.ok(schoolDesks.every(item=>item.position[2]<-400&&item.position[2]>-421),
          "school desks must be inside the outer-estate school footprint, not floating on the boulevard");
const stairBench=facadeMetadata["models/environment/apartment-stairwell-bench.gltf"].placements;
assert.ok(stairBench.every(item=>item.position[2]<-315&&item.position[2]>-329),
          "apartment stairwell props must be inside the outer-estate residential slab");
placementWorld.dispose();
player.dispose();world.dispose();
assert.equal(scene.getObjectByName("chernobyl-npp-distant-ground"),undefined,"world disposal must remove the remote NPP ground patch");
assert.ok(nppGroundGeometryDisposed,"world disposal must release the remote NPP ground geometry");
assert.ok(nppGroundMaterialDisposed,"world disposal must release the remote NPP ground material");
assert.equal(world.powerPlant,null,"world disposal must clear the remote NPP group reference");
console.log("World collision/ramps/instancing, player movement/jump/crouch, saves, zone lifecycle, KTX2 material overrides and optional-asset startup fallback: PASS");
