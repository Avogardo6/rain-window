// Coordinates in the simulation and in the glass maps run from the top left.
function rainWindow(root, settings, photos) {
  const sources = photos.map((img,i) => {
    const el = img.cloneNode()
    el.style.objectPosition = views[i].anchor*100+'% 50%'
    root.insertBefore(el,root.lastElementChild)
    return el
  })
  const veil=document.createElement('canvas'), pen=veil.getContext('2d')
  const stamp=document.createElement('canvas')
  stamp.width=stamp.height=96
  const brush=stamp.getContext('2d'), gradient=brush.createRadialGradient(48,48,0,48,48,48)
  gradient.addColorStop(0,'rgba(255,255,255,1)')
  gradient.addColorStop(.55,'rgba(255,255,255,.96)')
  gradient.addColorStop(.8,'rgba(255,255,255,.43)')
  gradient.addColorStop(1,'rgba(255,255,255,0)')
  brush.fillStyle=gradient;brush.fillRect(0,0,96,96)
  let surface=root.querySelector('canvas'), w=1,h=1, renderer
  let beads=[],elapsed=0,seconds=0,drag=null,lastTime=0,lastWipe=-100,stampTime=0
  let current=settings.scene,weights=photos.map(()=>0),from,transitionAt=-5000,settle=-1,revision=0
  let queued=false,changed=true,maskDirty=true,quality=1,slow=0,lowPower=false,rainWeight=0,fog=0
  const weather=settings.weather,sky=movingDetails(root,photos)
  weights[current]=1
  const rand=Math.random,lim=(x,a,b)=>Math.min(b,Math.max(a,x))
  const radius=()=>Math.min(65,Math.max(38,w*.052))
  const amount=i=>(weather[effectAt(i)]?.drops||0)/100
  const rainTarget=()=>Math.min(5800,Math.round(w*h*.0038*weather.rain.drops/100))
  const add=(x,y,r,v=0,initial=false)=>{
    if(beads.length>=8200)return
    beads.push({x,y,r,v,grow:initial?1:.06,phase:rand()*99,life:14+rand()*52,
      dx:(rand()-.5)*.18,till:.06+rand()*.45,tail:0})
  }
  function wet(initial=false) {
    const r=.5+Math.pow(rand(),4)*3.6
    add(rand()*w,rand()*h,r,0,initial)
  }
  function seed() {
    beads=[]
    for(let i=0;i<rainTarget();i++)wet(true)
    for(let i=0;i<rainTarget()/140;i++) add(w*rand(),h*rand(),3.5+rand()*3,rand()*38,true)
  }
  function refit(){
    w=Math.max(1,root.clientWidth);h=Math.max(1,root.clientHeight)
    const scale=Math.min(devicePixelRatio||1,1.6,Math.sqrt(2150000/(w*h)))*quality
    surface.width=Math.max(1,Math.round(w*scale));surface.height=Math.max(1,Math.round(h*scale))
    veil.width=Math.ceil(w/4);veil.height=Math.ceil(h/4)
    lastWipe=-100;maskDirty=true;seed();sky.resize(w,h,scale);renderer?.resize();changed=true;request()
  }
  function step(dt) {
    elapsed+=dt
    const movers=[],target=rainTarget()
    if(!target) {beads=[];return}
    for(const b of beads) {
      b.life-=dt
      b.grow=b.life>0?Math.min(1,b.grow+dt*4):b.grow-dt*.9
      if(b.r<3.55 && b.v<1) continue
      b.till-=dt
      if(b.till<=0){
        b.till=.08+rand()*.48
        const drive=(b.r-3.3)*58
        b.force=rand()<.4&&b.r<5.6?0:drive*(.42+rand()*.96)
      }
      const v0=b.v
      b.v+=((b.force||0)-b.v)*Math.min(1,dt*7)
      if(b.v<2)continue
      const dy=(v0+b.v)*dt*.5
      b.y+=dy;b.x+=dy*(b.dx*.6+.088*Math.sin(b.y*.042+b.phase))
      b.tail-=dy
      if(b.tail<0&&b.v>18){
        const size=b.r*(.08+rand()*.22)
        add(b.x,b.y-b.r*1.2,size,0,true)
        b.tail=rand()*7+2
        b.r-=size*size/(b.r*4)
      }
      b.r=Math.max(0,b.r-dy*.002)
      if(b.v>12)movers.push(b)
    }
    // Running drops collect smaller drops on their path. Capillary drag limits growth.
    for(const a of movers){
      if(a.life<=0)continue
      for(const b of beads){
        if(a===b || b.r>a.r || b.life<=0 || b.y<a.y-a.r || Math.abs(a.x-b.x)>a.r+b.r)continue
        if((a.x-b.x)**2+(a.y-b.y)**2<(a.r+b.r)**2){
          a.r=Math.min(8.2,Math.cbrt(a.r**3+b.r**3*.86))
          a.x+=(b.x-a.x)*.2*b.r/a.r;b.life=-2;b.grow=0
        }
      }
    }
    beads=beads.filter(b=>b.grow>0&&b.y<h+15&&b.r>.23)
    const n=Math.min(32,Math.ceil(Math.max(0,target-beads.length)*dt*1.5))
    for(let i=0;i<n;i++)wet()
    if(rand()<target*.0024*dt) add(rand()*w,(rand()<.68?-.01:rand()*.85)*h,4.5+rand()*2.9,rand()*48)
  }
  function wipe(a,b) {
    const wet=rainWeight>0&&weather.rain.drops>0
    if(!fog&&!wet)return
    const d=Math.hypot(a.x-b.x,a.y-b.y),r=radius(),n=Math.ceil(d/(r*.24))||1
    for(let i=1;i<=n;i++){
      const x=a.x+(b.x-a.x)*i/n,y=a.y+(b.y-a.y)*i/n
      if(fog)pen.drawImage(stamp,(x-r)/4,(y-r)/4,r/2,r/2)
      if(wet)beads=beads.filter(p=>(x-p.x)**2+(y-p.y)**2>(r*.78)**2)
    }
    if(fog){maskDirty=true;lastWipe=performance.now()}
    changed=true;request()
  }
  root.addEventListener('pointerdown',e=>{
    if(!e.isPrimary||e.button!==0)return
    root.setPointerCapture(e.pointerId)
    drag={x:e.clientX,y:e.clientY,dist:0}
    wipe(drag,drag)
  })
  root.addEventListener('pointermove',e=>{
    if(!drag||!e.isPrimary)return
    const next={x:e.clientX,y:e.clientY,dist:drag.dist+Math.hypot(e.clientX-drag.x,e.clientY-drag.y)}
    wipe(drag,next);drag=next
  })
  root.addEventListener('pointerup',e=>{
    if(!drag||!e.isPrimary)return
    if(drag.dist<7)root.dispatchEvent(new Event('tap'))
    drag=null
  })
  root.addEventListener('lostpointercapture',()=>{drag=null})
  async function select(i) {
    const id=++revision
    try{
      await photos[i].decode()
    }catch{
      if(id!==revision)return
      if(!photos[i].naturalWidth){
        notify('画面读取失败，请重新打开完整的雨窗文件。')
        if(!renderer){
          const other=photos.findIndex(img=>img.naturalWidth)
          if(other>=0)select(other)
        }
        return
      }
    }
    if(id!==revision)return
    sources.forEach((el,j)=>el.classList.toggle('current',j===i))
    current=i
    if(!renderer){
      weights.fill(0);weights[i]=1
      from=weights.slice()
      initialize()
    }else{
      from=weights.slice()
      // Finish the weaker side of an interrupted blend before reusing its slot.
      const dominant=from.indexOf(Math.max(...from))
      settle=!from[i]&&from[dominant]<1?dominant:-1
      transitionAt=performance.now()
    }
    changed=true;request()
  }
  function request(){
    if(queued||document.hidden||!renderer)return
    queued=true; requestAnimationFrame(frame)
  }
  function frame(t) {
    queued=false
    if(document.hidden)return
    const span=t-lastTime
    if(!changed && span<(lowPower?48:32)){request();return}
    const dt=lim(span*.001,.001,.066)
    if(!drag && span<180 && span>65 && ++slow>24 && quality>.7){
      slow=0; quality*=.8;lowPower=true;refit()
    }
    lastTime=t
    if(!settings.motion)settle=-1
    const fraction=settings.motion?lim((t-transitionAt)/(settle>=0?150:1450),0,1):1
    const ease=fraction*fraction*(3-2*fraction)
    const target=settle>=0?settle:current
    weights=from.map((v,i)=>v*(1-ease)+(i===target?ease:0))
    rainWeight=0;fog=0
    const skyMix=Object.create(null)
    for(const type of Object.keys(weather))if(type!=='rain')skyMix[type]=0
    weights.forEach((weight,i)=>{
      if(!weight)return
      const type=effectAt(i)
      fog+=weight*(weather[type]?.fog||0)
      if(type==='rain')rainWeight+=weight
      else skyMix[type]=(skyMix[type]||0)+weight*amount(i)
    })
    if(settings.motion)seconds+=dt
    if(settings.motion && rainWeight && weather.rain.drops)step(dt)
    const clearing=fog>0&&lastWipe>=0&&t-lastWipe<34000
    if(settings.motion && clearing && t-stampTime>120 && t-lastWipe>1200){
      maskDirty=true;stampTime=t
      // Quantization towards zero matters when an 8-bit swipe is nearly gone.
      pen.globalCompositeOperation='destination-out';pen.fillStyle='rgba(0,0,0,.024)'
      pen.fillRect(0,0,veil.width,veil.height);pen.globalCompositeOperation='source-over'
    }
    if(!clearing&&lastWipe>=0&&(!fog||settings.motion)){maskDirty=true;pen.clearRect(0,0,veil.width,veil.height);lastWipe=-100}
    try{renderer.draw()}
    catch(e){
      if(surface.dataset.engine!=='webgl')throw e
      console.warn(e.message);fallback();return
    }
    sky.draw(skyMix,settings.motion?dt:0,fog)
    if(fraction===1&&transitionAt>=0){
      transitionAt=settle>=0?t:-5000
      if(settle>=0)from=weights.slice()
      settle=-1
    }
    changed=false
    if(settings.motion && (amount(current)||transitionAt>=0||clearing))request()
  }

  function webgl(gl){
    function make(vs,fs){
      const program=gl.createProgram()
      for(const [type,code] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){
        const s=gl.createShader(type)
        gl.shaderSource(s,'#version 300 es\nprecision highp float;\n'+code)
        gl.compileShader(s)
        if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s))
        gl.attachShader(program,s);gl.deleteShader(s)
      }
      gl.linkProgram(program)
      if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program))
      const u={}
      for(let i=0;i<gl.getProgramParameter(program,gl.ACTIVE_UNIFORMS);i++){
        const key=gl.getActiveUniform(program,i).name
        u[key]=gl.getUniformLocation(program,key)
      }
      return {program,u}
    }
    const drops=make(`
      layout(location=0) in vec4 bead;
      uniform vec2 size;
      out vec2 local; out float r;
      void main(){
        local=vec2(float(gl_VertexID&1),float(gl_VertexID>>1))*2.-1.;
        r=bead.z;
        vec2 p=bead.xy+local*r*vec2(1.,bead.w);
        gl_Position=vec4(p/size*2.-1.,0.,1.);
      }`,`
      in vec2 local; in float r; out vec4 color;
      void main(){
        vec2 q=local;
        q.x*=1.-.135*q.y;
        float h=max(0.,1.-dot(q,q));
        color=vec4(r*h*(.86+.14*h)/10.,0.,0.,1.);
      }`)
    const light=typeof landscapeLight==='function'?landscapeLight():
      'vec3 living(vec3 c,vec2 p,int scene,float amount,float seconds){return c;}'
    const pane=make(`
      out vec2 uv;
      void main(){
        uv=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));
        gl_Position=vec4(uv*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);
      }`,`
      in vec2 uv;out vec4 color;
      uniform sampler2D photoA,photoB,water,cleared;
      uniform ivec2 scenes;
      uniform vec2 anchors,amounts,size,px;
      uniform float blend,seconds;
      uniform float fog,rain,wetness,t;
      float hash(vec2 p){
        vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
        q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);
      }
      ${light}
      vec3 landscape(vec2 pos,float lod){
        float ratio=(size.x/size.y)/(1672./941.);
        vec2 scale=min(vec2(1.),vec2(ratio,1./ratio));
        vec2 gap=1.-scale;
        vec2 a=pos*scale+gap*vec2(anchors.x,.5);
        vec3 first=living(textureLod(photoA,a,lod).rgb,a,scenes.x,amounts.x,seconds);
        if(blend<=0.)return first;
        vec2 b=pos*scale+gap*vec2(anchors.y,.5);
        vec3 second=living(textureLod(photoB,b,lod).rgb,b,scenes.y,amounts.y,seconds);
        return mix(first,second,blend);
      }
      float H(vec2 p){return texture(water,p).r;}
      float streak(vec2 p,float speed,float seed){
        p=vec2(p.x+.115*p.y,p.y-t*speed);
        p/=vec2(27.,104.);
        p.y+=hash(vec2(floor(p.x),seed))*15.;
        vec2 id=floor(p);
        float a=hash(id+seed);
        vec2 f=fract(p)-vec2(.09+a*.82,.5);
        return smoothstep(.0,.5,a)*max(0.,1.-abs(f.x)*32.)*max(0.,1.-abs(f.y)*7.)*hash(id.yx);
      }
      void main(){
        vec2 p=uv*size;
        float mist=(1.-texture(cleared,uv).a)*fog;
        float blur=mist*5.6;
        vec3 c=landscape(uv,blur);
        c=mix(c,vec3(.43,.52,.60),mist*.17);
        if(rain>0.){
          c+=rain*(.13*streak(p,540.,.24)+.085*streak(p*.68,457.,.45))*vec3(.83,.92,1.);
          float h=H(uv)*10.;
          if(h>.001){
            vec2 n=vec2(H(uv+vec2(px.x,0.))-H(uv-vec2(px.x,0.)),H(uv+vec2(0.,px.y))-H(uv-vec2(0.,px.y)))*5./(px*size);
            float edge=clamp(length(n)*.68,0.,1.);
            vec2 normal=n/(.55+length(n));
            vec2 lens=uv+normal*vec2(.115,.19);
            vec3 ref=landscape(lens,1.1);
            vec3 sky=landscape(vec2(uv.x+normal.x*.24,.14+.3*normal.y),4.);
            float top=max(0.,normal.y);
            float bottom=max(0.,-normal.y);
            float shine=pow(max(0.,dot(normalize(vec3(n,.68)),normalize(vec3(-.35,.86,.52)))),16.);
            vec3 wet=ref*(.82-.5*edge)+sky*bottom*1.32+vec3(.22,.245,.28)*pow(bottom,2.)+shine*vec3(.86,.91,.96)+.055*top;
            c=mix(c,wet,smoothstep(.0,.54,h)*.91*wetness);
          }
        }
        color=vec4(c,1.);
      }`)
    const map=(index,mips=false)=>{
      const tex=gl.createTexture()
      gl.activeTexture(gl.TEXTURE0+index);gl.bindTexture(gl.TEXTURE_2D,tex)
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,mips?gl.LINEAR_MIPMAP_LINEAR:gl.LINEAR)
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR)
      return tex
    }
    const slots=[map(0,true),map(1,true)],resident=[-1,-1]
    function place(scene,keep){
      const found=resident.indexOf(scene)
      if(found>=0)return found
      const slot=resident[0]===keep?1:0
      gl.activeTexture(gl.TEXTURE0+slot);gl.bindTexture(gl.TEXTURE_2D,slots[slot])
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,photos[scene])
      gl.generateMipmap(gl.TEXTURE_2D)
      resident[slot]=scene
      return slot
    }
    const heightSlot=2,maskSlot=3
    const heightMap=map(heightSlot),mask=map(maskSlot),fb=gl.createFramebuffer()
    const batch=new Float32Array(8200*4), buf=gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bufferData(gl.ARRAY_BUFFER,batch.byteLength,gl.DYNAMIC_DRAW)
    gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,4,gl.FLOAT,false,0,0);gl.vertexAttribDivisor(0,1)
    gl.useProgram(pane.program)
    gl.uniform1i(pane.u.water,heightSlot);gl.uniform1i(pane.u.cleared,maskSlot)
    return {
      resize(){
        gl.activeTexture(gl.TEXTURE0+heightSlot);gl.bindTexture(gl.TEXTURE_2D,heightMap)
        gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,surface.width,surface.height,0,gl.RED,gl.UNSIGNED_BYTE,null)
        gl.bindFramebuffer(gl.FRAMEBUFFER,fb)
        gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,heightMap,0)
        if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Height map unavailable')
        gl.bindFramebuffer(gl.FRAMEBUFFER,null)
        gl.viewport(0,0,surface.width,surface.height)
      },
      draw(){
        if(rainWeight&&weather.rain.drops){
          let n=0
          for(const b of beads){
            batch[n++]=b.x;batch[n++]=b.y;batch[n++]=b.r*b.grow;batch[n++]=1.04+.08*Math.sin(b.phase)+Math.min(.95,b.v*.005)
          }
          gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.clear(gl.COLOR_BUFFER_BIT)
          gl.enable(gl.BLEND);gl.blendEquation(gl.MAX)
          gl.useProgram(drops.program)
          gl.uniform2f(drops.u.size,w,h)
          gl.bufferSubData(gl.ARRAY_BUFFER,0,batch,0,n)
          gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,n/4)
          gl.disable(gl.BLEND);gl.bindFramebuffer(gl.FRAMEBUFFER,null)
        }
        if(maskDirty){
          gl.activeTexture(gl.TEXTURE0+maskSlot);gl.bindTexture(gl.TEXTURE_2D,mask)
          gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,veil)
          maskDirty=false
        }
        const u=pane.u
        gl.useProgram(pane.program)
        gl.uniform2f(u.size,w,h);gl.uniform2f(u.px,1/surface.width,1/surface.height)
        const a=weights.findIndex(weight=>weight>0)
        const other=weights.findIndex((weight,i)=>i!==a&&weight>0)
        const b=other<0?a:other
        gl.uniform1i(u.photoA,place(a,b));gl.uniform1i(u.photoB,place(b,a))
        if(u.scenes)gl.uniform2i(u.scenes,a,b)
        if(u.amounts)gl.uniform2f(u.amounts,amount(a),amount(b))
        if(u.seconds)gl.uniform1f(u.seconds,seconds)
        gl.uniform2f(u.anchors,views[a].anchor,views[b].anchor)
        gl.uniform1f(u.blend,a===b?0:weights[b]);gl.uniform1f(u.fog,fog/100)
        gl.uniform1f(u.rain,weather.rain.drops/100*rainWeight);gl.uniform1f(u.wetness,rainWeight);gl.uniform1f(u.t,elapsed)
        gl.drawArrays(gl.TRIANGLES,0,3)
      }
    }
  }
  function simple(){
    const replacement=document.createElement('canvas')
    replacement.id='glass';surface.replaceWith(replacement);surface=replacement
    const ctx=surface.getContext('2d')
    const slots=[0,1].map(()=>({canvas:document.createElement('canvas'),scene:-1}))
    // Through the wiped areas the sharp photos must follow the same blend.
    for(const el of sources){el.style.transition='none';el.style.opacity=0}
    function cached(scene,keep){
      const slot=slots.find(s=>s.scene===scene)||slots.find(s=>s.scene<0)||slots.find(s=>s.scene!==keep)
      const mist=weather[effectAt(scene)]?.fog||0
      if(slot.scene!==scene||slot.mist!==mist){
        const cache=slot.canvas,scale=1/(1+mist*.09)
        cache.width=Math.ceil(w*scale);cache.height=Math.ceil(h*scale)
        const img=photos[scene],s=Math.max(w/img.naturalWidth,h/img.naturalHeight)
        const sw=w/s,sh=h/s
        cache.getContext('2d').drawImage(img,(img.naturalWidth-sw)*views[scene].anchor,
          (img.naturalHeight-sh)*.5,sw,sh,0,0,cache.width,cache.height)
        slot.scene=scene;slot.mist=mist
      }
      return slot.canvas
    }
    let still=-1,stillFog=-1
    lowPower=true;quality=.8
    return {
      resize(){still=-1;for(const slot of slots)slot.scene=-1},
      draw(){
        const a=weights.findIndex(v=>v>0)
        const b=weights.findIndex((v,i)=>i!==a&&v>0)
        if(b<0&&still===a&&stillFog===fog&&!maskDirty)return
        still=b<0&&!rainWeight?a:-1
        stillFog=fog
        ctx.setTransform(surface.width/w,0,0,surface.height/h,0,0)
        ctx.clearRect(0,0,w,h)
        ctx.drawImage(cached(a,b),0,0,w,h)
        if(b>=0){
          ctx.globalAlpha=weights[b]
          ctx.drawImage(cached(b,a),0,0,w,h)
          ctx.globalAlpha=1
        }
        if(lastWipe>=0){
          sources.forEach((el,i)=>{el.style.opacity=i===a?1:i===b?weights[b]:0})
          ctx.globalCompositeOperation='destination-out';ctx.drawImage(veil,0,0,w,h)
          ctx.globalCompositeOperation='source-over'
        }
        maskDirty=false
        if(!rainWeight||!weather.rain.drops)return
        ctx.globalAlpha=rainWeight
        ctx.fillStyle='rgba(3,14,27,.35)';ctx.beginPath()
        for(const b of beads){
          const r=b.r*b.grow
          ctx.moveTo(b.x+r,b.y);ctx.ellipse(b.x,b.y,r,r*(1.08+b.v*.004),0,0,Math.PI*2)
        }
        ctx.fill()
        ctx.fillStyle='rgba(213,230,242,.51)';ctx.beginPath()
        for(const b of beads){
          const r=b.r*b.grow
          ctx.moveTo(b.x+r*.34,b.y+r*.5);ctx.ellipse(b.x,b.y+r*.5,r*.44,r*.23,0,0,Math.PI*2)
        }
        ctx.fill()
        ctx.globalAlpha=1
      }
    }
  }
  function fallback(){renderer=simple();surface.dataset.engine='canvas';refit()}
  function initialize(){
    try{
      const gl=surface.getContext('webgl2',{antialias:false,alpha:false,depth:false,powerPreference:'low-power'})
      if(!gl)return fallback()
      renderer=webgl(gl);surface.dataset.engine='webgl'
      surface.addEventListener('webglcontextlost',e=>{e.preventDefault();fallback()},{once:true})
      refit()
    }catch(e){console.warn(e.message);fallback()}
  }
  window.addEventListener('resize',refit)
  document.addEventListener('visibilitychange',()=>{lastTime=performance.now();request()})
  select(current)
  return {select,update(density){
    if(density&&effectAt(settings.scene)==='rain'){
      const count=rainTarget()
      if(!count)beads=[]
      else if(beads.length>count)beads.length=count
      else while(beads.length<count)wet(true)
    }
    request()
    changed=true
  }}
}
