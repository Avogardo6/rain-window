function roomTone(settings,onChange,onError) {
  let ctx,level,current,playing=false,resumed=false,loading=false,epoch=0
  const voices=new Set()
  const pending=()=>playing && current?.scene!==settings.scene
  // Fuse one second of tail into the lead, then loop between adjacent samples.
  async function load(name,[a,b]) {
    const bin=atob(recordings[name]), bytes=new Uint8Array(bin.length)
    for(let i=0;i<bin.length;i++)bytes[i]=bin.charCodeAt(i)
    const raw=await ctx.decodeAudioData(bytes.buffer),rate=raw.sampleRate
    let begin=Math.round(a*rate),end=Math.round(b*rate)
    if(end>raw.length)throw Error('Incomplete audio')
    // Shift both trim points together by at most 5 ms. Choose a quiet
    // sample boundary in both speakers without changing the loop duration.
    const channels=Array.from({length:raw.numberOfChannels},(_,i)=>raw.getChannelData(i))
    let shift=0,best=Infinity
    for(let i=0;i<=Math.min(raw.length-end,Math.floor(rate*.005));i++){
      const j=begin+rate+i
      let delta=0
      for(const ch of channels)delta=Math.max(delta,Math.abs(ch[j]-ch[j-1]))
      if(delta<best){best=delta;shift=i}
    }
    begin+=shift;end+=shift
    const length=end-begin-rate
    const out=ctx.createBuffer(raw.numberOfChannels,length,rate)
    for(let c=0;c<raw.numberOfChannels;c++){
      const src=raw.getChannelData(c),dst=out.getChannelData(c)
      dst.set(src.subarray(begin+rate,end))
      for(let n=0;n<rate;n++){
        const x=n/(rate-1)*Math.PI/2
        dst[length-rate+n]=src[end-rate+n]*Math.cos(x)+src[begin+n]*Math.sin(x)
      }
    }
    return out
  }
  function ramp(param,target,seconds) {
    const t=ctx.currentTime
    if(param.cancelAndHoldAtTime)param.cancelAndHoldAtTime(t)
    else {const value=param.value;param.cancelScheduledValues(t);param.setValueAtTime(value,t)}
    param.linearRampToValueAtTime(target,t+seconds)
  }
  function adjust(){
    if(!level)return
    ramp(level.gain,settings.mute?0:settings.vol/100,.08)
    const i=settings.scene
    if(current?.scene!==i)return
    ramp(current.tracks[0].channel.gain,settings.bed[i]/100,.12)
    ramp(current.tracks[1].channel.gain,settings.air[i]/100,.12)
  }
  function suspendIfIdle(){
    if(ctx&&!playing&&!voices.size)ctx.suspend().catch(()=>{})
  }
  function fadeOut(voice,time){
    const end=ctx.currentTime+time
    if(voice.end<=end)return
    voice.end=end
    ramp(voice.bus.gain,0,time)
    for(const {src} of voice.tracks)src.stop(end)
  }
  function activate(scene,buffers){
    // On an interrupted crossfade, fade the entire old mix together.
    // A matching rise keeps the summed scene gains at or below unity.
    const interrupted=voices.size>(current?1:0)
    const duration=interrupted ? .12 : (current ? 1.7 : 1.2)
    for(const previous of voices)fadeOut(previous,duration)
    const bus=ctx.createGain()
    bus.gain.value=0;bus.connect(level)
    const voice={scene,bus,tracks:[],end:Infinity}
    voices.add(voice)
    const volumes=[settings.bed[scene],settings.air[scene]]
    for(const [index,buffer] of buffers.entries()){
      const src=ctx.createBufferSource(),channel=ctx.createGain()
      src.loop=true;src.buffer=buffer;src.connect(channel).connect(bus)
      channel.gain.value=volumes[index]/100
      src.onended=()=>{
        src.disconnect();channel.disconnect()
        voice.tracks=voice.tracks.filter(track=>track.src!==src)
        if(!voice.tracks.length){
          bus.disconnect();voices.delete(voice);suspendIfIdle()
          if(playing)pump()
        }
      }
      src.start()
      voice.tracks.push({src,channel})
    }
    ramp(bus.gain,1,duration)
    current=voice
  }
  function stop(){
    epoch++;playing=false;resumed=false;current=null
    for(const voice of voices)fadeOut(voice,.35)
    suspendIfIdle()
    onChange()
  }
  function fail(error){
    stop()
    onError(error)
  }
  // Wait for both decoders, even on failure. Only the latest selection may commit.
  async function pump(){
    // At most three pairs. The next onended resumes the latest request.
    if(loading||!resumed||!pending()||voices.size>=3)return
    loading=true
    try{
      while(resumed&&pending()&&voices.size<3){
        const id=epoch,scene=settings.scene,v=views[scene]
        const results=await Promise.allSettled([load(v.base,v.baseRange),load(v.audio,v.range)])
        if(id!==epoch)continue
        const failed=results.find(r=>r.status==='rejected')
        if(failed)throw failed.reason
        activate(scene,results.map(r=>r.value))
        onChange()
      }
    }catch(e){fail(e)}
    finally{loading=false}
  }
  async function start(){
    if(playing)return
    playing=true
    const id=++epoch
    try{
      if(!ctx){
        ctx=new (window.AudioContext||window.webkitAudioContext)()
        level=ctx.createGain();level.connect(ctx.destination)
      }
      const ready=ctx.resume()
      adjust();onChange()
      await ready
      if(id!==epoch)return
      resumed=true
      pump()
    }catch(e){if(id===epoch)fail(e)}
  }
  function select(){
    if(!playing)return
    if(resumed)epoch++
    adjust();onChange();pump()
  }
  return {adjust,start,stop,select,get playing(){return playing},get pending(){return pending()}}
}

// A single struck-glass cue, scheduled on the audio clock to survive timer throttling.
function endCue(){
  let audio,scheduled=[],due=0
  function stop(){
    for(const node of scheduled){try{node.stop()}catch{}}
    scheduled=[];due=0
  }
  function arm(now){
    try{
      audio??=new (window.AudioContext||window.webkitAudioContext)()
      audio.onstatechange=refreshNotice
      audio.resume().then(()=>{update(Date.now());refreshNotice()}).catch(refreshNotice)
      update(now)
    }catch{notify('浏览器未开启提示音，倒计时仍会继续。')}
  }
  function update(now){
    if(!audio)return
    const target=state.config.bell?state.end:0
    if(due===target && (!target||Math.abs((due-now)/1000-(scheduled[0].at-audio.currentTime))<.45))return
    if(due && now>=due && now-due<3000)scheduled=[]
    stop()
    if(!target||target<=now)return
    due=target
    const t=audio.currentTime+(target-now)/1000
    for(const [frequency,level,decay] of [[740,.082,1.65],[1486,.021,1.1],[2250,.009,.7]]){
      const node=audio.createOscillator(),g=audio.createGain()
      node.frequency.value=frequency;node.at=t
      g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(level,t+.021)
      g.gain.exponentialRampToValueAtTime(.00001,t+decay)
      node.connect(g).connect(audio.destination);node.start(t);node.stop(t+decay+.1)
      scheduled.push(node)
    }
  }
  return {arm,update,get active(){return audio?.state==='running'}}
}
