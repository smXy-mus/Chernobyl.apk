import * as THREE from "../../../lib/three.module.js";
const V3=new THREE.Vector3(),BOX=new THREE.Box3(),SPHERE=new THREE.Sphere();
const LOD_HIGH=0,LOD_MID=1,LOD_FAR=2;
function makeMaterial(color,roughness=1){return new THREE.MeshStandardMaterial({color,roughness,metalness:0.02});}
export class World {
  constructor({scene,renderer,assetRuntime=window.AssetRuntime,manifest=window.ASSET_MANIFEST}){
    this.scene=scene;this.renderer=renderer;this.runtime=assetRuntime;this.manifest=manifest||{zones:[]};this.zones=new Map();this.activeZone=null;
    this.colliders=[];this.grid=new Map();this.gridSize=8;this.candidateBuffer=[];this.lodObjects=[];this.pools=new Map();this.instanced=[];this.elapsed=0;
    this.ambient=new THREE.HemisphereLight(0x9ca99b,0x262b25,1.05);scene.add(this.ambient);
    this.sun=new THREE.DirectionalLight(0xc3c6b6,1.45);this.sun.castShadow=true;this.sun.shadow.mapSize.set(1024,1024);this.sun.shadow.camera.near=1;this.sun.shadow.camera.far=48;this.sun.shadow.camera.left=-18;this.sun.shadow.camera.right=18;this.sun.shadow.camera.top=18;this.sun.shadow.camera.bottom=-18;this.sun.shadow.bias=-0.00025;scene.add(this.sun);scene.add(this.sun.target);
    this.scene.fog=new THREE.FogExp2(0x697267,0.022);
    this.environmentLights=[];
    this._buildProceduralZone();
  }
  _buildProceduralZone(){
    const ground=new THREE.Mesh(new THREE.PlaneGeometry(220,220),makeMaterial(0x333a32));ground.rotation.x=-Math.PI/2;ground.receiveShadow=true;ground.position.y=-0.04;this.scene.add(ground);
    const road=new THREE.Mesh(new THREE.PlaneGeometry(7,150),makeMaterial(0x292e2b));road.rotation.x=-Math.PI/2;road.position.set(0,0.005,-35);this.scene.add(road);
    const buildingMat=makeMaterial(0x55584f),roofMat=makeMaterial(0x343a35),windowMat=new THREE.MeshStandardMaterial({color:0x9a8055,emissive:0x49351d,emissiveIntensity:0.55,roughness:0.5});
    const geo=new THREE.BoxGeometry(1,1,1);
    const building=new THREE.Group();building.name="ruined-building";
    const shell=new THREE.Mesh(new THREE.BoxGeometry(12,6,8),buildingMat);shell.position.set(0,3,-23);shell.castShadow=true;shell.receiveShadow=true;building.add(shell);
    const roof=new THREE.Mesh(new THREE.BoxGeometry(12.4,.35,8.4),roofMat);roof.position.set(0,6.1,-23);roof.castShadow=true;building.add(roof);
    for(let i=0;i<5;i++){const win=new THREE.Mesh(new THREE.BoxGeometry(.8,1.1,.08),windowMat);win.position.set(-4+i*2,3.8,-18.94);building.add(win);}
    this.scene.add(building);
    this.addCollider({type:"aabb",min:[-6,0,-27],max:[6,6,-19],id:"building"});
    this._addInstanced("trees",new THREE.ConeGeometry(1.15,5,5),makeMaterial(0x38483a),[
      [-11,2.5,-8],[-14,2.5,-17],[11,2.5,-14],[15,2.5,-32],[-17,2.5,-40],[8,2.5,-49],[-9,2.5,-56],[18,2.5,-62]
    ]);
    this._addInstanced("poles",new THREE.CylinderGeometry(.09,.13,6,6),makeMaterial(0x454941),[
      [-5,3,-8],[-5,3,-25],[-5,3,-42],[-5,3,-59]
    ]);
    this._addInstanced("grass",new THREE.ConeGeometry(.12,.65,3),makeMaterial(0x59644b),this._grassPositions());
    this._addBillboards();
    const anomaly=new THREE.PointLight(0x83a98a,1.6,9,2);anomaly.position.set(4,.8,-14);this.scene.add(anomaly);this.environmentLights.push(anomaly);
    const lamp=new THREE.PointLight(0xd19a58,1.4,13,2);lamp.position.set(-1,4,-21);this.scene.add(lamp);this.environmentLights.push(lamp);
    this._addLODProp([3,0,-10]);
    this.addCollider({type:"sphere",center:[4,0.5,-14],radius:1.15,id:"anomaly"});
  }
  _grassPositions(){const p=[];for(let i=0;i<160;i++){const x=((i*37)%290)/10-14.5,z=-((i*61)%720)/10-2;p.push([x,.32,z]);}return p;}
  _addInstanced(name,geometry,material,positions){
    const mesh=new THREE.InstancedMesh(geometry,material,positions.length),dummy=new THREE.Object3D();
    for(let i=0;i<positions.length;i++){dummy.position.set(positions[i][0],positions[i][1],positions[i][2]);dummy.rotation.y=(i*1.73)%6.28;dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);}
    mesh.instanceMatrix.needsUpdate=true;mesh.name=name;mesh.castShadow=name!=="grass";mesh.receiveShadow=true;this.scene.add(mesh);this.instanced.push(mesh);return mesh;
  }
  _addBillboards(){
    const geo=new THREE.PlaneGeometry(1.4,1.2),mat=new THREE.MeshBasicMaterial({color:0x526047,transparent:true,side:THREE.DoubleSide,depthWrite:false});
    const mesh=new THREE.InstancedMesh(geo,mat,50),dummy=new THREE.Object3D();
    for(let i=0;i<50;i++){dummy.position.set(((i*19)%270)/10-13.5,.6,-((i*31)%680)/10-4);dummy.rotation.y=(i%4)*Math.PI/2;dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);}
    mesh.instanceMatrix.needsUpdate=true;mesh.name="vegetation-billboards";this.scene.add(mesh);this.instanced.push(mesh);
  }
  _addLODProp(position){
    const group=new THREE.Group();group.position.set(position[0],position[1],position[2]);
    const high=new THREE.Mesh(new THREE.BoxGeometry(1.8,1.5,1.4),makeMaterial(0x77766b));high.castShadow=true;
    const mid=new THREE.Mesh(new THREE.BoxGeometry(1.8,1.5,1.4),makeMaterial(0x77766b));
    const far=new THREE.Mesh(new THREE.PlaneGeometry(1.8,1.5),new THREE.MeshBasicMaterial({color:0x77766b,side:THREE.DoubleSide}));
    group.add(high,mid,far);group.userData.level=LOD_HIGH;group.userData.levels=[high,mid,far];this.scene.add(group);this.lodObjects.push(group);
  }
  addCollider(collider){
    const c=Object.assign({id:"c"+this.colliders.length,type:"aabb",min:null,max:null,center:null,radius:0},collider);
    this.colliders.push(c);const x=c.type==="sphere"?c.center[0]:(c.min[0]+c.max[0])*.5,z=c.type==="sphere"?c.center[2]:(c.min[2]+c.max[2])*.5;
    const key=this._cellKey(x,z);let bucket=this.grid.get(key);if(!bucket){bucket=[];this.grid.set(key,bucket);}bucket.push(c);return c;
  }
  _cellKey(x,z){return Math.floor(x/this.gridSize)+":"+Math.floor(z/this.gridSize);}
  getCollisionCandidates(x,z){
    this.candidateBuffer.length=0;const cx=Math.floor(x/this.gridSize),cz=Math.floor(z/this.gridSize);
    for(let dz=-1;dz<=1;dz++)for(let dx=-1;dx<=1;dx++){const bucket=this.grid.get((cx+dx)+":"+(cz+dz));if(bucket)for(let i=0;i<bucket.length;i++)this.candidateBuffer.push(bucket[i]);}
    return this.candidateBuffer;
  }
  collides(position,radius,height){
    const candidates=this.getCollisionCandidates(position.x,position.z);
    for(let i=0;i<candidates.length;i++){const c=candidates[i];if(c.type==="sphere"){const dx=position.x-c.center[0],dz=position.z-c.center[2],rr=radius+c.radius;if(dx*dx+dz*dz<rr*rr&&position.y< c.center[1]+c.radius&&position.y+height>c.center[1]-c.radius)return true;}
      else if(position.x+radius>c.min[0]&&position.x-radius<c.max[0]&&position.z+radius>c.min[2]&&position.z-radius<c.max[2]&&position.y+height>c.min[1]&&position.y<c.max[1])return true;}
    return false;
  }
  updateLOD(cameraPosition,farDistance=68){
    for(let i=0;i<this.lodObjects.length;i++){const obj=this.lodObjects[i],d=obj.position.distanceTo(cameraPosition),old=obj.userData.level;let next=old;
      if(old===LOD_HIGH){if(d>14)next=LOD_MID;}else if(old===LOD_MID){if(d<11)next=LOD_HIGH;else if(d>30)next=LOD_FAR;}else if(d<26)next=LOD_MID;
      obj.userData.level=next;const levels=obj.userData.levels;for(let j=0;j<levels.length;j++)levels[j].visible=j===next;
    }
    for(let i=0;i<this.instanced.length;i++)this.instanced[i].visible=this.instanced[i].position.distanceTo(cameraPosition)<farDistance+25;
  }
  updateShadowCamera(position,direction){
    this.sun.position.set(position.x- direction.x*13,position.y+18,position.z-direction.z*13);this.sun.target.position.set(position.x,position.y,position.z-8);this.sun.target.updateMatrixWorld();this.sun.shadow.camera.position.copy(this.sun.position);this.sun.shadow.camera.lookAt(this.sun.target.position);this.sun.shadow.camera.updateProjectionMatrix();
  }
  async loadZone(zoneId){
    if(this.activeZone===zoneId)return this.zones.get(zoneId)||null;
    if(this.activeZone)this.releaseZone(this.activeZone);
    const zoneDef=(this.manifest.zones||[]).find(z=>z.id===zoneId)||{id:zoneId,assets:[]};
    if(window.AssetManager)await window.AssetManager.preloadZone(zoneId);
    const zone={id:zoneId,objects:[],loaded:true};this.zones.set(zoneId,zone);
    for(const id of zoneDef.assets||[]){const asset=(this.manifest.assets||[]).find(a=>a.id===id);if(!asset)continue;
      if(asset.type==="model"&&this.runtime){const gltf=await this.runtime.loadGLB(id,{renderer:this.renderer,zone:zoneId});this.scene.add(gltf.scene);zone.objects.push(gltf.scene);}
    }
    this.activeZone=zoneId;return zone;
  }
  releaseZone(zoneId){const zone=this.zones.get(zoneId);if(zone){for(let i=0;i<zone.objects.length;i++){const o=zone.objects[i];if(o.parent)o.parent.remove(o);}this.zones.delete(zoneId);}if(this.runtime)this.runtime.releaseZone(zoneId);if(window.AssetManager)window.AssetManager.releaseZone(zoneId);if(this.activeZone===zoneId)this.activeZone=null;}
  update(dt,player){this.elapsed+=dt;this.updateLOD(player.camera.position,68);this.updateShadowCamera(player.camera.position,player.forward);}
  dispose(){for(const id of Array.from(this.zones.keys()))this.releaseZone(id);for(let i=0;i<this.instanced.length;i++){this.instanced[i].geometry.dispose();this.instanced[i].material.dispose();}this.instanced.length=0;}
}
