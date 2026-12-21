import * as THREE from "../../../lib/three.module.js";
const MOVE=new THREE.Vector3(),SIDE=new THREE.Vector3(),FORWARD=new THREE.Vector3(),NEXT=new THREE.Vector3();
export class Player {
  constructor({scene,camera,settings={},quality={id:"low"}}){
    this.scene=scene;this.camera=camera;this.scene.add(this.camera);this.position=new THREE.Vector3(0,0,4);this.previousPosition=this.position.clone();this.renderPosition=this.position.clone();this.velocity=new THREE.Vector3();this.forward=new THREE.Vector3(0,0,-1);this.previousYaw=0;this.previousPitch=0;
    this.yaw=0;this.pitch=0;this.baseHeight=settings.cameraHeight||1.7;this.height=this.baseHeight;this.cameraOffsetY=this.baseHeight;this.previousCameraOffsetY=this.baseHeight;this.crouchHeight=1.12;this.radius=.34;this.bodyHeight=1.75;
    this.speed=3.1;this.sprintSpeed=4.5;this.stamina=100;this.maxStamina=100;this.staminaDrain=24;this.staminaRecovery=18;this.sprinting=false;this.jumpVelocity=4.4;this.gravity=12.5;this.grounded=true;this.crouched=false;this.aiming=false;this.weaponVisible=true;this.flashlightOn=false;
    this.swayTime=0;this.jumpShake=0;this.smoothTarget=null;this.smoothTime=0;this.smoothDuration=.32;this.allowMotion=settings.reduceMotion!==true;
    this.camera.rotation.order="YXZ";this.camera.fov=settings.fov||80;this.camera.updateProjectionMatrix();this.camera.position.set(0,this.baseHeight,0);
    this.weapon=new THREE.Group();this.weapon.position.set(.28,-.27,-.55);this.camera.add(this.weapon);
    const gunMat=new THREE.MeshStandardMaterial({color:0x292d2a,roughness:.72}),metalMat=new THREE.MeshStandardMaterial({color:0x555a52,metalness:.45,roughness:.55});
    const body=new THREE.Mesh(new THREE.BoxGeometry(.14,.16,.52),gunMat);body.position.set(0,0,0);this.weapon.add(body);
    const barrel=new THREE.Mesh(new THREE.CylinderGeometry(.025,.025,.32,8),metalMat);barrel.rotation.x=Math.PI/2;barrel.position.set(0,.015,-.36);this.weapon.add(barrel);
    const grip=new THREE.Mesh(new THREE.BoxGeometry(.09,.2,.11),gunMat);grip.position.set(0,-.15,.06);grip.rotation.x=-.18;this.weapon.add(grip);
    const hand=new THREE.Mesh(new THREE.BoxGeometry(.11,.12,.19),new THREE.MeshStandardMaterial({color:0x77756a,roughness:1}));hand.position.set(-.09,-.09,.1);this.weapon.add(hand);
    this.flashlight=quality.id==="low"?new THREE.PointLight(0xd8d4b8,0,8,2):new THREE.SpotLight(0xd8d4b8,0,18,Math.PI/7,.4,1.4);this.flashlight.position.set(.1,.05,-.2);if(this.flashlight.target){this.flashlight.target.position.set(.1,-.05,-5);this.camera.add(this.flashlight.target);}this.camera.add(this.flashlight);
  }
  setSettings(settings){if(settings.cameraHeight)this.baseHeight=settings.cameraHeight;if(settings.fov){this.camera.fov=settings.fov;this.camera.updateProjectionMatrix();}if(typeof settings.reduceMotion==="boolean")this.allowMotion=!settings.reduceMotion;}
  look(dx,dy,sensitivity=0.002,invertY=false){this.yaw-=dx*sensitivity;this.pitch+=(invertY?dy:-dy)*sensitivity;this.pitch=Math.max(-1.35,Math.min(1.35,this.pitch));}
  lookAt(target){this.smoothTarget=target.clone();this.smoothTime=0;}
  update(dt,input,world){
    this.previousPosition.copy(this.position);this.previousYaw=this.yaw;this.previousPitch=this.pitch;this.previousCameraOffsetY=this.cameraOffsetY;
    const wantsCrouch=!!input.crouch;
    const blockedStandingUp=this.crouched&&!wantsCrouch&&world.collides(this.position,this.radius,this.baseHeight);
    this.crouched=wantsCrouch||blockedStandingUp;this.aiming=!!input.aim;this.height=this.crouched?this.crouchHeight:this.baseHeight;
    if(input.flashlightPressed)this.flashlightOn=!this.flashlightOn;if(input.weaponPressed)this.weaponVisible=!this.weaponVisible;this.flashlight.intensity=this.flashlightOn?2.1:0;
    this.weapon.visible=this.weaponVisible&&!input.hideWeapon;
    if(input.jumpPressed&&this.grounded&&!this.crouched){this.velocity.y=this.jumpVelocity;this.grounded=false;this.jumpShake=.16;}
    const moveX=input.moveX||0,moveY=input.moveY||0;
    const movementYaw=this.yaw,sinYaw=Math.sin(movementYaw),cosYaw=Math.cos(movementYaw);FORWARD.set(-sinYaw,0,-cosYaw);SIDE.set(cosYaw,0,-sinYaw);
    MOVE.set(0,0,0).addScaledVector(SIDE,moveX).addScaledVector(FORWARD,-moveY);
    if(MOVE.lengthSq()>1)MOVE.normalize();
    const wantsSprint=!!input.sprint&&MOVE.lengthSq()>.01&&this.grounded&&!this.crouched&&!this.aiming&&this.stamina>0;
    const staminaDt=Math.max(0,Math.min(.1,dt));
    if(wantsSprint){this.stamina=Math.max(0,this.stamina-this.staminaDrain*staminaDt);}else{this.stamina=Math.min(this.maxStamina,this.stamina+this.staminaRecovery*staminaDt);}
    this.sprinting=wantsSprint&&this.stamina>0;
    const movementScale=this.crouched ? 0.55 : (this.aiming ? 0.78 : 1);const speed=(this.sprinting?this.sprintSpeed:this.speed)*movementScale;
    NEXT.copy(this.position);NEXT.x=this.position.x+MOVE.x*speed*dt;if(!world.collides(NEXT,this.radius,this.height))this.position.x=NEXT.x;NEXT.copy(this.position);NEXT.z=this.position.z+MOVE.z*speed*dt;if(!world.collides(NEXT,this.radius,this.height))this.position.z=NEXT.z;
    this.grounded=false;
    this.velocity.y-=this.gravity*dt;this.position.y+=this.velocity.y*dt;
    if(this.velocity.y<0&&typeof world.getLandingHeight==="function"){
      const landing=world.getLandingHeight(this.position,this.previousPosition.y,this.radius);
      if(Number.isFinite(landing)){this.position.y=landing;this.velocity.y=0;this.grounded=true;}
    }
    if(this.velocity.y>0&&world.collides(this.position,this.radius,this.height)){
      this.position.y=this.previousPosition.y;
      this.velocity.y=0;
    }
    const ground=world.getGroundHeight?world.getGroundHeight(this.position.x,this.position.z):0;
    if(this.position.y<=ground){this.position.y=ground;this.velocity.y=0;this.grounded=true;}
    if(this.position.y>ground&&this.position.y<ground+.24&&world.collides(this.position,this.radius,this.height)){this.position.y=ground;this.velocity.y=0;this.grounded=true;}
    if(this.smoothTarget){this.smoothTime+=dt;const t=Math.min(1,this.smoothTime/this.smoothDuration),dx=this.smoothTarget.x-this.position.x,dz=this.smoothTarget.z-this.position.z,dy=this.smoothTarget.y-(this.position.y+this.height),desiredYaw=Math.atan2(-dx,-dz),desiredPitch=Math.atan2(dy,Math.max(.001,Math.hypot(dx,dz)));let delta=desiredYaw-this.yaw;while(delta>Math.PI)delta-=Math.PI*2;while(delta< -Math.PI)delta+=Math.PI*2;const ease=1-Math.pow(1-t,3);this.yaw+=delta*ease;this.pitch+=(desiredPitch-this.pitch)*ease;if(t>=1)this.smoothTarget=null;}
    const moving=MOVE.lengthSq()>.01&&this.grounded&&!this.crouched;if(moving)this.swayTime+=dt*(this.sprinting?13:9);
    const bob=this.allowMotion&&moving?Math.sin(this.swayTime)*.025:0;
    if(this.jumpShake>0)this.jumpShake=Math.max(0,this.jumpShake-dt);
    const shake=this.allowMotion?Math.sin(this.jumpShake*48)*this.jumpShake*.12:0;
    this.cameraOffsetY=this.height+bob+shake;
    this.camera.position.set(this.position.x,this.position.y+this.cameraOffsetY,this.position.z);
    this.camera.rotation.set(this.pitch,this.yaw,0);
    this.weapon.position.set(this.aiming?.08:.28,this.aiming?-.19:-.27,this.aiming?-.43:-.55);
    this.weapon.rotation.z=this.allowMotion&&moving?Math.sin(this.swayTime*.5)*.025:0;
    const finalSinYaw=this.yaw===movementYaw?sinYaw:Math.sin(this.yaw),finalCosYaw=this.yaw===movementYaw?cosYaw:Math.cos(this.yaw);this.forward.set(-finalSinYaw,0,-finalCosYaw);
  }
  interpolate(alpha){const t=Math.max(0,Math.min(1,alpha));this.renderPosition.lerpVectors(this.previousPosition,this.position,t);let dyaw=this.yaw-this.previousYaw;while(dyaw>Math.PI)dyaw-=Math.PI*2;while(dyaw< -Math.PI)dyaw+=Math.PI*2;const yaw=this.previousYaw+dyaw*t,pitch=this.previousPitch+(this.pitch-this.previousPitch)*t;const cameraOffset=this.previousCameraOffsetY+(this.cameraOffsetY-this.previousCameraOffsetY)*t;this.camera.position.set(this.renderPosition.x,this.renderPosition.y+cameraOffset,this.renderPosition.z);this.camera.rotation.set(pitch,yaw,0);}
  getState(){return {position:[this.position.x,this.position.y,this.position.z],yaw:this.yaw,pitch:this.pitch,height:this.baseHeight,stamina:this.stamina,flashlightOn:this.flashlightOn};}
  loadState(state){if(!state)return;if(Array.isArray(state.position)&&state.position.length===3)this.position.fromArray(state.position);this.previousPosition.copy(this.position);this.renderPosition.copy(this.position);this.velocity.set(0,0,0);this.grounded=true;this.smoothTarget=null;this.yaw=Number(state.yaw)||0;this.pitch=Math.max(-1.35,Math.min(1.35,Number(state.pitch)||0));this.previousYaw=this.yaw;this.previousPitch=this.pitch;if(state.height)this.baseHeight=state.height;this.height=this.baseHeight;this.cameraOffsetY=this.baseHeight;this.previousCameraOffsetY=this.baseHeight;this.stamina=Number.isFinite(state.stamina)?Math.max(0,Math.min(this.maxStamina,state.stamina)):this.maxStamina;this.sprinting=false;this.flashlightOn=state.flashlightOn===true;this.flashlight.intensity=this.flashlightOn?2.1:0;}
  dispose(){this.camera.remove(this.weapon,this.flashlight);if(this.flashlight.target)this.camera.remove(this.flashlight.target);this.scene.remove(this.camera);this.weapon.traverse(o=>{if(o.geometry)o.geometry.dispose();if(o.material)o.material.dispose();});}
}
