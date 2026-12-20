import { inspectCombatModule } from "./combat-loader.js";

// Compatibility adapters only. No Combat methods are invoked or exposed from this module.
function copyCollider(c){return {...c,min:Array.isArray(c.min)?c.min.slice():c.min,max:Array.isArray(c.max)?c.max.slice():c.max,center:Array.isArray(c.center)?c.center.slice():c.center};}

export function createCombatBridge({player,gameState,audio,world,ui={}}){
  const moduleState=inspectCombatModule();
  const playerView={
    get pos(){return player?.position||null;},
    get hp(){return Number.isFinite(gameState?.health)?gameState.health:0;},
    set hp(value){if(gameState&&Number.isFinite(value))gameState.health=Math.max(0,Math.min(100,value));},
    get dead(){return !gameState||gameState.health<=0;},
    get flashlightOn(){return !!player?.flashlightOn;}
  };
  const soundNames=["pistol","rifle","rifleshot_far","dryfire","reload","hitmark","death","playerhit","playerdeath","mutantattack"];
  const soundMap=Object.freeze(Object.fromEntries(soundNames.map(name=>[name,null])));
  const audioView={
    soundMap,
    has(name){return Object.prototype.hasOwnProperty.call(soundMap,name)&&typeof soundMap[name]==="function";},
    play(name){return false;},
    missing(){return soundNames.slice();}
  };
  const uiView={
    hitMarker(isHead){return false;},
    hurt(){return false;},
    playerDied(){return false;},
    weaponChanged(weaponDef){return false;},
    setAmmoStatus(status){return false;},
    setStatus(message){if(ui.combatStatus)ui.combatStatus.textContent=String(message||"");},
    setAvailable(available){if(ui.combatStatus)ui.combatStatus.dataset.available=available?"true":"false";}
  };
  const worldView={
    // World.colliders contains plain AABB/sphere descriptors, never THREE.Mesh instances.
    get colliders(){return Array.isArray(world?.colliders)?world.colliders.map(copyCollider):[];},
    getCollisionCandidates(x,z){return typeof world?.getCollisionCandidates==="function"?world.getCollisionCandidates(x,z).map(copyCollider):[];},
    collides(position,radius,height){return typeof world?.collides==="function"?world.collides(position,radius,height):false;},
    get colliderRepresentation(){return "plain collision descriptors: aabb(min/max) or sphere(center/radius)";},
    get raycastSupported(){return false;}
  };
  uiView.setStatus(moduleState.status);
  uiView.setAvailable(moduleState.combatAvailable);
  return {
    player:playerView,
    audio:audioView,
    ui:uiView,
    world:worldView,
    get moduleAvailable(){return moduleState.combatAvailable;},
    get threeAvailable(){return moduleState.threeAvailable;},
    serialize(){return null;},
    deserialize(data){return false;}
  };
}
