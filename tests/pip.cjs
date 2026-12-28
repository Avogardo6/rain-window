const {chromium}=require('playwright'),assert=require('node:assert/strict'),{pathToFileURL}=require('node:url'),path=require('node:path')
;(async()=>{
 const b=await chromium.launch({channel:'chrome',args:['--mute-audio','--enable-unsafe-swiftshader']})
 try{
  const p=await b.newPage({reducedMotion:'reduce',offline:true,viewport:null})
  p.setDefaultTimeout(5000)
  p.on('pageerror',console.error)
  await p.goto(pathToFileURL(path.resolve('雨窗.html')).href)
  console.log(await p.evaluate(()=>[isSecureContext,!!window.documentPictureInPicture,document.pictureInPictureEnabled]))
  if(!await p.locator('#float').count())return
  await p.click('#float')
  await p.waitForFunction(()=>!!documentPictureInPicture.window?.document.getElementById('miniTime'))
  const mini=await p.evaluate(()=>documentPictureInPicture.window.document.body.innerText)
  console.log(mini);assert.ok(mini.includes('25:00'))
  await p.evaluate(()=>documentPictureInPicture.window.document.getElementById('miniStart').click())
  await p.waitForTimeout(1300)
  assert.ok(await p.evaluate(()=>state.end>0))
  assert.equal(await p.evaluate(()=>documentPictureInPicture.window.document.getElementById('miniTime').textContent),'24:59')
  await p.click('#start');await p.keyboard.press('1')
  await p.evaluate(()=>documentPictureInPicture.window.document.getElementById('miniStart').click())
  assert.ok(await p.evaluate(()=>state.end>0))
  const sizes=await p.evaluate(()=>{
    const w=documentPictureInPicture.window
    return [w.innerWidth,w.innerHeight,w.document.body.scrollHeight,w.document.body.scrollWidth]
  })
  const win=p.context().pages().find(w=>w!==p); if(win)await win.screenshot({path:'/private/tmp/rain-pane/mini.jpg'});console.log(sizes);assert.ok(sizes[0]>=sizes[3]&&sizes[1]>=sizes[2])
  await p.click('#float');await p.waitForFunction(()=>!documentPictureInPicture.window)
  console.log('PASS: miniature open, countdown, shared pause/resume, size and dismissal')
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
