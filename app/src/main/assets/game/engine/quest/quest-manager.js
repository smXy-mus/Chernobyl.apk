const DEFAULT_QUESTS=[{
  id:"last-shift",
  title:"Последняя смена",
  stages:[
    {id:"find-note",type:"interact",target:"field-note",objective:"Найдите записку у жилого дома.",completed:"Записка найдена."},
    {id:"read-timetable",type:"interact",target:"bus-stop-timetable",objective:"Осмотрите расписание на заброшенной остановке.",completed:"Расписание осмотрено."},
    {id:"reach-energetik",type:"reach",target:"energetik",radius:8,objective:"Доберитесь до ДК «Энергетик».",completed:"Вы добрались до ДК «Энергетик»."}
  ]
}];

export class QuestManager {
  constructor({state={},definitions=DEFAULT_QUESTS,onChange=()=>{}}={}){
    this.definitions=definitions;
    this.state=state&&typeof state==="object"?state:{};
    this.onChange=onChange;
    if(!Object.prototype.hasOwnProperty.call(this.state,"activeQuest"))this.state.activeQuest=definitions[0]?.id||null;
    if(!Number.isInteger(this.state.stageIndex)||this.state.stageIndex<0)this.state.stageIndex=0;
    if(!this.state.completed||typeof this.state.completed!=="object")this.state.completed={};
    this._normalize();
  }
  _quest(){return this.definitions.find(q=>q.id===this.state.activeQuest)||null;}
  _normalize(){if(this.state.activeQuest===null)return;const q=this._quest();if(!q){this.state.activeQuest=this.definitions[0]?.id||null;this.state.stageIndex=0;return;}if(this.state.stageIndex>=q.stages.length){this.state.completed[q.id]=true;this.state.activeQuest=null;this.state.stageIndex=0;}}
  getCurrent(){const q=this._quest();if(!q)return null;const stage=q.stages[this.state.stageIndex];return stage?{questId:q.id,title:q.title,stageId:stage.id,objective:stage.objective,index:this.state.stageIndex+1,total:q.stages.length}:null;}
  getObjective(){const current=this.getCurrent();return current?current.objective:"Активных заданий нет.";}
  _advance(stage){const q=this._quest();if(!q)return false;this.state.stageIndex++;if(this.state.stageIndex>=q.stages.length){this.state.completed[q.id]=true;this.state.activeQuest=null;this.state.stageIndex=0;}this.onChange({type:"stage-completed",questId:q.id,stage,objective:this.getObjective(),completed:!!this.state.completed[q.id]});return true;}
  onInteract(targetId){const q=this._quest(),stage=q?.stages[this.state.stageIndex];if(!stage||stage.type!=="interact"||stage.target!==targetId)return false;return this._advance(stage);}
  update(position,landmarks=[]){const q=this._quest(),stage=q?.stages[this.state.stageIndex];if(!stage||stage.type!=="reach")return false;const landmark=landmarks.find(item=>item.id===stage.target);if(!landmark)return false;const dx=position.x-landmark.position[0],dz=position.z-landmark.position[2];if(dx*dx+dz*dz>stage.radius*stage.radius)return false;return this._advance(stage);}
}
