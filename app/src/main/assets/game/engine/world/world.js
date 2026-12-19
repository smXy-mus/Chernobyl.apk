import * as THREE from "../../../lib/three.module.js";
const V3=new THREE.Vector3(),BOX=new THREE.Box3(),SPHERE=new THREE.Sphere();
const LOD_HIGH=0,LOD_MID=1,LOD_FAR=2;
function makeMaterial(color,roughness=1){return new THREE.MeshStandardMaterial({color,roughness,metalness:0.02});}
function transformCollider(node,meta){
  node.updateWorldMatrix(true,false);
  const matrix=node.matrixWorld;
  if(meta.type==="sphere"&&Array.isArray(meta.center)){
    const center=new THREE.Vector3().fromArray(meta.center).applyMatrix4(matrix);
    const scale=node.getWorldScale(new THREE.Vector3());
    return {type:"sphere",center:center.toArray(),radius:(Number(meta.radius)||.5)*Math.max(Math.abs(scale.x),Math.abs(scale.y),Math.abs(scale.z)),id:node.uuid};
  }
  if(meta.type==="aabb"&&Array.isArray(meta.min)&&Array.isArray(meta.max)){
    const min=new THREE.Vector3(Infinity,Infinity,Infinity),max=new THREE.Vector3(-Infinity,-Infinity,-Infinity),point=new THREE.Vector3();
    for(let i=0;i<8;i++){
      point.set((i&1)?meta.max[0]:meta.min[0],(i&2)?meta.max[1]:meta.min[1],(i&4)?meta.max[2]:meta.min[2]).applyMatrix4(matrix);
      min.min(point);max.max(point);
    }
    return {type:"aabb",min:min.toArray(),max:max.toArray(),id:node.uuid};
  }
  return null;
}
export class World {
  constructor({scene,renderer,assetRuntime=window.AssetRuntime,manifest=window.ASSET_MANIFEST,quality={id:"low",farLod:68,particles:0.5,textureScale:0.5}}){
    this.scene=scene;this.renderer=renderer;this.runtime=assetRuntime;this.manifest=manifest||{zones:[]};this.quality=quality;this.defaultEnvironment=scene.environment;this.geometryCache=new Map();this.textureCache=new Map();this.zones=new Map();this.activeZone=null;
    this.colliders=[];this.grid=new Map();this.gridSize=8;this.candidateBuffer=[];this.queryStamp=0;this.lodObjects=[];this.lodGroups=[];this.pools=new Map();this.instanced=[];this.ramps=[];this.interactables=[];this.billboardMesh=null;this.billboardPositions=null;this.billboardDummy=new THREE.Object3D();this.billboardTimer=0;this.elapsed=0;
    this.ambient=new THREE.HemisphereLight(0x9ca99b,0x262b25,1.05);scene.add(this.ambient);
    this.sun=new THREE.DirectionalLight(0xc3c6b6,1.45);this.sun.castShadow=true;this.sun.shadow.mapSize.set(1024,1024);this.sun.shadow.camera.near=1;this.sun.shadow.camera.far=48;this.sun.shadow.camera.left=-18;this.sun.shadow.camera.right=18;this.sun.shadow.camera.top=18;this.sun.shadow.camera.bottom=-18;this.sun.shadow.bias=-0.00025;scene.add(this.sun);scene.add(this.sun.target);
    this.scene.fog=new THREE.FogExp2(0x697267,0.022);
    this.environmentLights=[];
    this._buildProceduralZone();
  }
  getGeometry(key,factory){if(!this.geometryCache.has(key))this.geometryCache.set(key,factory());return this.geometryCache.get(key);}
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
    this._addInstancedLOD("trees",new THREE.ConeGeometry(1.15,5,8),new THREE.ConeGeometry(1.15,5,5),new THREE.PlaneGeometry(2.1,5),makeMaterial(0x38483a),[
      [-11,2.5,-8],[-14,2.5,-17],[11,2.5,-14],[15,2.5,-32],[-17,2.5,-40],[8,2.5,-49],[-9,2.5,-56],[18,2.5,-62]
    ]);
    this._addInstanced("poles",new THREE.CylinderGeometry(.09,.13,6,6),makeMaterial(0x454941),[
      [-5,3,-8],[-5,3,-25],[-5,3,-42],[-5,3,-59]
    ]);
    this._addInstanced("grass",new THREE.ConeGeometry(.12,.65,3),makeMaterial(0x59644b),this._grassPositions());
    this._addBillboards();this._addDust();
    const anomaly=new THREE.PointLight(0x83a98a,1.6,9,2);anomaly.position.set(4,.8,-14);this.scene.add(anomaly);this.environmentLights.push(anomaly);
    const lamp=new THREE.PointLight(0xd19a58,1.4,13,2);lamp.position.set(-1,4,-21);this.scene.add(lamp);this.environmentLights.push(lamp);
    const spot=new THREE.SpotLight(0xb7c1ad,1.8,24,Math.PI/8,.35,1.3);spot.position.set(-5,5,-8);spot.target.position.set(0,0,-18);this.scene.add(spot,spot.target);this.environmentLights.push(spot);
    this.fireLight=new THREE.PointLight(0xc8783e,1.15,7,2);this.fireLight.position.set(-7,.7,-34);this.scene.add(this.fireLight);this.environmentLights.push(this.fireLight);
    this._addLODProp([3,0,-10]);
    this.addCollider({type:"sphere",center:[4,0.5,-14],radius:1.15,id:"anomaly"});
    const note=new THREE.Mesh(new THREE.BoxGeometry(.28,.025,.38),new THREE.MeshStandardMaterial({color:0xc2b99b,roughness:1}));note.position.set(1.7,.78,-5.5);note.rotation.x=-.12;note.name="field-note";note.userData.flag="found_first_note";note.userData.message="Записка добавлена в журнал.";this.scene.add(note);this.interactables.push(note);
    this.addRamp({minX:2,maxX:5,minZ:-19,maxZ:-15,startY:0,endY:.9,axis:"z"});
  }
  _grassPositions(){const p=[];for(let i=0;i<160;i++){const x=((i*37)%290)/10-14.5,z=-((i*61)%720)/10-2;p.push([x,.32,z]);}return p;}
  _addInstanced(name,geometry,material,positions){
    const mesh=new THREE.InstancedMesh(geometry,material,positions.length),dummy=new THREE.Object3D();
    for(let i=0;i<positions.length;i++){dummy.position.set(positions[i][0],positions[i][1],positions[i][2]);dummy.rotation.y=(i*1.73)%6.28;dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);}
    mesh.instanceMatrix.needsUpdate=true;mesh.name=name;mesh.castShadow=name!=="grass";mesh.receiveShadow=true;this.scene.add(mesh);this.instanced.push(mesh);return mesh;
  }
  _addInstancedLOD(name,highGeometry,midGeometry,farGeometry,material,positions){
    const levels=[highGeometry,midGeometry,farGeometry].map((geometry,index)=>{const mesh=new THREE.InstancedMesh(geometry,material,positions.length),dummy=new THREE.Object3D();for(let i=0;i<positions.length;i++){dummy.position.set(positions[i][0],positions[i][1],positions[i][2]);dummy.rotation.y=(i*1.73)%Math.PI;dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);}mesh.instanceMatrix.needsUpdate=true;mesh.name=name+"-lod-"+index;mesh.castShadow=index===0;mesh.receiveShadow=true;mesh.visible=index===0;this.scene.add(mesh);this.instanced.push(mesh);return mesh;});
    const center=new THREE.Vector3();for(let i=0;i<positions.length;i++)center.add(new THREE.Vector3(positions[i][0],positions[i][1],positions[i][2]));center.multiplyScalar(1/Math.max(1,positions.length));this.lodGroups.push({name,center,levels,current:0});return levels;
  }
  _addBillboards(){
    const geo=new THREE.PlaneGeometry(1.4,1.2),mat=new THREE.MeshBasicMaterial({color:0x526047,transparent:true,side:THREE.DoubleSide,depthWrite:false});
    this.billboardMesh=new THREE.InstancedMesh(geo,mat,50);this.billboardPositions=new Float32Array(150);
    for(let i=0;i<50;i++){const x=((i*19)%270)/10-13.5,z=-((i*31)%680)/10-4;this.billboardPositions[i*3]=x;this.billboardPositions[i*3+1]=.6;this.billboardPositions[i*3+2]=z;this.billboardDummy.position.set(x,.6,z);this.billboardDummy.rotation.y=(i%4)*Math.PI/2;this.billboardDummy.updateMatrix();this.billboardMesh.setMatrixAt(i,this.billboardDummy.matrix);}
    this.billboardMesh.instanceMatrix.needsUpdate=true;this.billboardMesh.name="vegetation-billboards";this.scene.add(this.billboardMesh);this.instanced.push(this.billboardMesh);
  }
  _addDust(){
    const count=Math.max(24,Math.round(180*(this.quality.particles||.5))),positions=new Float32Array(count*3),velocities=new Float32Array(count*3);
    for(let i=0;i<count;i++){positions[i*3]=((i*31)%180)/10-9;positions[i*3+1]=((i*17)%40)/10+.2;positions[i*3+2]=-((i*43)%220)/10;velocities[i*3]=Math.sin(i*1.7)*.035;velocities[i*3+1]=.025+(i%5)*.004;velocities[i*3+2]=Math.cos(i*.9)*.025;}
    const geo=new THREE.BufferGeometry();geo.setAttribute("position",new THREE.BufferAttribute(positions,3));const mat=new THREE.PointsMaterial({color:0xb7b8a4,size:.035,transparent:true,opacity:.22,depthWrite:false,sizeAttenuation:true});this.dust=new THREE.Points(geo,mat);this.dust.userData.velocities=velocities;this.dust.frustumCulled=false;this.scene.add(this.dust);
  }
  addRamp(ramp){this.ramps.push(ramp);return ramp;}
  getGroundHeight(x,z){let y=0;for(let i=0;i<this.ramps.length;i++){const r=this.ramps[i];if(x>=r.minX&&x<=r.maxX&&z>=r.minZ&&z<=r.maxZ){const t=r.axis==="z"?(z-r.minZ)/(r.maxZ-r.minZ):(x-r.minX)/(r.maxX-r.minX);y=Math.max(y,r.startY+(r.endY-r.startY)*t);}}return y;}
  createPool(name,factory,count){const items=[];for(let i=0;i<count;i++){const object=factory();object.visible=false;this.scene.add(object);items.push(object);}this.pools.set(name,{items,used:0});return items;}
  acquire(name){const pool=this.pools.get(name);if(!pool)return null;for(let i=0;i<pool.items.length;i++){const object=pool.items[i];if(!object.visible){object.visible=true;object.position.set(0,0,0);object.rotation.set(0,0,0);object.scale.set(1,1,1);return object;}}return null;}
  release(name,object){const pool=this.pools.get(name);if(!pool||!object)return;object.visible=false;object.position.set(0,-1000,0);}

  _addLODProp(position){
    const group=new THREE.Group();group.position.set(position[0],position[1],position[2]);
    const high=new THREE.Mesh(this.getGeometry("lod-high",()=>new THREE.BoxGeometry(1.8,1.5,1.4,3,2,3)),makeMaterial(0x77766b));high.castShadow=true;
    const mid=new THREE.Mesh(this.getGeometry("lod-mid",()=>new THREE.BoxGeometry(1.8,1.5,1.4)),makeMaterial(0x77766b));
    const far=new THREE.Mesh(this.getGeometry("lod-far",()=>new THREE.PlaneGeometry(1.8,1.5)),new THREE.MeshBasicMaterial({color:0x77766b,side:THREE.DoubleSide}));
    group.add(high,mid,far);group.userData.level=LOD_HIGH;group.userData.levels=[high,mid,far];this.scene.add(group);this.lodObjects.push(group);
  }
  addCollider(collider){
    const c=Object.assign({id:"c"+this.colliders.length,type:"aabb",min:null,max:null,center:null,radius:0,_queryStamp:0},collider);this.colliders.push(c);
    const minX=c.type==="sphere"?c.center[0]-c.radius:c.min[0],maxX=c.type==="sphere"?c.center[0]+c.radius:c.max[0],minZ=c.type==="sphere"?c.center[2]-c.radius:c.min[2],maxZ=c.type==="sphere"?c.center[2]+c.radius:c.max[2];
    for(let x=Math.floor(minX/this.gridSize);x<=Math.floor(maxX/this.gridSize);x++)for(let z=Math.floor(minZ/this.gridSize);z<=Math.floor(maxZ/this.gridSize);z++){const key=x+":"+z;let bucket=this.grid.get(key);if(!bucket){bucket=[];this.grid.set(key,bucket);}bucket.push(c);}return c;
  }
  _rebuildGrid(){this.grid.clear();for(let i=0;i<this.colliders.length;i++){const c=this.colliders[i],minX=c.type==="sphere"?c.center[0]-c.radius:c.min[0],maxX=c.type==="sphere"?c.center[0]+c.radius:c.max[0],minZ=c.type==="sphere"?c.center[2]-c.radius:c.min[2],maxZ=c.type==="sphere"?c.center[2]+c.radius:c.max[2];for(let x=Math.floor(minX/this.gridSize);x<=Math.floor(maxX/this.gridSize);x++)for(let z=Math.floor(minZ/this.gridSize);z<=Math.floor(maxZ/this.gridSize);z++){const key=x+":"+z;let bucket=this.grid.get(key);if(!bucket){bucket=[];this.grid.set(key,bucket);}bucket.push(c);}}}
  _cellKey(x,z){return Math.floor(x/this.gridSize)+":"+Math.floor(z/this.gridSize);}
  getCollisionCandidates(x,z){
    this.candidateBuffer.length=0;const cx=Math.floor(x/this.gridSize),cz=Math.floor(z/this.gridSize),stamp=++this.queryStamp;
    for(let dz=-1;dz<=1;dz++)for(let dx=-1;dx<=1;dx++){const bucket=this.grid.get((cx+dx)+":"+(cz+dz));if(bucket)for(let i=0;i<bucket.length;i++){const c=bucket[i];if(c._queryStamp!==stamp){c._queryStamp=stamp;this.candidateBuffer.push(c);}}}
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
    for(let i=0;i<this.lodGroups.length;i++){const group=this.lodGroups[i],d=group.center.distanceTo(cameraPosition),farAt=Math.min(54,farDistance*.72);let next=group.current;if(next===0&&d>22)next=1;else if(next===1){if(d<18)next=0;else if(d>farAt)next=2;}else if(d<farAt-6)next=1;group.current=next;for(let j=0;j<3;j++)group.levels[j].visible=j===next;}
  }
  updateShadowCamera(position,direction){
    this.sun.position.set(position.x- direction.x*13,position.y+18,position.z-direction.z*13);this.sun.target.position.set(position.x,position.y,position.z-8);this.sun.target.updateMatrixWorld();this.sun.shadow.camera.position.copy(this.sun.position);this.sun.shadow.camera.lookAt(this.sun.target.position);this.sun.shadow.camera.updateProjectionMatrix();
  }
  async loadZone(zoneId){
    if(this.activeZone===zoneId)return this.zones.get(zoneId)||null;
    if(this.activeZone)this.releaseZone(this.activeZone);
    const zoneDef=(this.manifest.zones||[]).find(z=>z.id===zoneId)||{id:zoneId,assets:[]};
    const zone={id:zoneId,objects:[],colliders:[],textures:[],textureIds:[],loaded:false,hdri:null};
    this.zones.set(zoneId,zone);
    try{
      if(window.AssetManager)await window.AssetManager.preloadZone(zoneId);
      for(const id of zoneDef.assets||[]){
        const asset=(this.manifest.assets||[]).find(a=>a.id===id);if(!asset)continue;
        const selectedId=asset.variants&&asset.variants[this.quality.id]?asset.variants[this.quality.id]:id;
        if(asset.type==="model"&&this.runtime){
          const gltf=await this.runtime.loadGLB(selectedId,{renderer:this.renderer,zone:zoneId});
          this.scene.add(gltf.scene);zone.objects.push(gltf.scene);
          gltf.scene.updateMatrixWorld(true);
          gltf.scene.traverse(node=>{const c=node.userData&&node.userData.collider;if(!c)return;const transformed=transformCollider(node,c);if(transformed)zone.colliders.push(this.addCollider(transformed));});
        }
        if(asset.type==="texture"&&this.runtime){
          const texture=await this.runtime.loadKTX2(selectedId,this.renderer,zoneId);
          zone.textures.push({texture,target:asset.target||"",slot:asset.slot||"map"});zone.textureIds.push(selectedId);this.textureCache.set(selectedId,texture);
        }
        if(asset.type==="hdri"){
          try{
            const module=await import("../../../lib/three/addons/loaders/RGBELoader.js");
            const bytes=await window.AssetManager.get(selectedId),url=URL.createObjectURL(new Blob([bytes],{type:"application/octet-stream"}));
            let hdr;
            try{hdr=await new module.RGBELoader().setDataType(THREE.HalfFloatType).loadAsync(url);}finally{URL.revokeObjectURL(url);}
            const pmrem=new THREE.PMREMGenerator(this.renderer),env=pmrem.fromEquirectangular(hdr).texture;
            this.scene.environment=env;hdr.dispose();pmrem.dispose();zone.hdri=env;
          }catch(e){console.warn("[World] optional HDRI unavailable; generated sky remains active.",e);}
        }
      }
      for(let ti=0;ti<zone.textures.length;ti++){
        const entry=zone.textures[ti];if(!entry.target)continue;
        for(let oi=0;oi<zone.objects.length;oi++)zone.objects[oi].traverse(node=>{
          if(node.name!==entry.target||!node.material)return;
          const mats=Array.isArray(node.material)?node.material:[node.material];
          for(let mi=0;mi<mats.length;mi++){mats[mi][entry.slot]=entry.texture;mats[mi].needsUpdate=true;}
        });
      }
      zone.loaded=true;this.activeZone=zoneId;return zone;
    }catch(e){this.releaseZone(zoneId);throw e;}
  }
  releaseZone(zoneId){const zone=this.zones.get(zoneId);if(zone){for(let i=0;i<zone.objects.length;i++){const o=zone.objects[i];if(o.parent)o.parent.remove(o);}if(zone.colliders&&zone.colliders.length){const removed=new Set(zone.colliders);this.colliders=this.colliders.filter(c=>!removed.has(c));this._rebuildGrid();}if(zone.hdri){if(this.scene.environment===zone.hdri)this.scene.environment=this.defaultEnvironment;zone.hdri.dispose();}if(zone.textureIds)for(let i=0;i<zone.textureIds.length;i++)this.textureCache.delete(zone.textureIds[i]);this.zones.delete(zoneId);}if(this.runtime)this.runtime.releaseZone(zoneId);if(window.AssetManager)window.AssetManager.releaseZone(zoneId);if(this.activeZone===zoneId)this.activeZone=null;}
  update(dt,player){this.elapsed+=dt;if(this.fireLight)this.fireLight.intensity=1.05+Math.sin(this.elapsed*8)*.16+Math.sin(this.elapsed*17)*.07;this.updateLOD(player.camera.position,this.quality.farLod||68);this.updateShadowCamera(player.camera.position,player.forward);if(this.dust){const p=this.dust.geometry.attributes.position.array,v=this.dust.userData.velocities;for(let i=0;i<p.length;i+=3){p[i]+=v[i]*dt;p[i+1]+=v[i+1]*dt;p[i+2]+=v[i+2]*dt;if(p[i+1]>4.5)p[i+1]=.2;if(p[i]<player.position.x-12)p[i]=player.position.x+12;if(p[i]>player.position.x+12)p[i]=player.position.x-12;}this.dust.geometry.attributes.position.needsUpdate=true;}this.billboardTimer+=dt;if(this.billboardMesh&&this.billboardTimer>.25){this.billboardTimer=0;for(let i=0;i<50;i++){const x=this.billboardPositions[i*3],z=this.billboardPositions[i*3+2],dx=x-player.position.x,dz=z-player.position.z,far=dx*dx+dz*dz>625;this.billboardDummy.position.set(x,far?.6:-1000,z);this.billboardDummy.scale.setScalar(far?1:0);this.billboardDummy.rotation.y=(i%4)*Math.PI/2;this.billboardDummy.updateMatrix();this.billboardMesh.setMatrixAt(i,this.billboardDummy.matrix);}this.billboardMesh.instanceMatrix.needsUpdate=true;}}
  dispose(){for(const id of Array.from(this.zones.keys()))this.releaseZone(id);const geometries=new Set(),materials=new Set();this.scene.traverse(o=>{if(o.geometry)geometries.add(o.geometry);if(o.material)(Array.isArray(o.material)?o.material:[o.material]).forEach(m=>materials.add(m));});geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());this.instanced.length=0;this.geometryCache.clear();this.textureCache.clear();}
}
