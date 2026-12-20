export class FixedLoop {
  constructor({update,render,hz=60,maxFrame=0.1,onError=null}){this.update=update;this.render=render;this.onError=onError;this.step=1/hz;this.maxFrame=maxFrame;this.accumulator=0;this.previous=0;this.raf=0;this.running=false;this.bound=this.frame.bind(this);}
  start(){if(this.running)return;this.running=true;this.previous=0;this.raf=requestAnimationFrame(this.bound);}
  stop(){this.running=false;if(this.raf)cancelAnimationFrame(this.raf);this.raf=0;this.accumulator=0;this.previous=0;}
  frame(now){
    if(!this.running)return;
    this.raf=requestAnimationFrame(this.bound);
    try{
      if(!this.previous)this.previous=now;
      const delta=Math.min((now-this.previous)/1000,this.maxFrame);this.previous=now;this.accumulator+=delta;
      let steps=0;while(this.accumulator>=this.step&&steps<6){this.update(this.step);this.accumulator-=this.step;steps++;}
      if(steps===6)this.accumulator=0;
      this.render(this.accumulator/this.step,now);
    }catch(error){
      this.stop();
      if(typeof this.onError==="function")this.onError(error);
      else throw error;
    }
  }
}
