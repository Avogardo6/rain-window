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
  const p=await b.newPage({offline:true,viewport:{width:1440,height:900},reducedMotion:'no-preference'})
  watch(p)
  const shot=async name=>p.screenshot({path:root+'/'+name+'.jpg',quality:96})
  const chosen=()=>p.waitForFunction(()=>{
    const list=$('scenes').getBoundingClientRect(),btn=sceneButtons[prefs.scene].getBoundingClientRect()
    return btn.left>=list.left+2&&btn.right<=list.right-2&&
      document.querySelectorAll('#landscape img')[prefs.scene].classList.contains('current')
  })
  const ready=()=>p.waitForFunction(()=>$('glass').dataset.engine==='webgl')
  await p.goto(url);await ready()
  await p.evaluate(()=>{
    const old={scene:4,vol:49,bed:[12,14,38,51,48,69,74],air:[59,60,70,60,65,52,29],
      weather:{rain:{drops:41,fog:25},snow:{drops:21,fog:5},stars:{drops:62,fog:4}},travel:false}
    localStorage.setItem(prefsKey,JSON.stringify(old))
  })
  await p.reload();await ready()
  assert.deepEqual(await p.evaluate(()=>[prefs.bed[4],prefs.vol,prefs.weather.rain.drops,prefs.weather.snow.drops,prefs.weather.stars.drops]),[48,49,41,21,62])
  assert.deepEqual(await p.evaluate(()=>prefs.bed.slice(7)),config.slice(7).map(v=>v.baseVolume))
  await p.evaluate(()=>{prefs.vol=54;drawSound()})
  for(const [i,key,caption] of [[7,'8','极光'],[8,'9','飞沙'],[9,'0','萤火'],[10,'-','水光']]){
    await p.keyboard.press(key);await chosen()
    const v=config[i]
    assert.equal(await p.textContent('#track'),v.name)
    assert.equal(await p.textContent('#where'),v.country+' · '+v.place)
    assert.equal(await p.textContent('#effectLabel'),caption)
    assert.equal(await p.textContent('#layers'),v.baseLayer+'与'+v.layer)
    await p.waitForTimeout(1750);await shot('opening-'+v.photo)
    await p.setViewportSize({width:390,height:844});await chosen()
    await p.waitForTimeout(460);await shot('portrait-'+v.photo)
    await p.setViewportSize({width:1440,height:900})
  }
  await p.setViewportSize({width:320,height:568})
  await p.reload();await ready();await chosen()
  assert.equal(await p.getAttribute('#controls','data-view'),'whales')
  await p.click('#nextScene');await chosen();assert.equal(await p.evaluate(()=>prefs.scene),0)
  await p.click('#prevScene');await chosen();assert.equal(await p.evaluate(()=>prefs.scene),10)
  await p.keyboard.press('ArrowLeft');await chosen();assert.equal(await p.evaluate(()=>prefs.scene),9)
  await p.click('#mix')
  await p.locator('#drops').press('Home');await p.locator('#drops').press('ArrowRight')
  assert.equal(await p.evaluate(()=>prefs.scene),9)
  assert.equal(await p.inputValue('#drops'),'1')
  await p.click('#moving');await p.keyboard.press('Escape')
  await p.keyboard.press('ArrowRight');await chosen()
  assert.equal(await p.inputValue('#drops'),'67')
  await p.reload();await ready();await chosen()
  assert.deepEqual(await p.evaluate(()=>[prefs.scene,prefs.motion,prefs.weather.fireflies.drops]),[10,false,1])
  await p.click('#plans');await p.fill('#planInput','收尾 9-0')
  await p.keyboard.press('ArrowLeft');await p.keyboard.press('8')
  assert.equal(await p.evaluate(()=>prefs.scene),10)
  await p.keyboard.press('Escape')
  await p.click('#mix');await p.click('#moving');await p.click('#travel');await p.keyboard.press('Escape')
  await p.setViewportSize({width:390,height:844})
  await p.keyboard.press('8');await p.waitForFunction(()=>!$('voyage').hidden)
  await p.waitForTimeout(470);await p.keyboard.press('0')
  await p.waitForTimeout(460);await p.keyboard.press('9')
  await p.waitForFunction(()=>$('voyage').hidden);await chosen()
  assert.equal(await p.textContent('#where'),'摩洛哥 · 梅尔祖卡')
  for(const [width,height] of [[320,568],[375,667],[390,844],[430,932],[568,320],[600,800],[768,1024],[961,640],[1161,700],[1280,720],[1440,900]]){
    await p.setViewportSize({width,height})
    await p.evaluate(()=>{prefs.motion=prefs.travel=false})
    for(const id of [0,7,8,9,10]){
      await p.evaluate(id=>sceneButtons[id].click(),id);await chosen()
      const issues=await p.evaluate(()=>{
        const box=id=>$(id).getBoundingClientRect(),out=[]
        const hit=(a,b)=>a.width&&b.width&&a.left<b.right&&a.top<b.bottom&&a.right>b.left&&a.bottom>b.top
        for(const pair of [['transport','play'],['round','play'],['where','mix'],['mix','scenePicker'],['where','scenePicker'],['track','play']]){
          if(hit(...pair.map(box)))out.push(pair)
        }
        const btn=sceneButtons[prefs.scene].getBoundingClientRect()
        if(!document.elementFromPoint(btn.left+btn.width/2,btn.top+btn.height/2)?.closest('#scenes button[aria-pressed=true]'))out.push('thumbnail hit')
        if(box('scenes').width<95||document.documentElement.scrollWidth!==innerWidth)out.push('width')
        return out
      })
      if(issues.length)errors.push({width,height,id,issues})
    }
  }
  const gl=await p.evaluate(()=>{
    const ext=$('glass').getContext('webgl2').getExtension('WEBGL_lose_context')
    if(ext)ext.loseContext()
    return !!ext
  })
  if(gl){
    await p.waitForFunction(()=>$('glass').dataset.engine==='canvas')
    await p.keyboard.press('8');await chosen()
    await p.waitForFunction(()=>!$('sky').hidden)
  }
  await p.close()
  // Reach a later thumbnail by touch-scrolling the filmstrip alone.
  const touch=await b.newPage({hasTouch:true,isMobile:true,offline:true,viewport:{width:390,height:844},reducedMotion:'reduce'})
  watch(touch);await touch.goto(url)
  await touch.waitForFunction(()=>$('glass').dataset.engine)
  const row=await touch.locator('#scenes').boundingBox()
  const cdp=await touch.context().newCDPSession(touch)
  async function swipe(type,dx){
    const touchPoints=type==='touchEnd'?[]:[{x:row.x+row.width-12-dx,y:row.y+row.height/2}]
    await cdp.send('Input.dispatchTouchEvent',{type,touchPoints})
  }
  await swipe('touchStart',0)
  for(let dx=8;dx<row.width-20;dx+=12)await swipe('touchMove',dx)
  await swipe('touchEnd');await touch.waitForTimeout(500)
  assert.ok(await touch.evaluate(()=>$('scenes').scrollLeft>60&&prefs.scene===0))
  await touch.tap('#prevScene');await touch.waitForFunction(()=>prefs.scene===10)
  await touch.locator('#scenes button').nth(9).tap()
  assert.equal(await touch.textContent('#track'),'萤火雨林')
  console.log('PASS: four new views, keyboard, scroll, touch, resize, volume, motion, redirects, v2 preferences, context loss')
  assert.deepEqual(errors,[])
 }finally{await b.close();if(errors.length)console.log(errors)}
})().catch(e=>{console.error(e);process.exitCode=1})
