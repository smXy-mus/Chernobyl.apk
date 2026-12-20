export class DiscoveryManager {
  constructor({landmarks=[],state={},radius=13,onDiscover=()=>{}}={}){
    this.landmarks=Array.isArray(landmarks)?landmarks:[];
    this.radius=Math.max(1,Number(radius)||13);
    this.onDiscover=onDiscover;
    this.state=state&&typeof state==="object"&&!Array.isArray(state)?state:{};
    if(!Array.isArray(this.state.visited))this.state.visited=[];
    this.visited=new Set(this.state.visited.filter(id=>typeof id==="string"));
    this.state.visited=[...this.visited];
  }
  update(position){
    if(!position)return null;
    const radiusSq=this.radius*this.radius;
    for(const landmark of this.landmarks){
      if(!landmark||typeof landmark.id!=="string"||this.visited.has(landmark.id)||!Array.isArray(landmark.position))continue;
      const dx=position.x-landmark.position[0],dz=position.z-landmark.position[2];
      if(dx*dx+dz*dz>radiusSq)continue;
      this.visited.add(landmark.id);
      this.state.visited=[...this.visited];
      const result={id:landmark.id,name:landmark.name||landmark.id,total:this.landmarks.length,visited:this.visited.size};
      this.onDiscover(result);
      return result;
    }
    return null;
  }
  getProgress(){return {visited:this.visited.size,total:this.landmarks.length};}
  serialize(){return {visited:[...this.visited]};}
}
