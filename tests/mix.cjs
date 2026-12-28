const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url')
const views=JSON.parse(fs.readFileSync('src/scenes.json'))
const keys=views.flatMap(v=>[v.base,v.audio])
assert.equal(views.length,11)
assert.equal(keys.length,2*views.length)
assert.equal(new Set(keys).size,keys.length)
assert.equal(keys[0],'rain')
;(async()=>{
 const b=await chromium.launch({channel:'chrome',args:['--mute-audio']})
 const errors=[]
 try{
  const p=await b.newPage({offline:true,reducedMotion:'reduce'})
  p.on('pageerror',e=>errors.push(e.message))
  p.setDefaultTimeout(8000)
  await p.addInitScript(()=>{
   window.loops=[];window.decoded=[];window.live=new Set();window.peakLive=0
   const start=AudioBufferSourceNode.prototype.start,native=window.atob,decode=AudioContext.prototype.decodeAudioData
   window.atob=function(data){
    const name=Object.keys(recordings).find(k=>recordings[k]===data)
    if(name)decoded.push(name)
    return native(data)
   }
   window.blockNext=false;window.failNext=false;window.hold=[]
   AudioContext.prototype.decodeAudioData=async function(...args){
    if(window.blockNext)await new Promise(resolve=>hold.push(resolve))
    if(window.failNext){window.failNext=false;throw Error('test corrupted track')}
    return decode.apply(this,args)
   }
   AudioBufferSourceNode.prototype.start=function(...args){
    if(this.loop&&this.context instanceof AudioContext){
      loops.push(this.buffer);live.add(this);peakLive=Math.max(peakLive,live.size);this.addEventListener('ended',()=>live.delete(this))
    }
    return start.call(this,...args)
   }
  })
  await p.goto(pathToFileURL(path.resolve('雨窗.html')).href)
  assert.deepEqual(await p.evaluate(()=>decoded),[])
  await p.click('#play')
  const ready=()=>p.waitForFunction(()=>sound.playing&&!sound.pending)
  await ready()
  for(let i=0;i<views.length;i++){
   const v=views[i]
   if(i){await p.keyboard.press('1234567890-'[i]);await ready()}
   assert.deepEqual(await p.evaluate(()=>decoded.slice(-2)),[v.base,v.audio])
   assert.equal(await p.textContent('#layers'),v.baseLayer+'与'+v.layer)
   assert.equal(await p.textContent('#where'),v.country+' · '+v.place)
  }
  assert.deepEqual(await p.evaluate(()=>decoded),keys)
  await p.waitForFunction(()=>live.size===2)
  const [info,b64]=await p.evaluate(async()=>{
   const info=loops.map((buf,i)=>{
    const d={name:decoded[i],length:+buf.duration.toFixed(2),peak:0,join:0}
    for(let j=0;j<buf.numberOfChannels;j++){
     const ch=buf.getChannelData(j)
     d.join=Math.max(d.join,Math.abs(ch[0]-ch.at(-1)))
     for(const v of ch)d.peak=Math.max(d.peak,Math.abs(v))
    }
    d.join=+d.join.toFixed(5);d.peak=+d.peak.toFixed(3)
    return d
   })
   const length=8,context=new OfflineAudioContext(2,48000*length*views.length,48000)
   for(let i=0;i<views.length;i++){
    const when=length*i
    const level=context.createGain();level.gain.setValueAtTime(0,when);level.gain.linearRampToValueAtTime(.54,when+.12)
    level.gain.setValueAtTime(.54,when+length-.12);level.gain.linearRampToValueAtTime(0,when+length)
    level.connect(context.destination)
    for(const j of [0,1]){
     const node=context.createBufferSource(),g=context.createGain()
     node.buffer=loops[2*i+j];node.loop=true;node.connect(g).connect(level)
     g.gain.value=(j===0?prefs.bed[i]:prefs.air[i])/100
     node.start(when,node.buffer.duration-2,length)
    }
   }
   const result=await context.startRendering()
   const data=new Int16Array(result.length*2)
   for(let c=0;c<2;c++)result.getChannelData(c).forEach((v,k)=>{data[k*2+c]=Math.max(-32767,Math.min(32767,Math.round(v*32767)))})
   let binary=''
   const u8=new Uint8Array(data.buffer)
   for(let i=0;i<u8.length;i+=8192)binary+=String.fromCharCode(...u8.subarray(i,i+8192))
   return [info,btoa(binary)]
  })
  console.table(info)
  assert.equal(info.length,keys.length)
  for(const item of info){assert.ok(item.peak<.9&&item.peak>.01);assert.ok(item.join<.04,item.name)}
  fs.mkdirSync('/private/tmp/rain-pane',{recursive:true})
  fs.writeFileSync('/private/tmp/rain-pane/check.pcm',Buffer.from(b64,'base64'))
  await p.evaluate(()=>{blockNext=true})
  await p.keyboard.press('2');await p.waitForFunction(()=>hold.length===2)
  await p.keyboard.press('1');await p.keyboard.press('4');await p.keyboard.press('6')
  assert.equal(await p.evaluate(()=>decoded.length),keys.length+2)
  await p.evaluate(()=>{blockNext=false;failNext=true;hold.splice(0).forEach(res=>res())})
  await ready();assert.deepEqual(await p.evaluate(()=>decoded.slice(-2)),['hearth','winter'])
  assert.equal(await p.evaluate(()=>loops.length),keys.length+2)
  await p.evaluate(()=>{blockNext=true})
  await p.keyboard.press('5');await p.waitForFunction(()=>hold.length===2)
  await p.click('#play');await p.evaluate(()=>{blockNext=false;hold.splice(0).forEach(res=>res())})
  await p.waitForFunction(()=>live.size===0)
  assert.equal(await p.evaluate(()=>sound.playing||sound.pending),false)
  await p.keyboard.press('3');assert.equal(await p.evaluate(()=>decoded.length),keys.length+6)
  await p.evaluate(()=>{failNext=true});await p.click('#play')
  await p.waitForFunction(()=>!sound.playing&&!sound.pending)
  assert.match(await p.textContent('#toast'),/声音没能加载/)
  await p.click('#play');await ready()
  await p.click('#mute');await p.keyboard.press('6');await ready()
  assert.equal(await p.textContent('#layers'),'环境声已静音')
  await p.keyboard.press('m')
  await p.click('#mix')
  await p.locator('#bed').press('Home');await p.locator('#air').press('Home')
  assert.equal(await p.textContent('#layers'),'音轨已关闭')
  await p.keyboard.press('Escape');await p.click('#play');await p.click('#play')
  await ready()
  assert.equal(await p.textContent('#layers'),'壁炉与冬夜风声')
  await p.waitForFunction(()=>live.size===2)
  await p.click('#play');await p.waitForFunction(()=>live.size===0)
  assert.ok(await p.evaluate(()=>peakLive<=6))
  console.log('Peak simultaneous sources',await p.evaluate(()=>peakLive))
  assert.deepEqual(errors,[])
  console.log('PASS: two independent layers per scene, rain only in first scene, lazy decode, switches during load, stop/restart, latest request, failed decode, recovery, mute, zero volume, old nodes released')
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
