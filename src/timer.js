const defaults={work:25,short:5,long:15,cycle:4,auto:false,bell:true}
const modes=['work','short','long']
const names=['专注','短休息','长休息']
const minute=60000
function dayOf(ms){
  const d=new Date(ms)
  return [d.getFullYear(),d.getMonth()+1,d.getDate()].join('-')
}
function initTimer(){
  return {config:{...defaults},mode:0,total:25*minute,left:25*minute,end:0,completed:0,log:{}}
}
function remaining(s,now){
  return s.end?Math.min(s.total,Math.max(0,s.end-now)):s.left
}
function fresh(s,mode){
  s.mode=mode;s.total=s.config[modes[mode]]*minute;s.left=s.total;s.end=0
}
function configure(s,c){
  const active=s.end||s.left!==s.total
  s.config=c;s.completed%=c.cycle
  if(!active)fresh(s,s.mode)
}
function startOrPause(s,now){
  if(s.end){s.left=remaining(s,now);s.end=0}
  else s.end=now+s.left
}
// Always resolve against the wall clock, also on resume after a background freeze.
// A break may follow work automatically. Work can only start by explicit action.
function settle(s,now){
  let result=null
  while(s.end && now>=s.end){
    const ended=s.end
    result={mode:s.mode,ended}
    if(s.mode===0){
      const date=dayOf(ended)
      const entry=s.log[date]??={count:0,minutes:0}
      entry.count++;entry.minutes+=s.total/minute
      s.completed=(s.completed+1)%s.config.cycle
      fresh(s,s.completed===0?2:1)
      if(s.config.auto)s.end=ended+s.total
    }else fresh(s,0)
  }
  return result
}
function formatTime(ms){
  const sec=Math.ceil(ms/1000)
  return [Math.floor(sec/60),sec%60].map(n=>String(n).padStart(2,'0')).join(':')
}

// Keep sound preferences independent from the durable timing and daily totals.
const within=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max
function restoreTimer(raw,now){
  const s=initTimer()
  if(!raw||typeof raw!=='object')return s
  for(const [key,range] of Object.entries({work:[1,120],short:[1,60],long:[1,90],cycle:[2,10]})){
    if(within(raw.config?.[key],...range))s.config[key]=raw.config[key]
  }
  for(const key of ['auto','bell'])if(typeof raw.config?.[key]==='boolean')s.config[key]=raw.config[key]
  if(raw.log&&typeof raw.log==='object')for(const [k,v] of Object.entries(raw.log)){
    if(/^\d{4}-\d{1,2}-\d{1,2}$/.test(k)&&within(v?.count,1,1440)&&within(v.minutes,1,1440))s.log[k]={count:v.count,minutes:v.minutes}
  }
  if(within(raw.completed,0,s.config.cycle-1))s.completed=raw.completed
  fresh(s,within(raw.mode,0,2)?raw.mode:0)
  if(within(raw.total,minute,120*minute)&&raw.total%minute===0&&within(raw.left,1,raw.total)
      &&within(raw.end,0,now+raw.total+1000)){
    s.total=raw.total;s.left=raw.left;s.end=raw.end
  }
  return s
}
// The saved fog / drops keys keep older settings readable. Each landscape
// owns the strength of its own movement; only the first one uses actual rain.
const climate={
  rain:[28,52,'水珠','雨滴流动'],mist:[9,63,'流雾','林雾飘动'],
  surf:[6,64,'浪花','海浪起伏'],grass:[4,72,'风力','草浪起伏'],
  lake:[6,64,'涟漪','湖水流动'],snow:[13,50,'雪量','雪花飘落'],
  stars:[4,60,'星光','星火闪动'],aurora:[3,72,'极光','极光流动'],
  sand:[4,65,'飞沙','风沙流动'],fireflies:[5,66,'萤火','流萤飞舞'],
  ocean:[3,67,'水光','波光流动']
}
const effectAt=i=>views[i].effect||'rain'
function restorePrefs(data,motion){
  const weather=Object.fromEntries(Object.entries(climate).map(([kind,[fog,drops]])=>[kind,{fog,drops}]))
  const s={scene:0,vol:54,mute:false,bed:views.map(v=>v.baseVolume),air:views.map(v=>v.volume),weather,motion,travel:motion,linked:true}
  if(!data||typeof data!=='object')return s
  if(within(data.scene,0,views.length-1))s.scene=data.scene
  if(within(data.vol,0,100))s.vol=data.vol
  // Only the original seaside street keeps the old shared rain volume.
  if(within(data.rain,0,100))s.bed[0]=data.rain
  for(const kind of Object.keys(weather)){
    const source=data.weather?.[kind]??(kind==='rain'?data:null)
    for(const k of ['fog','drops'])if(within(source?.[k],0,100))weather[kind][k]=source[k]
  }
  for(const k of ['mute','motion','linked','travel'])if(typeof data[k]==='boolean')s[k]=data[k]
  for(const key of ['bed','air'])for(let i=0;i<views.length;i++)if(within(data[key]?.[i],0,100))s[key][i]=data[key][i]
  if(!motion)s.motion=s.travel=false
  return s
}
