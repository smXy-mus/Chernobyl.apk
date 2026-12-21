export class FixedLoop {
  constructor({update,render,hz=60,renderHz=60,maxFrame=0.1,onError=null}){this.update=update;this.render=render;this.onError=onError;this.step=1/hz;const targetRenderHz=Number.isFinite(renderHz)?renderHz:60;this.renderStep=1/Math.max(1,Math.min(120,targetRenderHz));this.maxFrame=maxFrame;this.accumulator=0;this.previous=null;this.lastRender=null;this.raf=null;this.running=false;this.bound=this.frame.bind(this);}
  start(){if(this.running)return;this.running=true;this.previous=null;this.lastRender=null;this.raf=requestAnimationFrame(this.bound);}
  stop(){this.running=false;if(this.raf!==null)cancelAnimationFrame(this.raf);this.raf=null;this.accumulator=0;this.previous=null;this.lastRender=null;}
  frame(now){
    if(!this.running)return;
    this.raf=requestAnimationFrame(this.bound);
    try{
      if(this.previous===null)this.previous=now;
      const delta=Math.min((now-this.previous)/1000,this.maxFrame);this.previous=now;this.accumulator+=delta;
      let steps=0;while(this.accumulator>=this.step&&steps<6){this.update(this.step);this.accumulator-=this.step;steps++;}
      if(steps===6)this.accumulator=0;
      if(this.lastRender===null||now-this.lastRender>=this.renderStep*1000){this.render(this.accumulator/this.step,now);this.lastRender=now;}
    }catch(error){
      this.stop();
      if(typeof this.onError==="function")this.onError(error);
      else throw error;
    }
  }
}
