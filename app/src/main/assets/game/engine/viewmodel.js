import * as THREE from "../../lib/three.module.js";

const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const WEAPON_STYLE={
  pistol:{length:.62,width:.14,height:.14,mag:.19,reload:1.15},
  rifle:{length:1.02,width:.17,height:.17,mag:.28,reload:1.55},
  smg:{length:.78,width:.17,height:.16,mag:.24,reload:1.35},
  shotgun:{length:1.12,width:.16,height:.17,mag:.18,reload:1.8},
  marksman:{length:1.2,width:.16,height:.18,mag:.25,reload:1.7}
};
export class ViewModel {
  constructor({camera,player,quality="low",enabled=true,scale=1}){
    this.camera=camera;this.player=player;this.quality=quality;this.enabled=enabled;this.scale=clamp(Number(scale)||.9,.75,1.2);
    this.root=new THREE.Group();this.root.name="CHERNOBYL_VIEWMODEL_ROOT";this.root.renderOrder=10;this.root.frustumCulled=false;
    this.pivot=new THREE.Group();this.pivot.name="CHERNOBYL_VIEWMODEL_PIVOT";this.root.add(this.pivot);
    this.camera.add(this.root);this.materials=[];this.geometries=[];this.weaponId="";this.weaponParts=null;
    this.time=0;this.kick=0;this.equip=1;this.reloadActive=false;this.reloadClock=0;this.reloadDuration=1.5;this.lastMag=null;this.disposed=false;
    this._makeLighting();this.root.position.set(.2,.24,-.52);this.root.scale.setScalar(this.scale);this.root.visible=this.enabled&&player.weaponVisible!==false;this._setWeapon("pistol");if(this.player.weapon)this.player.weapon.visible=false;
  }
  _material(color,roughness=.72,metalness=.12){
    const m=new THREE.MeshStandardMaterial({color,roughness,metalness});this.materials.push(m);return m;
  }
  _geometry(g){this.geometries.push(g);return g;}
  _makeLighting(){
    const ambient=new THREE.HemisphereLight(0x9ca58e,0x151a17,.72);ambient.name="viewmodel-ambient";
    const key=new THREE.DirectionalLight(0xd5d1b8,1.05);key.position.set(-1.5,2,2);
    this.root.add(ambient,key);
  }
  _mesh(parent,geometry,material,position,rotation){
    const mesh=new THREE.Mesh(this._geometry(geometry),material);mesh.position.set(position[0],position[1],position[2]);
    if(rotation)mesh.rotation.set(rotation[0],rotation[1],rotation[2]);mesh.castShadow=false;mesh.receiveShadow=false;mesh.frustumCulled=false;parent.add(mesh);return mesh;
  }
  _box(parent,mat,size,pos,rot){return this._mesh(parent,new THREE.BoxGeometry(size[0],size[1],size[2]),mat,pos,rot);}
  _cylinder(parent,mat,rTop,rBottom,height,pos,segments=8,rot=[Math.PI/2,0,0]){
    return this._mesh(parent,new THREE.CylinderGeometry(rTop,rBottom,height,segments,1),mat,pos,rot);
  }
  _setWeapon(id){
    if(this.weaponParts){this.pivot.remove(this.weaponParts.group);for(const g of this.geometries)g.dispose();for(const m of this.materials)m.dispose();this.geometries.length=0;this.materials.length=0;}
    this.weaponId=WEAPON_STYLE[id]?id:"pistol";
    const style=WEAPON_STYLE[this.weaponId],low=this.quality==="low",seg=low?7:12;
    const metal=this._material(this.weaponId==="shotgun"?0x514638:0x303833,.42,.62);
    const dark=this._material(0x111713,.86,.08),polymer=this._material(this.weaponId==="shotgun"?0x5b4934:0x252d28,.92,.02);
    const worn=this._material(0x777767,.68,.34),rubber=this._material(0x171b18,.98,0);
    const accent=this._material(0x454d42,.78,.12),glove=this._material(0x292e29,.96,.01);
    const group=new THREE.Group();group.name="viewmodel-"+this.weaponId;this.pivot.add(group);
    const L=style.length,W=style.width,H=style.height;
    const box=(mat,size,pos,rot)=>this._box(group,mat,size,pos,rot);
    // Distinct, layered silhouettes with restrained worn-metal detailing.
    box(metal,[W,H,L*.46],[0,0,-L*.37]);
    box(dark,[W*.96,H*.22,L*.36],[0,H*.59,-L*.39]);
    box(worn,[.012,H*.42,L*.24],[W*.51,0,-L*.38]);
    box(accent,[W*.78,H*.12,L*.28],[0,-H*.54,-L*.37]);
    const barrelLen=this.weaponId==="pistol"?.24:this.weaponId==="shotgun"?.46:.39;
    const barrelR=this.weaponId==="shotgun"?.036:.021;
    this._cylinder(group,dark,barrelR,barrelR,barrelLen,[0,.008,-L*.67-barrelLen*.43],seg);
    this._cylinder(group,worn,barrelR*1.28,barrelR*1.28,.018,[0,.008,-L*.67-barrelLen*.87],seg);
    box(dark,[.035,.035,.07],[0,H*.83,-L*.72]);
    box(worn,[.018,.018,.09],[0,H*.86,-L*.73]);
    // Trigger guard and sculpted grip.
    box(dark,[W*.55,.105,.13],[0,-H*.76,-L*.27]);
    box(polymer,[W*.7,.22,.15],[0,-H*1.34,-L*.18],[-.2,0,0]);
    box(rubber,[W*.73,.025,.13],[0,-H*2.28,-L*.18],[-.2,0,0]);
    box(accent,[.012,.13,.075],[W*.53,-H*1.34,-L*.18],[0,0,-.12]);
    // Magazine is its own part and moves during the reload animation.
    const magazine=new THREE.Group();magazine.position.set(0,-H*.77,-L*.48);group.add(magazine);
    const magWidth=this.weaponId==="pistol"?.062:.102;
    this._box(magazine,polymer,[magWidth,style.mag,this.weaponId==="shotgun"?.105:.14],[0,-style.mag*.52,0]);
    this._box(magazine,dark,[magWidth*.9,.025,.145],[0,-style.mag-.012,0]);
    box(worn,[.035,.025,.12],[W*.62,H*.2,-L*.39]);
    this._cylinder(group,dark,.016,.016,.035,[W*.67,H*.2,-L*.39],seg,[0,0,Math.PI/2]);
    // Top rail, segmented slots and side fasteners.
    box(dark,[.07,.035,L*.32],[0,H*.83,-L*.37]);
    for(let i=0;i<2;i++)box(worn,[.012,.012,.045],[W*.53,H*.28,-L*(.29+i*.105)]);
    if(this.weaponId!=="pistol"){
      box(polymer,[W*1.12,.13,L*.27],[0,-.015,-L*.68]);
      box(rubber,[W*1.15,.025,L*.16],[0,-.015,-L*.77]);
      if(this.weaponId==="rifle"||this.weaponId==="marksman"){
        box(polymer,[.12,.14,L*.3],[0,-.015,L*.02]);
        box(rubber,[.13,.17,.055],[0,-.015,L*.17]);
      }else if(this.weaponId==="shotgun"){
        box(polymer,[.15,.12,.27],[0,-.02,-L*.7]);
        box(worn,[.035,.025,.2],[0,.1,-L*.69]);
        box(dark,[.025,.025,.24],[.1,-.02,-L*.69]);
      }else{
        box(polymer,[.11,.12,.18],[0,-.08,-L*.66]);
        box(rubber,[.12,.035,.13],[0,-.08,-L*.73]);
      }
    }
    if(this.weaponId==="marksman"){
      this._cylinder(group,metal,.052,.052,.18,[0,H*1.12,-L*.42],seg,[0,0,Math.PI/2]);
      this._cylinder(group,dark,.043,.043,.012,[0,H*1.12,-L*.52],seg,[0,0,Math.PI/2]);
      box(polymer,[.12,.08,.28],[0,H*.7,L*.02]);
    }else if(this.weaponId!=="pistol"){
      box(dark,[.055,.075,.09],[0,H*.95,-L*.2]);
    }
    // Instanced low-poly gloves add a held-weapon silhouette with one draw call.
    const gloveGeo=this._geometry(new THREE.SphereGeometry(1,8,6));
    const hands=new THREE.InstancedMesh(gloveGeo,glove,this.weaponId==="pistol"?1:2),handPose=new THREE.Object3D();
    handPose.position.set(W*.82,-H*1.42,-L*.2);handPose.scale.set(.075,.095,.105);handPose.rotation.z=-.18;handPose.updateMatrix();hands.setMatrixAt(0,handPose.matrix);
    if(this.weaponId!=="pistol"){handPose.position.set(-W*.48,-H*.58,-L*.63);handPose.scale.set(.085,.07,.12);handPose.rotation.set(.2,0,0);handPose.updateMatrix();hands.setMatrixAt(1,handPose.matrix);}
    hands.instanceMatrix.needsUpdate=true;group.add(hands);
    this.weaponParts={group,magazine,style};
    this.equip=0;this.reloadActive=false;this.reloadClock=0;this.lastMag=null;
  }
  setEnabled(value){this.enabled=!!value;this.root.visible=this.enabled&&this.player.weaponVisible!==false;}
  setScale(value){this.scale=clamp(Number(value)||1,.75,1.2);this.root.scale.setScalar(this.scale);}
  update(dt,input={},combat){
    if(this.disposed)return;
    const step=clamp(Number(dt)||0,0,.05);this.time+=step;
    const state=combat&&typeof combat.ammoState==="function"?combat.ammoState():null;
    const nextId=combat&&typeof combat.getWeapon==="function"?combat.getWeapon():"pistol";
    if(nextId!==this.weaponId)this._setWeapon(nextId);
    if(state){
      if(this.lastMag!==null&&state.mag<this.lastMag)this.kick=Math.min(.14,this.kick+.075);
      this.lastMag=state.mag;
      if(state.reloading&&!this.reloadActive){this.reloadActive=true;this.reloadClock=0;this.reloadDuration=this.weaponParts.style.reload;}
      if(!state.reloading&&this.reloadActive){this.reloadActive=false;this.reloadClock=this.reloadDuration;}
    }
    if(this.reloadActive)this.reloadClock=Math.min(this.reloadDuration,this.reloadClock+step);
    else this.reloadClock=Math.max(0,this.reloadClock-step*2.6);
    this.kick=Math.max(0,this.kick-step*.75);
    const moving=Math.hypot(input.moveX||0,input.moveY||0)>.12&&this.player.grounded;
    const sprinting=!!this.player.sprinting;
    const motion=this.player.allowMotion!==false;
    const speed=sprinting?15:9;
    const phase=this.time*speed;
    const walk=motion&&moving?1:0;
    const bobX=Math.sin(phase*.5)*(.012+(sprinting ? .009 : 0))*walk;
    const bobY=Math.abs(Math.cos(phase))*(sprinting? .026:.014)*walk;
    const aim=this.player.aiming?1:0;
    const reloadT=this.reloadDuration?clamp(this.reloadClock/this.reloadDuration,0,1):0;
    const reloadWave=this.reloadActive?Math.sin(reloadT*Math.PI):Math.sin(reloadT*Math.PI)*.45;
    const aspect=Math.max(.35,this.camera.aspect||1),depth=aim ? -.43 : -.52,halfWidth=Math.abs(depth)*Math.tan((this.camera.fov||80)*Math.PI/360)*aspect;
    const baseX=aim?halfWidth*.18:clamp(halfWidth*.56,.08,.34),baseY=aim ? .16 : .24,baseZ=depth;
    const targetX=baseX+bobX+(this.reloadActive?-.035*reloadWave:0);
    const idle=motion&&!moving?Math.sin(this.time*1.7)*.004:0;
    const targetY=baseY-bobY+idle-(this.kick*.28)-(this.reloadActive ? .12*reloadWave : 0);
    const targetZ=baseZ+this.kick*.62;
    const equipT=clamp(this.equip+step*4.5,0,1);this.equip=equipT;
    const equipEase=equipT*equipT*(3-2*equipT);
    const targetYWithEquip=targetY-(1-equipEase)*.34;
    const ease=1-Math.exp(-step*12);
    this.root.position.x+=(targetX-this.root.position.x)*ease;
    this.root.position.y+=(targetYWithEquip-this.root.position.y)*ease;
    this.root.position.z+=(targetZ-this.root.position.z)*ease;
    this.root.rotation.set(0,0,0);
    this.pivot.rotation.x=(motion?(moving?Math.sin(phase)*.012:Math.sin(this.time*1.7)*.004):0)+this.kick*.32+(this.reloadActive?-.42*reloadWave:0);
    this.pivot.rotation.y=(motion?Math.sin(phase*.5)*.018*walk:0)+(this.reloadActive ? .08*reloadWave : 0);
    this.pivot.rotation.z=(motion?(moving?Math.cos(phase*.5)*.018:Math.sin(this.time*1.1)*.003):0)+(sprinting?-.035*walk:0);
    if(this.weaponParts){
      const magT=this.reloadActive?reloadWave:0;
      this.weaponParts.magazine.position.y=-this.weaponParts.style.height*.78-.2*magT;
      this.weaponParts.magazine.rotation.x=this.reloadActive?-.16*magT:0;
    }
    this.root.scale.setScalar(this.scale);
    this.root.visible=this.enabled&&this.player.weaponVisible!==false;
    // Combat's legacy rig remains available to its recoil code, but never renders.
    if(this.player.weapon)this.player.weapon.visible=false;
  }
  getDiagnostics(){
    let meshes=0,triangles=0;this.root.traverse(o=>{if(o.isMesh){meshes++;const p=o.geometry?.getAttribute("position");const idx=o.geometry?.index;triangles+=idx?idx.count/3:(p?p.count/3:0);}});
    return {enabled:this.enabled,visible:this.root.visible,weapon:this.weaponId,meshes,triangles,attached:this.root.parent===this.camera,disposed:this.disposed};
  }
  dispose(){
    if(this.disposed)return;this.camera.remove(this.root);
    for(const g of this.geometries)g.dispose();for(const m of this.materials)m.dispose();
    this.geometries.length=0;this.materials.length=0;this.weaponParts=null;this.disposed=true;
  }
}
