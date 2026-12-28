const {chromium}=require('playwright'),assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url')
const url=pathToFileURL(path.resolve('雨窗.html')).href,root='/private/tmp/rain-pane'
const config=JSON.parse(fs.readFileSync('src/scenes.json'))
fs.mkdirSync(root,{recursive:true})
;(async()=>{
 const b=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader','--mute-audio']})
 const errors=[]
 const watch=p=>{
   p.setDefaultTimeout(11000)
   p.on('pageerror',e=>errors.push(String(e)))
   p.on('console',m=>{if(m.type()==='error'||/GL_INVALID|shader error|transition unavailable/.test(m.text()))errors.push(m.text())})
   p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push('Unexpected network request')})
 }
 try{
  for(const fallback of [false,true]){
    const p=await b.newPage({offline:true,viewport:{width:720,height:405},reducedMotion:'no-preference'})
    watch(p)
    await p.addInitScript(simple=>{
      window.ms=1000
      Object.defineProperty(performance,'now',{value:()=>ms})
      const queue=new Map();let serial=0
      window.requestAnimationFrame=f=>{queue.set(++serial,f);return serial}
      window.cancelAnimationFrame=id=>queue.delete(id)
      window.paint=()=>{
        const jobs=Array.from(queue.values())
        ms+=62;queue.clear()
        for(const f of jobs)f(ms)
        return queue.size
      }
      window.uploads=0;window.maps=0
      if(simple){
        const get=HTMLCanvasElement.prototype.getContext
        HTMLCanvasElement.prototype.getContext=function(type,...args){return type==='webgl2'?null:get.call(this,type,...args)}
      }else{
        const proto=WebGL2RenderingContext.prototype
        for(const [method,key] of [['generateMipmap','uploads'],['createTexture','maps']]){
          const original=proto[method]
          proto[method]=function(...args){if(this.canvas.id==='glass')window[key]++;return original.apply(this,args)}
        }
      }
    },fallback)
    await p.goto(url)
    const wait=condition=>p.waitForFunction(condition,null,{polling:35})
    await wait(()=>$('glass').dataset.engine)
    assert.equal(await p.getAttribute('#glass','data-engine'),fallback?'canvas':'webgl')
    const result=[]
    for(const [i,v] of config.entries()){
      await p.evaluate(i=>{prefs.motion=prefs.travel=false;sceneButtons[i].click()},i)
      await wait(()=>document.querySelectorAll('#landscape img')[prefs.scene].classList.contains('current'))
      const metrics=await p.evaluate(()=>{
        const canvas=document.createElement('canvas'),c=canvas.getContext('2d',{willReadFrequently:true})
        canvas.width=720;canvas.height=405
        function grab(){
          paint()
          c.clearRect(0,0,canvas.width,canvas.height)
          c.drawImage($('glass'),0,0,720,405)
          if(!$('sky').hidden)c.drawImage($('sky'),0,0,720,405)
          return c.getImageData(0,0,720,405).data
        }
        const diff=(a,b)=>{
          let total=0,changed=0,peak=0
          for(let j=0;j<a.length;j+=4){
            const d=Math.max(Math.abs(a[j]-b[j]),Math.abs(a[j+1]-b[j+1]),Math.abs(a[j+2]-b[j+2]))
            total+=d;peak=Math.max(peak,d);if(d>=4)changed++
          }
          return {mean:+(4*total/a.length).toFixed(3),pct:+(400*changed/a.length).toFixed(3),peak}
        }
        glass.update();grab()
        const start=uploads
        prefs.motion=true;glass.update()
        const a=grab()
        for(let j=0;j<35;j++)paint()
        const b=grab()
        prefs.motion=false;glass.update()
        const frozen=grab()
        const idle=paint()
        glass.update()
        const still=grab()
        prefs.motion=true;weather().drops=0;glass.update(true)
        const resting=paint()
        return {name:views[prefs.scene].photo,...diff(a,b),frozen:diff(frozen,still).peak,idle,resting,uploads:uploads-start}
      })
      result.push(metrics)
      if(metrics.peak<7||!metrics.pct||metrics.frozen||metrics.idle||metrics.resting||metrics.uploads)errors.push(metrics)
    }
    console.log(fallback?'Canvas':'WebGL');console.table(result)
    if(!fallback)assert.equal(await p.evaluate(()=>maps),4)
    // With no fog or rain, a tap can still dismiss the UI. It must not
    // enqueue a 34-second window-clearing loop when there's nothing to wipe.
    await p.evaluate(()=>{weather().fog=0;weather().drops=0;glass.update();paint()})
    await p.mouse.click(530,120)
    assert.equal(await p.evaluate(()=>paint()),0)
    if(fallback){
      const result=await p.evaluate(async()=>{
        const sample=()=>{
          paint()
          const el=$('glass'),c=el.getContext('2d')
          const data=c.getImageData(0,0,el.width,el.height).data
          let sum=0
          for(let i=2;i<data.length;i+=64)sum+=data[i]
          return sum
        }
        const change=async(i,motion)=>{
          prefs.motion=motion;prefs.scene=i
          weather().drops=52;weather().fog=5
          await glass.select(i)
        }
        await change(5,false);const start=sample()
        await change(10,true);const near=sample()
        for(let i=0;i<10;i++)paint()
        const midway=sample()
        for(let i=0;i<14;i++)paint()
        const finish=sample()
        await change(10,false);const still=sample()
        return [(near-start)/(finish-start),(midway-start)/(finish-start),finish===still]
      })
      assert.ok(result[0]>=0&&result[0]<.06)
      assert.ok(result[1]>.38&&result[1]<.65)
      assert.equal(result[2],true)
    }
    await p.close()
  }
  console.log('Checked animated pixels, sub-frame uploads, zero intensity and static idle state in both engines')
  assert.deepEqual(errors,[])
 }finally{await b.close();if(errors.length)console.log(errors)}
})().catch(e=>{console.error(e);process.exitCode=1})
