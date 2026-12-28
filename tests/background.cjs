const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url')
;(async()=>{
 const fs=require('node:fs'),os=require('node:os'),{spawn}=require('node:child_process')
 const profile=fs.mkdtempSync(path.join(os.tmpdir(),'rain-test-'))
 const proc=spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',[
  '--headless=new','--user-data-dir='+profile,'--remote-debugging-address=127.0.0.1','--remote-debugging-port=0',
  '--no-first-run','--disable-background-networking','--no-default-browser-check','--mute-audio','--disable-sync','about:blank'
 ],{stdio:'ignore'})
 let browser
 try{
  const file=path.join(profile,'DevToolsActivePort')
  for(let i=0;i<150&&!fs.existsSync(file);i++)await new Promise(r=>setTimeout(r,100))
  const [port,uri]=fs.readFileSync(file,'utf8').trim().split('\n')
  // Playwright normally forces focus, including on background pages. Keep actual tab visibility here.
  browser=await chromium.connectOverCDP('ws://127.0.0.1:'+port+uri,{noDefaults:true})
  const c=browser.contexts()[0]
  await c.setOffline(true)
  const p=await c.newPage()
  const cdp=await c.newCDPSession(p)
  await cdp.send('Emulation.setFocusEmulationEnabled',{enabled:false})
  await p.addInitScript(()=>{
    window.analysers=[];window.contexts=[]
    const def=AudioNode.prototype.connect
    AudioNode.prototype.connect=function(target,...args){
      if(target===this.context.destination){
        if(!contexts.includes(this.context)){
          contexts.push(this.context)
          const node=this.context.createAnalyser();analysers.push(node)
          def.call(node,target)
        }
        return def.call(this,analysers[contexts.indexOf(this.context)])
      }
      return def.call(this,target,...args)
    }
    window.log=[]
    window.record=()=>analysers.map(a=>{
      const v=new Float32Array(a.fftSize)
      a.getFloatTimeDomainData(v)
      return Number(Math.max(...v.map(Math.abs)).toFixed(5))
    })
    setInterval(()=>{if(analysers.length)log.push([Date.now(),...record()])},100)
  })
  p.on('pageerror',e=>console.error(e))
  await p.goto(pathToFileURL(path.resolve('雨窗.html')).href)
  await p.click('#options');await p.fill('input[name=work]','1');await p.click('#config [type=submit]')
  await p.click('#start')
  const end=await p.evaluate(()=>state.end)
  await p.waitForTimeout(2450)
  console.log('Audio meters after start',await p.evaluate(()=>record()))
  const p2=await c.newPage();await p2.bringToFront()
  await p.waitForTimeout(300)
  if(!await p.evaluate(()=>document.hidden)){
    const win=await cdp.send('Browser.getWindowForTarget')
    await cdp.send('Browser.setWindowBounds',{windowId:win.windowId,bounds:{windowState:'minimized'}})
    await p.waitForTimeout(300)
  }
  console.log('Visibility:',await p.evaluate(()=>document.visibilityState))
  assert.equal(await p.evaluate(()=>document.hidden),true)
  await p.waitForTimeout(Math.max(0,end-Date.now()+2500))
  console.log('Before returning:',await p.evaluate(()=>[document.visibilityState,document.title,state.log]))
  await p.bringToFront();await p.waitForTimeout(350)
  const results=await p.evaluate(end=>[document.title,state.log,log.filter(e=>Math.abs(e[0]-end)<1200),Math.max(...log.map(l=>l[1])),log.filter(e=>e[0]<end-1000&&e[0]>end-56000&&e[2]===0).length],end)
  console.log('Bell peak, silent gaps',results.slice(3))
  assert.ok(results[3]>.001)
  assert.ok(results[2].some(row=>row[1]>.001))
  assert.ok(await p.evaluate(end=>log.every(row=>row[0]>end-100||row[1]<.001),end))
  assert.match(results[0],/05:00 短休息/)
  assert.equal(Object.values(results[1])[0].count,1)
  assert.equal(results[4],0)
 }finally{
  if(browser)await browser.close()
  proc.kill()
  if(proc.exitCode===null&&proc.signalCode===null)await new Promise(r=>proc.once('exit',r))
  fs.rmSync(profile,{recursive:true,force:true,maxRetries:3})
 }
})().catch(e=>{console.error(e);process.exitCode=1})
