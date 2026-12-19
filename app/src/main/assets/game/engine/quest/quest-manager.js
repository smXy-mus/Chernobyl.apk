const DEFAULT_QUESTS=[
  {
    id:"last-shift",
    title:"Последняя смена",
    stages:[
      {id:"find-note",type:"interact",target:"field-note",objective:"Найдите записку у жилого дома.",completed:"Записка найдена."},
      {id:"read-timetable",type:"interact",target:"bus-stop-timetable",objective:"Осмотрите расписание на заброшенной остановке.",completed:"Расписание осмотрено."},
      {id:"reach-energetik",type:"reach",target:"energetik",radius:8,objective:"Доберитесь до ДК «Энергетик».",completed:"Вы добрались до ДК «Энергетик»."}
    ]
  },
  {
    id:"echo-of-district",
    title:"Эхо района",
    stages:[
      {id:"inspect-recorder",type:"interact",target:"radio-log",objective:"Осмотрите диктофон, оставленный на остановке.",completed:"На диктофоне обнаружена старая запись."},
      {id:"reach-hospital",type:"reach",target:"hospital-126",radius:10,objective:"Доберитесь до городской больницы №126.",completed:"Больница найдена."},
      {id:"read-register",type:"interact",target:"hospital-register",objective:"Осмотрите журнал у входа в больницу.",completed:"Запись в журнале прочитана."}
    ]
  },
  {
    id:"empty-park",
    title:"Пустой парк",
    stages:[
      {id:"reach-prometheus",type:"reach",target:"prometheus",radius:10,objective:"Доберитесь до кинотеатра «Прометей».",completed:"Кинотеатр найден."},
      {id:"read-poster",type:"interact",target:"cinema-poster",objective:"Осмотрите афишу у входа в кинотеатр.",completed:"Афиша осмотрена."},
      {id:"reach-fairground",type:"reach",target:"fairground",radius:11,objective:"Дойдите до заброшенного парка аттракционов.",completed:"Парк аттракционов найден."},
      {id:"read-park-map",type:"interact",target:"park-map",objective:"Осмотрите схему парка у входа.",completed:"Схема парка изучена."}
    ]
  }
];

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
  _normalize(){
    if(this.state.activeQuest===null){
      const next=this.definitions.find(item=>!this.state.completed[item.id]);
      if(next){this.state.activeQuest=next.id;this.state.stageIndex=0;}
      return;
    }
    const q=this._quest();
    if(!q){const next=this.definitions.find(item=>!this.state.completed[item.id]);this.state.activeQuest=next?next.id:null;this.state.stageIndex=0;return;}
    if(this.state.stageIndex>=q.stages.length){
      this.state.completed[q.id]=true;
      const next=this.definitions.find(item=>!this.state.completed[item.id]);
      this.state.activeQuest=next?next.id:null;
      this.state.stageIndex=0;
    }
  }
  getCurrent(){const q=this._quest();if(!q)return null;const stage=q.stages[this.state.stageIndex];return stage?{questId:q.id,title:q.title,stageId:stage.id,objective:stage.objective,index:this.state.stageIndex+1,total:q.stages.length}:null;}
  getObjective(){const current=this.getCurrent();return current?current.objective:"Активных заданий нет.";}
  _advance(stage){
    const q=this._quest();if(!q)return false;
    this.state.stageIndex++;
    let questCompleted=false;
    if(this.state.stageIndex>=q.stages.length){
      this.state.completed[q.id]=true;
      questCompleted=true;
      const next=this.definitions.find(item=>!this.state.completed[item.id]);
      this.state.activeQuest=next?next.id:null;
      this.state.stageIndex=0;
    }
    this.onChange({type:"stage-completed",questId:q.id,stage,objective:this.getObjective(),completed:questCompleted,allCompleted:!this.state.activeQuest});
    return true;
  }
  onInteract(targetId){const q=this._quest(),stage=q?.stages[this.state.stageIndex];if(!stage||stage.type!=="interact"||stage.target!==targetId)return false;return this._advance(stage);}
  update(position,landmarks=[]){const q=this._quest(),stage=q?.stages[this.state.stageIndex];if(!stage||stage.type!=="reach")return false;const landmark=landmarks.find(item=>item.id===stage.target);if(!landmark)return false;const dx=position.x-landmark.position[0],dz=position.z-landmark.position[2];if(dx*dx+dz*dz>stage.radius*stage.radius)return false;return this._advance(stage);}
}
