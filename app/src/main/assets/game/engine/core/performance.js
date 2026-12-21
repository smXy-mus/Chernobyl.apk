export class PerformanceMonitor {
  constructor({renderer,renderContext,element=null,enabled=false}){
    this.renderer=renderer;this.renderContext=renderContext;this.element=element;this.enabled=!!enabled;
    this.lastSample=null;this.frames=0;this.lastWarning=0;
    this.stats={fps:0,frameMs:0,drawCalls:0,triangles:0,geometries:0,textures:0,jsHeapBytes:null,width:0,height:0};
    this._display();
  }
  setEnabled(enabled){this.enabled=!!enabled;this._display();}
  _display(){
    if(!this.element)return;
    this.element.hidden=!this.enabled;
    if(!this.enabled)this.element.textContent="";
  }
  frame(now){
    if(this.lastSample===null){this.lastSample=now;this.frames=0;return;}
    this.frames++;
    const elapsed=now-this.lastSample;
    if(elapsed>2000){this.lastSample=now;this.frames=0;return;}
    if(elapsed<500)return;
    const info=this.renderer.info,size=this.renderContext.getSize(),memory=performance.memory;
    this.stats.fps=this.frames*1000/elapsed;
    this.stats.frameMs=elapsed/this.frames;
    this.stats.drawCalls=info.render.calls;
    this.stats.triangles=info.render.triangles;
    this.stats.geometries=info.memory.geometries;
    this.stats.textures=info.memory.textures;
    this.stats.jsHeapBytes=memory&&Number.isFinite(memory.usedJSHeapSize)?memory.usedJSHeapSize:null;
    this.stats.width=size.width;this.stats.height=size.height;
    if(this.enabled&&this.element){
      const heap=this.stats.jsHeapBytes===null?"JS —":"JS "+(this.stats.jsHeapBytes/1048576).toFixed(0)+" MB";
      this.element.textContent="FPS "+this.stats.fps.toFixed(0)+" · "+this.stats.frameMs.toFixed(1)+" ms · DC "+this.stats.drawCalls+" · TRI "+(this.stats.triangles/1000).toFixed(1)+"k · GEO "+this.stats.geometries+" · TEX "+this.stats.textures+" · "+heap+" · "+size.width+"×"+size.height;
    }
    if(this.stats.drawCalls>180&&now-this.lastWarning>5000){this.lastWarning=now;console.warn("[Performance] draw-call budget exceeded:",this.stats.drawCalls);}
    this.frames=0;this.lastSample=now;
  }
  getStats(){return Object.assign({},this.stats);}
}
