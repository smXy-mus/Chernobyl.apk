import * as THREE from "../../lib/three.module.js";

const UP=new THREE.Vector3(0,1,0);
const _worldPos=new THREE.Vector3();
const _offset=new THREE.Vector3();
const _eye=new THREE.Vector3();
const _targetCenter=new THREE.Vector3();
const _rayDirection=new THREE.Vector3();
const _targetBounds=new THREE.Box3();
const _sphereCenter=new THREE.Vector3();
const _closestPoint=new THREE.Vector3();
function segmentIntersectsAabb(origin,direction,distance,min,max){
  let near=0,far=distance-.08,a,b;
  if(Math.abs(direction.x)<1e-8){if(origin.x<min[0]||origin.x>max[0])return false;}
  else{a=(min[0]-origin.x)/direction.x;b=(max[0]-origin.x)/direction.x;if(a>b){const swap=a;a=b;b=swap;}near=Math.max(near,a);far=Math.min(far,b);if(near>far)return false;}
  if(Math.abs(direction.y)<1e-8){if(origin.y<min[1]||origin.y>max[1])return false;}
  else{a=(min[1]-origin.y)/direction.y;b=(max[1]-origin.y)/direction.y;if(a>b){const swap=a;a=b;b=swap;}near=Math.max(near,a);far=Math.min(far,b);if(near>far)return false;}
  if(Math.abs(direction.z)<1e-8){if(origin.z<min[2]||origin.z>max[2])return false;}
  else{a=(min[2]-origin.z)/direction.z;b=(max[2]-origin.z)/direction.z;if(a>b){const swap=a;a=b;b=swap;}near=Math.max(near,a);far=Math.min(far,b);if(near>far)return false;}
  return far>=0&&near<distance-.08;
}



export class EnvironmentalInteractions {
  constructor({scene,world=null,notify=()=>{}}){
    this.scene=scene;this.world=world;this.notify=notify;this.shards=[];this.shardMaterial=null;this.disposed=false;
    this.glassBroken=false;this.signToppled=false;this.doorOpen=false;this.cabinetOpen=false;this.alleyLightOn=false;this.alleyLightLevel=0;
    this.root=new THREE.Group();this.root.name="environmental-interactions";scene.add(this.root);
    this._buildGlass();
    this._buildRoadSign();
    this._buildDoor();
    this._buildCabinet();
    this._buildAlleySwitch();
    this.interactionCandidates=[this.glass,this.signPivot,this.doorPivot,this.cabinetPivot,this.switchPivot];
  }
  _buildGlass(){
    const frameMat=new THREE.MeshStandardMaterial({color:0x555b56,metalness:.45,roughness:.72});
    const glassMat=new THREE.MeshStandardMaterial({color:0x78918e,transparent:true,opacity:.38,roughness:.12,metalness:.08,side:THREE.DoubleSide});
    const frame=new THREE.Group();frame.position.set(-2.2,0,-2.4);frame.name="interactive-window-frame";this.root.add(frame);
    const postGeo=new THREE.BoxGeometry(.09,2.4,.09),railGeo=new THREE.BoxGeometry(1.55,.09,.09);
    for(const x of [-.78,.78]){const p=new THREE.Mesh(postGeo,frameMat);p.position.set(x,1.2,0);frame.add(p);}
    for(const y of [.08,2.32]){const r=new THREE.Mesh(railGeo,frameMat);r.position.set(0,y,0);frame.add(r);}
    this.glass=new THREE.Mesh(new THREE.PlaneGeometry(1.48,2.16,1,1),glassMat);
    this.glass.position.set(-2.2,1.2,-2.4);this.glass.name="interactive-window-glass";this.root.add(this.glass);
    this.glass.userData.environmentAction="break-glass";
    this.glassCollider=this.world?.addCollider({type:"aabb",id:"interactive-window-glass",min:[-2.96,.12,-2.46],max:[-1.44,2.28,-2.34]})||null;
  }
  _buildRoadSign(){
    const metal=new THREE.MeshStandardMaterial({color:0x666b63,metalness:.62,roughness:.7});
    const signMat=new THREE.MeshStandardMaterial({color:0x777b70,metalness:.25,roughness:.85});
    this.signPivot=new THREE.Group();this.signPivot.position.set(2.4,0,-5.2);this.signPivot.name="interactive-road-sign";this.root.add(this.signPivot);
    const pole=new THREE.Mesh(new THREE.CylinderGeometry(.045,.06,2.05,8),metal);pole.position.y=1.025;pole.castShadow=true;this.signPivot.add(pole);
    const plate=new THREE.Mesh(new THREE.BoxGeometry(.82,.62,.07),signMat);plate.position.set(0,1.75,0);plate.castShadow=true;this.signPivot.add(plate);
    const stripe=new THREE.Mesh(new THREE.BoxGeometry(.58,.07,.012),new THREE.MeshBasicMaterial({color:0xb8b7a4}));stripe.position.set(0,1.75,.041);this.signPivot.add(stripe);
    this.signPivot.userData.environmentAction="topple-sign";
    this.signVelocity=0;this.signSettled=false;
    this.signCollider=this.world?.addCollider({type:"aabb",id:"interactive-road-sign",min:[2.28,0,-5.32],max:[2.52,2.1,-5.08]})||null;
  }
  _buildDoor(){
    const frameMat=new THREE.MeshStandardMaterial({color:0x55584f,metalness:.18,roughness:.88});
    const doorMat=new THREE.MeshStandardMaterial({color:0x494b43,roughness:.94});
    const frame=new THREE.Group();frame.position.set(-5.4,0,-4.5);frame.name="interactive-service-door-frame";this.root.add(frame);
    for(const x of [0,1.2]){const post=new THREE.Mesh(new THREE.BoxGeometry(.1,2.25,.14),frameMat);post.position.set(x,1.125,0);frame.add(post);}
    const lintel=new THREE.Mesh(new THREE.BoxGeometry(1.3,.12,.14),frameMat);lintel.position.set(.6,2.2,0);frame.add(lintel);
    this.doorPivot=new THREE.Group();this.doorPivot.position.set(-5.35,0,-4.5);this.doorPivot.name="interactive-service-door";this.root.add(this.doorPivot);
    const panel=new THREE.Mesh(new THREE.BoxGeometry(1.12,2.12,.09),doorMat);panel.position.set(.56,1.06,0);this.doorPivot.add(panel);
    const handle=new THREE.Mesh(new THREE.SphereGeometry(.055,8,6),frameMat);handle.position.set(1.0,1.02,.08);this.doorPivot.add(handle);
    this.doorPivot.userData.environmentAction="open-door";this.doorAngle=0;
    this.doorFrameColliders=[
      this.world?.addCollider({type:"aabb",id:"interactive-service-door-frame-left",min:[-5.46,0,-4.58],max:[-5.34,2.25,-4.42]})||null,
      this.world?.addCollider({type:"aabb",id:"interactive-service-door-frame-right",min:[-4.26,0,-4.58],max:[-4.14,2.25,-4.42]})||null,
      this.world?.addCollider({type:"aabb",id:"interactive-service-door-frame-lintel",min:[-6.05,2.14,-4.58],max:[-4.75,2.26,-4.42]})||null
    ].filter(Boolean);
    this.doorCollider=this.world?.addCollider({type:"aabb",id:"interactive-service-door",min:[-5.42,0,-4.58],max:[-4.18,2.12,-4.42]})||null;
  }
  _buildCabinet(){
    const bodyMat=new THREE.MeshStandardMaterial({color:0x55594f,metalness:.28,roughness:.82});
    const doorMat=new THREE.MeshStandardMaterial({color:0x77796b,metalness:.42,roughness:.68});
    const root=new THREE.Group();root.position.set(6.5,0,-19.2);root.name="interactive-electrical-cabinet";this.root.add(root);
    const body=new THREE.Mesh(new THREE.BoxGeometry(.92,1.42,.48),bodyMat);body.position.y=.71;root.add(body);
    this.cabinetPivot=new THREE.Group();this.cabinetPivot.position.set(-.45,0,.255);this.cabinetPivot.name="interactive-electrical-cabinet-door";root.add(this.cabinetPivot);
    const panel=new THREE.Mesh(new THREE.BoxGeometry(.84,1.34,.055),doorMat);panel.position.set(.42,.71,0);this.cabinetPivot.add(panel);
    const handle=new THREE.Mesh(new THREE.BoxGeometry(.045,.2,.07),bodyMat);handle.position.set(.76,.7,.045);this.cabinetPivot.add(handle);
    this.cabinetPivot.userData.environmentAction="open-cabinet";this.cabinetAngle=0;
    this.cabinetBodyCollider=this.world?.addCollider({type:"aabb",id:"interactive-electrical-cabinet-body",min:[6.02,0,-19.48],max:[6.98,1.42,-18.98]})||null;
    this.cabinetDoorCollider=this.world?.addCollider({type:"aabb",id:"interactive-electrical-cabinet-door",min:[6.02,0,-18.98],max:[6.98,1.42,-18.89]})||null;
  }
  _buildAlleySwitch(){
    const metal=new THREE.MeshStandardMaterial({color:0x50564e,metalness:.48,roughness:.78});
    const casing=new THREE.MeshStandardMaterial({color:0x77776a,metalness:.18,roughness:.9});
    this.switchPivot=new THREE.Group();this.switchPivot.position.set(9,0,-20.5);this.switchPivot.name="interactive-alley-light-switch";this.root.add(this.switchPivot);
    const post=new THREE.Mesh(new THREE.BoxGeometry(.2,1.35,.2),metal);post.position.y=.675;this.switchPivot.add(post);
    const box=new THREE.Mesh(new THREE.BoxGeometry(.48,.58,.2),casing);box.position.set(0,1.12,.08);this.switchPivot.add(box);
    this.switchLever=new THREE.Mesh(new THREE.BoxGeometry(.07,.28,.08),metal);this.switchLever.position.set(0,1.1,.205);this.switchLever.rotation.x=-.25;this.switchPivot.add(this.switchLever);
    this.switchPivot.userData.environmentAction="toggle-alley-light";
    this.alleyBulb=new THREE.Mesh(new THREE.SphereGeometry(.11,8,6),new THREE.MeshStandardMaterial({color:0xd9c69a,emissive:0xffc878,emissiveIntensity:.04,roughness:.4}));
    this.alleyBulb.position.set(9,3.15,-20.5);this.root.add(this.alleyBulb);
    this.alleyLight=new THREE.PointLight(0xffc987,0,10,2);this.alleyLight.position.copy(this.alleyBulb.position);this.root.add(this.alleyLight);
    this.switchCollider=this.world?.addCollider({type:"aabb",id:"interactive-alley-light-switch",min:[8.72,0,-20.75],max:[9.28,1.42,-20.25]})||null;
  }
  _findTarget(player){
    if(this.disposed||!player)return null;
    let target=null,dist=2.7;
    const candidates=this.interactionCandidates;
    for(let i=0;i<candidates.length;i++){
      const obj=candidates[i];if((obj===this.glass&&this.glassBroken)||(obj===this.signPivot&&this.signToppled)||(obj===this.doorPivot&&this.doorOpen)||(obj===this.cabinetPivot&&this.cabinetOpen))continue;
      obj.getWorldPosition(_worldPos);_offset.copy(_worldPos).sub(player.position);_offset.y=0;
      const d=_offset.length();
      if(d>=dist||d<=.001||player.forward.dot(_offset.normalize())<=.25)continue;
      if(!this._hasLineOfSight(player,obj))continue;
      target=obj;dist=d;
    }
    return target;
  }
  _hasLineOfSight(player,target){
    if(!this.scene||!target)return false;
    if(player.camera&&typeof player.camera.getWorldPosition==="function")player.camera.getWorldPosition(_eye);
    else _eye.copy(player.position).addScaledVector(UP,1.35);
    _targetBounds.setFromObject(target);
    _targetBounds.clampPoint(_eye,_targetCenter);
    _rayDirection.copy(_targetCenter).sub(_eye);
    const distance=_rayDirection.length();
    if(distance<=.001)return false;
    _rayDirection.multiplyScalar(1/distance);
    const targetCollider=target===this.glass?this.glassCollider:
      target===this.signPivot?this.signCollider:
      target===this.doorPivot?this.doorCollider:
      target===this.cabinetPivot?this.cabinetDoorCollider:this.switchCollider;
    const colliders=this.world?.getCollisionCandidates?this.world.getCollisionCandidates(player.position.x,player.position.z):(this.world?.colliders||[]);
    for(let i=0;i<colliders.length;i++){
      const collider=colliders[i];
      if(collider===targetCollider||(target===this.cabinetPivot&&collider===this.cabinetBodyCollider))continue;
      if(collider.type==="aabb"&&segmentIntersectsAabb(_eye,_rayDirection,distance,collider.min,collider.max))return false;
      if(collider.type==="sphere"){
        _sphereCenter.set(collider.center[0],collider.center[1],collider.center[2]);
        _offset.copy(_sphereCenter).sub(_eye);
        const along=_offset.dot(_rayDirection);
        if(along>=0&&along<distance-.08){
          _closestPoint.copy(_eye).addScaledVector(_rayDirection,along);
          const radius=collider.radius;
          if(_closestPoint.distanceToSquared(_sphereCenter)<radius*radius)return false;
        }
      }
    }
    return true;
  }
  getPrompt(player){
    const target=this._findTarget(player);
    if(!target)return "";
    if(target===this.glass)return "E · РАЗБИТЬ СТЕКЛО";
    if(target===this.signPivot)return "E · ОПРОКИНУТЬ ЗНАК";
    if(target===this.doorPivot)return "E · ОТКРЫТЬ ДВЕРЬ";
    if(target===this.cabinetPivot)return "E · ОТКРЫТЬ ЩИТОК";
    return this.alleyLightOn?"E · ВЫКЛЮЧИТЬ СВЕТ":"E · ВКЛЮЧИТЬ СВЕТ";
  }
  interact(player){
    const target=this._findTarget(player);
    if(!target)return false;
    if(target===this.glass){
      this.glassBroken=true;this.glass.visible=false;if(this.glassCollider&&this.world?.removeCollider(this.glassCollider))this.glassCollider=null;
      this._spawnGlassShards(this.glass.position);
      this.notify("Стекло разбито.");
    }else if(target===this.signPivot){
      this.signToppled=true;this.signVelocity=1.9;
      if(this.signCollider&&this.world?.removeCollider(this.signCollider))this.signCollider=null;
      this.signCollider=this.world?.addCollider({type:"aabb",id:"interactive-road-sign-falling",min:[.25,0,-5.34],max:[2.55,2.1,-5.06]})||null;
      this.notify("Дорожный знак расшатан и падает.");
    }else if(target===this.doorPivot){
      this.doorOpen=true;this.notify("Дверь открывается.");
    }else if(target===this.cabinetPivot){
      this.cabinetOpen=true;this.notify("Электрощиток открывается.");
    }else{
      this.alleyLightOn=!this.alleyLightOn;this.switchLever.rotation.x=this.alleyLightOn?0.35:-0.25;this.notify(this.alleyLightOn?"Освещение переулка включено.":"Освещение переулка выключено.");
    }
    return true;
  }
  _spawnGlassShards(position){
    const material=new THREE.MeshStandardMaterial({color:0x9bb7b2,transparent:true,opacity:.72,roughness:.18,metalness:.05});this.shardMaterial=material;
    for(let i=0;i<12;i++){
      const geo=new THREE.BoxGeometry(.07+Math.random()*.1,.09+Math.random()*.14,.018);
      const shard=new THREE.Mesh(geo,material);shard.position.set(position.x+(Math.random()-.5)*1.25,position.y+(Math.random()-.5)*1.8,position.z+.025);
      shard.rotation.set(Math.random()*Math.PI,Math.random()*Math.PI,Math.random()*Math.PI);this.root.add(shard);
      this.shards.push({mesh:shard,vx:(Math.random()-.5)*1.1,vy:.6+Math.random()*1.5,vz:(Math.random()-.5)*.8,life:1.8});
    }
  }
  update(dt){
    if(this.disposed)return;
    const step=Math.min(.05,Math.max(0,dt));
    this.alleyLightLevel+=( (this.alleyLightOn?1.15:0)-this.alleyLightLevel )*Math.min(1,step*4);
    this.alleyLight.intensity=this.alleyLightLevel;
    this.alleyBulb.material.emissiveIntensity=.04+this.alleyLightLevel*1.1;
    if(this.cabinetOpen&&this.cabinetAngle<1.35){this.cabinetAngle=Math.min(1.35,this.cabinetAngle+2.4*step);this.cabinetPivot.rotation.y=this.cabinetAngle;if(this.cabinetAngle>=.9&&this.cabinetDoorCollider&&this.world?.removeCollider(this.cabinetDoorCollider))this.cabinetDoorCollider=null;}
    if(this.doorOpen&&this.doorAngle<1.22){this.doorAngle=Math.min(1.22,this.doorAngle+2.6*step);this.doorPivot.rotation.y=-this.doorAngle;if(this.doorAngle>=.9&&this.doorCollider&&this.world?.removeCollider(this.doorCollider))this.doorCollider=null;}
    if(this.signToppled&&!this.signSettled){
      this.signPivot.rotation.z=Math.min(1.48,this.signPivot.rotation.z+2.8*step);
      if(this.signPivot.rotation.z>=1.48){this.signPivot.rotation.z=1.48;this.signSettled=true;this.signVelocity=0;
        if(this.signCollider&&this.world?.removeCollider(this.signCollider))this.signCollider=null;
        this.signCollider=this.world?.addCollider({type:"aabb",id:"interactive-road-sign-fallen",min:[.25,0,-5.34],max:[2.55,.42,-5.06]})||null;
      }
    }
    for(let i=this.shards.length-1;i>=0;i--){
      const s=this.shards[i];s.life-=step;s.vy-=5.2*step;s.mesh.position.x+=s.vx*step;s.mesh.position.y=Math.max(.035,s.mesh.position.y+s.vy*step);s.mesh.position.z+=s.vz*step;
      s.mesh.rotation.x+=step*2.2;s.mesh.rotation.y+=step*1.7;
      if(s.life<=0){this.root.remove(s.mesh);s.mesh.geometry.dispose();this.shards.splice(i,1);}
    }
    if(this.shards.length===0&&this.shardMaterial){this.shardMaterial.dispose();this.shardMaterial=null;}
  }
  serialize(){return {glassBroken:this.glassBroken,signToppled:this.signToppled,doorOpen:this.doorOpen,cabinetOpen:this.cabinetOpen,alleyLightOn:this.alleyLightOn};}
  deserialize(data){
    if(!data)return;
    if(data.glassBroken){this.glassBroken=true;this.glass.visible=false;if(this.glassCollider&&this.world?.removeCollider(this.glassCollider))this.glassCollider=null;}
    if(data.signToppled){this.signToppled=true;this.signSettled=true;this.signPivot.rotation.z=1.48;
      if(this.signCollider&&this.world?.removeCollider(this.signCollider))this.signCollider=null;
      this.signCollider=this.world?.addCollider({type:"aabb",id:"interactive-road-sign-fallen",min:[.25,0,-5.34],max:[2.55,.42,-5.06]})||null;
    }
    if(data.doorOpen){this.doorOpen=true;if(this.doorCollider&&this.world?.removeCollider(this.doorCollider))this.doorCollider=null;this.doorAngle=1.22;this.doorPivot.rotation.y=-1.22;}
    if(data.cabinetOpen){this.cabinetOpen=true;if(this.cabinetDoorCollider&&this.world?.removeCollider(this.cabinetDoorCollider))this.cabinetDoorCollider=null;this.cabinetAngle=1.35;this.cabinetPivot.rotation.y=1.35;}
    this.alleyLightOn=data.alleyLightOn===true;this.alleyLightLevel=this.alleyLightOn?1.15:0;this.alleyLight.intensity=this.alleyLightLevel;this.alleyBulb.material.emissiveIntensity=.04+this.alleyLightLevel*1.1;this.switchLever.rotation.x=this.alleyLightOn ? 0.35 : -0.25;
  }
  dispose(){
    if(this.disposed)return;this.disposed=true;
    if(this.glassCollider&&this.world?.removeCollider(this.glassCollider))this.glassCollider=null;
    if(this.signCollider&&this.world?.removeCollider(this.signCollider))this.signCollider=null;
    if(this.doorCollider&&this.world?.removeCollider(this.doorCollider))this.doorCollider=null;
    for(const collider of this.doorFrameColliders||[])this.world?.removeCollider(collider);
    this.doorFrameColliders=[];
    if(this.cabinetBodyCollider&&this.world?.removeCollider(this.cabinetBodyCollider))this.cabinetBodyCollider=null;
    if(this.cabinetDoorCollider&&this.world?.removeCollider(this.cabinetDoorCollider))this.cabinetDoorCollider=null;
    if(this.switchCollider&&this.world?.removeCollider(this.switchCollider))this.switchCollider=null;
    this.root.traverse(o=>{if(o.geometry)o.geometry.dispose();if(o.material){const mats=Array.isArray(o.material)?o.material:[o.material];mats.forEach(m=>m.dispose());}});
    if(this.shardMaterial){this.shardMaterial.dispose();this.shardMaterial=null;}
    if(this.root.parent)this.root.parent.remove(this.root);this.shards.length=0;
  }
}
