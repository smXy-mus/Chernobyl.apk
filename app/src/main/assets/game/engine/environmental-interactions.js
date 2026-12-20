import * as THREE from "../../lib/three.module.js";

const UP=new THREE.Vector3(0,1,0);
const _worldPos=new THREE.Vector3();
const _offset=new THREE.Vector3();

export class EnvironmentalInteractions {
  constructor({scene,notify=()=>{}}){
    this.scene=scene;this.notify=notify;this.shards=[];this.disposed=false;
    this.glassBroken=false;this.signToppled=false;
    this.root=new THREE.Group();this.root.name="environmental-interactions";scene.add(this.root);
    this._buildGlass();
    this._buildRoadSign();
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
  }
  interact(player){
    if(this.disposed||!player)return false;
    let target=null,dist=2.7;
    const candidates=[this.glass,this.signPivot];
    for(let i=0;i<candidates.length;i++){
      const obj=candidates[i];if((obj===this.glass&&this.glassBroken)||(obj===this.signPivot&&this.signToppled))continue;
      obj.getWorldPosition(_worldPos);_offset.copy(_worldPos).sub(player.position);_offset.y=0;
      const d=_offset.length();
      if(d<dist&&d>.001&&player.forward.dot(_offset.normalize())>.25){target=obj;dist=d;}
    }
    if(!target)return false;
    if(target===this.glass){
      this.glassBroken=true;this.glass.visible=false;
      this._spawnGlassShards(this.glass.position);
      this.notify("Стекло разбито.");
    }else{
      this.signToppled=true;this.signVelocity=1.9;this.notify("Дорожный знак расшатан и падает.");
    }
    return true;
  }
  _spawnGlassShards(position){
    const material=new THREE.MeshStandardMaterial({color:0x9bb7b2,transparent:true,opacity:.72,roughness:.18,metalness:.05});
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
    if(this.signToppled&&!this.signSettled){
      this.signVelocity-=5.8*step;
      this.signPivot.rotation.z=Math.min(1.48,this.signPivot.rotation.z+this.signVelocity*step);
      if(this.signPivot.rotation.z>=1.48){this.signPivot.rotation.z=1.48;this.signSettled=true;this.signVelocity=0;}
    }
    for(let i=this.shards.length-1;i>=0;i--){
      const s=this.shards[i];s.life-=step;s.vy-=5.2*step;s.mesh.position.x+=s.vx*step;s.mesh.position.y=Math.max(.035,s.mesh.position.y+s.vy*step);s.mesh.position.z+=s.vz*step;
      s.mesh.rotation.x+=step*2.2;s.mesh.rotation.y+=step*1.7;
      if(s.life<=0){this.root.remove(s.mesh);s.mesh.geometry.dispose();this.shards.splice(i,1);}
    }
  }
  serialize(){return {glassBroken:this.glassBroken,signToppled:this.signToppled};}
  deserialize(data){
    if(!data)return;
    if(data.glassBroken){this.glassBroken=true;this.glass.visible=false;}
    if(data.signToppled){this.signToppled=true;this.signSettled=true;this.signPivot.rotation.z=1.48;}
  }
  dispose(){
    if(this.disposed)return;this.disposed=true;
    this.root.traverse(o=>{if(o.geometry)o.geometry.dispose();if(o.material){const mats=Array.isArray(o.material)?o.material:[o.material];mats.forEach(m=>m.dispose());}});
    if(this.root.parent)this.root.parent.remove(this.root);this.shards.length=0;
  }
}
