export class Input {
  constructor({canvas,joystick,stick,buttons,settings={}}){
    this.canvas=canvas;this.joystick=joystick;this.stick=stick;this.settings=Object.assign({sensitivity:1,invertY:false},settings);
    this.moveX=0;this.moveY=0;this.touchMoveX=0;this.touchMoveY=0;this.jumpPressed=false;this.interactPressed=false;this.flashlightPressed=false;this.weaponPressed=false;this.crouch=false;this.sprint=false;this.aim=false;this.fire=false;this.reloadPressed=false;this.swapPressed=false;
    this.sampleState={moveX:0,moveY:0,jumpPressed:false,interactPressed:false,flashlightPressed:false,weaponPressed:false,crouch:false,sprint:false,aim:false,fire:false,reloadPressed:false,swapPressed:false};
    this.keys=new Set();this.pointerMap=new Map();this.lookPointer=null;this.lastX=0;this.lastY=0;this.locked=false;this.destroyed=false;this.listeners=[];
    this._bindJoystick();this._bindButtons(buttons||{});this._bindKeyboard();this._bindLook();
  }
  _on(target,type,handler,options){target.addEventListener(type,handler,options);this.listeners.push([target,type,handler,options]);}
  _bindJoystick(){
    if(!this.joystick||!this.stick)return;
    this._on(this.joystick,"pointerdown",e=>{if(this.pointerMap.has("move"))return;e.preventDefault();this.pointerMap.set("move",e.pointerId);this.joystick.setPointerCapture(e.pointerId);this._moveStick(e);});
    this._on(this.joystick,"pointermove",e=>{if(this.pointerMap.get("move")===e.pointerId)this._moveStick(e);});
    const end=e=>{if(this.pointerMap.get("move")===e.pointerId){this.pointerMap.delete("move");this.touchMoveX=this.touchMoveY=0;this.stick.style.transform="translate(0,0)";}};
    ["pointerup","pointercancel","lostpointercapture"].forEach(type=>this._on(this.joystick,type,end));
  }
  _moveStick(e){
    const r=this.joystick.getBoundingClientRect(),dx=e.clientX-r.left-r.width/2,dy=e.clientY-r.top-r.height/2,max=Math.max(1,r.width*.34),len=Math.max(1,Math.hypot(dx,dy)),scale=Math.min(1,max/len),x=dx*scale,y=dy*scale;
    this.stick.style.transform="translate("+x+"px,"+y+"px)";this.touchMoveX=x/max;this.touchMoveY=y/max;
  }
  _bindButtons(buttons){
    Object.keys(buttons).forEach(action=>{
      const el=buttons[action];if(!el)return;
      const down=e=>{e.preventDefault();if(this.pointerMap.has(action))return;this.pointerMap.set(action,e.pointerId);if(el.setPointerCapture)el.setPointerCapture(e.pointerId);this._action(action,true);};
      const up=e=>{if(this.pointerMap.get(action)!==e.pointerId)return;this.pointerMap.delete(action);this._action(action,false);};
      this._on(el,"pointerdown",down);["pointerup","pointercancel","lostpointercapture"].forEach(type=>this._on(el,type,up));
    });
  }
  _action(action,down){
    if(action==="jump"&&down)this.jumpPressed=true;
    if(action==="interact"&&down)this.interactPressed=true;
    if(action==="flashlight"&&down)this.flashlightPressed=true;
    if(action==="weapon"&&down)this.weaponPressed=true;
    if(action==="crouch")this.crouch=down;
    if(action==="sprint")this.sprint=down;
    if(action==="aim")this.aim=down;if(action==="fire")this.fire=down;if(action==="reload"&&down)this.reloadPressed=true;if(action==="swap"&&down)this.swapPressed=true;
  }
  _bindKeyboard(){
    this._on(window,"keydown",e=>{
      if(["KeyW","KeyA","KeyS","KeyD","Space","ShiftLeft","ControlLeft","KeyE","KeyF","KeyR","KeyQ"].includes(e.code))e.preventDefault();
      if(!this.keys.has(e.code)){if(e.code==="Space")this.jumpPressed=true;if(e.code==="KeyE")this.interactPressed=true;if(e.code==="KeyF")this.flashlightPressed=true;if(e.code==="KeyR")this.reloadPressed=true;if(e.code==="KeyQ")this.swapPressed=true;}
      this.keys.add(e.code);
    });
    this._on(window,"keyup",e=>this.keys.delete(e.code));
    this._on(window,"blur",()=>this._resetAfterFocusLoss());
    this._on(window,"pagehide",()=>this._resetAfterFocusLoss());
    this._on(document,"visibilitychange",()=>{if(document.visibilityState==="hidden")this._resetAfterFocusLoss();});
  }
  _resetAfterFocusLoss(){
    this.keys.clear();this.pointerMap.clear();this.lookPointer=null;
    this.moveX=this.moveY=this.touchMoveX=this.touchMoveY=0;
    this.jumpPressed=this.interactPressed=this.flashlightPressed=this.weaponPressed=false;
    this.reloadPressed=this.swapPressed=false;
    this.crouch=this.sprint=this.aim=this.fire=false;this.locked=false;
    if(this.stick)this.stick.style.transform="translate(0,0)";
    if(document.pointerLockElement===this.canvas)document.exitPointerLock?.();
  }
  _bindLook(){
    this._on(this.canvas,"contextmenu",e=>e.preventDefault());
    this._on(this.canvas,"mousedown",e=>{if(e.button===0)this.fire=true;});
    this._on(window,"mouseup",e=>{if(e.button===0)this.fire=false;});
    this._on(this.canvas,"mousedown",e=>{if(e.button===2)this.pointerMap.set("aim","mouse");});
    this._on(window,"mouseup",e=>{if(e.button===2)this.pointerMap.delete("aim");});
    this._on(this.canvas,"click",()=>{if(!("ontouchstart" in window)&&document.pointerLockElement!==this.canvas)this.canvas.requestPointerLock?.();});
    this._on(document,"pointerlockchange",()=>{this.locked=document.pointerLockElement===this.canvas;});
    this._on(document,"mousemove",e=>{if(this.locked)this.onLook(e.movementX,e.movementY);});
    this._on(this.canvas,"pointerdown",e=>{
      if((e.pointerType!=="touch"&&e.pointerType!=="pen")||e.clientX<window.innerWidth*.42||this.lookPointer!==null)return;
      this.lookPointer=e.pointerId;if(this.canvas.setPointerCapture)this.canvas.setPointerCapture(e.pointerId);this.lastX=e.clientX;this.lastY=e.clientY;
    });
    this._on(this.canvas,"pointermove",e=>{if(e.pointerId!==this.lookPointer)return;this.onLook(e.clientX-this.lastX,e.clientY-this.lastY);this.lastX=e.clientX;this.lastY=e.clientY;});
    const end=e=>{if(e.pointerId===this.lookPointer)this.lookPointer=null;};
    this._on(this.canvas,"pointerup",end);this._on(this.canvas,"pointercancel",end);this._on(this.canvas,"lostpointercapture",end);
  }
  onLook(dx,dy){if(this.onLookCallback)this.onLookCallback(dx*this.settings.sensitivity,dy*this.settings.sensitivity,this.settings.invertY);}
  sample(){
    const keyX=(this.keys.has("KeyD")?1:0)-(this.keys.has("KeyA")?1:0),keyY=(this.keys.has("KeyS")?1:0)-(this.keys.has("KeyW")?1:0);
    this.moveX=keyX||this.touchMoveX;this.moveY=keyY||this.touchMoveY;
    this.crouch=this.keys.has("ControlLeft")||this.pointerMap.has("crouch");this.sprint=this.keys.has("ShiftLeft")||this.pointerMap.has("sprint");this.aim=this.pointerMap.has("aim");
    const result=this.sampleState;result.moveX=this.moveX;result.moveY=this.moveY;result.jumpPressed=this.jumpPressed;result.interactPressed=this.interactPressed;result.flashlightPressed=this.flashlightPressed;result.weaponPressed=this.weaponPressed;result.crouch=this.crouch;result.sprint=this.sprint;result.aim=this.aim;result.fire=this.fire;result.reloadPressed=this.reloadPressed;result.swapPressed=this.swapPressed;
    this.jumpPressed=this.interactPressed=this.flashlightPressed=this.weaponPressed=this.reloadPressed=this.swapPressed=false;return result;
  }
  reset(){
    this.keys.clear();this.pointerMap.clear();this.lookPointer=null;this.moveX=this.moveY=0;this.touchMoveX=this.touchMoveY=0;
    this.jumpPressed=this.interactPressed=this.flashlightPressed=this.weaponPressed=false;
    this.reloadPressed=this.swapPressed=false;this.crouch=this.sprint=this.aim=this.fire=false;
    this.locked=false;
    if(this.stick)this.stick.style.transform="translate(0,0)";
    if(document.pointerLockElement===this.canvas)document.exitPointerLock?.();
  }
  dispose(){
    if(this.destroyed)return;this.destroyed=true;
    if(document.pointerLockElement===this.canvas)document.exitPointerLock?.();
    for(let i=0;i<this.listeners.length;i++){const [target,type,handler,options]=this.listeners[i];target.removeEventListener(type,handler,options);}
    this.listeners.length=0;this.keys.clear();this.pointerMap.clear();this.touchMoveX=this.touchMoveY=0;
  }
}
