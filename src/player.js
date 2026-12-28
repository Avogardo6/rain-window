const $=id=>document.getElementById(id), all=selector=>[...document.querySelectorAll(selector)]
const icon=(id,key)=>$(id).querySelector('use').setAttribute('href','#i-'+key)
const label=(id,text,shortcut='')=>{
  $(id).setAttribute('aria-label',text)
  $(id).title=text+(shortcut?' ('+shortcut+')':'')
}
let toastID,miniWindow
function notify(text,ms=3000){
  clearTimeout(toastID);$('toast').textContent=text;$('toast').hidden=false
  toastID=setTimeout(()=>{$('toast').hidden=true},ms)
}
const timerKey='rainwindow.pomodoro.1',prefsKey='rainwindow.panes.2'
let saved=true
function offline(){
  if(saved)notify('当前浏览器无法保存记录，请保持窗口打开。',5000)
  saved=false;$('storageHint').textContent='浏览器未允许保存，当前记录仅本次有效。'
}
function read(key){
  let raw
  try{raw=localStorage.getItem(key)}catch{offline();return null}
  try{return JSON.parse(raw)}catch{notify('本地记录无法读取，已使用默认设置。');return null}
}
function storeLocal(key,value){try{localStorage.setItem(key,JSON.stringify(value))}catch{offline()}}
const motionQuery=matchMedia('(prefers-reduced-motion:reduce)')
const prefs=restorePrefs(read(prefsKey)??read('rainwindow.panes.1'),!motionQuery.matches)
let state=restoreTimer(read(timerKey),Date.now())
const savePrefs=()=>storeLocal(prefsKey,prefs)
const saveClock=()=>storeLocal(timerKey,state)
const glass=rainWindow($('landscape'),prefs,all('#scenes img'))
const voyage=earthVoyage($('voyage'))
const sound=roomTone(prefs,drawSound,()=>notify('声音没能加载，请再次按播放。计时仍会继续。',5000)),cue=endCue()
const sceneButtons=all('#scenes button')
const weather=()=>prefs.weather[effectAt(prefs.scene)]
function drawSound(){
  $('play').setAttribute('aria-pressed',sound.playing)
  icon('play',sound.playing?'pause':'sound')
  label('play',sound.playing?'暂停环境声':'播放环境声','A')
  $('play').setAttribute('aria-busy',sound.pending)
  const silent=prefs.mute||!prefs.vol
  icon('mute',silent?'muted':'volume');label('mute',silent?'取消静音':'静音','M')
  const i=prefs.scene,view=views[i]
  const layers=[prefs.bed[i]?view.baseLayer:'',prefs.air[i]?view.layer:''].filter(Boolean)
  $('layers').textContent=sound.pending?'正在加载声音':(silent?'环境声已静音':layers.join('与')||'音轨已关闭')
  for(const input of all('input[type=range]')){
    const k=input.id
    const v=k==='air'||k==='bed'?prefs[k][i]:k==='master'||k==='vol'?silent?0:prefs.vol:weather()[k]
    input.value=v;input.style.setProperty('--v',v+'%')
    if(input.nextElementSibling)input.nextElementSibling.textContent=v
  }
  $('moving').setAttribute('aria-checked',prefs.motion)
  $('travel').setAttribute('aria-checked',prefs.travel)
  $('linkPlay').setAttribute('aria-checked',prefs.linked)
}
$('play').onclick=()=>{
  if(sound.playing)return sound.stop()
  if(prefs.mute||!prefs.vol){prefs.mute=false;prefs.vol||=54;savePrefs()}
  const i=prefs.scene
  if(!prefs.bed[i]&&!prefs.air[i]){prefs.bed[i]=views[i].baseVolume;prefs.air[i]=views[i].volume;savePrefs()}
  sound.start()
}
$('mute').onclick=()=>{
  if(!prefs.vol){prefs.vol=54;prefs.mute=false}
  else prefs.mute=!prefs.mute
  drawSound();savePrefs();sound.adjust()
}
for(const input of all('input[type=range]')){
  input.oninput=()=>{
    const k=input.id,v=Number(input.value)
    if(k==='air'||k==='bed')prefs[k][prefs.scene]=v
    else if(k==='vol'||k==='master'){prefs.vol=v;prefs.mute=false}
    else weather()[k]=v
    if(k==='fog'||k==='drops')glass.update(k==='drops')
    else sound.adjust()
    drawSound();savePrefs()
  }
}
$('moving').onclick=()=>{prefs.motion=!prefs.motion;glass.update();savePrefs();drawSound()}
$('travel').onclick=()=>{prefs.travel=!prefs.travel;voyage.cancel();savePrefs();drawSound()}
$('linkPlay').onclick=()=>{prefs.linked=!prefs.linked;savePrefs();drawSound()}
motionQuery.addEventListener('change',e=>{if(e.matches){prefs.motion=prefs.travel=false;voyage.cancel();glass.update();drawSound()}})
function revealScene(animate=false){
  const strip=$('scenes'),item=sceneButtons[prefs.scene]
  if(strip.scrollWidth<=strip.clientWidth)return
  const a=strip.getBoundingClientRect(),b=item.getBoundingClientRect()
  const center=strip.scrollLeft+(b.left+b.right-a.left-a.right)/2
  strip.scrollTo({left:center,behavior:animate&&prefs.motion?'smooth':'instant'})
}
function scene(index){
  const previous=prefs.scene,v=views[index]
  prefs.scene=index
  $('controls').dataset.view=v.photo
  if(previous!==index){
    if(prefs.travel)voyage.go(previous,index)
    updateMini();glass.select(index);sound.select()
  }else voyage.cancel()
  $('track').textContent=v.name
  $('where').textContent=v.country+' · '+v.place
  $('where').title='取景灵感 · '+v.country+' '+v.place
  $('bedLabel').textContent=v.baseLayer;$('airLabel').textContent=v.layer
  const [,,effect,action]=climate[effectAt(index)]
  $('effectLabel').textContent=effect
  $('moving').firstChild.nodeValue=action
  sceneButtons.forEach((el,i)=>el.setAttribute('aria-pressed',i===index))
  revealScene(previous!==index)
  drawSound()
}
sceneButtons.forEach((el,i)=>el.onclick=()=>{scene(i);savePrefs()})
const adjacent=step=>sceneButtons[(prefs.scene+step+views.length)%views.length].click()
$('prevScene').onclick=()=>adjacent(-1)
$('nextScene').onclick=()=>adjacent(1)
scene(prefs.scene)
new ResizeObserver(()=>revealScene()).observe($('scenes'))

let opener=null,panel=null
function closePanel(focus=false){
  if(!panel)return
  panel.hidden=true;opener.setAttribute('aria-expanded','false')
  if(focus)opener.focus({preventScroll:true})
  opener=panel=null
}
function pop(button){
  voyage.cancel()
  const same=opener===button
  closePanel()
  if(same)return
  panel=$(button.getAttribute('aria-controls'));opener=button
  if(button.id==='options')fillForm(state.config)
  if(button.id==='stats')historyView()
  panel.hidden=false;panel.scrollTop=0
  button.setAttribute('aria-expanded','true')
  const focusTarget=button.id==='plans'&&!$('planList').childElementCount?$('planInput'):panel.querySelector('button')
  focusTarget.focus({preventScroll:true})
}
for(const button of all('[aria-controls]'))button.onclick=()=>pop(button)
for(const close of all('.panelTitle button'))close.onclick=()=>closePanel(true)
document.addEventListener('pointerdown',e=>{
  if(panel&&!panel.contains(e.target)&&!opener.contains(e.target))closePanel()
})
document.addEventListener('focusin',e=>{
  if(panel&&!panel.contains(e.target)&&!opener.contains(e.target))closePanel()
})
function hide(value){
  closePanel()
  $('controls').inert=value;document.querySelector('main').classList.toggle('clean',value)
  if(value)notify('轻点窗面或按 H 恢复界面',2100)
  else $('toast').hidden=true
}
$('hide').onclick=()=>hide(true)
$('landscape').addEventListener('tap',()=>{if($('controls').inert)hide(false);else voyage.cancel()})
const main=document.documentElement
if(!main.requestFullscreen&&!main.webkitRequestFullscreen)$('full').hidden=true
$('full').onclick=async()=>{
  try{
    if(document.fullscreenElement||document.webkitFullscreenElement)await (document.exitFullscreen||document.webkitExitFullscreen).call(document)
    else await (main.requestFullscreen||main.webkitRequestFullscreen).call(main)
  }catch{notify('这个浏览器暂时不能全屏。')}
}
function fullState(){
  const on=document.fullscreenElement||document.webkitFullscreenElement
  icon('full',on?'small':'full');label('full',on?'退出全屏':'进入全屏','F')
}
document.addEventListener('fullscreenchange',fullState);document.addEventListener('webkitfullscreenchange',fullState)

function historyView(){
  const now=new Date(),d=state.log[dayOf(now)]
  $('today').textContent='今日 '+(d?.count||0)+' 轮'
  $('stats').setAttribute('aria-label','查看专注记录，'+$('today').textContent)
  $('sum').textContent='今天已专注 '+(d?.minutes||0)+' 分钟'
  const week=$('week');week.replaceChildren()
  const entries=Array.from({length:7},(_,i)=>{
    const date=new Date(now);date.setDate(now.getDate()-6+i)
    return {date,...(state.log[dayOf(date)]||{minutes:0,count:0})}
  })
  const max=Math.max(1,...entries.map(e=>e.minutes))
  for(const [i,{date,minutes,count}] of entries.entries()){
    const row=document.createElement('div'),day=document.createElement('span'),bar=document.createElement('i'),num=document.createElement('b')
    day.textContent=i===6?'今日':(date.getMonth()+1)+'/'+date.getDate()
    bar.style.setProperty('--pct',minutes/max*100+'%')
    num.textContent=minutes+' 分钟'
    row.title=count+' 轮';row.append(day,bar,num);week.append(row)
  }
}
function fillForm(config){
  const form=$('config')
  for(const name of [...modes,'cycle'])form.elements[name].value=config[name]
  for(const name of ['auto','bell'])form.elements[name].checked=config[name]
  $('applyNote').textContent=state.end||state.left!==state.total?'时长调整从下次计时生效。':'休息结束后，手动开始下一轮专注。'
}
$('defaults').onclick=()=>fillForm(defaults)
$('config').onsubmit=e=>{
  e.preventDefault()
  tick()
  const c={}
  for(const name of [...modes,'cycle'])c[name]=Number(e.target.elements[name].value)
  for(const name of ['auto','bell'])c[name]=e.target.elements[name].checked
  configure(state,c);closePanel(true);commit();notify('设置已更新')
  if(c.bell&&state.end)cue.arm(Date.now())
}
const modeButtons=all('#modes button')
let lastDay='',lastSeconds=''
function redraw(){
  const running=!!state.end,paused=!running&&state.left<state.total
  modeButtons.forEach((el,i)=>el.setAttribute('aria-pressed',i===state.mode))
  icon('start',running?'pause':'play')
  $('start').querySelector('span').textContent=(running?'暂停':paused?'继续':'开始')+(state.mode?'休息':'专注')
  $('start').title=$('start').textContent.trim()+' (空格)'
  $('reset').disabled=!running&&!paused
  label('skip',state.mode?'跳过休息':'跳过专注')
  $('roundText').textContent=state.mode===0?'第 '+(state.completed+1)+' 轮':state.mode===2?'好好歇一会儿':'起来走走吧'
  $('steps').hidden=state.mode!==0
  const steps=$('steps');steps.replaceChildren()
  for(let i=0;i<state.config.cycle;i++)steps.append(document.createElement('i'))
  $('round').title='每完成 '+state.config.cycle+' 轮专注，长休息一次'
  lastSeconds='';historyView();paintTime(Date.now());refreshNotice()
}
function paintTime(now){
  const left=remaining(state,now),text=formatTime(left)
  if(text===lastSeconds)return
  $('time').textContent=text;$('time').classList.toggle('wide',text.length>5)
  document.title=text+' '+names[state.mode]+' | 雨窗番茄钟'
  const progress=state.mode===0?1-left/state.total:0
  const count=state.completed
  ;[...$('steps').children].forEach((el,i)=>{
    const level=i<count?1:i===count?progress:0
    el.style.setProperty('--pct',level*100+'%')
  })
  lastSeconds=text;updateMini()
}
function commit(){
  saveClock();redraw();cue.update(Date.now())
}
function localTime(now){
  const d=new Date(now)
  return [d.getHours(),d.getMinutes()].map(n=>String(n).padStart(2,'0')).join(':')
}
function updateWallTime(now){
  const text=localTime(now)
  if($('now').textContent===text)return
  $('now').textContent=text
  $('now').dateTime=text
  $('now').setAttribute('aria-label','当前时间 '+text)
  $('now').title=new Date(now).toLocaleDateString('zh-CN',{weekday:'long',year:'numeric',month:'long',day:'numeric'})
  updateMini()
}
function tick(){return checkAt(Date.now())}
function checkAt(now){
  updateWallTime(now)
  const day=dayOf(now)
  if(day!==lastDay){lastDay=day;historyView()}
  const end=settle(state,now)
  if(end){
    if($('confirm').open)$('confirm').close()
    if($('controls').inert)hide(false)
    commit()
    const msg=end.mode?'休息结束，准备好再开始。':'这一轮完成了，'+(state.end?'正在':'可以')+'休息 '+state.total/minute+' 分钟。'
    notify(msg,6500)
  }else paintTime(now)
  return !!end
}
function toggleTimer(){
  const now=Date.now()
  if(checkAt(now))return
  const resuming=state.left!==state.total
  startOrPause(state,now)
  if(state.end){
    if(state.config.bell)cue.arm(Date.now())
    if(!resuming&&prefs.linked&&!sound.playing&&!prefs.mute&&prefs.vol)sound.start()
  }
  $('toast').hidden=true;commit()
}
function changeMode(mode,verb){
  if(tick())return
  const proceed=()=>{fresh(state,mode);commit()}
  if(!state.end&&state.left===state.total)return proceed()
  $('confirmTitle').textContent=verb+'？'
  $('message').textContent=state.mode?'当前休息的进度将被清除。':'当前进度将被清除，这一轮不会计入专注记录。'
  $('yes').textContent='确认';$('yes').onclick=()=>{$('confirm').close();if(!tick())proceed()}
  $('confirm').showModal()
}
$('back').onclick=()=>$('confirm').close()
modeButtons.forEach((el,i)=>el.onclick=()=>{if(i!==state.mode)changeMode(i,'切换到'+names[i])})
$('start').onclick=toggleTimer
$('skip').onclick=()=>changeMode(state.mode?0:1,state.mode?'跳过休息':'跳过这轮专注')
$('reset').onclick=()=>changeMode(state.mode,'重新计时')
document.addEventListener('keydown',e=>{
  if(e.altKey||e.ctrlKey||e.metaKey||e.repeat||e.isComposing||$('confirm').open)return
  const key=e.key.toLowerCase()
  if(key==='escape'){if(panel)closePanel(true);else if($('controls').inert)hide(false);else voyage.cancel();return}
  if(e.target.matches('input,textarea')||panel)return
  if(key==='h'){hide(!$('controls').inert);return}
  if($('controls').inert)hide(false)
  if(key===' '){
    if(e.target.closest('button')&&e.target.matches(':focus-visible')&&e.target.id!=='start')return
    e.preventDefault();toggleTimer()
  }
  if(key==='l')$('plans').click()
  if(key==='r')$('reset').click()
  if(key==='a')$('play').click()
  if(key==='m')$('mute').click()
  if(key==='p'&&!$('float').hidden)$('float').click()
  if(key==='f'&&!$('full').hidden)$('full').click()
  if(key==='arrowleft'||key==='arrowright'){
    e.preventDefault()
    adjacent(key==='arrowleft'?-1:1)
    if(e.target.closest('#scenes'))sceneButtons[prefs.scene].focus({preventScroll:true})
  }
  if(key.length===1)sceneButtons.find(el=>el.getAttribute('aria-keyshortcuts')===key)?.click()
})
window.addEventListener('storage',e=>{
  if(e.key!==timerKey||!e.newValue)return
  if($('confirm').open)$('confirm').close()
  state=restoreTimer(read(timerKey),Date.now());tick();redraw();cue.update(Date.now())
})
document.addEventListener('visibilitychange',()=>{tick();cue.update(Date.now())})
window.addEventListener('pageshow',tick)
function refreshNotice(){
  $('restoreBell').hidden=!(state.end&&state.config.bell&&!cue.active)
}
function armRestored(){
  if(state.end&&state.config.bell&&!cue.active)cue.arm(Date.now())
}
for(const event of ['pointerdown','keydown','touchend'])window.addEventListener(event,armRestored,{passive:true})
$('restoreBell').onclick=armRestored
tick();redraw()
setInterval(tick,250)

// The floating view is a second surface for the same timer. It owns no interval.
function updateMini(){
  if(!miniWindow||miniWindow.closed)return
  const doc=miniWindow.document, start=doc.getElementById('miniStart')
  if(!start)return
  doc.getElementById('miniTime').textContent=$('time').textContent
  doc.getElementById('miniTitle').textContent=names[state.mode]+(state.mode?'':'　'+$('roundText').textContent)+'　'+$('now').textContent
  const title=$('start').textContent.trim()
  if(title!==start.title){
    start.title=title;start.setAttribute('aria-label',title)
    start.replaceChildren($('start').querySelector('svg').cloneNode(true))
  }
  const image=doc.querySelector('img')
  if(image.dataset.scene!==String(prefs.scene)){
    image.src=all('#scenes img')[prefs.scene].src
    image.dataset.scene=prefs.scene
  }
}
if(window.documentPictureInPicture?.requestWindow&&window.top===window){
  $('float').hidden=false
  $('float').onclick=async()=>{
    if(miniWindow&&!miniWindow.closed){miniWindow.close();return}
    try{
      const pop=await documentPictureInPicture.requestWindow({width:316,height:146})
      const doc=pop.document
      doc.documentElement.lang='zh-CN';doc.title='雨窗番茄钟'
      doc.head.append(document.querySelector('style').cloneNode(true))
      doc.body.className='mini'
      doc.body.innerHTML='<div><div id="miniTitle"></div><div id="miniTime" role="timer"></div></div><button class="primary" id="miniStart"></button>'
      const photo=all('#scenes img')[prefs.scene].cloneNode()
      photo.alt='';photo.dataset.scene=prefs.scene;doc.body.prepend(photo)
      doc.body.append(document.querySelector('.symbols').cloneNode(true))
      doc.getElementById('miniStart').onclick=toggleTimer
      doc.addEventListener('keydown',e=>{if(e.key===' '&&!e.repeat){e.preventDefault();toggleTimer()}})
      miniWindow=pop;updateMini()
      $('float').setAttribute('aria-pressed','true');label('float','收起悬浮小钟','P')
      pop.addEventListener('pagehide',()=>{
        miniWindow=null;$('float').setAttribute('aria-pressed','false');label('float','悬浮小钟','P')
      },{once:true})
    }catch{notify('无法打开悬浮小钟，你可以在标签标题查看倒计时。')}
  }
}
