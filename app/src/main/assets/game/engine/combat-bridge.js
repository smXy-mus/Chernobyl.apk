// Compatibility foundation for a future, separately reviewed gameplay module.
// This file deliberately does not load or execute combat mechanics.
export function createCombatBridge({player,gameState,audio,world}){
  const playerView={
    get pos(){return player.position;},
    get hp(){return gameState.health;},
    set hp(value){if(Number.isFinite(value))gameState.health=Math.max(0,Math.min(100,value));},
    get dead(){return gameState.health<=0;},
    get flashlightOn(){return !!player.flashlightOn;}
  };
  const audioView={
    play(name){
      // Existing mixer currently exposes ambience/interaction methods, not named combat clips.
      // Do not substitute unrelated sounds for missing effects.
      return false;
    }
  };
  const uiView={
    hitMarker(){},
    hurt(){},
    playerDied(){},
    weaponChanged(){},
    setAmmoStatus(){ }
  };
  return {
    player:playerView,
    audio:audioView,
    ui:uiView,
    world:{colliders:[],raycastBlockers(){return false;}},
    serialize(){return null;},
    deserialize(){return false;},
    get available(){return !!(player&&gameState&&audio&&world);}
  };
}
