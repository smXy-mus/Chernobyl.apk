import { CombatSystem } from "./combat.js";

export function createCombatBridge({scene,camera,player,gameState,audio,world,ui={}}){
  const system=new CombatSystem({scene,camera,player,gameState,audio,world,ui});
  return {
    system,
    init(){const center=player.position.clone();system.spawnPatrol(center,3,13);return system;},
    update(dt,input){system.update(dt,input);},
    fire(){return system.fire();},
    reload(){return system.reload();},
    switchWeapon(){return system.switchWeapon();},
    getWeapon(){return system.getWeapon();},
    ammoState(){return system.ammoState();},
    addAmmo(amount,weapon){return system.addAmmo(amount,weapon);},
    applyCameraShake(camera,dt){system.applyCameraShake(camera,dt);},
    serialize(){return system.serialize();},
    deserialize(data){return system.deserialize(data);},
    clear(){system.clear();},
    dispose(){system.dispose();},
    get enemyCount(){return system.enemyCount;},
    get available(){return true;}
  };
}
