const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url')
const config=JSON.parse(fs.readFileSync('src/scenes.json'))
const url=pathToFileURL(path.resolve('雨窗.html')).href,root='/private/tmp/rain-pane'
fs.mkdirSync(root,{recursive:true})
;(async()=>{
 const b=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader','--mute-audio']})
 const errors=[]
 try{
  for(const simple of [false,true]){
   const p=await b.newPage({offline:true,viewport:{width:1440,height:900},reducedMotion:simple?'reduce':'no-preference'})
   p.setDefaultTimeout(6000)
   p.on('pageerror',e=>errors.push(String(e)))
   p.on('console',m=>{if(m.type()==='error'||m.text().includes('GL_INVALID'))errors.push(m.text())})
   if(simple)await p.addInitScript(()=>{
    const get=HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext=function(type,...args){return type==='webgl2'?null:get.call(this,type,...args)}
   })
   const shot=async(name,wait=240)=>{await p.waitForTimeout(wait);await p.screenshot({path:root+'/'+name+'.jpg',quality:95})}
   await p.goto(url)
   await p.waitForFunction(()=>document.querySelector('#glass').dataset.engine)
   assert.equal(await p.getAttribute('#glass','data-engine'),simple?'canvas':'webgl')
   assert.equal(await p.locator('#scenes button').count(),11)
   assert.ok(await p.evaluate(()=>Array.from(document.querySelectorAll('#scenes img')).every(el=>el.naturalWidth===1672&&el.naturalHeight===941)))
   if(!simple){
    await p.evaluate(()=>{prefs.travel=false})
    await p.locator('#scenes button').nth(3).click();await shot('opening-prairie',1700)
    await p.locator('#scenes button').nth(4).click();await shot('opening-lake',1700)
    await p.setViewportSize({width:390,height:844});await shot('portrait-lake',550)
    await p.locator('#scenes button').nth(3).click();await shot('portrait-prairie',1750)
    await p.setViewportSize({width:1440,height:900})
   }
   await p.evaluate(()=>{
     localStorage.removeItem(prefsKey)
     localStorage.setItem('rainwindow.panes.1',JSON.stringify({scene:2,air:[25,44,31],rain:33,vol:45,drops:48,fog:16}))
     localStorage.setItem('rainwindow.plans.1',JSON.stringify([{id:'task',text:'测试',done:true}]))
   })
   await p.reload();await p.waitForFunction(()=>document.querySelector('#glass').dataset.engine)
   assert.equal(await p.textContent('#track'),'暮色灯塔')
   assert.deepEqual(await p.evaluate(()=>prefs.air),[25,44,31,...config.slice(3).map(v=>v.volume)])
   assert.equal(await p.evaluate(()=>prefs.bed[0]),33)
   assert.deepEqual(await p.evaluate(()=>prefs.weather.rain),{drops:48,fog:16})
   await p.evaluate(()=>{prefs.travel=false})
   await p.click('#start');await p.waitForFunction(()=>sound.playing)
   const end=await p.evaluate(()=>state.end)
   await p.keyboard.press('4')
   assert.equal(await p.textContent('#track'),'风过草原')
   await shot(simple?'grass-fallback':'grass',simple?200:1800)
   await p.click('#mix')
   assert.equal(await p.textContent('#airLabel'),'草原风声')
   await p.locator('#air').press('Home');await p.locator('#air').press('ArrowRight')
   await p.keyboard.press('Escape')
   await p.locator('#scenes button').nth(4).click()
   assert.equal(await p.textContent('#track'),'湖中森林')
   assert.equal(await p.inputValue('#air'),'65')
   assert.equal(await p.evaluate(()=>state.end),end)
   await shot(simple?'lake-fallback':'lake',simple?200:1850)
   await p.reload()
   assert.equal(await p.textContent('#track'),'湖中森林')
   assert.equal(await p.evaluate(()=>state.end),end)
   assert.equal(await p.textContent('#planCount'),'1/1')
   assert.equal(await p.evaluate(()=>prefs.air[3]),1)
   for(const [key,title,label,fx] of [['6','雪夜木屋','壁炉','雪量'],['7','星空露营','篝火','星光']]){
    await p.keyboard.press(key)
    assert.equal(await p.textContent('#track'),title)
    assert.equal(await p.textContent('#bedLabel'),label)
    assert.equal(await p.textContent('#effectLabel'),fx)
    assert.equal(await p.evaluate(()=>state.end),end)
    assert.equal(await p.textContent('#planCount'),'1/1')
    await p.waitForFunction(()=>!$('sky').hidden)
    if(simple)await shot('night-fallback-'+key,300)
   }
   if(simple){await p.close();continue}
   await p.keyboard.press('5')
   await p.setViewportSize({width:390,height:844})
   await shot('mobile-lake',600)
   await p.keyboard.press('4');await shot('mobile-grass',1800)
   await p.keyboard.press('1');await p.keyboard.press('5');await p.keyboard.press('3');await p.keyboard.press('4')
   assert.equal(await p.textContent('#track'),'风过草原')
   for(const [width,height] of [[320,568],[360,640],[366,665],[412,792],[640,375],[650,420],[651,475],[740,610],[809,630],[981,718],[1161,700],[1240,900],[375,667],[390,844],[430,932],[560,770],[568,320],[580,450],[581,440],[600,800],[667,375],[730,560],[768,1024],[844,390],[960,640],[961,640],[980,640],[1024,768],[1151,740],[1280,720],[1440,900],[1920,1080]]){
     await p.setViewportSize({width,height})
     const issues=await p.evaluate(()=>{
       const r=s=>document.querySelector(s).getBoundingClientRect()
       const problems=[]
       for(const el of document.querySelectorAll('#scenePicker,#mix,#play,#prevScene,#nextScene')){
         if(!el.getClientRects().length)continue
         const b=el.getBoundingClientRect()
         if(b.x<0||b.right>innerWidth+1||b.y<0||b.bottom>innerHeight+1||b.width<43.9||b.height<43.9)problems.push([el.title,Math.round(b.x),Math.round(b.y),b.width,b.height])
       }
       const strip=r('#scenes'),picker=r('#scenePicker'),mix=r('#mix')
       if(strip.width<94||strip.left<picker.left-1||strip.right>picker.right+1)problems.push(['strip',strip.width])
       if(mix.right>picker.left&&mix.bottom>picker.top&&mix.top<picker.bottom)problems.push('player overlap')
       for(const el of document.querySelectorAll('#scenes button')){
         const b=el.getBoundingClientRect()
         if(b.width<43.9||b.height<43.9||b.top<strip.top||b.bottom>strip.bottom)problems.push(['touch',b.width,b.height])
       }
       if(r('#transport').bottom>r('#play').top)problems.push('timer overlap')
       return problems
     })
     if([320,568,961].includes(width))await shot('switch-'+width)
     if(issues.length)errors.push([width,height,issues])
   }
   await p.close()
  }
  assert.deepEqual(errors,[])
  console.log('PASS: eleven scenes, keys & touch targets, 32 viewport sizes, previous settings, independent volumes, reload, timer, plans, WebGL and Canvas')
 }finally{await b.close();if(errors.length)console.log(JSON.stringify(errors))}
})().catch(e=>{console.error(e);process.exitCode=1})
