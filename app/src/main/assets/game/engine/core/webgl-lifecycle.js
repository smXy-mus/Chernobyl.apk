export class WebGLContextLifecycle {
  constructor({canvas,onLost=()=>{},onRestored=()=>{}}){
    if(!canvas||typeof canvas.addEventListener!=="function"||typeof canvas.removeEventListener!=="function")
      throw new TypeError("WebGL canvas must support event listeners.");
    this.canvas=canvas;this.onLost=onLost;this.onRestored=onRestored;this.lost=false;this.disposed=false;
    this.handleLost=this.handleLost.bind(this);this.handleRestored=this.handleRestored.bind(this);
    canvas.addEventListener("webglcontextlost",this.handleLost,false);
    canvas.addEventListener("webglcontextrestored",this.handleRestored,false);
  }
  handleLost(event){
    if(this.disposed||this.lost)return;
    if(event&&typeof event.preventDefault==="function")event.preventDefault();
    this.lost=true;this.onLost(event);
  }
  handleRestored(event){
    if(this.disposed||!this.lost)return;
    this.lost=false;this.onRestored(event);
  }
  isLost(){return this.lost;}
  dispose(){
    if(this.disposed)return;
    this.disposed=true;
    this.canvas.removeEventListener("webglcontextlost",this.handleLost,false);
    this.canvas.removeEventListener("webglcontextrestored",this.handleRestored,false);
  }
}
