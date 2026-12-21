import * as THREE from "../../../lib/three.module.js";
import { mergeGeometries } from "../../../lib/three/addons/utils/BufferGeometryUtils.js";
const V3=new THREE.Vector3(),BOX=new THREE.Box3(),SPHERE=new THREE.Sphere();
const LOD_HIGH=0,LOD_MID=1,LOD_FAR=2,LOD_HIDDEN=3;
const SURFACE_TEXTURES=new Map();
function surfaceTexture(color){
  const key=Number(color).toString(16);
  if(SURFACE_TEXTURES.has(key))return SURFACE_TEXTURES.get(key);
  const size=64,data=new Uint8Array(size*size*4),seed=(Number(color)^0x5f3759df)>>>0;
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    let n=(Math.imul(x+seed,374761393)+Math.imul(y+seed,668265263))>>>0;
    n=Math.imul(n^(n>>>13),1274126177)>>>0;n=(n^(n>>>16))>>>0;
    const grain=(n&31)-15,stain=((x*13+y*7+(seed&255))%47===0)?-34:0;
    const seam=(y%16===0&&((x+seed)%29<2))?-22:0;
    const value=Math.max(112,Math.min(246,205+grain+stain+seam)),i=(y*size+x)*4;
    data[i]=value;data[i+1]=value;data[i+2]=value;data[i+3]=255;
  }
  const texture=new THREE.DataTexture(data,size,size,THREE.RGBAFormat);
  texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.repeat.set(2,2);
  texture.magFilter=THREE.LinearFilter;texture.minFilter=THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps=true;texture.colorSpace=THREE.SRGBColorSpace;texture.needsUpdate=true;
  SURFACE_TEXTURES.set(key,texture);return texture;
}
function makeMaterial(color,roughness=1){return new THREE.MeshStandardMaterial({color,map:surfaceTexture(color),roughness,metalness:0.02});}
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
    this.scene=scene;this.renderer=renderer;this.runtime=assetRuntime;this.manifest=manifest||{zones:[]};this.quality=quality;this.defaultEnvironment=scene.environment;this.geometryCache=new Map();this.textureCache=new Map();this.zones=new Map();this.activeZone=null;this.zoneLoading=new Set();this.zoneStreamTimer=0;
    this.colliders=[];this.grid=new Map();this.gridSize=8;this.candidateBuffer=[];this.queryStamp=0;this.zoneRetryAttempts=new Map();this.zoneRetryAfter=new Map();this.lodObjects=[];this.lodGroups=[];this.staticBatchObjects=[];this.pools=new Map();this.instanced=[];this.ramps=[];this.interactables=[];this.billboardMesh=null;this.billboardPositions=null;this.billboardDummy=new THREE.Object3D();this.billboardTimer=0;this.elapsed=0;this.lodUpdateTimer=0;this.lodUpdateInterval=.15;this.shadowUpdateTimer=0;this.shadowUpdateInterval=.05;this.shadowCameraFocus=new THREE.Vector3();this.shadowCameraDirection=new THREE.Vector3();this.shadowCameraInitialized=false;
    this.ambient=new THREE.HemisphereLight(0x9ca99b,0x262b25,1.05);scene.add(this.ambient);
    this.sun=new THREE.DirectionalLight(0xc3c6b6,1.45);this.sun.castShadow=this.quality.id!=="low";this.sun.shadow.mapSize.set(1024,1024);this.sun.shadow.camera.near=1;this.sun.shadow.camera.far=48;this.sun.shadow.camera.left=-18;this.sun.shadow.camera.right=18;this.sun.shadow.camera.top=18;this.sun.shadow.camera.bottom=-18;this.sun.shadow.bias=-0.00025;scene.add(this.sun);scene.add(this.sun.target);
    this.scene.fog=new THREE.FogExp2(0x697267,0.022);
    this.environmentLights=[];
    this.contactShadow=null;this.contactShadowTexture=null;
    if(this.quality.id==="low"){
      const size=64,data=new Uint8Array(size*size*4);
      for(let y=0;y<size;y++)for(let x=0;x<size;x++){
        const dx=(x+.5)/size*2-1,dy=(y+.5)/size*2-1,r=Math.min(1,Math.sqrt(dx*dx+dy*dy));
        const i=(y*size+x)*4,alpha=Math.round(Math.pow(Math.max(0,1-r),2)*105);
        data[i]=data[i+1]=data[i+2]=255;data[i+3]=alpha;
      }
      this.contactShadowTexture=new THREE.DataTexture(data,size,size,THREE.RGBAFormat);
      this.contactShadowTexture.needsUpdate=true;
      const material=new THREE.MeshBasicMaterial({color:0x000000,map:this.contactShadowTexture,transparent:true,depthWrite:false,toneMapped:false,polygonOffset:true,polygonOffsetFactor:-1});
      this.contactShadow=new THREE.Mesh(new THREE.PlaneGeometry(1.7,1.7),material);
      this.contactShadow.rotation.x=-Math.PI/2;this.contactShadow.position.y=.012;this.contactShadow.renderOrder=1;this.contactShadow.name="player-contact-shadow";scene.add(this.contactShadow);
    }
    this._buildProceduralZone();
    this._buildExpandedDistricts();
    this.powerPlant=this._buildDistantPowerPlant();
    this._mergeStaticGeometry();
    this._mergeStaticInstances();
  }
  _mergeStaticGeometry(){
    // Static procedural meshes are merged by spatial cell + material. This keeps
    // frustum culling useful while collapsing the many one-off building details
    // into a small number of draw calls. Interactive, transparent, instanced and
    // LOD-controlled objects remain independent.
    this.scene.updateMatrixWorld(true);
    const interactive=new Set(this.interactables);
    const lodLevels=new Set();
    for(const group of this.lodGroups)for(const level of group.levels)lodLevels.add(level);
    const batches=new Map(),geometryUse=new Map();
    this.scene.traverse(object=>{
      if(object.type==="Mesh"&&!object.isInstancedMesh&&object.geometry&&object.material){
        geometryUse.set(object.geometry,(geometryUse.get(object.geometry)||0)+1);
      }
    });
    const cachedGeometry=new Set(this.geometryCache.values());
    let sourceCount=0,mergedCount=0;
    const candidates=[];
    this.scene.traverse(mesh=>{
      if(mesh.type!=="Mesh"||mesh.isInstancedMesh||mesh===this.contactShadow||mesh.name==="chernobyl-reactor-4-new-safe-confinement"||!mesh.geometry||!mesh.material||Array.isArray(mesh.material))return;
      if(interactive.has(mesh)||Object.keys(mesh.userData||{}).length>0||mesh.isSkinnedMesh||mesh.morphTargetInfluences)return;
      let owner=mesh.parent;while(owner&&owner!==this.scene){if(owner===this.powerPlant)return;owner=owner.parent;}
      if(mesh.material.transparent||mesh.material.opacity<1||mesh.material.wireframe||mesh.material.clippingPlanes)return;
      let ancestor=mesh.parent,skip=false;
      while(ancestor&&ancestor!==this.scene){
        if(!ancestor.visible||ancestor.userData?.levels||lodLevels.has(ancestor)){skip=true;break;}
        ancestor=ancestor.parent;
      }
      if(skip||!mesh.visible)return;
      const geometry=mesh.geometry;
      if(!geometry.attributes.position)return;
      const signature=Object.keys(geometry.attributes).sort().map(name=>{
        const attribute=geometry.attributes[name];
        return name+":"+attribute.itemSize+":"+attribute.normalized;
      }).join(",")+(geometry.index?"|indexed":"|unindexed");
      mesh.updateWorldMatrix(true,false);
      const transformed=geometry.clone();
      transformed.applyMatrix4(mesh.matrixWorld);
      transformed.computeBoundingSphere();
      const center=transformed.boundingSphere.center;
      const cellX=Math.floor(center.x/96),cellZ=Math.floor(center.z/96);
      const material=mesh.material;
      const key=cellX+":"+cellZ+":"+material.uuid+":"+signature;
      let batch=batches.get(key);
      if(!batch){batch={cellX,cellZ,material,geometries:[],castShadow:false,receiveShadow:false,source:[]};batches.set(key,batch);}
      batch.geometries.push(transformed);
      batch.castShadow=batch.castShadow||mesh.castShadow;
      batch.receiveShadow=batch.receiveShadow||mesh.receiveShadow;
      batch.source.push(mesh);
      sourceCount++;
      candidates.push(mesh);
    });
    for(const batch of batches.values()){
      if(batch.geometries.length<2){batch.geometries.forEach(geometry=>geometry.dispose());continue;}
      let merged=null;
      try{merged=mergeGeometries(batch.geometries,false);}catch(error){console.warn("[World] static geometry batch skipped",error);}
      if(!merged){batch.geometries.forEach(geometry=>geometry.dispose());continue;}
      const mesh=new THREE.Mesh(merged,batch.material);
      mesh.name="static-batch-"+batch.cellX+"-"+batch.cellZ+"-"+(++mergedCount);
      mesh.castShadow=batch.castShadow;
      mesh.receiveShadow=batch.receiveShadow;
      mesh.frustumCulled=true;
      merged.computeBoundingSphere();
      this.scene.add(mesh);
      this.staticBatchObjects.push({mesh,center:merged.boundingSphere.center.clone(),radius:merged.boundingSphere.radius});
      for(const source of batch.source){
        const parent=source.parent;
        const placeholder=new THREE.Object3D();
        placeholder.name=source.name;
        placeholder.position.copy(source.position);
        placeholder.quaternion.copy(source.quaternion);
        placeholder.scale.copy(source.scale);
        placeholder.userData=source.userData;
        parent.remove(source);
        parent.add(placeholder);
        if(!cachedGeometry.has(source.geometry)&&geometryUse.get(source.geometry)===1)source.geometry.dispose();
      }
      batch.geometries.forEach(geometry=>geometry.dispose());
    }
    this.staticBatchStats={sourceMeshes:sourceCount,batches:mergedCount,candidates:candidates.length};
    console.info("[World] static geometry batching:",sourceCount,"meshes →",mergedCount,"spatial/material batches");
  }
  _mergeStaticInstances(){
    // Expand static instance transforms into spatially batched geometry. This
    // preserves every prop placement while avoiding one draw call per InstancedMesh.
    // Animated billboards and per-district vegetation LOD groups stay instanced.
    this.scene.updateMatrixWorld(true);
    const lodLevels=new Set();
    for(const group of this.lodGroups)for(const level of group.levels)lodLevels.add(level);
    const batches=new Map(),sources=[],materialVariants=new Map(),geometryUse=new Map();
    const cachedGeometry=new Set(this.geometryCache.values());
    this.scene.traverse(object=>{
      if(object.type==="Mesh"&&object.geometry)geometryUse.set(object.geometry,(geometryUse.get(object.geometry)||0)+1);
    });
    const localMatrix=new THREE.Matrix4(),worldMatrix=new THREE.Matrix4(),instanceColor=new THREE.Color();
    const addGeometry=(source,index)=>{
      const geometry=source.geometry.clone();
      source.getMatrixAt(index,localMatrix);
      worldMatrix.multiplyMatrices(source.matrixWorld,localMatrix);
      geometry.applyMatrix4(worldMatrix);
      if(source.instanceColor){
        const count=geometry.attributes.position.count;
        const colors=new Float32Array(count*3);
        source.getColorAt(index,instanceColor);
        const base=geometry.attributes.color;
        for(let vertex=0;vertex<count;vertex++){
          const offset=vertex*3;
          colors[offset]=instanceColor.r*(base?base.getX(vertex):1);
          colors[offset+1]=instanceColor.g*(base?base.getY(vertex):1);
          colors[offset+2]=instanceColor.b*(base?base.getZ(vertex):1);
        }
        geometry.setAttribute("color",new THREE.Float32BufferAttribute(colors,3));
      }
      geometry.computeBoundingSphere();
      const center=geometry.boundingSphere.center;
      const cellX=Math.floor(center.x/192),cellZ=Math.floor(center.z/192);
      let material=source.material;
      if(source.instanceColor){
        let variant=materialVariants.get(material.uuid);
        if(!variant){variant=material.clone();variant.vertexColors=true;variant.needsUpdate=true;materialVariants.set(material.uuid,variant);}
        material=variant;
      }
      const signature=Object.keys(geometry.attributes).sort().map(name=>{
        const attribute=geometry.attributes[name];
        return name+":"+attribute.itemSize+":"+attribute.normalized+":"+attribute.array.constructor.name;
      }).join(",")+(geometry.index?"|indexed":"|unindexed");
      const key=cellX+":"+cellZ+":"+material.uuid+":"+signature+":"+source.renderOrder;
      let batch=batches.get(key);
      if(!batch){batch={cellX,cellZ,material,renderOrder:source.renderOrder,geometries:[],castShadow:false,receiveShadow:false};batches.set(key,batch);}
      batch.geometries.push(geometry);
      batch.castShadow=batch.castShadow||source.castShadow;
      batch.receiveShadow=batch.receiveShadow||source.receiveShadow;
    };
    this.scene.traverse(source=>{
      if(source.type!=="Mesh"||!source.isInstancedMesh||lodLevels.has(source)||source===this.billboardMesh||!source.geometry||!source.material||Array.isArray(source.material)||!source.count)return;
      if(Object.keys(source.userData||{}).length>0||source.name==="railway-track-beds"||source.name==="railway-rails")return;
      let owner=source.parent;while(owner&&owner!==this.scene){if(owner===this.powerPlant)return;owner=owner.parent;}
      if(source.material.transparent||source.material.opacity<1||source.material.wireframe||source.material.clippingPlanes)return;
      let ancestor=source.parent,skip=false;
      while(ancestor&&ancestor!==this.scene){
        if(!ancestor.visible||ancestor.userData?.levels||lodLevels.has(ancestor)){skip=true;break;}
        ancestor=ancestor.parent;
      }
      if(skip||!source.visible)return;
      source.updateWorldMatrix(true,false);
      sources.push(source);
    });
    let expandedInstances=0,mergedBatches=0;
    for(const source of sources){
      for(let index=0;index<source.count;index++){addGeometry(source,index);expandedInstances++;}
    }
    for(const batch of batches.values()){
      let geometry=null;
      if(batch.geometries.length===1)geometry=batch.geometries[0];
      else{
        try{geometry=mergeGeometries(batch.geometries,false);}catch(error){console.warn("[World] instance geometry batch merge failed",error);}
      }
      if(!geometry){
        for(const part of batch.geometries){
          const mesh=new THREE.Mesh(part,batch.material);
          mesh.name="static-instance-fallback-"+batch.cellX+"-"+batch.cellZ;
          mesh.castShadow=batch.castShadow;mesh.receiveShadow=batch.receiveShadow;part.computeBoundingSphere();this.scene.add(mesh);this.staticBatchObjects.push({mesh,center:part.boundingSphere.center.clone(),radius:part.boundingSphere.radius});
        }
        continue;
      }
      const mesh=new THREE.Mesh(geometry,batch.material);
      mesh.name="static-instance-batch-"+batch.cellX+"-"+batch.cellZ+"-"+(++mergedBatches);
      mesh.castShadow=batch.castShadow;mesh.receiveShadow=batch.receiveShadow;
      mesh.renderOrder=batch.renderOrder;mesh.frustumCulled=true;geometry.computeBoundingSphere();this.scene.add(mesh);this.staticBatchObjects.push({mesh,center:geometry.boundingSphere.center.clone(),radius:geometry.boundingSphere.radius});
      if(batch.geometries.length>1)batch.geometries.forEach(part=>part.dispose());
    }
    // Remove the replaced InstancedMesh objects instead of merely hiding them.
    // InstancedMesh.dispose() releases its GPU instance buffers; shared source
    // geometries are disposed only after their final scene owner has been removed.
    const retiredGeometries=new Set();
    for(const source of sources){
      const geometry=source.geometry;
      if(source.parent)source.parent.remove(source);
      if(typeof source.dispose==="function")source.dispose();
      const remaining=(geometryUse.get(geometry)||1)-1;
      geometryUse.set(geometry,remaining);
      if(remaining<=0&&!cachedGeometry.has(geometry))retiredGeometries.add(geometry);
    }
    retiredGeometries.forEach(geometry=>geometry.dispose());
    this.staticInstanceStats={sourceMeshes:sources.length,expandedInstances, batches:mergedBatches};
    console.info("[World] static instance batching:",sources.length,"InstancedMesh objects /",expandedInstances,"instances →",mergedBatches,"batches");
  }
  getGeometry(key,factory){if(!this.geometryCache.has(key))this.geometryCache.set(key,factory());return this.geometryCache.get(key);}
  getSurfaceAt(x,z){
    if(x<-178&&z>165&&z<310)return "dirt";
    if(x<-175&&z<-170&&z>-320)return "grass";
    if(x>165&&z>165&&z<310)return "gravel";
    if(Math.abs(x)<112&&z>310&&z<360){
      const onBridge=[-62,0,62].some(center=>Math.abs(x-center)<6.2);
      return onBridge?"concrete":"water";
    }
    if(z<-300&&z>-440)return "concrete";
    return "concrete";
  }
  _buildProceduralZone(){
    // Pripyat central district blockout. Layout is based on the real street plan
    // and photo references; dimensions are gameplay-scale approximations.
    const ground=new THREE.Mesh(new THREE.PlaneGeometry(900,900),makeMaterial(0x30372f));
    ground.rotation.x=-Math.PI/2;ground.receiveShadow=true;ground.position.y=-0.08;ground.name="pripyat-ground";this.scene.add(ground);
    const roadMat=makeMaterial(0x242925),sidewalkMat=makeMaterial(0x62645a),concreteMat=makeMaterial(0x77786e),roofMat=makeMaterial(0x353a36);
    const facadeA=makeMaterial(0x77796f),facadeB=makeMaterial(0x8a8170),facadeC=makeMaterial(0x777b79),brickMat=makeMaterial(0x795b4b);
    const windowMat=new THREE.MeshStandardMaterial({color:0x252d2c,roughness:.82,metalness:.08});
    const brokenWindowMat=new THREE.MeshStandardMaterial({color:0x343936,roughness:.9});
    const darkGlass=new THREE.MeshStandardMaterial({color:0x333a37,roughness:.48,metalness:.12});
    const addBox=(parent,name,size,pos,mat,cast=true)=>{
      const mesh=new THREE.Mesh(new THREE.BoxGeometry(size[0],size[1],size[2]),mat);
      mesh.name=name;mesh.position.set(pos[0],pos[1],pos[2]);mesh.castShadow=cast;mesh.receiveShadow=true;parent.add(mesh);return mesh;
    };
    const addColliderBox=(id,x,z,w,d,h)=>this.addCollider({type:"aabb",id,min:[x-w/2,0,z-d/2],max:[x+w/2,h,z+d/2]});
    const apartment=(name,x,z,w,d,floors,mat,opts={})=>{
      const h=floors*2.72,group=new THREE.Group();group.name=name;group.position.set(x,0,z);
      const shell=addBox(group,name+"-shell",[w,h,d],[0,h/2,0],mat);
      if(name==="jupiter-factory-distant-block")shell.name="jupiter-factory-distant-block-shell";
      addBox(group,name+"-roof",[w+.35,.28,d+.35],[0,h+.14,0],roofMat);
      const winGeo=new THREE.BoxGeometry(Math.max(.58,w/Math.max(4,Math.round(w/3.2))*.42),1.02,.075);
      const windows=new THREE.InstancedMesh(winGeo,windowMat,Math.max(1,Math.floor(w/3.1))*floors*2);
      const dummy=new THREE.Object3D();let wi=0;
      const cols=Math.max(2,Math.floor(w/3.1));
      const glassDark=new THREE.Color(0x18211f),glassDusty=new THREE.Color(0x424a45),glassCold=new THREE.Color(0x2a3332);
      for(let floor=0;floor<floors;floor++)for(let col=0;col<cols;col++){
        const wx=-w/2+(col+.5)*w/cols,wy=1.15+floor*2.72;
        dummy.position.set(wx,wy,d/2+.045);dummy.updateMatrix();windows.setMatrixAt(wi,dummy.matrix);
        const tone=(floor*17+col*13+Math.round(x*3))%19;
        windows.setColorAt(wi++,tone===0?glassDark:(tone<4?glassDusty:glassCold));
        dummy.position.set(wx,wy,-d/2-.045);dummy.updateMatrix();windows.setMatrixAt(wi,dummy.matrix);
        windows.setColorAt(wi++,tone===3?glassDark:(tone<6?glassDusty:glassCold));
      }
      windows.count=wi;windows.instanceMatrix.needsUpdate=true;if(windows.instanceColor)windows.instanceColor.needsUpdate=true;windows.name=name+"-window-bands";group.add(windows);
      // Narrow end-wall windows keep the slab silhouette readable without hundreds of draw calls.
      const endWindows=new THREE.InstancedMesh(new THREE.BoxGeometry(.075,1.02,.72),windowMat,floors*4);let ei=0;
      for(let floor=0;floor<floors;floor++)for(let side=0;side<2;side++)for(let row=0;row<2;row++){
        dummy.position.set((side?1:-1)*(w/2+.045),1.15+floor*2.72,-d/2+.9+row*(d-1.8));dummy.updateMatrix();endWindows.setMatrixAt(ei,dummy.matrix);
        endWindows.setColorAt(ei++,((floor*5+side*3+row)%7===0)?glassDark:glassCold);
      }
      endWindows.count=ei;endWindows.instanceMatrix.needsUpdate=true;if(endWindows.instanceColor)endWindows.instanceColor.needsUpdate=true;group.add(endWindows);
      // Weathered facade rhythm: slab bands, balcony decks/rails, drain pipes and roof vents.
      const slabBand=new THREE.InstancedMesh(new THREE.BoxGeometry(w+.08,.075,.09),makeMaterial(0x696b62),Math.max(1,floors-1));
      for(let floor=1;floor<floors;floor++){dummy.position.set(0,floor*2.72,d/2+.035);dummy.updateMatrix();slabBand.setMatrixAt(floor-1,dummy.matrix);}
      slabBand.count=Math.max(1,floors-1);slabBand.instanceMatrix.needsUpdate=true;slabBand.name=name+"-floor-bands";group.add(slabBand);
      if(opts.balconies){
        const balconyMat=makeMaterial(0x77766b),balGeo=new THREE.BoxGeometry(1.05,.1,.42);
        const balconies=new THREE.InstancedMesh(balGeo,balconyMat,cols*Math.max(1,floors-1));let bi=0;
        const railGeo=new THREE.BoxGeometry(1.02,.055,.055);
        const rails=new THREE.InstancedMesh(railGeo,makeMaterial(0x555b56),cols*Math.max(1,floors-1));let ri=0;
        const bars=new THREE.InstancedMesh(new THREE.BoxGeometry(.045,.62,.045),makeMaterial(0x555b56),cols*Math.max(1,floors-1)*5);let rbi=0;
        for(let floor=1;floor<floors;floor++)for(let col=0;col<cols;col++){
          const bx=-w/2+(col+.5)*w/cols,by=floor*2.72+.65,bz=d/2+.24;
          dummy.position.set(bx,by,bz);dummy.updateMatrix();balconies.setMatrixAt(bi++,dummy.matrix);
          dummy.position.set(bx,by+.34,bz+.19);dummy.updateMatrix();rails.setMatrixAt(ri++,dummy.matrix);
          for(let bar=0;bar<5;bar++){dummy.position.set(bx-.46+bar*.23,by+.04,bz+.19);dummy.updateMatrix();bars.setMatrixAt(rbi++,dummy.matrix);}
        }
        balconies.count=bi;balconies.instanceMatrix.needsUpdate=true;group.add(balconies);
        rails.count=ri;rails.instanceMatrix.needsUpdate=true;group.add(rails);
        bars.count=rbi;bars.instanceMatrix.needsUpdate=true;group.add(bars);
      }
      const pipes=new THREE.InstancedMesh(new THREE.BoxGeometry(.13,h,.13),makeMaterial(0x5b625d),Math.max(2,Math.floor(w/10))*2),pipeDummy=new THREE.Object3D();let pi=0;
      for(let side=0;side<2;side++)for(let n=0;n<Math.max(1,Math.floor(w/10));n++){
        pipeDummy.position.set(-w/2+.6+n*(w/Math.max(1,Math.floor(w/10)-1)),h/2,(side?1:-1)*(d/2+.09));pipeDummy.updateMatrix();pipes.setMatrixAt(pi++,pipeDummy.matrix);
      }
      pipes.count=pi;pipes.instanceMatrix.needsUpdate=true;pipes.name=name+"-rainwater-pipes";group.add(pipes);
      const roofVentMat=makeMaterial(0x565d58);
      for(let v=0;v<Math.max(1,Math.floor(w/12));v++){
        const vent=addBox(group,name+"-roof-vent-"+v,[.8,.65,.8],[-w/2+3+v*10,h+.48,0],roofVentMat,false);
      }
      // A recessed entrance and worn canopy give each slab a human-scale ground floor.
      addBox(group,name+"-entrance-recess",[Math.min(3.2,w*.16),2.25,.12],[0,1.12,d/2+.065],makeMaterial(0x333a36),false);
      addBox(group,name+"-entrance-canopy",[Math.min(4.2,w*.2),.16,1.05],[0,2.34,d/2+.48],concreteMat,false);
      addBox(group,name+"-entrance-step",[Math.min(4.4,w*.22),.16,.85],[0,.08,d/2+.66],sidewalkMat,false);
      this.scene.add(group);addColliderBox(name,x,z,w+.5,d+.5,h);return group;
    };
    const lowBuilding=(name,x,z,w,d,h,mat,style="civic")=>{
      const group=new THREE.Group();group.name=name;group.position.set(x,0,z);
      const body=addBox(group,name+"-body",[w,h,d],[0,h/2,0],mat);
      if(name==="pripyat-hospital-126")body.name="pripyat-hospital-126-body";
      addBox(group,name+"-flat-roof",[w+.45,.32,d+.45],[0,h+.16,0],roofMat);
      const cols=Math.max(3,Math.floor(w/2.5)),winGeo=new THREE.BoxGeometry(.95,Math.min(2.15,h*.48),.08);
      const wins=new THREE.InstancedMesh(winGeo,darkGlass,cols*2);const dummy=new THREE.Object3D();let n=0;
      for(let c=0;c<cols;c++)for(let floor=0;floor<2;floor++){
        dummy.position.set(-w/2+(c+.5)*w/cols,Math.min(h-1.1,1.2+floor*2.25),d/2+.055);dummy.updateMatrix();wins.setMatrixAt(n++,dummy.matrix);
      }
      wins.count=n;wins.instanceMatrix.needsUpdate=true;group.add(wins);
      if(style==="civic"){
        addBox(group,name+"-entrance",[w*.22,2.7,.65],[0,1.35,d/2+.32],concreteMat);
        addBox(group,name+"-canopy",[w*.3,.18,1.3],[0,2.8,d/2+.7],roofMat);
        for(let s=0;s<4;s++)addBox(group,name+"-steps-"+s,[w*.34,.16,.55],[0,.12+s*.02,d/2+.95+s*.48],sidewalkMat,false);
        const columns=new THREE.InstancedMesh(new THREE.BoxGeometry(.34,Math.min(h-1,5.4),.42),concreteMat,Math.max(2,Math.floor(w/5)));
        for(let i=0;i<columns.count;i++){dummy.position.set(-w/2+2.5+i*5,Math.min(h-1,5.4)/2,d/2+.16);dummy.updateMatrix();columns.setMatrixAt(i,dummy.matrix);}
        columns.instanceMatrix.needsUpdate=true;columns.name=name+"-facade-pilasters";group.add(columns);
      }
      const vents=new THREE.InstancedMesh(new THREE.BoxGeometry(.75,.55,.75),makeMaterial(0x535a55),Math.max(1,Math.floor(w/8)));
      for(let i=0;i<vents.count;i++){dummy.position.set(-w/2+4+i*8,h+.42,0);dummy.updateMatrix();vents.setMatrixAt(i,dummy.matrix);}
      vents.instanceMatrix.needsUpdate=true;vents.name=name+"-roof-plant";group.add(vents);
      this.scene.add(group);addColliderBox(name,x,z,w+.5,d+.5,h);return group;
    };
    const cylinderBetween=(parent,name,a,b,r,mat,segments=8)=>{
      const va=new THREE.Vector3(...a),vb=new THREE.Vector3(...b),dir=new THREE.Vector3().subVectors(vb,va);
      const mesh=new THREE.Mesh(new THREE.CylinderGeometry(r,r,dir.length(),segments),mat);
      mesh.name=name;mesh.position.copy(va).add(vb).multiplyScalar(.5);mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),dir.normalize());mesh.castShadow=true;parent.add(mesh);return mesh;
    };

    // Main avenues, side streets, sidewalks and the open central square.
    const road=(name,w,d,x,z)=>{const m=addBox(this.scene,name,[w,.045,d],[x,-.015,z],roadMat,false);m.rotation.x=0;};
    road("lenin-avenue",12,184,0,-49);
    road("central-cross-street",126,10,0,-35);
    road("residential-east-road",8,96,39,-77);
    road("residential-west-road",8,92,-42,-78);
    addBox(this.scene,"square-paving",[76,.08,56],[0,-.015,-31],makeMaterial(0x555950),false);
    const sidewalk=(name,w,d,x,z)=>addBox(this.scene,name,[w,.16,d],[x,.045,z],sidewalkMat,false);
    sidewalk("west-sidewalk",2,184,-7.2,-49);sidewalk("east-sidewalk",2,184,7.2,-49);
    sidewalk("square-north-walk",76,2,0,-24);sidewalk("square-south-walk",76,2,0,-39);
    sidewalk("crosswalk-west",2,10,-15,-35);sidewalk("crosswalk-east",2,10,15,-35);
    // Faded lane markings are one instanced draw call.
    const dash=new THREE.InstancedMesh(new THREE.BoxGeometry(.16,.018,2.2),makeMaterial(0x8b8c7d),28),dashDummy=new THREE.Object3D();
    for(let i=0;i<28;i++){dashDummy.position.set(0,.025,37-i*6.2);dashDummy.updateMatrix();dash.setMatrixAt(i,dashDummy.matrix);}
    dash.instanceMatrix.needsUpdate=true;dash.name="worn-road-markings";this.scene.add(dash);

    // Dense but legible Soviet residential fabric around the civic centre.
    apartment("microdistrict-1-block-a",-22,-12,34,10,5,facadeB,{balconies:true});
    apartment("microdistrict-1-block-b",23,-12,34,10,5,facadeA,{balconies:true});
    apartment("microdistrict-2-nine-storey-west",-27,-58,42,12,9,facadeC,{balconies:true});
    apartment("microdistrict-2-nine-storey-east",28,-61,42,12,9,facadeB,{balconies:true});
    apartment("microdistrict-3-nine-storey-north",-25,-104,38,12,9,facadeA,{balconies:true});
    apartment("microdistrict-3-nine-storey-north-east",27,-106,40,12,9,brickMat,{balconies:true});
    apartment("sixteen-storey-tower",-58,-80,18,14,16,facadeC,{balconies:true});
    apartment("residential-slab-west",-64,-30,30,10,5,facadeB,{balconies:true});
    apartment("residential-slab-east",95,-31,30,10,5,facadeA,{balconies:true});

    // Central square landmarks: Hotel Polissya, Energetik Palace and Prometheus cinema.
    const hotel=apartment("hotel-polissya",55,-24,22,12,6,facadeB,{balconies:false});
    hotel.userData.landmark="Hotel Polissya";
    addBox(hotel,"hotel-central-facade",[5,8,.22],[0,8.5,6.12],facadeC);
    addBox(hotel,"hotel-roof-penthouse",[6.2,1.45,4.2],[0,14.45,0],facadeC);
    addBox(hotel,"hotel-roof-sign-panel",[5.6,.72,.2],[0,15.38,2.18],makeMaterial(0x5d625a),false);
    addBox(hotel,"hotel-entrance-marquee",[7,.24,1.35],[0,3.05,6.5],roofMat,false);
    for(let i=0;i<5;i++)addBox(hotel,"hotel-entrance-pillar-"+i,[.22,2.65,.22],[-3.1+i*1.55,1.35,6.72],concreteMat,false);
    const palace=lowBuilding("palace-of-culture-energetik",26,-30,34,17,8,facadeC,"civic");
    palace.userData.landmark="Palace of Culture Energetik";
    addBox(palace,"energetik-main-sign-panel",[12,.72,.16],[0,7.15,8.68],makeMaterial(0x686d65),false);
    addBox(palace,"energetik-portico-roof",[15,.35,2.4],[0,3.45,10.05],concreteMat,false);
    for(let i=0;i<7;i++)addBox(palace,"energetik-portico-column-"+i,[.34,3.25,.34],[-7+i*2.33,1.78,10.7],concreteMat,false);
    for(let i=0;i<5;i++)addBox(palace,"energetik-entry-step-"+i,[17,.12,.58],[0,.12+i*.02,9.3+i*.55],sidewalkMat,false);
    // Vertical window bays on the long public facade.
    const bayMat=new THREE.MeshStandardMaterial({color:0x333b3b,roughness:.5,metalness:.12});
    const bays=new THREE.InstancedMesh(new THREE.BoxGeometry(1.65,5.2,.12),bayMat,9),bd=new THREE.Object3D();
    for(let i=0;i<9;i++){bd.position.set(-14+i*3.5,4.35,8.58);bd.updateMatrix();bays.setMatrixAt(i,bd.matrix);}
    bays.instanceMatrix.needsUpdate=true;bays.name="energetik-window-bays";palace.add(bays);
    const cinema=lowBuilding("cinema-prometheus",75,-43,22,13,5.5,facadeB,"civic");
    cinema.userData.landmark="Cinema Prometheus";
    // The cinema sits east of Energetik; its forecourt includes the former Prometheus monument.
    const monumentBase=new THREE.Mesh(new THREE.CylinderGeometry(.72,.9,.42,8),concreteMat);
    monumentBase.position.set(0,.24,7.8);cinema.add(monumentBase);
    const monumentBody=new THREE.Mesh(new THREE.CylinderGeometry(.22,.34,1.9,7),makeMaterial(0x686b63));
    monumentBody.position.set(0,1.35,7.8);cinema.add(monumentBody);
    const monumentFlame=new THREE.Mesh(new THREE.TorusKnotGeometry(.34,.11,36,6,2,3),makeMaterial(0x77705e));
    monumentFlame.position.set(0,2.55,7.8);monumentFlame.rotation.x=.3;cinema.add(monumentFlame);
    const musicSchool=lowBuilding("pripyat-music-school",42,-48,14,10,4.2,facadeB,"plain");
    musicSchool.userData.landmark="Pripyat Music School";
    const cityAdministration=lowBuilding("pripyat-city-administration",55,-7,18,12,5.2,facadeC,"civic");
    cityAdministration.userData.landmark="City Administration";
    const shoppingCentre=lowBuilding("pripyat-shopping-centre",-25,-30,18,13,4.8,facadeB,"plain");
    shoppingCentre.userData.landmark="Pripyat Shopping Centre";
    const mosaicRing=new THREE.Mesh(new THREE.TorusGeometry(2.15,.22,6,28),new THREE.MeshStandardMaterial({color:0x89745d,roughness:.95}));
    mosaicRing.position.set(0,3.55,6.65);cinema.add(mosaicRing);
    const mosaicCore=new THREE.Mesh(new THREE.CircleGeometry(1.92,28),new THREE.MeshBasicMaterial({color:0x596b68,side:THREE.DoubleSide}));
    mosaicCore.position.set(0,3.55,6.61);cinema.add(mosaicCore);

    // The fairground lies beyond the civic square: wheel, low ticket pavilion and paths.
    const parkGroup=new THREE.Group();parkGroup.name="pripyat-amusement-park";parkGroup.position.set(21,0,-48);this.scene.add(parkGroup);
    // The full static wheel is loaded from the offline zone-start GLTF landmark kit.
    // Keep the park group for paths and vegetation; avoid a duplicate procedural wheel.
    lowBuilding("fairground-ticket-building",21,-57,12,7,3.4,facadeB,"plain");
    const pathMat=makeMaterial(0x55584f);
    addBox(parkGroup,"fairground-path",[22,.06,3],[0,.01,11],pathMat,false);
    const parkTrees=[];for(let i=0;i<34;i++){const a=i*2.399,r=11+(i%5)*2;parkTrees.push([21+Math.cos(a)*r,3.2,-48+Math.sin(a)*r+7]);}
    this._addTreeCanopies("fairground-trees",parkTrees,"broadleaf");

    // Avangard stadium: oval field and a modest concrete grandstand.
    const stadium=new THREE.Group();stadium.name="avangard-stadium";stadium.position.set(57,0,-112);this.scene.add(stadium);
    const field=new THREE.Mesh(new THREE.CircleGeometry(19,40),makeMaterial(0x424e3b));field.rotation.x=-Math.PI/2;field.position.y=.02;stadium.add(field);
    const track=new THREE.Mesh(new THREE.RingGeometry(20,25,48),makeMaterial(0x554e43));track.rotation.x=-Math.PI/2;track.position.y=.03;stadium.add(track);
    addBox(stadium,"stadium-grandstand",[31,5,5],[0,2.5,-25],concreteMat);
    for(let row=0;row<4;row++)addBox(stadium,"stadium-terrace-"+row,[29,.22,1.1],[0,1+row*.8,-22-row*.7],sidewalkMat,false);
    addColliderBox("avangard-stadium-grandstand",57,-137,32,6,5);

    // Hospital #126 is a larger institutional block on the eastern side of the district.
    const hospital=lowBuilding("pripyat-hospital-126",74,-61,29,18,10,facadeC,"civic");
    hospital.userData.landmark="Pripyat City Hospital No. 126";
    addBox(hospital,"hospital-entrance-sign",[7,.48,.12],[0,8.1,9.12],makeMaterial(0x666d68),false);
    addBox(hospital,"hospital-cross-vertical",[.34,1.35,.18],[0,8.95,9.22],makeMaterial(0x8c9288),false);
    addBox(hospital,"hospital-cross-horizontal",[1.18,.34,.18],[0,8.95,9.22],makeMaterial(0x8c9288),false);
    addBox(hospital,"hospital-ambulance-canopy",[8,.24,3],[0,3.5,10.1],roofMat,false);
    apartment("jupiter-factory-distant-block",-78,-126,42,20,4,brickMat,{balconies:false}).userData.landmark="Jupiter Factory district silhouette";

    // Abandoned tram/bus stops, utility poles, fences and roadside clutter.
    const poleMat=makeMaterial(0x494e47),poles=[];
    for(let i=0;i<13;i++){const z=18-i*12;poles.push([-9,4,z], [9,4,z]);}
    this._addInstanced("avenue-utility-poles",new THREE.CylinderGeometry(.09,.13,8,6),poleMat,poles);
    const treePositions=[];
    for(let i=0;i<105;i++){const side=i%2?1:-1,z=18-Math.floor(i/2)*3.15,x=side*(11+(i%7)*1.6);if(Math.abs(x)<20&&z>-5)continue;treePositions.push([x,3.1,z]);}
    for(let i=0;i<46;i++){const a=i*2.399,r=55+(i%8)*5;treePositions.push([Math.cos(a)*r,3.2,-57+Math.sin(a)*r]);}
    this._addTreeCanopies("pripyat-birch-and-poplar",treePositions.filter((_,i)=>i%3!==0),"birch");
    this._addTreeCanopies("pripyat-poplar",treePositions.filter((_,i)=>i%3===0),"poplar");

    // Street furniture, courtyards and everyday traces make the district read as a lived-in city.
    const benchInstances=[];
    const addBench=(name,x,z,rotation=0)=>benchInstances.push({name,x,z,rotation});
    const lampInstances=[];
    const addStreetLamp=(name,x,z)=>lampInstances.push({name,x,z});
    const carInstances=[];
    const addCar=(name,x,z,rotation,color)=>carInstances.push({name,x,z,rotation,color});
    const fenceLines=[];
    const addFence=(name,x1,z1,x2,z2,segments=12)=>fenceLines.push({name,x1,z1,x2,z2,segments});
    // Small residential courtyards between slab blocks: paths, benches and worn play areas.
    const courtyardMat=makeMaterial(0x50564e),sandMat=makeMaterial(0x766e5b);
    const courtyard=(name,x,z,w,d)=>{
      addBox(this.scene,name+"-worn-paving",[w,.055,d],[x,-.005,z],courtyardMat,false);
      addBox(this.scene,name+"-sandbox",[4,.18,3],[x-w*.24,.08,z+d*.18],makeMaterial(0x625e50),false);
      addBox(this.scene,name+"-sand",[3.65,.08,2.65],[x-w*.24,.18,z+d*.18],sandMat,false);
      addBench(name+"-bench-a",x+w*.25,z-d*.22,.15);
      addBench(name+"-bench-b",x-w*.28,z-d*.28,-.2);
    };
    courtyard("courtyard-west", -23,-20,18,12);
    courtyard("courtyard-east", 24,-19,18,12);
    courtyard("courtyard-north", -23,-82,20,13);
    courtyard("courtyard-east-north", 26,-84,20,13);
    // Fenced children's playground, deliberately quiet and overgrown rather than destroyed.
    const playground=new THREE.Group();playground.name="abandoned-playground";playground.position.set(-21,0,-84);this.scene.add(playground);
    const playMetal=makeMaterial(0x555d57),paint=makeMaterial(0x77705a);
    for(const x of [-3,3]){cylinderBetween(playground,"climbing-frame-upright-"+x,[x,.15,-1],[x,2.8,-1],.075,playMetal,6);}
    for(let i=0;i<7;i++)cylinderBetween(playground,"climbing-frame-rung-"+i,[-3,.45+i*.36,-1],[3,.45+i*.36,-1],.055,playMetal,6);
    for(const x of [-2.4,2.4])cylinderBetween(playground,"swing-frame-leg-"+x,[x,.1,2],[x,2.7,2],.07,playMetal,6);
    cylinderBetween(playground,"swing-frame-top",[-2.4,2.7,2],[2.4,2.7,2],.08,playMetal,8);
    for(const x of [-1.1,1.1]){
      cylinderBetween(playground,"swing-chain-a",[x,2.65,2],[x,1.1,2],.025,playMetal,5);
      cylinderBetween(playground,"swing-chain-b",[x+.34,2.65,2],[x+.34,1.1,2],.025,playMetal,5);
      addBox(playground,"swing-seat",[.62,.09,.3],[x+.17,1.02,2],paint,false);
    }
    addFence("playground-fence-north",-27,-88,-15,-88,8);
    addFence("playground-fence-west",-27,-88,-27,-79,6);
    addFence("playground-fence-east",-15,-88,-15,-79,6);
    // The amusement park has a low perimeter fence and a clear pedestrian entrance.
    addFence("fairground-fence-west",7,-60,7,-37,12);
    addFence("fairground-fence-north",7,-37,17,-37,6);
    addFence("fairground-fence-east",31,-37,33,-60,12);
    addFence("fairground-fence-south",7,-60,15,-60,5);
    // Parked cars and abandoned curbside transport add scale to the broad streets.
    addCar("soviet-sedan-west-01",-10,-17,Math.PI/2,0x59605a);
    addCar("soviet-sedan-east-01",10,-47,-Math.PI/2,0x6a6255);
    addCar("soviet-sedan-residential-01",-45,-62,0,0x66685f);
    addCar("soviet-sedan-hospital-01",54,-55,Math.PI/2,0x575e59);
    addCar("soviet-van-park-01",8,-91,Math.PI/2,0x6c6a5e);
    // Repeated lamp silhouettes are cheap meshes; only the existing single dynamic light casts illumination.
    for(let i=0;i<8;i++){const z=12-i*17;addStreetLamp("lenin-avenue-lamp-"+i,-8.7,z);addStreetLamp("lenin-avenue-lamp-east-"+i,8.7,z);}
    addStreetLamp("square-lamp-west",-38,-31);addStreetLamp("square-lamp-east",38,-31);
    addBench("square-bench-west",-35,-26,.2);addBench("square-bench-east",35,-26,-.2);
    // Batch repeated street furniture into instanced draws for the mobile GPU.
    const transformPart=(x,z,rotation,ox,oy,oz,rx=0)=>{
      const parent=new THREE.Object3D();parent.position.set(x,0,z);parent.rotation.y=rotation;parent.updateMatrix();
      const child=new THREE.Object3D();child.position.set(ox,oy,oz);child.rotation.x=rx;child.updateMatrix();return parent.matrix.clone().multiply(child.matrix);
    };
    const benchSeatGeo=new THREE.BoxGeometry(1.75,.12,.42),benchBackGeo=new THREE.BoxGeometry(1.75,.12,.12);
    const benchLegGeo=new THREE.BoxGeometry(.1,.5,.1),benchSupportGeo=new THREE.BoxGeometry(.08,.72,.08);
    const benchWood=makeMaterial(0x655a48),benchMetal=makeMaterial(0x454c47);
    const benchSeats=new THREE.InstancedMesh(benchSeatGeo,benchWood,benchInstances.length),benchBacks=new THREE.InstancedMesh(benchBackGeo,benchWood,benchInstances.length);
    const benchLegs=new THREE.InstancedMesh(benchLegGeo,benchMetal,benchInstances.length*2),benchSupports=new THREE.InstancedMesh(benchSupportGeo,benchMetal,benchInstances.length*2);
    for(let i=0;i<benchInstances.length;i++){const b=benchInstances[i];
      benchSeats.setMatrixAt(i,transformPart(b.x,b.z,b.rotation,0,.52,0));benchBacks.setMatrixAt(i,transformPart(b.x,b.z,b.rotation,0,.92,-.17));
      for(let s=0;s<2;s++){const side=s? .68:-.68;benchLegs.setMatrixAt(i*2+s,transformPart(b.x,b.z,b.rotation,side,.25,0));benchSupports.setMatrixAt(i*2+s,transformPart(b.x,b.z,b.rotation,side,.75,-.16));}
    }
    for(const mesh of [benchSeats,benchBacks,benchLegs,benchSupports]){mesh.instanceMatrix.needsUpdate=true;mesh.castShadow=true;mesh.receiveShadow=true;this.scene.add(mesh);}
    benchSeats.name="residential-benches-seats";benchBacks.name="residential-benches-backs";benchLegs.name="residential-benches-legs";benchSupports.name="residential-benches-supports";
    const lampPole=new THREE.InstancedMesh(new THREE.BoxGeometry(.13,5.4,.13),poleMat,lampInstances.length);
    const lampArms=new THREE.InstancedMesh(new THREE.BoxGeometry(1.05,.1,.1),poleMat,lampInstances.length);
    const lampHoods=new THREE.InstancedMesh(new THREE.BoxGeometry(.62,.16,.34),makeMaterial(0x65685e),lampInstances.length);
    for(let i=0;i<lampInstances.length;i++){const l=lampInstances[i];
      lampPole.setMatrixAt(i,transformPart(l.x,l.z,0,0,2.7,0));
      lampArms.setMatrixAt(i,transformPart(l.x,l.z,0,.45,5.2,0));
      lampHoods.setMatrixAt(i,transformPart(l.x,l.z,0,.78,5.08,0));
    }
    for(const mesh of [lampPole,lampArms,lampHoods]){mesh.instanceMatrix.needsUpdate=true;mesh.castShadow=true;mesh.receiveShadow=true;this.scene.add(mesh);}
    lampPole.name="avenue-lamp-poles";lampArms.name="avenue-lamp-arms";lampHoods.name="avenue-lamp-hoods";
    // Fences share only two draw calls: posts and scaled horizontal rails.
    const fencePosts=[],fenceRails=[];
    for(const fline of fenceLines){const dx=fline.x2-fline.x1,dz=fline.z2-fline.z1,len=Math.hypot(dx,dz),angle=Math.atan2(dx,dz);
      for(let i=0;i<=fline.segments;i++){const t=i/fline.segments;fencePosts.push({x:fline.x1+dx*t,z:fline.z1+dz*t,angle});}
      fenceRails.push({x:(fline.x1+fline.x2)/2,z:(fline.z1+fline.z2)/2,angle,len,y:.35});
      fenceRails.push({x:(fline.x1+fline.x2)/2,z:(fline.z1+fline.z2)/2,angle,len,y:1.05});
    }
    const fencePostMesh=new THREE.InstancedMesh(new THREE.BoxGeometry(.12,1.35,.12),poleMat,fencePosts.length);
    const fenceRailMesh=new THREE.InstancedMesh(new THREE.BoxGeometry(.08,.08,1),poleMat,fenceRails.length);
    const fenceDummy=new THREE.Object3D();
    for(let i=0;i<fencePosts.length;i++){const p=fencePosts[i];fenceDummy.position.set(p.x,.68,p.z);fenceDummy.rotation.y=p.angle;fenceDummy.updateMatrix();fencePostMesh.setMatrixAt(i,fenceDummy.matrix);}
    for(let i=0;i<fenceRails.length;i++){const r=fenceRails[i];fenceDummy.position.set(r.x,r.y,r.z);fenceDummy.rotation.y=r.angle;fenceDummy.scale.set(1,1,r.len);fenceDummy.updateMatrix();fenceRailMesh.setMatrixAt(i,fenceDummy.matrix);}
    for(const mesh of [fencePostMesh,fenceRailMesh]){mesh.instanceMatrix.needsUpdate=true;mesh.castShadow=true;mesh.receiveShadow=true;this.scene.add(mesh);}
    fencePostMesh.name="pripyat-fence-posts";fenceRailMesh.name="pripyat-fence-rails";
    // Five derelict car silhouettes use a handful of instanced component meshes.
    const carBodyGeo=new THREE.BoxGeometry(3.65,.78,1.58),carCabinGeo=new THREE.BoxGeometry(1.95,.76,1.35);
    const carGlassGeo=new THREE.BoxGeometry(.08,.55,1.16),carRearGlassGeo=new THREE.BoxGeometry(.08,.5,1.12);
    const carSideGlassGeo=new THREE.BoxGeometry(1.5,.43,.045),carWheelGeo=new THREE.CylinderGeometry(.34,.34,.18,10);
    const carBumperGeo=new THREE.BoxGeometry(.12,.16,1.72),carGlass= new THREE.MeshStandardMaterial({color:0x303a39,roughness:.5,metalness:.08});
    const carTire=makeMaterial(0x252825),carMetal=makeMaterial(0x62645c);
    const carBodies=new THREE.InstancedMesh(carBodyGeo,makeMaterial(0x62645b),carInstances.length);
    const carCabins=new THREE.InstancedMesh(carCabinGeo,makeMaterial(0x62645b),carInstances.length);
    const carWindshields=new THREE.InstancedMesh(carGlassGeo,carGlass,carInstances.length),carRearWindows=new THREE.InstancedMesh(carRearGlassGeo,carGlass,carInstances.length);
    const carSideWindows=new THREE.InstancedMesh(carSideGlassGeo,carGlass,carInstances.length*2),carWheels=new THREE.InstancedMesh(carWheelGeo,carTire,carInstances.length*4);
    const carBumpers=new THREE.InstancedMesh(carBumperGeo,carMetal,carInstances.length*2);
    for(let i=0;i<carInstances.length;i++){const car=carInstances[i],rot=car.rotation;
      carBodies.setMatrixAt(i,transformPart(car.x,car.z,rot,0,.72,0));carBodies.setColorAt(i,new THREE.Color(car.color));
      carCabins.setMatrixAt(i,transformPart(car.x,car.z,rot,-.12,1.43,0));carCabins.setColorAt(i,new THREE.Color(car.color));
      carWindshields.setMatrixAt(i,transformPart(car.x,car.z,rot,.88,1.47,0));carRearWindows.setMatrixAt(i,transformPart(car.x,car.z,rot,-1.12,1.47,0));
      for(let s=0;s<2;s++)carSideWindows.setMatrixAt(i*2+s,transformPart(car.x,car.z,rot,-.12,1.48,s? .72:-.72));
      let wi=0;for(let axle of [-1.12,1.12])for(let side of [-.83,.83]){carWheels.setMatrixAt(i*4+wi++,transformPart(car.x,car.z,rot,axle,.38,side,Math.PI/2));}
      carBumpers.setMatrixAt(i*2,transformPart(car.x,car.z,rot,1.87,.52,0));carBumpers.setMatrixAt(i*2+1,transformPart(car.x,car.z,rot,-1.87,.52,0));
    }
    for(const mesh of [carBodies,carCabins,carWindshields,carRearWindows,carSideWindows,carWheels,carBumpers]){mesh.instanceMatrix.needsUpdate=true;mesh.castShadow=true;mesh.receiveShadow=true;this.scene.add(mesh);}
    carBodies.name="soviet-sedan-fleet-bodies";carCabins.name="soviet-sedan-fleet-cabins";carWindshields.name="soviet-sedan-fleet-windshields";carRearWindows.name="soviet-sedan-fleet-rear-windows";carSideWindows.name="soviet-sedan-fleet-side-windows";carWheels.name="soviet-sedan-fleet-wheels";carBumpers.name="soviet-sedan-fleet-bumpers";


    // Real Pripyat references show vegetation reclaiming the pavement edges,
    // with leaf litter and broken asphalt rather than clean, empty road slabs.
    const decayDummy=new THREE.Object3D(),weedItems=[],leafItems=[],crackItems=[];
    for(let i=0;i<220;i++){
      const side=i%2===0?-1:1,z=18-((i*37)%175),edge=7.1+((i*19)%34)/10;
      weedItems.push({x:side*edge,y:.2,z,ry:(i*1.73)%6.28,sx:.65+(i%4)*.16,sy:.65+(i%5)*.12,sz:.65+(i%3)*.2});
    }
    const weedMesh=new THREE.InstancedMesh(new THREE.ConeGeometry(.12,.42,3),makeMaterial(0x566149),weedItems.length);
    for(let i=0;i<weedItems.length;i++){const p=weedItems[i];decayDummy.position.set(p.x,p.y,p.z);decayDummy.rotation.y=p.ry;decayDummy.scale.set(p.sx,p.sy,p.sz);decayDummy.updateMatrix();weedMesh.setMatrixAt(i,decayDummy.matrix);}
    weedMesh.instanceMatrix.needsUpdate=true;weedMesh.name="overgrown-road-edges";weedMesh.castShadow=false;weedMesh.receiveShadow=false;this.scene.add(weedMesh);this.instanced.push(weedMesh);
    const leafGeometry=new THREE.PlaneGeometry(.34,.18),leafMaterial=new THREE.MeshBasicMaterial({color:0x625943,side:THREE.DoubleSide});
    const leaves=new THREE.InstancedMesh(leafGeometry,leafMaterial,260);
    for(let i=0;i<260;i++){
      const x=((i*43)%940)/10-47,z=-((i*67)%1450)/10-4;
      decayDummy.position.set(x,.012,z);decayDummy.rotation.set(-Math.PI/2,0,(i*2.17)%6.28);
      const scale=.45+(i%5)*.17;decayDummy.scale.set(scale,scale,1);decayDummy.updateMatrix();leaves.setMatrixAt(i,decayDummy.matrix);
    }
    leaves.instanceMatrix.needsUpdate=true;leaves.name="fallen-leaves-and-litter";leaves.castShadow=false;leaves.receiveShadow=false;this.scene.add(leaves);this.instanced.push(leaves);
    const cracks=new THREE.InstancedMesh(new THREE.BoxGeometry(1,.012,.035),makeMaterial(0x151b18),96);
    for(let i=0;i<96;i++){
      const x=((i*29)%110)/10-5.5,z=16-((i*47)%180),length=.35+(i%6)*.24;
      decayDummy.position.set(x,.018,z);decayDummy.rotation.y=((i*1.31)%1.2)-.6;decayDummy.scale.set(length,1,1);decayDummy.updateMatrix();cracks.setMatrixAt(i,decayDummy.matrix);
    }
    cracks.instanceMatrix.needsUpdate=true;cracks.name="cracked-lenin-avenue-asphalt";cracks.castShadow=false;cracks.receiveShadow=false;this.scene.add(cracks);this.instanced.push(cracks);
    this._addInstanced("roadside-grass",new THREE.ConeGeometry(.13,.62,3),makeMaterial(0x59634a),this._grassPositions());
    this._addBillboards();this._addDust();

    // Small points of interest and environmental lights; no combat encounter is implied.
    const busStop=new THREE.Group();busStop.name="abandoned-bus-stop";busStop.position.set(-10,0,-8);this.scene.add(busStop);
    addBox(busStop,"bus-stop-roof",[4,.16,1.4],[0,2.55,0],roofMat);
    for(const x of [-1.8,1.8])addBox(busStop,"bus-stop-post",[.12,2.5,.12],[x,1.25,0],poleMat);
    addBox(busStop,"bus-stop-bench",[2,.18,.42],[0,.55,-.25],makeMaterial(0x625747),false);
    const timetable=addBox(busStop,"bus-stop-timetable",[.56,.82,.055],[-1.25,1.38,.08],makeMaterial(0x77796e),false);timetable.name="bus-stop-timetable";timetable.userData.questTarget="bus-stop-timetable";timetable.userData.message="Расписание осмотрено.";this.interactables.push(timetable);
    addBox(busStop,"bus-stop-route-plate",[.68,.22,.07],[0,2.25,.04],makeMaterial(0x7a755f),false);
    const note=new THREE.Mesh(new THREE.BoxGeometry(.28,.025,.38),new THREE.MeshStandardMaterial({color:0xb9b39c,roughness:1}));
    note.position.set(-3,.76,5.4);note.rotation.x=-.12;note.name="field-note";note.userData.flag="found_first_note";note.userData.questTarget="field-note";note.userData.message="Записка добавлена в журнал.";this.scene.add(note);this.interactables.push(note);
    const addEvidence=(name,position,size,color,target,message)=>{
      const base=new THREE.Mesh(new THREE.BoxGeometry(size[0],size[1],size[2]),new THREE.MeshStandardMaterial({color,roughness:.92}));
      base.position.set(position[0],position[1],position[2]);base.rotation.y=position[3]||0;base.name=name;base.userData.questTarget=target;base.userData.message=message;this.scene.add(base);this.interactables.push(base);
      const glint=new THREE.Mesh(new THREE.BoxGeometry(size[0]*.72,.012,.012),new THREE.MeshBasicMaterial({color:0x9b9a79}));
      glint.position.set(position[0],position[1]+size[1]*.58,position[2]);glint.rotation.y=position[3]||0;glint.name=name+"-detail";this.scene.add(glint);
      return base;
    };
    const radioEvidence=addEvidence("radio-log",[-10,.76,-8.15,.12],[.34,.08,.22],0x514b3d,"radio-log","На диктофоне осталась короткая запись: «Если кто-то услышит… мы ушли к больнице». Запись добавлена в журнал.");radioEvidence.visible=true;
    addEvidence("hospital-register",[74,1.18,-51.2,0],[.42,.055,.3],0x6a6251,"hospital-register","В журнале отмечена незакрытая смена. Страница добавлена в журнал.");
    addEvidence("cinema-poster",[59,1.55,-35.6,0],[.62,.92,.035],0x77705c,"cinema-poster","На выцветшей афише ещё читается название последнего показа.");
    addEvidence("park-map",[21,1.22,-37.4,0],[.52,.62,.045],0x77766a,"park-map","Схема парка показывает закрытые дорожки и старый вход.");
    const anomaly=new THREE.PointLight(0x78927c,.35,7,2);anomaly.position.set(5,.8,-61);this.scene.add(anomaly);this.environmentLights.push(anomaly);
    const lamp=new THREE.PointLight(0xb59a69,.32,11,2);lamp.position.set(-27,4,-31);this.scene.add(lamp);this.environmentLights.push(lamp);
    this.fireLight=new THREE.PointLight(0x9c7951,.22,7,2);this.fireLight.position.set(21,.8,-58);this.scene.add(this.fireLight);this.environmentLights.push(this.fireLight);
    this.scene.fog=new THREE.FogExp2(0x697267,0.0135);
    // Clear metadata for level select, map/debug overlays and future quest scripting.
    this.landmarks=[
      {id:"hotel-polissya",name:"Гостиница «Полесье»",position:[31,0,-24]},
      {id:"energetik",name:"Дворец культуры «Энергетик»",position:[26,0,-30]},
      {id:"prometheus",name:"Кинотеатр «Прометей»",position:[59,0,-43]},
      {id:"fairground",name:"Парк аттракционов",position:[21,0,-48]},
      {id:"stadium",name:"Стадион «Авангард»",position:[57,0,-112]},
      {id:"hospital-126",name:"Городская больница №126",position:[74,0,-61]},
      {id:"chernobyl-npp-unit-4",name:"Четвёртый энергоблок ЧАЭС",position:[670,0,740]}
    ];
  }
  _buildDistantPowerPlant(){
    // The real plant lies south-east of Pripyat. Keep it beyond the playable
    // city footprint so it reads as a distant skyline landmark, not a nearby level prop.
    const group=new THREE.Group();
    group.name="chernobyl-npp-distant-silhouette";
    group.position.set(670,0,740);
    const shellMat=new THREE.MeshStandardMaterial({color:0x858d86,metalness:.28,roughness:.82,fog:false});
    const concreteMat=new THREE.MeshStandardMaterial({color:0x656f68,roughness:.94,fog:false});
    const roofMat=new THREE.MeshStandardMaterial({color:0x737d75,metalness:.16,roughness:.88,fog:false});
    const darkMat=new THREE.MeshStandardMaterial({color:0x424b46,roughness:.96,fog:false});
    const stackRed=new THREE.MeshStandardMaterial({color:0x8b655b,roughness:.9,fog:false});
    const stackPale=new THREE.MeshStandardMaterial({color:0x9aa097,roughness:.9,fog:false});
    const add=(name,geometry,material,x,y,z)=>{
      const mesh=new THREE.Mesh(geometry,material);
      mesh.name=name;mesh.position.set(x,y,z);mesh.castShadow=false;mesh.receiveShadow=false;
      group.add(mesh);return mesh;
    };
    // New Safe Confinement: scaled 1:2 from the real 257 m span,
    // 108 m height and 162 m length (VINCI / EBRD project dimensions).
    // Keep its wide arch and long axis readable from Pripyat's open streets.
    const outer=64.25,inner=60.5,archLength=81;
    const profile=new THREE.Shape();
    profile.moveTo(-outer,0);profile.lineTo(outer,0);
    profile.absarc(0,0,outer,0,Math.PI,false);profile.closePath();
    const opening=new THREE.Path();
    opening.moveTo(-inner,0);opening.absarc(0,0,inner,Math.PI,0,true);opening.lineTo(-inner,0);
    profile.holes.push(opening);
    const shellGeometry=new THREE.ExtrudeGeometry(profile,{depth:archLength,steps:1,bevelEnabled:false,curveSegments:48});
    shellGeometry.translate(0,0,-archLength/2);
    add("chernobyl-reactor-4-new-safe-confinement",shellGeometry,shellMat,0,0,0);

    // The real NSC is a 13-arch steel frame with longitudinal members.
    // Reproduce its unmistakable ribbed silhouette without expensive shadows.
    const ribMat=new THREE.MeshStandardMaterial({color:0x9aa39d,metalness:.62,roughness:.48,fog:false});
    const ribRadius=outer+.45;
    const ribGeometry=new THREE.TorusGeometry(ribRadius,.48,5,64,Math.PI);
    const ribs=new THREE.InstancedMesh(ribGeometry,ribMat,13),ribDummy=new THREE.Object3D();
    for(let i=0;i<13;i++){
      const z=-archLength/2+i*(archLength/12);
      ribDummy.position.set(0,0,z);ribDummy.updateMatrix();ribs.setMatrixAt(i,ribDummy.matrix);
    }
    ribs.instanceMatrix.needsUpdate=true;ribs.name="chernobyl-nsc-transverse-arches";
    ribs.castShadow=false;ribs.receiveShadow=false;group.add(ribs);
    const railGeometry=new THREE.BoxGeometry(.72,.72,archLength);
    const rails=new THREE.InstancedMesh(railGeometry,ribMat,11),railDummy=new THREE.Object3D();
    for(let i=-5;i<=5;i++){
      const x=i*10.5,y=Math.sqrt(Math.max(0,ribRadius*ribRadius-x*x));
      railDummy.position.set(x,y,0);railDummy.updateMatrix();rails.setMatrixAt(i+5,railDummy.matrix);
    }
    rails.instanceMatrix.needsUpdate=true;rails.name="chernobyl-nsc-longitudinal-rails";
    rails.castShadow=false;rails.receiveShadow=false;group.add(rails);

    // The older reactor/turbine buildings remain visible beneath and beside the arch.
    add("chernobyl-reactor-4-building",new THREE.BoxGeometry(34,15,58),concreteMat,0,7.5,-1);
    add("chernobyl-reactor-4-roof",new THREE.BoxGeometry(31,1.1,55),roofMat,0,15.2,-1);
    add("chernobyl-turbine-hall",new THREE.BoxGeometry(42,11,94),concreteMat,-43,5.5,-7);
    add("chernobyl-turbine-hall-roof",new THREE.BoxGeometry(40,1.2,90),roofMat,-43,11.6,-7);
    add("chernobyl-adjacent-unit",new THREE.BoxGeometry(30,18,42),concreteMat,43,9,-15);
    add("chernobyl-adjacent-unit-roof",new THREE.BoxGeometry(28,1,40),roofMat,43,18.5,-15);
    // The distinctive ventilation stack is deliberately narrow; no oversized cooling towers.
    const stackX=31,stackZ=24,stackHeight=38;
    add("chernobyl-ventilation-stack",new THREE.CylinderGeometry(2.2,3.1,stackHeight,10),stackPale,stackX,stackHeight/2,stackZ);
    for(let i=0;i<4;i++){
      const y=6+i*8;
      add("chernobyl-ventilation-stack-band-"+i,new THREE.CylinderGeometry(2.23,2.23,1.35,10),i%2===0?stackRed:stackPale,stackX,y,stackZ);
    }
    // A restrained gantry silhouette helps the plant read as an industrial complex.
    const gantryMat=roofMat;
    for(const z of [-35,25]){
      add("chernobyl-gantry-leg-left-"+z,new THREE.BoxGeometry(1.2,17,1.2),gantryMat,-69,8.5,z);
      add("chernobyl-gantry-leg-right-"+z,new THREE.BoxGeometry(1.2,17,1.2),gantryMat,-17,8.5,z);
      add("chernobyl-gantry-crossbeam-"+z,new THREE.BoxGeometry(54,1.2,1.2),gantryMat,-43,17,z);
    }
    this.scene.add(group);
    return group;
  }
  _buildExpandedDistricts(){
    // Expand the playable footprint to roughly 3x in each horizontal direction.
    // The original civic core stays intact; six deliberately different districts
    // are added around it and linked by roads so the larger map is not empty padding.
    const asphalt=makeMaterial(0x252b27),concrete=makeMaterial(0x77796f),brick=makeMaterial(0x765b4a);
    const pale=makeMaterial(0x89877a),rust=makeMaterial(0x665747),forest=makeMaterial(0x39483a);
    const road=(name,x,z,w,d,rotation=0)=>{const m=new THREE.Mesh(new THREE.BoxGeometry(w,.05,d),asphalt);m.name=name;m.position.set(x,-.025,z);m.rotation.y=rotation;this.scene.add(m);};
    const pad=(name,x,z,w,d,color)=>{const m=new THREE.Mesh(new THREE.BoxGeometry(w,.08,d),makeMaterial(color));m.name=name;m.position.set(x,-.045,z);this.scene.add(m);};
    const instanceBatch=(name,geometry,material,items)=>{
      const mesh=new THREE.InstancedMesh(geometry,material,items.length),dummy=new THREE.Object3D();
      for(let i=0;i<items.length;i++){
        const item=items[i];dummy.position.set(item.x,item.y,item.z);
        dummy.rotation.set(item.rx||0,item.ry||0,item.rz||0);
        dummy.scale.set(item.sx||1,item.sy||1,item.sz||1);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);
      }
      mesh.count=items.length;mesh.instanceMatrix.needsUpdate=true;mesh.name=name;
      mesh.castShadow=false;mesh.receiveShadow=false;this.scene.add(mesh);return mesh;
    };
    const block=(name,x,z,w,d,h,mat,style=0)=>{
      const g=new THREE.Group();g.name=name;g.position.set(x,0,z);
      const body=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);body.name=name+"-shell";body.position.y=h/2;body.castShadow=true;body.receiveShadow=true;g.add(body);
      const roof=new THREE.Mesh(new THREE.BoxGeometry(w+.4,.3,d+.4),rust);roof.position.y=h+.15;g.add(roof);
      const cols=Math.max(2,Math.floor(w/3.5)),rows=Math.max(1,Math.floor(h/3));
      const winMat=new THREE.MeshStandardMaterial({color:style===2?0x343b38:0x303735,roughness:.82});
      const win=new THREE.InstancedMesh(new THREE.BoxGeometry(.8,1.05,.07),winMat,cols*rows*2),o=new THREE.Object3D();let n=0;
      for(let y=0;y<rows;y++)for(let c=0;c<cols;c++){o.position.set(-w/2+(c+.5)*w/cols,1.3+y*2.7,d/2+.05);o.updateMatrix();win.setMatrixAt(n++,o.matrix);o.position.z=-d/2-.05;o.updateMatrix();win.setMatrixAt(n++,o.matrix);}
      win.count=n;win.instanceMatrix.needsUpdate=true;g.add(win);this.scene.add(g);
      this.addCollider({type:"aabb",id:name,min:[x-w/2,0,z-d/2],max:[x+w/2,h,z+d/2]});return g;
    };
    const trees=(name,cx,cz,count,rx,rz,shape="broadleaf")=>{
      const positions=[];for(let i=0;i<count;i++){const a=i*2.399963,r=.35+((i*37)%100)/100;positions.push([cx+Math.cos(a)*rx*r,2.7,cz+Math.sin(a)*rz*r]);}
      this._addTreeCanopies(name,positions,shape);
    };
    // Six radial connectors: the player can walk from the central district into each region.
    road("north-west-connector",-125,-185,9,180);
    road("north-east-connector",125,-185,9,180);
    road("south-west-connector",-125,105,9,180);
    road("south-east-connector",125,105,9,180);
    road("far-north-avenue",0,-265,260,10);
    road("far-south-avenue",0,205,260,10);
    road("west-cross-avenue",-265,0,10,250);
    road("east-cross-avenue",265,0,10,250);

    // Faded lane markings make the connectors read as roads rather than flat strips.
    const zRoadDashes=[],xRoadDashes=[],zRoadEdges=[],xRoadEdges=[];
    for(const x of [-125,125]){
      for(let z=-268;z<=-102;z+=8)zRoadDashes.push({x,y:.008,z});
      for(let z=18;z<=192;z+=8)zRoadDashes.push({x,y:.008,z});
      for(const z of [-185,105])for(const side of [-1,1])zRoadEdges.push({x:x+side*4.45,y:.006,z,sz:180});
    }
    for(const z of [-265,205]){
      for(let x=-126;x<=126;x+=8)xRoadDashes.push({x,y:.008,z});
      for(const side of [-1,1])xRoadEdges.push({x:0,y:.006,z:z+side*4.45,sx:260});
    }
    for(const x of [-265,265]){
      for(let z=-120;z<=120;z+=8)zRoadDashes.push({x,y:.008,z});
      for(const side of [-1,1])zRoadEdges.push({x:x+side*4.45,y:.006,z:0,sz:250});
    }
    const lanePaint=makeMaterial(0x9b9b80);
    instanceBatch("district-road-center-dashes-z",new THREE.BoxGeometry(.12,.018,2.6),lanePaint,zRoadDashes);
    instanceBatch("district-road-center-dashes-x",new THREE.BoxGeometry(2.6,.018,.12),lanePaint,xRoadDashes);
    instanceBatch("district-road-edge-lines-z",new THREE.BoxGeometry(.08,.014,1),lanePaint,zRoadEdges);
    instanceBatch("district-road-edge-lines-x",new THREE.BoxGeometry(1,.014,.08),lanePaint,xRoadEdges);

    // District A — overgrown woodland edge: broken service tracks, irregular tree belts,
    // a small ranger/utility hut and a clearing; no regular urban street grid.
    pad("woodland-clearing",-250,-245,142,132,0x3e493c);
    road("woodland-service-track",-250,-245,5,128,.22);
    block("woodland-utility-hut",-278,-232,12,9,3.2,brick,0);
    block("woodland-pump-house",-222,-268,16,12,4.1,pale,2);
    trees("woodland-dense-birch",-250,-245,92,67,61,"birch");
    const stumpItems=[];for(let i=0;i<8;i++){const x=-310+(i%4)*38,z=-294+Math.floor(i/4)*82;stumpItems.push({x,y:.28,z});}
    instanceBatch("woodland-stumps",new THREE.CylinderGeometry(.28,.38,.55,6),rust,stumpItems);
    const powerPoleItems=[],powerCrossarms=[],powerWireItems=[];
    for(let i=0;i<6;i++){
      const z=-300+i*25,x=-318;
      powerPoleItems.push({x,y:2.9,z});
      powerCrossarms.push({x,y:5.25,z});
      this.addCollider({type:"aabb",id:"woodland-power-pole-collider-"+i,min:[x-.16,0,z-.16],max:[x+.16,5.8,z+.16]});
      if(i<5)for(const offset of [-.65,.65])powerWireItems.push({x:x+offset,y:4.85,z:z+12.5});
    }
    instanceBatch("woodland-utility-poles",new THREE.CylinderGeometry(.12,.2,5.8,5),rust,powerPoleItems);
    instanceBatch("woodland-power-crossarms",new THREE.BoxGeometry(2.4,.16,.18),rust,powerCrossarms);
    instanceBatch("woodland-overhead-wires",new THREE.BoxGeometry(.035,.035,25),makeMaterial(0x282d29),powerWireItems);

    // District B — industrial service yard: long sheds, loading apron, pipe racks,
    // storage tanks and a rail spur; deliberately orthogonal and hard-surfaced.
    pad("industrial-yard-apron",250,-245,154,132,0x454943);
    road("industrial-yard-main-road",250,-245,8,145);
    const loadingDoors=[],loadingDockItems=[],ventItems=[];
    for(let i=0;i<4;i++){
      const x=198+i*35;
      block("industrial-long-workshop-"+i,x,-220,25,15,7.5+i%2*2,i%2?brick:pale,2);
      for(const offset of [-6.5,6.5]){
        loadingDoors.push({x:x+offset,y:2.1,z:-212.38});
        loadingDockItems.push({x:x+offset,y:.28,z:-208.8});
      }
      ventItems.push({x,y:7.8+i%2*2,z:-220});
    }
    const loadingDoorMaterial=makeMaterial(0x343a35);
    instanceBatch("industrial-workshop-loading-doors",new THREE.BoxGeometry(4.6,4.2,.12),loadingDoorMaterial,loadingDoors);
    instanceBatch("industrial-workshop-loading-docks",new THREE.BoxGeometry(6.5,.55,4),concrete,loadingDockItems);
    instanceBatch("industrial-workshop-roof-vents",new THREE.BoxGeometry(1.4,.7,1.4),rust,ventItems);
    const loadingRampItems=[],loadingRampAngle=Math.atan(.55/2);
    for(let i=0;i<loadingDockItems.length;i++){
      const p=loadingDockItems[i];
      this.addCollider({type:"aabb",id:"industrial-loading-dock-collider-"+i,min:[p.x-3.25,0,p.z-2],max:[p.x+3.25,.56,p.z+2]});
      loadingRampItems.push({x:p.x,y:.28,z:-211.8,rx:loadingRampAngle});
      this.addRamp({minX:p.x-3.25,maxX:p.x+3.25,minZ:-212.8,maxZ:-210.8,startY:.55,endY:0,axis:"z"});
    }
    instanceBatch("industrial-workshop-loading-ramps",new THREE.BoxGeometry(6.5,.08,2),concrete,loadingRampItems);
    const tankPositions=[];for(let i=0;i<3;i++){
      const tankX=210+i*39;tankPositions.push({x:tankX,y:4,z:-286});
      this.addCollider({type:"aabb",id:"industrial-storage-tank-collider-"+i,min:[tankX-5,0,-291],max:[tankX+5,8.5,-281]});
    }
    instanceBatch("industrial-storage-tanks",new THREE.CylinderGeometry(5,5,8,12),makeMaterial(0x666b63),tankPositions);
    instanceBatch("industrial-storage-tank-caps",new THREE.CylinderGeometry(5,5,.35,12),rust,tankPositions.map(p=>({x:p.x,y:8.15,z:p.z})));
    const pipeItems=[];for(let i=0;i<5;i++)pipeItems.push({x:185+i*31,y:5.2,z:-245});
    instanceBatch("industrial-pipe-racks",new THREE.BoxGeometry(2,.22,78),rust,pipeItems);
    const yardFencePosts=[],yardFenceLongRails=[],yardFenceCrossRails=[];
    for(const x of [170,330]){
      for(let z=-315;z<=-175;z+=12)yardFencePosts.push({x,y:1.2,z});
      for(let z=-309;z<=-181;z+=12)for(const y of [.72,1.82])yardFenceLongRails.push({x,y,z});
      this.addCollider({type:"aabb",id:"industrial-yard-fence-side-"+x,min:[x-.08,0,-315],max:[x+.08,2.4,-175]});
    }
    for(const z of [-315,-175]){
      for(const [a,b] of [[176,230],[270,324]]){
        for(let x=a;x<=b;x+=12)yardFencePosts.push({x,y:1.2,z});
        for(const y of [.72,1.82])for(let x=a+6;x<=b-6;x+=12)yardFenceCrossRails.push({x,y,z});
        this.addCollider({type:"aabb",id:"industrial-yard-fence-edge-"+z+"-"+a,min:[a,0,z-.08],max:[b,2.4,z+.08]});
      }
    }
    instanceBatch("industrial-yard-fence-posts",new THREE.BoxGeometry(.16,2.4,.16),rust,yardFencePosts);
    instanceBatch("industrial-yard-fence-long-rails",new THREE.BoxGeometry(.12,.12,12),rust,yardFenceLongRails);
    instanceBatch("industrial-yard-fence-cross-rails",new THREE.BoxGeometry(12,.12,.12),rust,yardFenceCrossRails);

    // District C — low-rise residential fringe: detached houses, gardens and narrow lanes.
    pad("village-fringe-ground",-250,235,150,138,0x55584d);
    road("village-main-lane",-250,235,6,145);
    road("village-cross-lane",-250,170,142,5);
    const porchItems=[],gardenItems=[],gardenFencePosts=[],gardenFenceBack=[],gardenFenceSides=[];
    for(let i=0;i<12;i++){
      const x=-304+(i%4)*36,z=185+Math.floor(i/4)*48,gardenZ=z+17;
      block("village-house-"+i,x,z,12+(i%3)*2,9,3.2+(i%2)*.5,i%2?brick:pale,i%3);
      porchItems.push({x,y:1.1,z:z+5.5});
      gardenItems.push({x,y:.01,z:gardenZ,ry:i%2?0:Math.PI/2});
      for(const sx of [-1,1])for(const sz of [-1,1])gardenFencePosts.push({x:x+sx*9,y:.43,z:gardenZ+sz*8.5});
      for(const y of [.3,.72]){
        gardenFenceBack.push({x,y,z:gardenZ+8.5});
        for(const sx of [-1,1])gardenFenceSides.push({x:x+sx*9,y,z:gardenZ});
      }
      this.addCollider({type:"aabb",id:"village-garden-fence-back-"+i,min:[x-9,0,gardenZ+8.46],max:[x+9,.86,gardenZ+8.54]});
      this.addCollider({type:"aabb",id:"village-garden-fence-left-"+i,min:[x-9.04,0,gardenZ-8.5],max:[x-8.96,.86,gardenZ+8.5]});
      this.addCollider({type:"aabb",id:"village-garden-fence-right-"+i,min:[x+8.96,0,gardenZ-8.5],max:[x+9.04,.86,gardenZ+8.5]});
    }
    instanceBatch("village-house-porches",new THREE.BoxGeometry(4,.16,2),concrete,porchItems);
    instanceBatch("village-garden-plots",new THREE.BoxGeometry(18,.035,17),makeMaterial(0x535748),gardenItems);
    instanceBatch("village-garden-fence-posts",new THREE.BoxGeometry(.12,.86,.12),rust,gardenFencePosts);
    instanceBatch("village-garden-fence-back-rails",new THREE.BoxGeometry(18,.08,.08),rust,gardenFenceBack);
    instanceBatch("village-garden-fence-side-rails",new THREE.BoxGeometry(.08,.08,17),rust,gardenFenceSides);
    // The streamed village-yard-shed-kit GLTF owns the shed's local AABB collider.
    trees("village-garden-trees",-250,235,38,72,65);

    // District D — rail and logistics corridor: parallel tracks, sleepers, platform,
    // signal posts and a compact depot; a linear visual rhythm unlike the civic core.
    pad("railway-ballast-yard",250,235,164,132,0x4c4c43);
    const trackBeds=[],sleepers=[],rails=[];
    for(let t=0;t<3;t++){
      const z=190+t*35;trackBeds.push({x:250,y:-.025,z});
      for(let i=0;i<34;i++)sleepers.push({x:166+i*5.2,y:.12,z});
      for(const offset of [-.72,.72])rails.push({x:250,y:.23,z:z+offset});
    }
    // Extend the two eastern track crossings through the access road; all three
    // ballast strips now remain continuous beneath the marked level crossings.
    instanceBatch("railway-track-beds",new THREE.BoxGeometry(180,.05,3),asphalt,trackBeds);
    instanceBatch("railway-sleepers",new THREE.BoxGeometry(2.8,.12,.32),rust,sleepers);
    instanceBatch("railway-rails",new THREE.BoxGeometry(180,.16,.13),makeMaterial(0x77766b),rails);
    const station=block("railway-depot",286,292,32,18,6.2,brick,2);
    station.userData.landmark="Yaniv railway station";
    // The station faces the platform: a recessed passenger entrance, tall ticket-hall
    // glazing, a weathered sign band and a shallow canopy break up the depot-like shell.
    const stationFront=makeMaterial(0x555d55),stationGlass=new THREE.MeshStandardMaterial({color:0x303b38,roughness:.48,metalness:.08});
    const stationDetail=(name,geometry,material,x,y,z)=>{const mesh=new THREE.Mesh(geometry,material);mesh.name=name;mesh.position.set(x,y,z);mesh.castShadow=false;mesh.receiveShadow=true;this.scene.add(mesh);return mesh;};
    stationDetail("yaniv-station-entrance-recess",new THREE.BoxGeometry(4.2,2.7,.12),stationFront,286,1.65,282.88);
    stationDetail("yaniv-station-ticket-hall-glazing",new THREE.BoxGeometry(10.5,2.65,.10),stationGlass,286,3.35,282.86);
    stationDetail("yaniv-station-sign-panel",new THREE.BoxGeometry(11.5,.82,.16),pale,286,5.45,282.78);
    stationDetail("yaniv-station-canopy",new THREE.BoxGeometry(17,.22,2.1),rust,286,3.15,281.75);
    for(let i=0;i<7;i++)stationDetail("yaniv-station-canopy-pier-"+i,new THREE.BoxGeometry(.22,2.95,.24),rust,278.5+i*2.5,1.48,281.05);
    for(let i=0;i<5;i++)stationDetail("yaniv-station-window-bay-"+i,new THREE.BoxGeometry(1.55,1.95,.10),stationGlass,278+i*4,2.9,301.12);
    stationDetail("yaniv-station-roof-cornice-front",new THREE.BoxGeometry(33,.3,.28),rust,286,6.35,282.95);
    stationDetail("yaniv-station-roof-cornice-back",new THREE.BoxGeometry(33,.3,.28),rust,286,6.35,301.05);
    stationDetail("yaniv-station-roof-cornice-west",new THREE.BoxGeometry(.28,.3,18),rust,270,6.35,292);
    stationDetail("yaniv-station-roof-cornice-east",new THREE.BoxGeometry(.28,.3,18),rust,302,6.35,292);
    block("railway-platform-shelter",213,275,25,7,3.4,pale,0);
    const platform=new THREE.Mesh(new THREE.BoxGeometry(150,.4,6),concrete);
    platform.position.set(250,.2,268);platform.name="railway-platform";this.scene.add(platform);
    this.addCollider({type:"aabb",id:"railway-platform-collider",min:[175,0,265],max:[325,.4,271]});
    const platformRamps=[];
    platformRamps.push({x:173,y:.2,z:268,rz:Math.atan(.4/4)});
    platformRamps.push({x:327,y:.2,z:268,rz:-Math.atan(.4/4)});
    this.addRamp({minX:171,maxX:175,minZ:265,maxZ:271,startY:0,endY:.4,axis:"x"});
    this.addRamp({minX:325,maxX:329,minZ:265,maxZ:271,startY:.4,endY:0,axis:"x"});
    instanceBatch("railway-platform-end-ramps",new THREE.BoxGeometry(4,.08,6),concrete,platformRamps);
    const platformBenches=[];
    for(const x of [198,228,258,288,318])platformBenches.push({x,y:.68,z:269.2});
    instanceBatch("railway-platform-benches",new THREE.BoxGeometry(3,.16,.55),rust,platformBenches);
    const platformSignPosts=[];
    for(const x of [247.4,252.6])platformSignPosts.push({x,y:2.1,z:264.8});
    instanceBatch("railway-platform-sign-posts",new THREE.BoxGeometry(.12,4.2,.12),rust,platformSignPosts);
    const platformSign=new THREE.Mesh(new THREE.BoxGeometry(5,1.1,.16),makeMaterial(0x51594e));
    platformSign.position.set(250,3.2,264.8);platformSign.name="railway-platform-sign";this.scene.add(platformSign);
    const platformEdge=[];
    for(let x=179;x<=321;x+=5)platformEdge.push({x,y:.414,z:265.45});
    instanceBatch("railway-platform-edge-markers",new THREE.BoxGeometry(2.4,.025,.18),lanePaint,platformEdge);
    const signalItems=[];
    for(let i=0;i<5;i++){
      const x=184+i*32;signalItems.push({x,y:2.5,z:168});
      this.addCollider({type:"aabb",id:"railway-signal-collider-"+i,min:[x-.16,0,167.84],max:[x+.16,5,168.16]});
    }
    instanceBatch("railway-signals",new THREE.BoxGeometry(.22,5,.22),rust,signalItems);

    // District E — floodplain / drainage reserve: open water channel, concrete banks,
    // maintenance bridges and reeds; mostly open space to create a different pacing.
    pad("drainage-reserve-ground",0,335,220,112,0x465047);
    const water=new THREE.Mesh(new THREE.PlaneGeometry(190,34),new THREE.MeshStandardMaterial({color:0x354744,roughness:.28,metalness:.18}));
    water.rotation.x=-Math.PI/2;water.position.set(0,.035,335);water.name="drainage-water-channel";this.scene.add(water);
    const bankItems=[];
    for(let i=0;i<2;i++){
      const z=i===0?316:354;bankItems.push({x:0,y:.25,z});
      const gaps=[[-105,-68],[-56,-6],[6,56],[68,105]];
      for(let segment=0;segment<gaps.length;segment++){
        const range=gaps[segment];
        this.addCollider({type:"aabb",id:"drainage-concrete-bank-collider-"+i+"-"+segment,min:[range[0],0,z-2],max:[range[1],.55,z+2]});
      }
    }
    instanceBatch("drainage-concrete-banks",new THREE.BoxGeometry(210,.55,4),concrete,bankItems);
    const bridgeItems=[],bridgeRampItems=[];
    const rampAngle=Math.atan(.54/4);
    for(let i=0;i<3;i++){
      const x=[-62,0,62][i];bridgeItems.push({x,y:.29,z:335});
      this.addCollider({type:"aabb",id:"drainage-maintenance-bridge-collider-"+i,min:[x-6,.04,314],max:[x+6,.54,356]});
      const northRamp=new THREE.Mesh(new THREE.BoxGeometry(12,.08,4),concrete);
      northRamp.position.set(x,.27,312);northRamp.rotation.x=-rampAngle;northRamp.name="drainage-bridge-north-ramp-"+i;this.scene.add(northRamp);
      const southRamp=new THREE.Mesh(new THREE.BoxGeometry(12,.08,4),concrete);
      southRamp.position.set(x,.27,358);southRamp.rotation.x=rampAngle;southRamp.name="drainage-bridge-south-ramp-"+i;this.scene.add(southRamp);
      this.addRamp({minX:x-6,maxX:x+6,minZ:310,maxZ:314,startY:0,endY:.54,axis:"z"});
      this.addRamp({minX:x-6,maxX:x+6,minZ:356,maxZ:360,startY:.54,endY:0,axis:"z"});
    }
    instanceBatch("drainage-maintenance-bridges",new THREE.BoxGeometry(12,.5,42),concrete,bridgeItems);
    trees("drainage-reeds-and-willows",0,335,56,105,48,"willow");

    // District G — Yanivsky Zaton cargo quay: a separate freight waterfront,
    // connected to the railway by a controlled level crossing. The four-crane
    // landmark is positioned over a hard-surfaced cargo apron, not empty terrain.
    pad("yaniv-cargo-quay-apron",300,330,194,74,0x484d46);
    road("yaniv-cargo-port-access-road",335,242.5,9,85);
    road("yaniv-cargo-yard-entry-road",310,285,50,9);
    // Small freight-yard gatehouse beside, not inside, the 50 m access-road lane.
    block("yaniv-cargo-port-gatehouse",349.5,289,6,5,3.2,pale,0);
    const cargoCrossing=new THREE.Mesh(new THREE.BoxGeometry(9,.08,7),concrete);
    cargoCrossing.position.set(335,.025,260);cargoCrossing.name="yaniv-cargo-rail-crossing-deck";this.scene.add(cargoCrossing);
    const cargoCrossingNorth=new THREE.Mesh(new THREE.BoxGeometry(9,.08,7),concrete);
    cargoCrossingNorth.position.set(335,.025,225);cargoCrossingNorth.name="yaniv-cargo-rail-crossing-deck-north";this.scene.add(cargoCrossingNorth);
    const cargoCrossingPosts=[],cargoCrossingArms=[],cargoCrossingSignalPosts=[],cargoCrossingSignalHeads=[];
    for(const z of [220.2,229.8,255.2,264.8]){
      cargoCrossingPosts.push({x:330.5,y:1.35,z});
      cargoCrossingArms.push({x:335,y:2.55,z});
      cargoCrossingSignalPosts.push({x:339.5,y:1.8,z});
      cargoCrossingSignalHeads.push({x:339.5,y:2.75,z});
      this.addCollider({type:"aabb",id:"yaniv-cargo-crossing-gate-post-collider-"+z,min:[330.4,0,z-.1],max:[330.6,2.7,z+.1]});
      this.addCollider({type:"aabb",id:"yaniv-cargo-crossing-signal-post-collider-"+z,min:[339.4,0,z-.1],max:[339.6,3.2,z+.1]});
    }
    instanceBatch("yaniv-cargo-crossing-gate-posts",new THREE.BoxGeometry(.18,2.7,.18),rust,cargoCrossingPosts);
    instanceBatch("yaniv-cargo-crossing-gate-arms",new THREE.BoxGeometry(9,.12,.16),makeMaterial(0xb2a58a),cargoCrossingArms);
    instanceBatch("yaniv-cargo-crossing-signal-posts",new THREE.CylinderGeometry(.13,.16,3.6,6),rust,cargoCrossingSignalPosts);
    instanceBatch("yaniv-cargo-crossing-signal-heads",new THREE.BoxGeometry(.58,.82,.38),makeMaterial(0x5b3830),cargoCrossingSignalHeads);
    const cargoSignalRed=[],cargoSignalAmber=[];
    for(const z of [220.2,229.8,255.2,264.8])for(const side of [-1,1]){
      cargoSignalRed.push({x:339.5,y:2.98,z:z+side*.205});
      cargoSignalAmber.push({x:339.5,y:2.56,z:z+side*.205});
    }
    const cargoRedLamp=new THREE.MeshStandardMaterial({color:0xb83f32,emissive:0x4a1009,roughness:.48});
    const cargoAmberLamp=new THREE.MeshStandardMaterial({color:0xc18a35,emissive:0x49300b,roughness:.5});
    instanceBatch("yaniv-cargo-crossing-red-lenses",new THREE.SphereGeometry(.14,8,6),cargoRedLamp,cargoSignalRed);
    instanceBatch("yaniv-cargo-crossing-amber-lenses",new THREE.SphereGeometry(.14,8,6),cargoAmberLamp,cargoSignalAmber);
    const cargoSpurCrossing=new THREE.Mesh(new THREE.BoxGeometry(8,.08,3.8),concrete);
    cargoSpurCrossing.position.set(326,.025,285);cargoSpurCrossing.name="yaniv-cargo-rail-spur-crossing-deck";this.scene.add(cargoSpurCrossing);
    const cargoRailBed=new THREE.Mesh(new THREE.BoxGeometry(3.2,.06,72),asphalt);
    cargoRailBed.position.set(326,.035,296);cargoRailBed.name="yaniv-cargo-rail-spur-bed";this.scene.add(cargoRailBed);
    const cargoSleepers=[],cargoRails=[];
    for(let i=0;i<18;i++)cargoSleepers.push({x:326,y:.13,z:262+i*4});
    for(const x of [325.35,326.65])cargoRails.push({x,y:.23,z:296});
    instanceBatch("yaniv-cargo-rail-spur-sleepers",new THREE.BoxGeometry(2.8,.12,.34),rust,cargoSleepers);
    instanceBatch("yaniv-cargo-rail-spur-rails",new THREE.BoxGeometry(.14,.16,72),makeMaterial(0x77766b),cargoRails);
    const cargoRailBuffers=[];
    for(const x of [325.35,326.65])cargoRailBuffers.push({x,y:.62,z:332.2});
    instanceBatch("yaniv-cargo-rail-spur-buffer-stops",new THREE.BoxGeometry(.3,1.05,1.2),rust,cargoRailBuffers);

    // Two loading sheds flank the crane working area; doors and docks face the apron.
    const cargoWest=block("yaniv-cargo-warehouse-west",220,307,28,20,8.2,brick,2);
    const cargoEast=block("yaniv-cargo-warehouse-east",380,307,28,20,8.2,pale,2);
    cargoWest.userData.landmark="Yanivsky Zaton west freight shed";
    cargoEast.userData.landmark="Yanivsky Zaton east freight shed";
    const cargoDoors=[],cargoDocks=[],cargoRoofVents=[];
    for(const x of [213,220,227,373,380,387]){
      cargoDoors.push({x,y:2.45,z:317.12});
      cargoDocks.push({x,y:.32,z:320.2});
    }
    for(const x of [214,226,374,386])cargoRoofVents.push({x,y:8.7,z:307});
    instanceBatch("yaniv-cargo-warehouse-loading-doors",new THREE.BoxGeometry(3.4,4.9,.12),makeMaterial(0x303733),cargoDoors);
    instanceBatch("yaniv-cargo-warehouse-loading-docks",new THREE.BoxGeometry(5,.64,3.8),concrete,cargoDocks);
    instanceBatch("yaniv-cargo-warehouse-roof-vents",new THREE.BoxGeometry(1.6,.7,1.5),rust,cargoRoofVents);
    const cargoDockHazard=[],cargoDockBumpers=[],cargoDrainGrates=[];
    for(const x of [213,220,227,373,380,387]){
      for(let stripe=0;stripe<5;stripe++)cargoDockHazard.push({x:x-1.6+stripe*.8,y:.055,z:323.1});
      cargoDockBumpers.push({x,y:.48,z:318.1});
      cargoDrainGrates.push({x,y:.075,z:291.5});
    }
    instanceBatch("yaniv-cargo-dock-hazard-stripes",new THREE.BoxGeometry(.36,.035,1.25),makeMaterial(0x9a8b4e),cargoDockHazard);
    instanceBatch("yaniv-cargo-dock-bumpers",new THREE.BoxGeometry(1.2,.9,.28),rust,cargoDockBumpers);
    instanceBatch("yaniv-cargo-warehouse-drain-grates",new THREE.BoxGeometry(4.2,.04,.65),makeMaterial(0x343a36),cargoDrainGrates);

    // Weathered intermodal containers: three faded paint families, ribbed long sides,
    // corner castings and a small number of double-stacked units.
    const cargoContainerPositions=[
      {x:244,y:1.35,z:296},{x:258,y:1.35,z:296},{x:342,y:1.35,z:296},{x:356,y:1.35,z:296},
      {x:244,y:1.35,z:330},{x:258,y:1.35,z:330},{x:342,y:1.35,z:330},{x:356,y:1.35,z:330}
    ];
    const cargoContainerUpper=[{x:244,y:4.05,z:296},{x:356,y:4.05,z:330}];
    const containerRust=makeMaterial(0x675044),containerBlue=makeMaterial(0x4c5a5a),containerGreen=makeMaterial(0x59604b);
    instanceBatch("yaniv-cargo-containers-rust",new THREE.BoxGeometry(12,2.6,2.6),containerRust,cargoContainerPositions.filter((_,i)=>i%3===0));
    instanceBatch("yaniv-cargo-containers-blue",new THREE.BoxGeometry(12,2.6,2.6),containerBlue,cargoContainerPositions.filter((_,i)=>i%3===1));
    instanceBatch("yaniv-cargo-containers-green",new THREE.BoxGeometry(12,2.6,2.6),containerGreen,cargoContainerPositions.filter((_,i)=>i%3===2));
    instanceBatch("yaniv-cargo-containers-upper",new THREE.BoxGeometry(12,2.6,2.6),containerRust,cargoContainerUpper);
    for(const [index,p] of [...cargoContainerPositions,...cargoContainerUpper].entries()){
      this.addCollider({type:"aabb",id:"yaniv-cargo-container-collider-"+index,min:[p.x-6,p.y-1.3,p.z-1.3],max:[p.x+6,p.y+1.3,p.z+1.3]});
    }
    const containerRibs=[];
    for(const p of [...cargoContainerPositions,...cargoContainerUpper]){
      for(let i=0;i<13;i++)for(const side of [-1,1])containerRibs.push({x:p.x-5.45+i*.91,y:p.y,z:p.z+side*1.31});
    }
    instanceBatch("yaniv-cargo-container-corrugation",new THREE.BoxGeometry(.075,2.35,.055),makeMaterial(0x777367),containerRibs);
    const containerCorners=[];
    for(const p of [...cargoContainerPositions,...cargoContainerUpper])for(const sx of [-1,1])for(const sz of [-1,1])containerCorners.push({x:p.x+sx*5.82,y:p.y,z:p.z+sz*1.31});
    instanceBatch("yaniv-cargo-container-corner-castings",new THREE.BoxGeometry(.22,2.72,.22),rust,containerCorners);
    const containerEndDoors=[],containerLockBars=[];
    for(const p of [...cargoContainerPositions,...cargoContainerUpper])for(const side of [-1,1])for(const leaf of [-1,1]){
      containerEndDoors.push({x:p.x+side*6.06,y:p.y,z:p.z+leaf*.62});
      containerLockBars.push({x:p.x+side*6.13,y:p.y,z:p.z+leaf*.62});
    }
    instanceBatch("yaniv-cargo-container-end-doors",new THREE.BoxGeometry(.08,2.25,1.15),containerBlue,containerEndDoors);
    instanceBatch("yaniv-cargo-container-lock-bars",new THREE.BoxGeometry(.09,2.35,.09),rust,containerLockBars);

    // Quay edge, shallow basin and bollards complete the waterfront silhouette.
    const cargoWater=new THREE.Mesh(new THREE.PlaneGeometry(176,48),new THREE.MeshStandardMaterial({color:0x354744,roughness:.3,metalness:.16}));
    cargoWater.rotation.x=-Math.PI/2;cargoWater.position.set(300,.025,394);cargoWater.name="yaniv-cargo-quay-water";this.scene.add(cargoWater);
    this.addCollider({type:"aabb",id:"yaniv-cargo-water-basin-collider",min:[211,0,369.2],max:[389,3,418]});
    const quayWall=new THREE.Mesh(new THREE.BoxGeometry(180,1.6,1.2),concrete);
    quayWall.position.set(300,.8,368.6);quayWall.name="yaniv-cargo-quay-retaining-wall";this.scene.add(quayWall);
    this.addCollider({type:"aabb",id:"yaniv-cargo-quay-edge-collider",min:[210,0,368],max:[390,1.6,369.2]});
    for(const [id,min,max] of [
      ["yaniv-cargo-water-west-wall",[210,0,370],[211.2,1.6,418]],
      ["yaniv-cargo-water-east-wall",[388.8,0,370],[390,1.6,418]],
      ["yaniv-cargo-water-south-wall",[210,0,417],[390,1.6,418.2]]
    ])this.addCollider({type:"aabb",id,min,max});
    const quayBollards=[],quayLights=[];
    for(let i=0;i<15;i++){
      const x=216+i*12;
      if(x<280||x>320)quayBollards.push({x,y:.58,z:367.45});
      if(i%3===0&&(x<280||x>320))quayLights.push({x,y:4.2,z:361});
    }

    const quayFenders=[],quayLadders=[],quayLadderRungs=[];
    for(const x of [230,250,270,330,350,370]){
      quayFenders.push({x,y:.52,z:367.78,rx:Math.PI/2});
      for(const side of [-1,1])quayLadders.push({x:x+side*.34,y:.72,z:367.82});
      for(let rung=0;rung<5;rung++)quayLadderRungs.push({x,y:.22+rung*.28,z:367.82});
    }
    instanceBatch("yaniv-cargo-quay-rubber-fenders",new THREE.CylinderGeometry(.42,.42,.3,10),makeMaterial(0x303431),quayFenders);
    instanceBatch("yaniv-cargo-quay-ladder-rails",new THREE.BoxGeometry(.09,1.55,.09),makeMaterial(0x77766b),quayLadders);
    instanceBatch("yaniv-cargo-quay-ladder-rungs",new THREE.BoxGeometry(.78,.08,.08),makeMaterial(0x77766b),quayLadderRungs);
    instanceBatch("yaniv-cargo-quay-bollards",new THREE.CylinderGeometry(.22,.28,1.16,8),rust,quayBollards);
    instanceBatch("yaniv-cargo-quay-light-poles",new THREE.CylinderGeometry(.11,.15,8.4,6),rust,quayLights);
    const quayLampHeads=quayLights.map(p=>({x:p.x,y:8.2,z:p.z}));
    instanceBatch("yaniv-cargo-quay-light-heads",new THREE.BoxGeometry(.9,.22,.35),pale,quayLampHeads);

    // Perimeter fencing leaves the railway access and quay service lane open.
    const cargoFencePosts=[],cargoFenceSideRails=[],cargoFenceCrossRails=[];
    for(const x of [205,395])for(let z=280;z<=358;z+=8)cargoFencePosts.push({x,y:1.15,z});
    for(const z of [280,358]){
      for(let x=205;x<=395;x+=8)if(!((z===280&&x>=277&&x<=343)||(z===358&&x>=280&&x<=320)))cargoFencePosts.push({x,y:1.15,z});
    }
    for(const x of [205,395])for(let z=284;z<=354;z+=8)for(const y of [.65,1.75])cargoFenceSideRails.push({x,y,z});
    for(const z of [280,358])for(let x=209;x<=391;x+=8)if(!((z===280&&x>=277&&x<=343)||(z===358&&x>=280&&x<=320)))for(const y of [.65,1.75])cargoFenceCrossRails.push({x,y,z});
    instanceBatch("yaniv-cargo-yard-fence-posts",new THREE.BoxGeometry(.16,2.3,.16),rust,cargoFencePosts);
    instanceBatch("yaniv-cargo-yard-fence-side-rails",new THREE.BoxGeometry(.12,.12,8),rust,cargoFenceSideRails);
    instanceBatch("yaniv-cargo-yard-fence-cross-rails",new THREE.BoxGeometry(8,.12,.12),rust,cargoFenceCrossRails);
    this.addCollider({type:"aabb",id:"yaniv-cargo-yard-west-fence",min:[204.9,0,280],max:[205.1,2.3,358]});
    this.addCollider({type:"aabb",id:"yaniv-cargo-yard-east-fence",min:[394.9,0,280],max:[395.1,2.3,358]});
    this.addCollider({type:"aabb",id:"yaniv-cargo-yard-north-fence-west",min:[205,0,279.9],max:[277,2.3,280.1]});
    this.addCollider({type:"aabb",id:"yaniv-cargo-yard-north-fence-east",min:[343,0,279.9],max:[395,2.3,280.1]});
    this.addCollider({type:"aabb",id:"yaniv-cargo-yard-south-fence-west",min:[205,0,357.9],max:[280,2.3,358.1]});
    this.addCollider({type:"aabb",id:"yaniv-cargo-yard-south-fence-east",min:[320,0,357.9],max:[395,2.3,358.1]});
    this.landmarks.push({id:"yanivsky-zaton-cargo-port",name:"Грузовой порт Янивского затона",position:[300,0,350]});

    // District F — outer residential estate: larger slab blocks, parking courts,
    // open green strips and a school-like low civic building.
    pad("outer-estate-ground",0,-365,250,138,0x50564e);
    road("outer-estate-boulevard",0,-365,10,150);
    road("outer-estate-east-street",95,-365,7,130);
    road("outer-estate-west-street",-95,-365,7,130);
    for(let i=0;i<6;i++)block("outer-estate-slab-"+i,-92+(i%3)*92,-322+Math.floor(i/3)*86,48,13,i%3===0?8.2:14.5,i%2?brick:pale,i%2);
    block("outer-estate-school",0,-410,42,22,5.5,pale,0);
    const parkingItems=[];for(let i=0;i<8;i++)parkingItems.push({x:-105+i*30,y:.03,z:-430});
    instanceBatch("outer-estate-parking-bays",new THREE.BoxGeometry(8,.04,3),asphalt,parkingItems);

    // Small bus shelter and a worn playground make the estate feel inhabited,
    // while keeping the prop count low through instanced repeated pieces.
    const shelterPosts=[];
    for(const x of [-70,-58])for(const z of [-420,-414]){
      shelterPosts.push({x,y:1.55,z});
      this.addCollider({type:"aabb",id:"outer-estate-shelter-post-"+x+"-"+z,min:[x-.09,0,z-.09],max:[x+.09,3.1,z+.09]});
    }
    instanceBatch("outer-estate-bus-shelter-posts",new THREE.BoxGeometry(.16,3.1,.16),rust,shelterPosts);
    const shelterRoof=new THREE.Mesh(new THREE.BoxGeometry(13,.22,7),rust);
    shelterRoof.position.set(-64,3.15,-417);shelterRoof.name="outer-estate-bus-shelter-roof";this.scene.add(shelterRoof);
    const shelterBench=new THREE.Mesh(new THREE.BoxGeometry(4,.18,.55),concrete);
    shelterBench.position.set(-64,.72,-414.4);shelterBench.name="outer-estate-bus-shelter-bench";this.scene.add(shelterBench);
    this.addCollider({type:"aabb",id:"outer-estate-shelter-bench-collider",min:[-66,.55,-414.7],max:[-62,1.05,-414.1]});


    const playgroundBase=new THREE.Mesh(new THREE.BoxGeometry(36,.08,25),makeMaterial(0x5a594e));
    playgroundBase.position.set(68,.015,-405);playgroundBase.name="outer-estate-playground-surface";this.scene.add(playgroundBase);
    const swingPosts=[];
    for(const x of [57,70])for(const z of [-413,-397]){
      swingPosts.push({x,y:2.1,z});
      this.addCollider({type:"aabb",id:"outer-estate-swing-post-"+x+"-"+z,min:[x-.09,0,z-.09],max:[x+.09,4.2,z+.09]});
    }
    instanceBatch("outer-estate-swing-posts",new THREE.BoxGeometry(.16,4.2,.16),rust,swingPosts);
    const swingTop=new THREE.Mesh(new THREE.BoxGeometry(13,.18,.18),rust);
    swingTop.position.set(63.5,4.15,-405);swingTop.name="outer-estate-swing-top-bar";this.scene.add(swingTop);
    const swingSeats=[];
    for(const x of [60.5,66.5])swingSeats.push({x,y:1.05,z:-405});
    instanceBatch("outer-estate-swing-seats",new THREE.BoxGeometry(1.3,.14,.45),concrete,swingSeats);
    const slideDeck=new THREE.Mesh(new THREE.BoxGeometry(2.2,.22,2),rust);
    slideDeck.position.set(78,1.65,-405);slideDeck.name="outer-estate-slide-platform";this.scene.add(slideDeck);
    const slide=new THREE.Mesh(new THREE.BoxGeometry(2.4,.12,5.5),makeMaterial(0x73796f));
    slide.position.set(78,.83,-408.6);slide.rotation.x=-.3;slide.name="outer-estate-playground-slide";this.scene.add(slide);
    this.addCollider({type:"aabb",id:"outer-estate-slide-platform-collider",min:[76.9,1.5,-406],max:[79.1,1.8,-404]});

    // The Avangard entry gate is a closed static assembly with a solid collision line.
    this.addCollider({type:"aabb",id:"avangard-stadium-entry-gate-collider",
      min:[51.5,0,-145.4],max:[62.5,3.0,-144.6]});
    this.addCollider({type:"aabb",id:"avangard-stadium-ticket-kiosk-collider",
      min:[48.5,0,-146.2],max:[51.1,1.35,-144.2]});

    // The added School No.1 court is a visual asset kit; mirror its fence and
    // fixed props in world collision so the player cannot walk through scenery.
    const schoolCourtColliders=[
      {id:"outer-estate-school-court-north-fence",min:[22.5,0,-417.1],max:[40.5,2.5,-416.9]},
      {id:"outer-estate-school-court-west-fence",min:[22.4,0,-417],max:[22.8,2.5,-403]},
      {id:"outer-estate-school-court-east-fence",min:[40.2,0,-417],max:[40.6,2.5,-403]},
      {id:"outer-estate-school-court-south-west-fence",min:[22.5,0,-403.1],max:[28.5,2.5,-402.9]},
      {id:"outer-estate-school-court-south-east-fence",min:[34.5,0,-403.1],max:[40.5,2.5,-402.9]},
      {id:"outer-estate-school-court-basketball-pole",min:[31.38,0,-404.92],max:[31.62,3.75,-404.68]},
      {id:"outer-estate-school-court-bench",min:[35.25,0,-414.9],max:[37.75,.85,-414.1]},
      {id:"outer-estate-school-court-bin",min:[24.7,0,-405.6],max:[25.5,1.1,-404.8]}
    ];
    for(const collider of schoolCourtColliders)this.addCollider({type:"aabb",...collider});
    trees("outer-estate-green-belt",0,-365,46,116,61,"poplar");

    // Update navigation bounds and expose the new sectors as discoverable map regions.
    this.landmarks.push(
      {id:"woodland-edge",name:"Лесная окраина",position:[-250,0,-245]},
      {id:"industrial-yard",name:"Промышленная зона",position:[250,0,-245]},
      {id:"village-fringe",name:"Посёлок на окраине",position:[-250,0,235]},
      {id:"railway-corridor",name:"Железнодорожный узел",position:[250,0,235]},
      {id:"yaniv-railway-station",name:"Станция Янов",position:[286,0,292]},
      {id:"drainage-reserve",name:"Дренажный канал",position:[0,0,335]},
      {id:"outer-estate",name:"Дальний микрорайон",position:[0,0,-365]}
    );
  }
  _grassPositions(){const p=[];for(let i=0;i<160;i++){const side=i%2===0?-1:1,x=side*(8.1+((i*37)%66)/10),z=18-((i*61)%760)/10;p.push([x,.32,z]);}return p;}
  _addInstanced(name,geometry,material,positions){
    const mesh=new THREE.InstancedMesh(geometry,material,positions.length),dummy=new THREE.Object3D();
    for(let i=0;i<positions.length;i++){dummy.position.set(positions[i][0],positions[i][1],positions[i][2]);dummy.rotation.y=(i*1.73)%6.28;dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);}
    mesh.instanceMatrix.needsUpdate=true;mesh.name=name;mesh.castShadow=name!=="grass";mesh.receiveShadow=true;this.scene.add(mesh);this.instanced.push(mesh);return mesh;
  }
  _addTreeCanopies(name,positions,shape="broadleaf"){
    // Each vegetation belt has three real LOD groups. The close tier keeps three
    // overlapping faceted crown clusters; mid/far tiers reduce cluster count while
    // preserving the tree silhouette and a small instanced trunk batch.
    const sphere=this.getGeometry("vegetation-canopy-sphere",()=>new THREE.SphereGeometry(1,7,5));
    const bark=this.getGeometry("vegetation-trunk-cylinder",()=>new THREE.CylinderGeometry(.12,.22,3.4,5));
    const trunkMat=new THREE.MeshStandardMaterial({color:0x51483a,roughness:1});
    const leafPalette=shape==="birch"
      ?[0x465640,0x3d4d39,0x526047]
      :shape==="poplar"
        ?[0x596348,0x4c5a40,0x68704d]
        :shape==="willow"
          ?[0x4a5942,0x566149,0x3d4d3a]
          :[0x40513b,0x4b5a40,0x354735];
    const leafMats=leafPalette.map(color=>new THREE.MeshStandardMaterial({color,roughness:1}));
    const levels=[new THREE.Group(),new THREE.Group(),new THREE.Group()];
    const center=new THREE.Vector3();
    for(let i=0;i<positions.length;i++){center.x+=positions[i][0];center.z+=positions[i][2];}
    center.multiplyScalar(1/Math.max(1,positions.length));
    let radiusSq=0;for(let i=0;i<positions.length;i++){const dx=positions[i][0]-center.x,dz=positions[i][2]-center.z;radiusSq=Math.max(radiusSq,dx*dx+dz*dz);}
    const radius=Math.sqrt(radiusSq);
    const dummy=new THREE.Object3D();
    for(let lod=0;lod<3;lod++){
      const level=levels[lod];level.name=name+"-lod-"+lod;
      const trunks=new THREE.InstancedMesh(bark,trunkMat,positions.length);
      const clusterCount=lod===0?3:(lod===1?2:1);
      const clusters=Array.from({length:clusterCount},(_,layer)=>new THREE.InstancedMesh(sphere,leafMats[layer],positions.length));
      for(let i=0;i<positions.length;i++){
        const p=positions[i],x=p[0],z=p[2],seed=i*1.731;
        dummy.position.set(x,1.72,z);dummy.rotation.y=(i*1.17)%Math.PI;dummy.scale.set(1,1,1);dummy.updateMatrix();trunks.setMatrixAt(i,dummy.matrix);
        const configs=shape==="poplar"
          ?[[0,5.65,0,.68,2.75,.72],[Math.sin(seed)*.32,5.0,Math.cos(seed)*.24,.72,1.45,.76],[Math.cos(seed*1.3)*.28,6.25,Math.sin(seed)*.2,.62,1.25,.68]]
          :shape==="birch"
            ?[[0,5.35,0,.78,2.0,.82],[Math.sin(seed)*.48,4.65,Math.cos(seed)*.28,.88,1.18,.86],[Math.cos(seed*1.3)*.42,6.0,Math.sin(seed)*.3,.68,1.05,.72]]
            :shape==="willow"
              ?[[0,4.05,0,1.85,1.25,1.72],[Math.sin(seed)*.9,3.85,Math.cos(seed)*.62,1.25,1.0,1.18],[Math.cos(seed*1.3)*.78,4.25,Math.sin(seed)*.82,1.2,.92,1.22]]
              :[[0,4.45,0,1.52,1.35,1.42],[Math.sin(seed)*.82,4.8,Math.cos(seed)*.48,.98,.98,1.02],[Math.cos(seed*1.3)*.76,4.25,Math.sin(seed)*.72,1.0,.92,.94]];
        for(let layer=0;layer<clusterCount;layer++){
          const q=configs[layer];dummy.position.set(x+q[0],q[1],z+q[2]);dummy.rotation.set(Math.sin(seed+layer)*.08,(seed+layer*1.4)%6.28,Math.cos(seed+layer)*.06);
          const simplification=lod===2?1.18:1;dummy.scale.set(q[3]*simplification,q[4]*simplification,q[5]*simplification);dummy.updateMatrix();clusters[layer].setMatrixAt(i,dummy.matrix);
          clusters[layer].setColorAt(i,new THREE.Color().setHSL(.25+(i%5)*.008,.16,.25+(layer*.018)+(i%3)*.008));
        }
      }
      trunks.instanceMatrix.needsUpdate=true;trunks.castShadow=false;trunks.receiveShadow=false;level.add(trunks);this.instanced.push(trunks);
      for(let layer=0;layer<clusters.length;layer++){const mesh=clusters[layer];mesh.instanceMatrix.needsUpdate=true;if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;mesh.castShadow=false;mesh.receiveShadow=false;level.add(mesh);this.instanced.push(mesh);}
      level.visible=lod===0;this.scene.add(level);
    }
    this.lodGroups.push({name,center,radius,levels,current:0});
    return levels;
  }
  _addInstancedLOD(name,highGeometry,midGeometry,farGeometry,material,positions){
    const levels=[highGeometry,midGeometry,farGeometry].map((geometry,index)=>{const mesh=new THREE.InstancedMesh(geometry,material,positions.length),dummy=new THREE.Object3D();for(let i=0;i<positions.length;i++){dummy.position.set(positions[i][0],positions[i][1],positions[i][2]);dummy.rotation.y=(i*1.73)%Math.PI;dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);}mesh.instanceMatrix.needsUpdate=true;mesh.name=name+"-lod-"+index;mesh.castShadow=false;mesh.receiveShadow=false;mesh.visible=index===0;this.scene.add(mesh);this.instanced.push(mesh);return mesh;});
    const center=new THREE.Vector3();for(let i=0;i<positions.length;i++){center.x+=positions[i][0];center.z+=positions[i][2];}center.multiplyScalar(1/Math.max(1,positions.length));let radiusSq=0;for(let i=0;i<positions.length;i++){const dx=positions[i][0]-center.x,dz=positions[i][2]-center.z;radiusSq=Math.max(radiusSq,dx*dx+dz*dz);}const radius=Math.sqrt(radiusSq);this.lodGroups.push({name,center,radius,levels,current:0});return levels;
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
  removeCollider(collider){
    const index=this.colliders.indexOf(collider);
    if(index<0)return false;
    this.colliders.splice(index,1);
    this._rebuildGrid();
    return true;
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
  getLandingHeight(position,previousY,radius){
    const candidates=this.getCollisionCandidates(position.x,position.z);
    let landing=null;
    for(let i=0;i<candidates.length;i++){
      const c=candidates[i];
      if(c.type!=="aabb")continue;
      const overlapsX=position.x+radius>c.min[0]&&position.x-radius<c.max[0];
      const overlapsZ=position.z+radius>c.min[2]&&position.z-radius<c.max[2];
      if(!overlapsX||!overlapsZ)continue;
      const top=c.max[1];
      if(previousY>=top-1e-4&&position.y<=top&&(landing===null||top>landing))landing=top;
    }
    return landing;
  }
  _updateStaticBatchVisibility(cameraPosition,farDistance){
    const limit=Math.max(24,Number(farDistance)||68);
    for(const batch of this.staticBatchObjects){
      const maxDistance=limit+Math.min(72,batch.radius||0);
      const visible=batch.center.distanceToSquared(cameraPosition)<=maxDistance*maxDistance;
      if(batch.mesh.visible!==visible)batch.mesh.visible=visible;
    }
  }
  updateLOD(cameraPosition,farDistance=68){
    const midEnterSq=225,midExitSq=144,farEnterSq=1600,farExitSq=1369,maxDistance=Math.max(43,farDistance||68),returnDistance=maxDistance-3,maxDistanceSq=maxDistance*maxDistance,returnDistanceSq=returnDistance*returnDistance;
    for(let i=0;i<this.lodObjects.length;i++){const obj=this.lodObjects[i],distanceSq=obj.position.distanceToSquared(cameraPosition),old=obj.userData.level;let next=old;
      if(old!==LOD_HIDDEN&&distanceSq>maxDistanceSq)next=LOD_HIDDEN;
      else if(old===LOD_HIDDEN&&distanceSq<returnDistanceSq)next=LOD_FAR;
      else if(old===LOD_HIGH){if(distanceSq>midEnterSq)next=LOD_MID;}
      else if(old===LOD_MID){if(distanceSq<midExitSq)next=LOD_HIGH;else if(distanceSq>farEnterSq)next=LOD_FAR;}
      else if(old===LOD_FAR&&distanceSq<farExitSq)next=LOD_MID;
      if(next!==old){obj.userData.level=next;const levels=obj.userData.levels;for(let j=0;j<levels.length;j++){const visible=j===next;if(levels[j].visible!==visible)levels[j].visible=visible;}}
    }
    for(let i=0;i<this.lodGroups.length;i++){const group=this.lodGroups[i],distanceSq=group.center.distanceToSquared(cameraPosition),radius=group.radius||0,groupMidEnterSq=(15+radius)*(15+radius),groupMidExitSq=(12+radius)*(12+radius),groupFarEnterSq=(40+radius)*(40+radius),groupFarExitSq=(37+radius)*(37+radius),groupMaxDistanceSq=(maxDistance+radius)*(maxDistance+radius),groupReturnDistanceSq=(returnDistance+radius)*(returnDistance+radius);let next=group.current;
      if(next!==LOD_HIDDEN&&distanceSq>groupMaxDistanceSq)next=LOD_HIDDEN;
      else if(next===LOD_HIDDEN&&distanceSq<groupReturnDistanceSq)next=LOD_FAR;
      else if(next===LOD_HIGH&&distanceSq>groupMidEnterSq)next=LOD_MID;
      else if(next===LOD_MID){if(distanceSq<groupMidExitSq)next=LOD_HIGH;else if(distanceSq>groupFarEnterSq)next=LOD_FAR;}
      else if(next===LOD_FAR&&distanceSq<groupFarExitSq)next=LOD_MID;
      if(next!==group.current){group.current=next;for(let j=0;j<3;j++){const visible=j===next;if(group.levels[j].visible!==visible)group.levels[j].visible=visible;}}
    }
    if(typeof this._updateStaticBatchVisibility==="function")this._updateStaticBatchVisibility(cameraPosition,farDistance);
  }
  updateShadowCamera(position,direction){
    const dx=position.x-this.shadowCameraFocus.x,dy=position.y-this.shadowCameraFocus.y,dz=position.z-this.shadowCameraFocus.z;
    const directionDot=direction.x*this.shadowCameraDirection.x+direction.y*this.shadowCameraDirection.y+direction.z*this.shadowCameraDirection.z;
    if(this.shadowCameraInitialized&&dx*dx+dy*dy+dz*dz<.16&&directionDot>.99995)return false;
    this.shadowCameraFocus.copy(position);this.shadowCameraDirection.copy(direction);this.shadowCameraInitialized=true;
    this.sun.position.set(position.x-direction.x*13,position.y+18,position.z-direction.z*13);this.sun.target.position.set(position.x,position.y,position.z-8);this.sun.target.updateMatrixWorld();this.sun.shadow.camera.position.copy(this.sun.position);this.sun.shadow.camera.lookAt(this.sun.target.position);this.sun.shadow.camera.updateProjectionMatrix();if(this.renderer&&this.renderer.shadowMap)this.renderer.shadowMap.needsUpdate=true;
    return true;
  }
  updateZoneStreaming(position){
    const definitions=this.manifest.zones||[],desired=new Set();
    let nearestMissing=null,nearestMissingDistance=Infinity,nearestLoaded=null,nearestLoadedDistance=Infinity;
    for(let i=0;i<definitions.length;i++){
      const def=definitions[i];if(!Array.isArray(def.center)||def.center.length<3)continue;
      const dx=position.x-def.center[0],dz=position.z-def.center[2],distance=dx*dx+dz*dz,radius=Math.max(40,Number(def.radius)||185);
      if(distance>radius*radius)continue;
      desired.add(def.id);
      const current=this.zones.get(def.id);
      if(current&&current.loaded){
        if(distance<nearestLoadedDistance){nearestLoadedDistance=distance;nearestLoaded=def.id;}
      }else if(!this.zoneLoading.has(def.id)&&this.elapsed>=(this.zoneRetryAfter.get(def.id)||0)&&distance<nearestMissingDistance){
        nearestMissingDistance=distance;nearestMissing=def.id;
      }
    }
    if(nearestLoaded)this.activeZone=nearestLoaded;
    // Load the closest missing district first; keep a single in-flight zone to
    // avoid simultaneous GLTF/KTX2 peaks on low-memory Android devices.
    if(nearestMissing&&this.zoneLoading.size===0){
      this.zoneLoading.add(nearestMissing);
      this.loadZone(nearestMissing).then(()=>{
        this.zoneRetryAttempts.delete(nearestMissing);this.zoneRetryAfter.delete(nearestMissing);
      }).catch(error=>{
        const attempts=Math.min(6,(this.zoneRetryAttempts.get(nearestMissing)||0)+1);
        const retryDelay=Math.min(30,1.5*Math.pow(2,attempts-1));
        this.zoneRetryAttempts.set(nearestMissing,attempts);
        this.zoneRetryAfter.set(nearestMissing,this.elapsed+retryDelay);
        console.warn("[World] streaming zone failed; retry in "+retryDelay.toFixed(1)+"s:",nearestMissing,error);
      }).finally(()=>this.zoneLoading.delete(nearestMissing));
    }
    for(const [id,zone] of this.zones){
      if(!zone.loaded||this.zoneLoading.has(id))continue;
      let def=null;
      for(let i=0;i<definitions.length;i++)if(definitions[i].id===id){def=definitions[i];break;}
      if(!def||!Array.isArray(def.center))continue;
      const dx=position.x-def.center[0],dz=position.z-def.center[2],radius=Math.max(40,Number(def.radius)||185)+35;
      if(dx*dx+dz*dz>radius*radius&&!desired.has(id))this.releaseZone(id);
    }
  }
  async loadZone(zoneId){
    const existing=this.zones.get(zoneId);
    if(existing&&existing.loaded){this.activeZone=zoneId;return existing;}
    const zoneDef=(this.manifest.zones||[]).find(z=>z.id===zoneId)||{id:zoneId,assets:[]};
    const zone={id:zoneId,objects:[],colliders:[],textures:[],textureIds:[],materialOverrides:[],warnings:[],loaded:false,hdri:null};
    this.zones.set(zoneId,zone);
    try{
      if(window.AssetManager)await window.AssetManager.preloadZone(zoneId);
      for(const id of zoneDef.assets||[]){
        const asset=(this.manifest.assets||[]).find(a=>a.id===id);if(!asset)continue;
        try{
        const selectedId=asset.variants&&asset.variants[this.quality.id]?asset.variants[this.quality.id]:id;
        if(asset.type==="model"&&this.runtime){
          const gltf=await this.runtime.loadGLB(selectedId,{renderer:this.renderer,zone:zoneId});
          // Original modular props are authored around a local origin; apply the
          // explicit, versioned manifest transform so models do not stack at (0,0,0).
          const assetPath=String(asset.url).replace(/^\.\.\/app\/src\/main\/assets\//,"");
          const position=Array.isArray(asset.position)&&asset.position.length===3?asset.position:[0,0,0];
          const rotation=Array.isArray(asset.rotation)&&asset.rotation.length===3?asset.rotation:[0,0,0];
          const scale=Array.isArray(asset.scale)&&asset.scale.length===3?asset.scale:
            (Number.isFinite(Number(asset.scale))?[Number(asset.scale),Number(asset.scale),Number(asset.scale)]:[1,1,1]);
          gltf.scene.position.set(Number(position[0])||0,Number(position[1])||0,Number(position[2])||0);
          gltf.scene.rotation.set(Number(rotation[0])||0,Number(rotation[1])||0,Number(rotation[2])||0);
          gltf.scene.scale.set(
            Math.max(.001,Math.abs(Number(scale[0])||1)),
            Math.max(.001,Math.abs(Number(scale[1])||1)),
            Math.max(.001,Math.abs(Number(scale[2])||1))
          );
          gltf.scene.name="bundled-model:"+assetPath;gltf.scene.userData.runtimeAssetUrl=assetPath;this.scene.add(gltf.scene);zone.objects.push(gltf.scene);
          gltf.scene.updateMatrixWorld(true);
          gltf.scene.traverse(node=>{const c=node.userData&&node.userData.collider;if(!c)return;const transformed=transformCollider(node,c);if(transformed)zone.colliders.push(this.addCollider(transformed));});
        }
        if(asset.type==="texture"&&this.runtime){
          const texture=await this.runtime.loadKTX2(selectedId,this.renderer,zoneId,this.quality.textureMaxDimension||2048);
          if(asset.colorSpace==="srgb")texture.colorSpace=THREE.SRGBColorSpace;
          if(Array.isArray(asset.repeat)&&asset.repeat.length===2){
            texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
            texture.repeat.set(Number(asset.repeat[0])||1,Number(asset.repeat[1])||1);
          }
          texture.needsUpdate=true;
          zone.textures.push({texture,target:asset.target||"",targets:Array.isArray(asset.targets)?asset.targets:[],slot:asset.slot||"map"});zone.textureIds.push(selectedId);this.textureCache.set(selectedId,texture);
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
        }catch(assetError){
          const detail="Ресурс "+asset.id+" ("+asset.url+"): "+(assetError&&assetError.message||String(assetError));
          if(asset.required===true)throw new Error("Обязательный ресурс не загружен. "+detail);
          zone.warnings.push({id:asset.id,message:detail});
          console.warn("[World] optional asset skipped:",detail);
        }
      }
      for(let ti=0;ti<zone.textures.length;ti++){
        const entry=zone.textures[ti],targets=entry.targets.length?entry.targets:(entry.target?[entry.target]:[]);
        for(let targetIndex=0;targetIndex<targets.length;targetIndex++){
          const node=this.scene.getObjectByName(targets[targetIndex]);if(!node||!node.material)continue;
          const originalMaterial=node.material;
          const originalMaterials=Array.isArray(originalMaterial)?originalMaterial:[originalMaterial];
          const clonedMaterials=originalMaterials.map(material=>material&&typeof material.clone==="function"?material.clone():material);
          const appliedMaterial=Array.isArray(originalMaterial)?clonedMaterials:clonedMaterials[0];
          zone.materialOverrides.push({node:node,original:originalMaterial,applied:appliedMaterial});
          node.material=appliedMaterial;
          for(let mi=0;mi<clonedMaterials.length;mi++){if(!clonedMaterials[mi])continue;clonedMaterials[mi][entry.slot]=entry.texture;clonedMaterials[mi].needsUpdate=true;}
        }
      }
      zone.loaded=true;this.activeZone=zoneId;this.zoneRetryAttempts.delete(zoneId);this.zoneRetryAfter.delete(zoneId);return zone;
    }catch(e){this.releaseZone(zoneId);throw e;}
  }
  releaseZone(zoneId){const zone=this.zones.get(zoneId);if(zone){for(let i=0;i<zone.objects.length;i++){const o=zone.objects[i];if(o.parent)o.parent.remove(o);}if(zone.materialOverrides){for(let i=zone.materialOverrides.length-1;i>=0;i--){const override=zone.materialOverrides[i];if(override.node.material===override.applied)override.node.material=override.original;const applied=Array.isArray(override.applied)?override.applied:[override.applied];for(const material of applied)if(material&&typeof material.dispose==="function")material.dispose();}}if(zone.colliders&&zone.colliders.length){const removed=new Set(zone.colliders);this.colliders=this.colliders.filter(c=>!removed.has(c));this._rebuildGrid();}if(zone.hdri){if(this.scene.environment===zone.hdri)this.scene.environment=this.defaultEnvironment;zone.hdri.dispose();}if(zone.textureIds)for(let i=0;i<zone.textureIds.length;i++)this.textureCache.delete(zone.textureIds[i]);this.zones.delete(zoneId);}if(this.runtime)this.runtime.releaseZone(zoneId);if(window.AssetManager)window.AssetManager.releaseZone(zoneId);if(this.activeZone===zoneId)this.activeZone=null;}
  update(dt,player){this.elapsed+=dt;this.zoneStreamTimer+=dt;if(this.zoneStreamTimer>=.75){this.zoneStreamTimer%=.75;this.updateZoneStreaming(player.position);}if(this.contactShadow)this.contactShadow.position.set(player.position.x,player.position.y+.012,player.position.z);if(this.fireLight)this.fireLight.intensity=1.05+Math.sin(this.elapsed*8)*.16+Math.sin(this.elapsed*17)*.07;this.lodUpdateTimer+=dt;if(this.lodUpdateTimer>=this.lodUpdateInterval){this.lodUpdateTimer%=this.lodUpdateInterval;this.updateLOD(player.camera.position,this.quality.farLod||68);}if(this.quality.shadows){this.shadowUpdateTimer+=dt;if(this.shadowUpdateTimer>=this.shadowUpdateInterval){this.shadowUpdateTimer%=this.shadowUpdateInterval;this.updateShadowCamera(player.camera.position,player.forward);}}if(this.dust){const p=this.dust.geometry.attributes.position.array,v=this.dust.userData.velocities;for(let i=0;i<p.length;i+=3){p[i]+=v[i]*dt;p[i+1]+=v[i+1]*dt;p[i+2]+=v[i+2]*dt;if(p[i+1]>4.5)p[i+1]=.2;if(p[i]<player.position.x-12)p[i]=player.position.x+12;if(p[i]>player.position.x+12)p[i]=player.position.x-12;}this.dust.geometry.attributes.position.needsUpdate=true;}this.billboardTimer+=dt;if(this.billboardMesh&&this.billboardTimer>.25){this.billboardTimer=0;for(let i=0;i<50;i++){const x=this.billboardPositions[i*3],z=this.billboardPositions[i*3+2],dx=x-player.position.x,dz=z-player.position.z,far=dx*dx+dz*dz>625;this.billboardDummy.position.set(x,far?.6:-1000,z);this.billboardDummy.scale.setScalar(far?1:0);this.billboardDummy.rotation.y=(i%4)*Math.PI/2;this.billboardDummy.updateMatrix();this.billboardMesh.setMatrixAt(i,this.billboardDummy.matrix);}this.billboardMesh.instanceMatrix.needsUpdate=true;}}
  dispose(){for(const id of Array.from(this.zones.keys()))this.releaseZone(id);if(this.powerPlant)this.scene.remove(this.powerPlant);if(this.contactShadow){this.scene.remove(this.contactShadow);this.contactShadow.geometry.dispose();this.contactShadow.material.dispose();}if(this.contactShadowTexture)this.contactShadowTexture.dispose();const geometries=new Set(),materials=new Set();this.scene.traverse(o=>{if(o.geometry)geometries.add(o.geometry);if(o.material)(Array.isArray(o.material)?o.material:[o.material]).forEach(m=>materials.add(m));});geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());this.instanced.length=0;this.geometryCache.clear();this.textureCache.clear();SURFACE_TEXTURES.forEach(texture=>texture.dispose());SURFACE_TEXTURES.clear();}
}
