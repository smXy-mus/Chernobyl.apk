import * as THREE from "../../lib/three.module.js";

const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
const WEAPONS={
  pistol:{name:"ПИСТОЛЕТ",magSize:12,reserve:60,damage:34,rate:.28,reload:1.15,range:55,spread:.006,pellets:1,recoil:.035,color:0x555b56},
  rifle:{name:"АВТОМАТ",magSize:30,reserve:120,damage:22,rate:.105,reload:1.55,range:75,spread:.012,pellets:1,recoil:.022,color:0x343b37},
  smg:{name:"ПП",magSize:32,reserve:128,damage:17,rate:.075,reload:1.35,range:48,spread:.019,pellets:1,recoil:.018,color:0x454a45},
  shotgun:{name:"ДРОБОВИК",magSize:8,reserve:40,damage:15,rate:.72,reload:1.8,range:25,spread:.075,pellets:7,recoil:.09,color:0x51483d},
  marksman:{name:"ВИНТОВКА",magSize:10,reserve:50,damage:68,rate:.62,reload:1.7,range:110,spread:.002,recoil:.07,color:0x333a36}
};
const ENEMY_TYPES={
  stalker:{hp:100,speed:1.35,damage:7,range:1.45,attack:1.25,scale:1,body:0x343b34,head:0x596052},
  mutant:{hp:155,speed:1.8,damage:13,range:1.65,attack:1.35,scale:1.25,body:0x514b43,head:0x6a5548},
  crawler:{hp:75,speed:2.35,damage:8,range:1.2,attack:.9,scale:.72,body:0x3e463b,head:0x68705b},
  brute:{hp:260,speed:.88,damage:19,range:1.9,attack:1.7,scale:1.55,body:0x493d38,head:0x655047}
};
const rand=(a,b)=>a+Math.random()*(b-a);
export class CombatSystem {
  constructor({scene,camera,player,gameState,audio,ui={},world}){
    this.scene=scene;this.camera=camera;this.player=player;this.gameState=gameState;this.audio=audio;this.ui=ui;this.world=world;
    this.enemies=[];this.pickups=[];this.weaponId="pistol";
    this.weapons={pistol:{mag:12,reserve:60,unlocked:true},rifle:{mag:30,reserve:120,unlocked:true},smg:{mag:0,reserve:0,unlocked:false},shotgun:{mag:0,reserve:0,unlocked:false},marksman:{mag:0,reserve:0,unlocked:false}};
    this.cooldown=0;this.reloadLeft=0;this._reloadPending=0;this.shakeValue=0;this.hitMarkerValue=0;this.killMarkerValue=0;this.stats={shots:0,hits:0,kills:0};
    this.raycaster=new THREE.Raycaster();this.direction=new THREE.Vector3();this.origin=new THREE.Vector3();this.tmp=new THREE.Vector3();this.tmp2=new THREE.Vector3();this.spawnTimer=5;this.pickupTimer=14;this.elapsed=0;this.disposed=false;
    this._setWeaponVisual();this._updateHud();
  }
  getWeapon(){return this.weaponId;}
  get enemyCount(){return this.enemies.reduce((n,e)=>n+(e.hp>0?1:0),0);}
  getAmmo(){const w=this.weapons[this.weaponId],d=WEAPONS[this.weaponId];return {weapon:this.weaponId,name:d.name,mag:w.mag,reserve:w.reserve,magSize:d.magSize,reloading:this.reloadLeft>0};}
  ammoState(){return this.getAmmo();}
  _updateHud(){const a=this.getAmmo();this.ui.setAmmoStatus?.(a);if(this.ui.ammo)this.ui.ammo.textContent=a.mag+" / "+a.reserve+" · "+a.name+(a.reloading?" · ПЕРЕЗАРЯДКА":"");}
  _setWeaponVisual(){
    const rig=this.player?.weapon;if(!rig)return;
    while(rig.children.length){const child=rig.children[0];rig.remove(child);if(child.geometry)child.geometry.dispose();if(child.material){const list=Array.isArray(child.material)?child.material:[child.material];list.forEach(m=>m.dispose());}}
    const d=WEAPONS[this.weaponId],metal=new THREE.MeshStandardMaterial({color:d.color,roughness:.58,metalness:.38}),dark=new THREE.MeshStandardMaterial({color:0x202521,roughness:.82}),wood=new THREE.MeshStandardMaterial({color:this.weaponId==="shotgun"?0x604b36:0x343a34,roughness:.9});
    const add=(geo,mat,pos,rot)=>{const m=new THREE.Mesh(geo,mat);m.position.set(...pos);if(rot)m.rotation.set(...rot);m.castShadow=true;rig.add(m);return m;};
    const long=(this.weaponId==="shotgun"||this.weaponId==="marksman") ? .78 : .52;
    add(new THREE.BoxGeometry(this.weaponId==="pistol" ? .14 : .18,.15,long),metal,[0,0,0]);
    add(new THREE.CylinderGeometry(this.weaponId==="shotgun" ? .045 : .025,this.weaponId==="shotgun"?.045:.025,this.weaponId==="shotgun" ? .52 : .32,8),dark,[0,.02,-(long*.55)], [Math.PI/2,0,0]);
    add(new THREE.BoxGeometry(.095,.2,.13),dark,[0,-.15,.06],[-.18,0,0]);
    if(this.weaponId!=="pistol")add(new THREE.BoxGeometry(.09,.2,.14),wood,[0,-.13,.02]);
    if(this.weaponId==="marksman")add(new THREE.CylinderGeometry(.035,.035,.28,10),dark,[0,.13,-.1],[Math.PI/2,0,0]);
    if(this.weaponId==="shotgun")add(new THREE.BoxGeometry(.13,.1,.2),wood,[0,-.1,.24]);
    this.weaponMaterials=[metal,dark,wood];this.weaponKick=0;
  }
  spawn(position,type="stalker"){
    if(this.disposed)return null;const cfg=ENEMY_TYPES[type]||ENEMY_TYPES.stalker,group=new THREE.Group(),s=cfg.scale;
    const skin=new THREE.MeshStandardMaterial({color:cfg.body,roughness:.96,metalness:.01});
    const hide=new THREE.MeshStandardMaterial({color:cfg.head,roughness:.9,metalness:.02});
    const shadow=new THREE.MeshStandardMaterial({color:0x20251f,roughness:1});
    const sick=new THREE.MeshStandardMaterial({color:0x89916a,roughness:.55,emissive:0x252d17,emissiveIntensity:.35});
    const make=(geo,mat,pos,scale,rot)=>{const m=new THREE.Mesh(geo,mat);m.position.set(...pos);if(scale)m.scale.set(...scale);if(rot)m.rotation.set(...rot);m.castShadow=true;m.receiveShadow=false;m.userData.enemyRoot=group;group.add(m);return m;};
    const crawler=type==="crawler",wide=type==="brute"?1.22:type==="mutant"?1.08:1;
    const body=make(new THREE.SphereGeometry(.34*s,10,8),skin,[0,crawler?.48*s:.82*s,0],[wide, crawler?.78:1.42, .72]);
    make(new THREE.SphereGeometry(.29*s,9,7),hide,[0,crawler?.68*s:1.04*s,-.11*s],[1.08,.88,.82]);
    make(new THREE.CylinderGeometry(.12*s,.17*s,.22*s,7),skin,[0,crawler?.83*s:1.22*s,-.06*s],null,[.16,0,0]);
    const head=make(new THREE.SphereGeometry(.205*s,10,8),hide,[0,crawler?.91*s:1.43*s,-.14*s],[.94,1.12,.9]);
    make(new THREE.SphereGeometry(.14*s,8,6),shadow,[0,crawler?.84*s:1.35*s,-.29*s],[.95,.55,.55]);
    for(const side of [-1,1]){
      make(new THREE.SphereGeometry(.055*s,7,5),sick,[side*.105*s,crawler?.94*s:1.47*s,-.31*s],[1,.8,.55]);
      make(new THREE.SphereGeometry(.13*s,8,6),skin,[side*.31*s,crawler?.61*s:1.03*s,0],[1.2,1.18,1.05]);
      if(type==="brute")make(new THREE.SphereGeometry(.22*s,8,6),hide,[side*.39*s,1.13*s,.01],[1.25,1.08,1.15]);
    }
    const limbs=[],armLength=crawler?.32:.52,legLength=crawler?.3:.48;
    for(const side of [-1,1])for(let row=0;row<2;row++){
      const pivot=new THREE.Group();pivot.position.set(side*(row===0?.27:.16)*s,crawler?(row===0?.54:.28)*s:(row===0?.91:.43)*s,row===0?-.015:.02);group.add(pivot);
      const len=row===0?armLength:legLength,thick=(type==="brute"?.13:.085)*s;
      const limb=new THREE.Mesh(new THREE.CylinderGeometry(thick*.9,thick,len,7,1),skin);limb.position.y=-len*.48;limb.castShadow=true;limb.userData.enemyRoot=group;pivot.add(limb);
      if(row===0){const joint=new THREE.Mesh(new THREE.SphereGeometry(thick*1.12,7,5),hide);joint.position.y=-len*.83;joint.castShadow=true;joint.userData.enemyRoot=group;pivot.add(joint);
        for(let claw=0;claw<2;claw++){const tip=new THREE.Mesh(new THREE.ConeGeometry(.025*s,.13*s,5),shadow);tip.position.set((claw-.5)*.065*s,-len*.98,-.025*s);tip.rotation.x=Math.PI;tip.castShadow=true;tip.userData.enemyRoot=group;pivot.add(tip);}
      }
      limbs.push({pivot,side,row});
    }
    if(type==="mutant"||type==="brute"){
      const spine=make(new THREE.ConeGeometry(.09*s,.32*s,6),shadow,[0,1.02*s,.22*s],[1,1.25,1],[Math.PI,0,0]);
      spine.rotation.x=Math.PI;
    }
    group.position.copy(position);this.scene.add(group);
    const enemy={group,body,head,limbs,hp:cfg.hp,maxHp:cfg.hp,speed:cfg.speed,damage:cfg.damage,range:cfg.range,attackCd:cfg.attack,attackTimer:rand(.3,1.1),alert:false,dead:false,type,phase:rand(0,Math.PI*2),stun:0,attackWindup:0,walkBlend:0,corpseTimer:0,lastVocalAt:-10};
    this.enemies.push(enemy);return enemy;
  }
  _validSpawn(x,z,minDistance=18,maxDistance=46){
    const dx=x-this.player.position.x,dz=z-this.player.position.z,d2=dx*dx+dz*dz;
    if(d2<minDistance*minDistance||d2>maxDistance*maxDistance||Math.abs(x)>125||Math.abs(z)>125)return false;
    return !this.world?.collides?.({x,y:0,z},.65,1.9);
  }
  _randomPosition(minDistance=18,maxDistance=46){
    for(let i=0;i<36;i++){const a=rand(0,Math.PI*2),r=rand(minDistance,maxDistance),x=this.player.position.x+Math.cos(a)*r,z=this.player.position.z+Math.sin(a)*r;if(this._validSpawn(x,z,minDistance,maxDistance))return new THREE.Vector3(x,0,z);}
    return null;
  }
  spawnRandom(type){
    const p=this._randomPosition();if(!p)return null;
    const pool=type?[type]:["stalker","stalker","mutant","crawler","brute"],chosen=type||pool[Math.floor(Math.random()*pool.length)];
    return this.spawn(p,chosen);
  }
  spawnPatrol(center,count=3,radius=12){const made=[];for(let i=0;i<count;i++){const p=center.clone();const a=Math.PI*2*i/count+rand(-.25,.25),r=radius+rand(-2,3);p.x+=Math.cos(a)*r;p.z+=Math.sin(a)*r;if(this._validSpawn(p.x,p.z,5,55))made.push(this.spawn(p,i===count-1?"mutant":"stalker"));}return made;}
  _spawnPickup(){
    const p=this._randomPosition(12,35);if(!p)return;
    const ids=["smg","shotgun","marksman"],id=ids[Math.floor(Math.random()*ids.length)],group=new THREE.Group();
    const mat=new THREE.MeshStandardMaterial({color:WEAPONS[id].color,metalness:.45,roughness:.5}),mesh=new THREE.Mesh(new THREE.BoxGeometry(.42,.13,.72),mat);mesh.position.y=.35;mesh.rotation.y=rand(0,Math.PI);mesh.castShadow=true;group.add(mesh);
    const glow=new THREE.PointLight(0x9cae78,.55,3);glow.position.y=.65;group.add(glow);group.position.copy(p);this.scene.add(group);this.pickups.push({group,id,phase:rand(0,6)});
  }
  fire(){
    if(this.disposed||this.gameState.health<=0||this.reloadLeft>0||this.cooldown>0)return false;
    const data=WEAPONS[this.weaponId],ammo=this.weapons[this.weaponId];if(ammo.mag<=0){this.audio?.playInteraction(false);return false;}
    ammo.mag--;this.cooldown=data.rate;this.stats.shots++;this.camera.getWorldDirection(this.direction);this.origin.setFromMatrixPosition(this.camera.matrixWorld);
    let hitAny=false,hitEnemyType="stalker";
    for(let pellet=0;pellet<data.pellets;pellet++){
      this.tmp2.copy(this.direction);if(!this.player.aiming){this.tmp2.x+=rand(-data.spread,data.spread);this.tmp2.y+=rand(-data.spread,data.spread);this.tmp2.normalize();}
      this.raycaster.set(this.origin,this.tmp2);this.raycaster.far=data.range;const meshes=[];
      for(const e of this.enemies)if(e.hp>0)meshes.push(e.body,e.head);
      const hits=this.raycaster.intersectObjects(meshes,false);if(!hits.length)continue;
      const root=hits[0].object.userData.enemyRoot,enemy=this.enemies.find(e=>e.group===root);if(!enemy||enemy.hp<=0)continue;
      enemy.hp=Math.max(0,enemy.hp-data.damage);enemy.alert=true;enemy.stun=Math.max(enemy.stun,.12);if(this.elapsed-enemy.lastVocalAt>.32){this.audio?.playEnemyReact?.(enemy.type,enemy.hp<=0);enemy.lastVocalAt=this.elapsed;}this.stats.hits++;hitAny=true;hitEnemyType=enemy.type;this.hitMarkerValue=.12;this.ui.hitMarker?.();
      if(enemy.hp===0){enemy.dead=true;this.audio?.playEnemyDeath?.(enemy.type);this.stats.kills++;this.killMarkerValue=.25;this.ui.killMarker?.();}
    }
    if(hitAny)this.audio?.playEnemyImpact?.(hitEnemyType);
    this.shakeValue=Math.min(1,this.shakeValue+data.recoil);this.weaponKick=Math.min(.18,(this.weaponKick||0)+data.recoil);this.audio?.playWeaponShot?.(this.weaponId);this._updateHud();return true;
  }
  reload(){if(this.disposed||this.reloadLeft>0)return false;const a=this.weapons[this.weaponId],d=WEAPONS[this.weaponId],need=d.magSize-a.mag;if(need<=0||a.reserve<=0)return false;this.reloadLeft=d.reload;this._reloadPending=Math.min(need,a.reserve);this.audio?.playReload?.(this.weaponId);this._updateHud();return true;}
  switchWeapon(){
    const ids=Object.keys(WEAPONS),start=ids.indexOf(this.weaponId);let next=this.weaponId;
    for(let i=1;i<=ids.length;i++){const candidate=ids[(start+i)%ids.length];if(this.weapons[candidate].unlocked){next=candidate;break;}}
    if(next===this.weaponId)return next;this.weaponId=next;this.reloadLeft=0;this.audio?.playWeaponSwitch?.();this._setWeaponVisual();this._updateHud();this.ui.weaponChanged?.(this.weaponId);return next;
  }
  addAmmo(amount,weapon=this.weaponId){if(!this.weapons[weapon])return false;this.weapons[weapon].reserve+=Math.max(0,Math.floor(amount));this._updateHud();return true;}
  _collectPickups(step){
    for(let i=this.pickups.length-1;i>=0;i--){const p=this.pickups[i];p.phase+=step;p.group.rotation.y+=step*.65;p.group.position.y=.12+Math.sin(p.phase*2)*.08;
      if(p.group.position.distanceToSquared(this.player.position)<2.5){const w=this.weapons[p.id];w.unlocked=true;const d=WEAPONS[p.id];w.mag=Math.max(w.mag,d.magSize);w.reserve+=d.reserve;this.ui.weaponFound?.(d.name);this.scene.remove(p.group);p.group.traverse(o=>{o.geometry?.dispose();if(o.material)o.material.dispose();});this.pickups.splice(i,1);}
    }
  }
  _animateEnemy(e,dt,dist){
    e.phase+=dt*(e.speed*2.7);const moving=e.hp>0&&dist>.9?1:0;e.walkBlend+=(moving-e.walkBlend)*Math.min(1,dt*7);
    e.attackWindup=Math.max(0,(e.attackWindup||0)-dt);
    const swing=Math.sin(e.phase)*.58*e.walkBlend,heavy=e.type==="brute" ? .65 : 1,attackPose=e.attackWindup>0?Math.sin((1-e.attackWindup/.24)*Math.PI):0;
    e.limbs.forEach(l=>{l.pivot.rotation.x=swing*(l.row===0?-1:1)*heavy+(l.row===0?attackPose*.72:0);});
    e.body.rotation.z=Math.sin(e.phase*.5)*.035*e.walkBlend;e.head.rotation.y=Math.sin(e.phase*.35)*.12;
    if(e.stun>0){e.stun=Math.max(0,e.stun-dt);e.body.rotation.x=-.22;}
    else e.body.rotation.x=Math.sin(e.phase*.7)*.035;
    if(e.hp<=0){e.corpseTimer+=dt;e.group.rotation.z+=(e.type==="crawler"?-.9:.65)*dt*3;e.group.position.y=Math.max(-.55,e.group.position.y-dt*.8);}
  }
  update(dt,input={}){
    if(this.disposed)return;const step=Math.max(0,Math.min(.05,dt));this.elapsed+=step;
    this.cooldown=Math.max(0,this.cooldown-step);this.shakeValue=Math.max(0,this.shakeValue-step*2.8);this.hitMarkerValue=Math.max(0,this.hitMarkerValue-step);this.killMarkerValue=Math.max(0,this.killMarkerValue-step);
    if(input.fire)this.fire();if(input.reloadPressed)this.reload();if(input.swapPressed)this.switchWeapon();
    if(this.reloadLeft>0){this.reloadLeft=Math.max(0,this.reloadLeft-step);if(this.reloadLeft===0){const a=this.weapons[this.weaponId];a.mag+=this._reloadPending;a.reserve-=this._reloadPending;this._reloadPending=0;this._updateHud();}}
    this.weaponKick=Math.max(0,(this.weaponKick||0)-step*.8);if(this.player.weapon){this.player.weapon.position.z=-.55+this.weaponKick*.7;this.player.weapon.rotation.x=-this.weaponKick*.55;}
    if(this.gameState.health<=0)return;
    this._collectPickups(step);
    this.spawnTimer-=step;if(this.spawnTimer<=0){if(this.enemyCount<8&&this.gameState.health>0)this.spawnRandom();this.spawnTimer=rand(10,17);}
    this.pickupTimer-=step;if(this.pickupTimer<=0){if(this.pickups.length<3)this._spawnPickup();this.pickupTimer=rand(24,38);}
    const p=this.player.position;
    for(let i=this.enemies.length-1;i>=0;i--){const e=this.enemies[i];
      const dist=e.group.position.distanceTo(p);this._animateEnemy(e,step,dist);if(e.hp<=0){if(e.corpseTimer>12){this.scene.remove(e.group);e.group.traverse(o=>{if(o.geometry)o.geometry.dispose();if(o.material)o.material.dispose();});this.enemies.splice(i,1);}continue;}
      this.tmp.subVectors(p,e.group.position);this.tmp.y=0;
      if(dist>54)continue;
      if(dist<e.range){e.attackTimer-=step;if(e.attackTimer<=0){this.gameState.health=Math.max(0,this.gameState.health-e.damage);this.audio?.playEnemyAttack?.(e.type);e.attackWindup=.24;e.attackTimer=e.attackCd;this.ui.hurt?.();if(this.gameState.health===0)this.ui.playerDied?.();}}
      else if(dist>.85){this.tmp.normalize();const speed=e.speed*(dist>16?1.12:1),nx=e.group.position.x+this.tmp.x*speed*step,nz=e.group.position.z+this.tmp.z*speed*step;if(!this.world?.collides?.({x:nx,y:0,z:nz},.38*ENEMY_TYPES[e.type].scale,1.7*ENEMY_TYPES[e.type].scale))e.group.position.set(nx,e.group.position.y,nz);}
      e.group.lookAt(p.x,e.group.position.y,p.z);
    }
  }
  applyCameraShake(camera,dt){if(!camera||this.shakeValue<=0)return;camera.rotation.z=Math.sin(performance.now()*.045)*this.shakeValue*.018;}
  shake(amount=.2){this.shakeValue=Math.max(this.shakeValue,amount);}
  serialize(){return {version:2,weaponId:this.weaponId,weapons:JSON.parse(JSON.stringify(this.weapons)),stats:{...this.stats},enemies:this.enemies.map(e=>({type:e.type,hp:e.hp,position:e.group.position.toArray(),dead:e.dead})),pickups:this.pickups.map(p=>({id:p.id,position:p.group.position.toArray()}))};}
  deserialize(data){
    if(!data||![1,2].includes(data.version))return false;this.clear();this.weaponId=WEAPONS[data.weaponId]?data.weaponId:"pistol";
    for(const id of Object.keys(WEAPONS)){const d=data.weapons?.[id];if(d){this.weapons[id].mag=clamp(Math.floor(d.mag||0),0,WEAPONS[id].magSize);this.weapons[id].reserve=clamp(Math.floor(d.reserve||0),0,999);this.weapons[id].unlocked=id==="pistol"||id==="rifle"||!!d.unlocked;}}
    this.stats={shots:Math.max(0,data.stats?.shots||0),hits:Math.max(0,data.stats?.hits||0),kills:Math.max(0,data.stats?.kills||0)};
    if(Array.isArray(data.enemies))for(const item of data.enemies){const e=this.spawn(new THREE.Vector3().fromArray(item.position||[0,0,0]),item.type);if(e){e.hp=clamp(item.hp||0,0,e.maxHp);e.dead=e.hp<=0;}}
    if(Array.isArray(data.pickups))for(const item of data.pickups){const p=new THREE.Vector3().fromArray(item.position||[0,0,0]);const id=WEAPONS[item.id]?item.id:null;if(id){const group=new THREE.Group(),mat=new THREE.MeshStandardMaterial({color:WEAPONS[id].color});const mesh=new THREE.Mesh(new THREE.BoxGeometry(.42,.13,.72),mat);mesh.position.y=.35;group.add(mesh);group.position.copy(p);this.scene.add(group);this.pickups.push({group,id,phase:0});}}
    this._setWeaponVisual();this._updateHud();return true;
  }
  clear(){for(const e of this.enemies){this.scene.remove(e.group);e.group.traverse(o=>{if(o.geometry)o.geometry.dispose();if(o.material)o.material.dispose();});}for(const p of this.pickups){this.scene.remove(p.group);p.group.traverse(o=>{if(o.geometry)o.geometry.dispose();if(o.material)o.material.dispose();});}this.enemies.length=0;this.pickups.length=0;}
  dispose(){if(this.disposed)return;this.clear();this.weaponMaterials?.forEach(m=>m.dispose());this.disposed=true;}
}
