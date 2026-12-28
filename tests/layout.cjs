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
  // A real running timer, reloaded with no user gesture, needs space for
  // the browser's audio-recovery action as well as the normal timer controls.
  const resume=await b.newPage({offline:true,reducedMotion:'reduce',viewport:{width:390,height:844}})
  watch(resume);await resume.goto(url)
  await resume.evaluate(()=>{
    prefs.scene=8;savePrefs()
    startOrPause(state,Date.now());saveClock()
  })
  await resume.reload()
  await resume.locator('#restoreBell').waitFor({state:'visible'})
  for(const [width,height] of [[320,568],[360,640],[375,667],[375,700],[375,701],[390,844],[412,915],[430,932],[480,806],[520,685],[568,320],[600,800],[667,375],[720,806],[768,1024]]){
    await resume.setViewportSize({width,height})
    const issues=await resume.evaluate(()=>{
      const box=sel=>document.querySelector(sel).getBoundingClientRect(),out=[]
      const hit=(a,b)=>a.width&&b.width&&a.left<b.right&&a.top<b.bottom&&a.right>b.left&&a.bottom>b.top
      for(const [i,v] of views.entries()){
        $('controls').dataset.view=v.photo
        const rect=box('#restoreBell')
        for(const item of ['header','#modes','#time','#transport','#round','footer']){
          if(hit(rect,box(item)))out.push([v.photo,'restore',item])
        }
        if(hit(box('footer'),box('#transport')))out.push([v.photo,'transport'])
        $('restoreBell').hidden=true
        if(hit(box('footer'),box('#round')))out.push([v.photo,'round'])
        $('restoreBell').hidden=false
      }
      $('controls').dataset.view=views[prefs.scene].photo
      return out
    })
    if(issues.length)errors.push({width,height,issues})
    if(width===390)await resume.screenshot({path:root+'/restore-dunes.jpg',quality:95})
  }
  await resume.setViewportSize({width:390,height:844})
  await resume.click('#restoreBell')
  await resume.locator('#restoreBell').waitFor({state:'hidden'})
  assert.ok(await resume.evaluate(()=>state.end&&cue.active))
  await resume.close()
  if(!errors.length)console.log('PASS: resumed timer, tap-to-arm bell, all scenes in 15 portrait and landscape sizes')
  assert.deepEqual(errors,[])
 }finally{await b.close();if(errors.length)console.log(errors)}
})().catch(e=>{console.error(e);process.exitCode=1})
