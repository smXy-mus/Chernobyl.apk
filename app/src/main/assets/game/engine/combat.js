import * as THREE from "../../lib/three.module.js";

const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
const WEAPONS={
  pistol:{name:"ПИСТОЛЕТ",magSize:12,reserve:60,damage:34,rate:.28,reload:1.15,range:55,spread:.006},
  rifle:{name:"АВТОМАТ",magSize:30,reserve:120,damage:22,rate:.105,reload:1.55,range:75,spread:.012}
};

export class CombatSystem {
  constructor({scene,camera,player,gameState,audio,ui={},world}){
    this.scene=scene;this.camera=camera;this.player=player;this.gameState=gameState;this.audio=audio;this.ui=ui;this.world=world;
    this.enemies=[];this.weaponId="pistol";this.weapons={pistol:{mag:12,reserve:60},rifle:{mag:30,reserve:120}};
    this.cooldown=0;this.reloadLeft=0;this.shakeValue=0;this.hitMarkerValue=0;this.killMarkerValue=0;this.stats={shots:0,hits:0,kills:0};
    this.raycaster=new THREE.Raycaster();this.direction=new THREE.Vector3();this.origin=new THREE.Vector3();this.tmp=new THREE.Vector3();this.tmp2=new THREE.Vector3();
    this.disposed=false;this._updateHud();
  }
  getWeapon(){return this.weaponId;}
  get enemyCount(){return this.enemies.reduce((n,e)=>n+(e.hp>0?1:0),0);}
  getAmmo(){const w=this.weapons[this.weaponId],d=WEAPONS[this.weaponId];return {weapon:this.weaponId,name:d.name,mag:w.mag,reserve:w.reserve,magSize:d.magSize,reloading:this.reloadLeft>0};}
  ammoState(){return this.getAmmo();}
  _updateHud(){const a=this.getAmmo();this.ui.setAmmoStatus?.(a);if(this.ui.ammo)this.ui.ammo.textContent=a.mag+" / "+a.reserve+" · "+a.name+(a.reloading?" · ПЕРЕЗАРЯДКА":"");}
  spawn(position,type="stalker"){
    if(this.disposed)return null;
    const mutant=type==="mutant",group=new THREE.Group(),bodyMat=new THREE.MeshStandardMaterial({color:mutant?0x514b43:0x343b34,roughness:1}),headMat=new THREE.MeshStandardMaterial({color:mutant?0x6a5548:0x596052,roughness:1});
    const body=new THREE.Mesh(new THREE.CylinderGeometry(mutant?.38:.25,mutant?.31:.22,mutant?.95:.82,8),bodyMat);body.position.y=mutant?.72:.62;body.castShadow=true;body.userData.enemyRoot=group;group.add(body);
    const head=new THREE.Mesh(new THREE.SphereGeometry(mutant?.25:.19,8,6),headMat);head.position.set(0,mutant?1.42:1.35,0);head.castShadow=true;head.userData.enemyRoot=group;group.add(head);
    group.position.copy(position);this.scene.add(group);
    const enemy={group,body,head,hp:mutant?150:100,maxHp:mutant?150:100,speed:mutant?1.65:1.15,damage:mutant?12:7,range:1.45,attackCd:1.2,attackTimer:Math.random()*.6,alert:false,dead:false,type};
    this.enemies.push(enemy);return enemy;
  }
  spawnPatrol(center,count=3,radius=12){
    const made=[];
    for(let i=0;i<count;i++){const a=(Math.PI*2*i/count)+.35,r=radius+(i%2)*3,p=center.clone();p.x+=Math.cos(a)*r;p.z+=Math.sin(a)*r;made.push(this.spawn(p,i===count-1?"mutant":"stalker"));}
    return made;
  }
  fire(){
    if(this.disposed||this.gameState.health<=0||this.reloadLeft>0||this.cooldown>0)return false;
    const data=WEAPONS[this.weaponId],ammo=this.weapons[this.weaponId];
    if(ammo.mag<=0){this.audio?.playInteraction(false);return false;}
    ammo.mag--;this.cooldown=data.rate;this.stats.shots++;
    this.camera.getWorldDirection(this.direction);this.origin.setFromMatrixPosition(this.camera.matrixWorld);
    if(this.player.aiming===false){this.direction.x+=(Math.random()-.5)*data.spread*2;this.direction.y+=(Math.random()-.5)*data.spread*2;this.direction.normalize();}
    this.raycaster.set(this.origin,this.direction);this.raycaster.far=data.range;
    const meshes=[];for(const e of this.enemies)if(e.hp>0){meshes.push(e.body,e.head);}
    const hits=this.raycaster.intersectObjects(meshes,false);
    if(hits.length){
      const enemy=hits[0].object.userData.enemyRoot&&this.enemies.find(e=>e.group===hits[0].object.userData.enemyRoot);
      if(enemy&&enemy.hp>0){enemy.hp=Math.max(0,enemy.hp-data.damage);enemy.alert=true;this.stats.hits++;this.hitMarkerValue=.12;this.ui.hitMarker?.();if(enemy.hp===0){enemy.dead=true;this.stats.kills++;this.killMarkerValue=.25;this.ui.killMarker?.();}}
    }
    this.shakeValue=Math.min(1,this.shakeValue+.16);this.audio?.playInteraction(true);this._updateHud();return true;
  }
  reload(){
    if(this.disposed||this.reloadLeft>0)return false;const a=this.weapons[this.weaponId],d=WEAPONS[this.weaponId],need=d.magSize-a.mag;
    if(need<=0||a.reserve<=0)return false;this.reloadLeft=d.reload;this._reloadPending=Math.min(need,a.reserve);this._updateHud();return true;
  }
  switchWeapon(){this.weaponId=this.weaponId==="pistol"?"rifle":"pistol";this.reloadLeft=0;this._updateHud();this.ui.weaponChanged?.(this.weaponId);return this.weaponId;}
  addAmmo(amount,weapon=this.weaponId){if(!this.weapons[weapon])return false;this.weapons[weapon].reserve+=Math.max(0,Math.floor(amount));this._updateHud();return true;}
  update(dt,input={}){
    if(this.disposed)return;
    const step=Math.max(0,Math.min(.05,dt));this.cooldown=Math.max(0,this.cooldown-step);this.shakeValue=Math.max(0,this.shakeValue-step*2.8);this.hitMarkerValue=Math.max(0,this.hitMarkerValue-step);this.killMarkerValue=Math.max(0,this.killMarkerValue-step);
    if(input.fire)this.fire();if(input.reloadPressed)this.reload();if(input.swapPressed)this.switchWeapon();
    if(this.reloadLeft>0){this.reloadLeft=Math.max(0,this.reloadLeft-step);if(this.reloadLeft===0){const a=this.weapons[this.weaponId];a.mag+=this._reloadPending||0;a.reserve-=this._reloadPending||0;this._reloadPending=0;this._updateHud();}}
    if(this.gameState.health<=0)return;
    const p=this.player.position;
    for(const e of this.enemies){
      if(e.hp<=0)continue;
      this.tmp.subVectors(p,e.group.position);this.tmp.y=0;const dist=this.tmp.length();
      if(dist>24)continue;
      if(dist<e.range){e.attackTimer-=step;if(e.attackTimer<=0){this.gameState.health=Math.max(0,this.gameState.health-e.damage);e.attackTimer=e.attackCd;this.ui.hurt?.();if(this.gameState.health===0)this.ui.playerDied?.();}}
      else if(dist>.8){this.tmp.normalize();e.group.position.addScaledVector(this.tmp,e.speed*step);}
      e.group.lookAt(p.x,e.group.position.y,p.z);
    }
  }
  applyCameraShake(camera,dt){if(!camera||this.shakeValue<=0)return;camera.rotation.z=Math.sin(performance.now()*.045)*this.shakeValue*.018;}
  shake(amount=.2){this.shakeValue=Math.max(this.shakeValue,amount);}
  serialize(){return {version:1,weaponId:this.weaponId,weapons:JSON.parse(JSON.stringify(this.weapons)),stats:{...this.stats},enemies:this.enemies.map(e=>({type:e.type,hp:e.hp,position:e.group.position.toArray(),dead:e.dead}))};}
  deserialize(data){
    if(!data||data.version!==1)return false;this.clear();this.weaponId=data.weaponId==="rifle"?"rifle":"pistol";
    for(const id of ["pistol","rifle"]){const d=data.weapons?.[id];if(d){this.weapons[id].mag=clamp(Math.floor(d.mag||0),0,WEAPONS[id].magSize);this.weapons[id].reserve=clamp(Math.floor(d.reserve||0),0,999);}}
    this.stats={shots:Math.max(0,data.stats?.shots||0),hits:Math.max(0,data.stats?.hits||0),kills:Math.max(0,data.stats?.kills||0)};
    if(Array.isArray(data.enemies))for(const item of data.enemies){const e=this.spawn(new THREE.Vector3().fromArray(item.position||[0,0,0]),item.type);if(e){e.hp=clamp(item.hp||0,0,e.maxHp);e.dead=e.hp<=0;}}
    this._updateHud();return true;
  }
  clear(){for(const e of this.enemies){this.scene.remove(e.group);e.group.traverse(o=>{if(o.geometry)o.geometry.dispose();if(o.material)o.material.dispose();});}this.enemies.length=0;}
  dispose(){if(this.disposed)return;this.clear();this.disposed=true;}
}
