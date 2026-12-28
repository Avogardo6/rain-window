// Near-field movement. The Canvas layer also works when WebGL is unavailable.
function movingDetails(root,photos){
  const layer=document.createElement('canvas'),ctx=layer.getContext('2d')
  layer.id='sky';layer.hidden=true;root.append(layer)
  const camp=views.findIndex(v=>v.effect==='stars')
  const twoPi=2*Math.PI
  let w=1,h=1,scale=1,elapsed=0,stars,flakes=[]
  function resize(width,height,ratio){
    w=width;h=height;scale=ratio
    if(!layer.hidden)fit()
  }
  function fit(){
    layer.width=Math.max(1,Math.round(w*scale));layer.height=Math.max(1,Math.round(h*scale))
    ctx.setTransform(layer.width/w,0,0,layer.height/h,0,0)
  }
  function sprite(warm){
    const el=document.createElement('canvas'),p=el.getContext('2d')
    el.width=el.height=48
    const g=p.createRadialGradient(24,24,0,24,24,24)
    g.addColorStop(0,warm?'#ffcc74':'#fff')
    g.addColorStop(.28,warm?'#ff882477':'#eef7ffdb')
    g.addColorStop(.67,warm?'#ff66001f':'#deedff4d')
    g.addColorStop(1,warm?'#ff6f0000':'#deedff00')
    p.fillStyle=g;p.fillRect(0,0,48,48)
    return el
  }
  const flake=sprite(false),ember=sprite(true)
  function snow(amount,dt){
    const count=Math.min(1750,Math.ceil(w*h*.0013*amount))
    while(flakes.length<count){
      const z=Math.random()**2
      flakes.push({x:Math.random(),y:Math.random(),z,phase:Math.random()*twoPi,speed:(17+z*60)*(.82+.38*Math.random())})
    }
    const wind=5+Math.sin(elapsed*.4)*5
    for(let i=0;i<count;i++){
      const f=flakes[i],a=f.phase+elapsed*(.56+f.z*.34)
      f.y+=f.speed*dt/(h+20)
      f.x+=(wind+13*Math.sin(a)+4*Math.sin(f.phase+elapsed*1.6))*(.55+f.z)*dt/(w+30)
      if(f.y>1)f.y-=1
      f.x=(f.x+1)%1
      const x=f.x*(w+30)-15,y=f.y*(h+20)-10
      const r=1.1+f.z*2.4+Math.pow(f.z,8)*4.5
      ctx.globalAlpha=(.28+.25*Math.sin(a*.48+f.phase)**2)*(1-.58*f.z**5)*Math.min(1,amount*6)
      ctx.drawImage(flake,x-r,y-r,r*2,r*2.15)
    }
  }
  // Discover individual bright stellar cores in the actual sky; their screen
  // coordinates follow the same object-fit crop as the glass renderer.
  function findStars(){
    const photo=photos[camp],el=document.createElement('canvas'),c=el.getContext('2d')
    const width=el.width=photo.naturalWidth,height=el.height=Math.floor(photo.naturalHeight*.48)
    c.drawImage(photo,0,0)
    const pixels=c.getImageData(0,0,width,height).data,points=[]
    for(let y=3;y<height-3;y++)for(let x=3;x<width-3;x++){
      const j=(y*width+x)*4+1,v=pixels[j]
      if(v<153||v-pixels[j-12]<65||v-pixels[j+12]<65||v-pixels[j+width*12]<54)continue
      if(v<=pixels[j-4]||v<pixels[j+4]||v<=pixels[j-4*width]||v<pixels[j+4*width])continue
      points.push({x:x+.5,y:y+.5,s:v/255,p:Math.random()*twoPi,f:.7+Math.random()*1.5})
    }
    return points
  }
  function starlight(amount,fog){
    stars??=findStars()
    const img=photos[camp],s=Math.max(w/img.naturalWidth,h/img.naturalHeight)
    const ox=(w-s*img.naturalWidth)*views[camp].anchor,oy=(h-s*img.naturalHeight)*.5
    const strength=amount*(1-.009*fog)
    for(const a of stars){
      const x=ox+a.x*s,y=oy+a.y*s
      if(x<0||y<0||x>w||y>h)continue
      const pulse=(.5+.5*Math.sin(elapsed*a.f+a.p+.4*Math.sin(a.p+elapsed*.7)))**3
      ctx.globalAlpha=strength*a.s*(.11+.88*pulse)
      const r=(1.28+2.35*pulse)*Math.min(s,1.75)
      ctx.drawImage(flake,x-r,y-r,2*r,2*r)
    }
    const fx=ox+981*s,fy=oy+738*s
    if(fx<-150||fx>w+150||fy>h+130)return
    const flicker=.63+.13*Math.sin(9.2*elapsed)+.12*Math.cos(6.1*elapsed)+.08*Math.sin(15.7*elapsed)
    ctx.globalAlpha=strength*.52*flicker
    const size=(85+flicker*31)*s
    ctx.drawImage(ember,fx-size,fy-size,2*size,2*size)
    for(let i=1;i<=8;i++){
      const t=(elapsed*(.37+i*.031)+i*.397)%1
      const x=fx+(Math.sin(i*38)*21+Math.sin(i+t*3)*14*t-13*t)*s,y=fy-(12+t*(46+4*i))*s
      ctx.globalAlpha=strength*Math.sin(t*Math.PI)*.95
      ctx.drawImage(ember,x-1.6*s,y-2.5*s,3.2*s,5*s)
    }
  }
  // The effects below use 720 x 405 units in image space. Recompute only the
  // crop on resize. Seeded coordinates keep the same stems and points of light.
  const byKind=Object.fromEntries(views.map((v,i)=>[v.effect,i]))
  let seed=71593
  function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
  const points=Array.from({length:310},()=>({
    x:random(),y:random(),z:random(),f:random(),p:random()*twoPi
  }))
  function bloom(color){
    const el=document.createElement('canvas'),c=el.getContext('2d')
    el.width=el.height=96
    const g=c.createRadialGradient(48,48,0,48,48,48)
    for(const [offset,alpha] of [[0,1],[.2,.73],[.52,.25],[1,0]])
      g.addColorStop(offset,'rgba('+color+','+alpha+')')
    c.fillStyle=g;c.fillRect(0,0,96,96)
    return el
  }
  const vapor=bloom('212,230,241'),glow=bloom('233,255,94'),dust=bloom('255,193,96')
  function halo(tex,x,y,a,b,opacity){
    ctx.globalAlpha=Math.max(0,Math.min(1,opacity))
    ctx.drawImage(tex,x-a,y-b,2*a,2*b)
  }
  function mist(k,t){
    // Steam travels between the trunks and thins before the lantern.
    for(const {x,y,z,p} of points.slice(0,17)){
      const u=(x+t*(.022+.01*z))%1
      halo(vapor,203+u*298,120+111*y+8*Math.sin(p+t*.36),76+59*z,11+23*z,k*.109*Math.sin(Math.PI*u)**2)
    }
    for(const {x,y,z,p} of points.slice(0,70)){
      const a=290+(x*300+t*(2+2*z))%300
      const b=24+y*260+9*Math.sin(t*.45+p)
      const size=.58+z**3*1.36
      halo(dust,a,b,size,size,k*.62*Math.sin(p+t*.4)**4)
    }
  }
  function surf(k,t){
    // Broken, foamy wave fronts curve in towards the rocks. Faraway
    // crests are smaller and closer together because of perspective.
    ctx.lineCap='round'
    for(const {x,y,z,p,f} of points){
      const age=(y+t*(.058+.042*f))%1
      const a=52+x*689-27*age
      const top=201+Math.max(0,a-301)*.14
      const bottom=216+a*.245
      const b=top+Math.max(2,bottom-top)*age**1.72
      const size=1.4+age**2*(7+18*z)
      ctx.lineWidth=.34+age*.55
      ctx.strokeStyle=x<.4?'#ffe4be':'#e5f0ff'
      ctx.globalAlpha=k*(.24+.42*f)*Math.sin(age*Math.PI)**.7*(.48+.52*Math.cos(p+t*1.55)**2)
      ctx.beginPath()
      for(let i=0;i<9;i++){
        const u=i/8,dx=(u-.5)*size*1.9
        const dy=dx*(.12*age+.051)+age*(.56*Math.sin(p+i*2+t*2.7)+.74*Math.cos(i*.7+p+t*1.6))
        if(i)ctx.lineTo(a+dx,b+dy)
        else ctx.moveTo(a+dx,b+dy)
      }
      ctx.stroke()
    }
    const pulse=Math.max(0,Math.cos(t*.88))**9
    halo(dust,496.7,161.9,13+10*pulse,12+10*pulse,k*(.19+.54*pulse))
  }
  let stems
  function meadow(k,t){
    // Render bent blades in groups. The same advancing gust reaches a clump
    // together, while tip motion varies with height and distance from its root.
    if(!stems)stems=Array.from({length:6},(_,color)=>{
      const list=[]
      for(let j=0;j<(color<4?111:46);j++){
        const x=random()*740-12,d=random(),y=273+143*d
        const h=(2+d*d*20)*(color===5?1.36:1)
        const blades=Array.from({length:3+Math.floor(random()*5)},()=>({
          dx:(random()-.5)*h*1.26,length:h*(.61+random()*.64),lean:random()*.98-.39
        }))
        list.push({x,y,d,blades,p:random()*twoPi})
      }
      return list
    })
    const colors=['#152501','#303309','#76802f','#a7a643','#dee681','#f6cf72']
    stems.forEach((clumps,i)=>{
      ctx.strokeStyle=colors[i];ctx.lineWidth=i<2?.72:.42
      ctx.globalAlpha=k*[.5,.6,.58,.53,.37,.49][i];ctx.beginPath()
      for(const {x,y,d,p,blades} of clumps){
        const u=x*.023+y*.058-t*2.15
        const gust=.16+.33*Math.sin(u+.93*Math.sin(y*.21-t*1.2))+.12*Math.sin(x*.056+y*.12-t*3.6)
        const bend=gust+.066*Math.sin(p+t*3.)
        for(const {dx,length:l,lean} of blades){
          const base=x+dx,m=lean*.60+bend*(.64+.71*d)
          const tipX=base+l*m,tipY=y-l/Math.sqrt(1+1.4*m*m)
          ctx.moveTo(base,y)
          ctx.quadraticCurveTo(base+l*m*.26,y-l*.56,tipX,tipY)
          if(i===5&&d>.40){
            ctx.moveTo(tipX-l*m*.16-.49,tipY+l*.11);ctx.lineTo(tipX,tipY)
            ctx.lineTo(tipX-l*m*.14+.49,tipY+l*.11)
          }
        }
      }
      ctx.stroke()
    })
  }
  function rings(k,t,glacial){
    ctx.lineWidth=.55;ctx.strokeStyle=glacial?'#b5fff2':'#ffe5bc'
    const shore=glacial?247:226
    for(const {x,y,z,p} of points.slice(0,glacial?9:17)){
      const phase=(p/twoPi+t*(.078+.064*z))%1
      if(phase>.69)continue
      const life=phase/.69,r=(3+life*(14+27*y))*(.65+z*.72)
      const a=x*720,b=shore+y*(403-shore)
      for(let j=0;j<3;j++){
        const radius=r-j*(2.5+3*y)
        if(radius<1)continue
        ctx.globalAlpha=k*(.46-j*.1)*Math.sin(life*Math.PI)
        ctx.beginPath();ctx.ellipse(a,b,radius,radius*(.083+y*.117),0,p+j,p+j+4.5);ctx.stroke()
      }
    }
    if(!glacial){
      for(const {x,y,z,p} of points.slice(0,14)){
        const u=(x+t*.023)%1
        halo(vapor,720*u,199+y*12+Math.sin(p+t*.41)*1.8,78+z*59,5+7*z,.114*k*Math.sin(Math.PI*u))
      }
    }
  }
  const ribbons=[[268,-3,376,93,570,65,614,137],[495,-18,635,22,758,105,667,145],[362,89,440,132,577,125,599,155]]
  function lights(k,t){
    // Soft columns are added along each folded ribbon. The brighter section
    // travels sideways and has a weaker echo on the lagoon.
    for(const [n,r] of ribbons.entries()){
      for(let i=0;i<126;i++){
        const u=i/126,v=1-u
        const a=r[0]*v**3+3*r[2]*v*v*u+3*r[4]*v*u*u+r[6]*u**3
        const b=r[1]*v**3+3*r[3]*v*v*u+3*r[5]*v*u*u+r[7]*u**3
        const wave=2*Math.sin(24*u-t*.93+n)+5*Math.sin(12*u-t*1.23+n*.6)
        const phase=.5+.5*Math.sin(u*16-t*1.12+n+.45*Math.sin(t*.81+u*21))
        const height=(9+10*Math.sin(u*30+t*.74)**2+18*phase)*(1.25-.54*u)
        const strength=k*Math.sin(Math.PI*u)**.52*(.018+.118*phase**2)
        const x=a+wave,y=b+wave*.49-height*.62
        halo(beam,x,y,4.6,height,strength)
        if(y>60&&y<120)halo(beam,x,453-y,8,9,.31*strength)
      }
    }
  }
  const beam=bloom('101,255,188')
  function sand(k,t){
    // Carry the sand in short airborne hops. The light is strongest on
    // the windward lip and fades before a grain reaches the shadow side.
    ctx.strokeStyle='#ffd08c'
    for(const {x,y,z,p,f} of points){
      const far=f<.54
      const u=(x+t*(.29+.20*z))%1
      const a=(far?183:0)+y*(far?495:660)+u*(46+52*z)
      const slope=far?.000398*(a-533):.439-.000192*a
      const ridge=far?191+.000199*(a-533)**2:140+.439*a-.000096*a*a
      const b=ridge-Math.sin(Math.PI*u)*(1+z**2*10)+2.4*Math.sin(p+t*.4)-3*z
      const glint=k*Math.sin(Math.PI*u)**2*(.14+.48*z)*(.36+.64*Math.cos(p+t*1.23)**2)
      const len=(.69+2.77*z)*(.76+.28*u)
      ctx.globalAlpha=glint;ctx.lineWidth=.37+.36*z
      ctx.beginPath();ctx.moveTo(a,b);ctx.lineTo(a+len,b+slope*len);ctx.stroke()
      if(f<.24||f>.79)halo(dust,a,b-2,12+22*z,2+7*z,glint*.28)
    }
  }
  function fireflies(k,t){
    for(const {x,y,z,p,f} of points.slice(0,64)){
      const a=184+x*552+(11+12*z)*Math.sin(p+t*(.24+f*.18))+4*Math.sin(t*.96+p)
      const b=155+y*189+Math.sin(t*.78+p*4)*5+12*Math.sin(t*.43+p)
      const pulse=(.5+.5*Math.sin(p+t*(1.09+f*.73)+.49*Math.cos(p+t*.64)))**3
      const light=Math.min(1,k*1.48)*(.02+.98*pulse)
      const r=(.68+z**2*1.34)*(.7+.49*pulse)
      halo(glow,a,b,r*7,r*7,.31*light);halo(dust,a,b,r*2,r*2,.66*light)
      ctx.fillStyle='#ffffa1';ctx.globalAlpha=light
      ctx.beginPath();ctx.arc(a,b,r*.67,0,twoPi);ctx.fill()
      if(a>475&&b<232&&b>168){
        for(let j=0;j<4;j++)halo(dust,a+Math.sin(t*2.6+j*5)*j*.63,465-b+j*2.3,1.5+j*.72,.61,light*(.73-.16*j))
      }
    }
  }
  function seaLife(k,t){
    for(const {x,y,z,f,p} of points){
      // Light catching drifting plankton. Nearby particles drift faster.
      const a=(x*748+t*(1.4+z*6.8)+9*Math.sin(p+t*.25))%748-12
      const b=415-(y*430+t*(1.3+z*4)+8*Math.sin(p+t*.44))%430
      const r=.34+z**3*1.48
      halo(flake,a,b,r,r,k*(.12+.61*f)*(.44+.53*Math.cos(p+t*.53)**2))
    }
    // A few separated strings of imperfect bubbles rise at different speeds.
    ctx.strokeStyle='#c7f4ff'
    for(const {x,y,z,f,p} of points.slice(0,10)){
      for(let j=0;j<6;j++){
        const life=(y+t*(.054+f*.062)+j*(.013+.007*z))%1
        const depth=(.7+.3*life)*(.55+z*.62)
        const r=depth*(.47+((j*.725+f)%1)**2*2.95)
        const a=x*720+life*42+4.2*Math.sin(21*life+p)+4*Math.cos(j+p)+.9*j
        const b=(1.-life)*438-12
        const alpha=k*Math.min(1,life*9,(1-life)*7)
        ctx.globalAlpha=.47*alpha;ctx.lineWidth=Math.max(.28,r*.14)
        ctx.beginPath();ctx.ellipse(a,b,r,r*.89,Math.sin(j+t*1.72)*.38,0,twoPi);ctx.stroke()
        halo(flake,a+r*.41,b-r*.59,r*.56,r*.43,alpha)
      }
    }
  }
  function inWorld(kind,strength,t){
    const i=byKind[kind],photo=photos[i],v=views[i]
    if(!photo?.naturalWidth)return
    const scale=Math.max(w/photo.naturalWidth,h/photo.naturalHeight)
    const width=photo.naturalWidth*scale,height=photo.naturalHeight*scale
    ctx.save()
    ctx.translate((w-width)*v.anchor,(h-height)*.5)
    ctx.scale(width/720,height/405)
    if(kind==='mist')mist(strength,t)
    if(kind==='surf')surf(strength,t)
    if(kind==='grass')meadow(strength,t)
    if(kind==='lake')rings(strength,t,false)
    if(kind==='aurora'){lights(strength,t);rings(strength,t,true)}
    if(kind==='sand')sand(strength,t)
    if(kind==='fireflies')fireflies(strength,t)
    if(kind==='ocean')seaLife(strength,t)
    ctx.restore()
  }
  function draw(mix,dt,fog){
    const kinds=Object.keys(mix).filter(kind=>mix[kind]>.0001)
    if(!kinds.length){
      if(!layer.hidden){layer.hidden=true;layer.width=layer.height=1}
      return
    }
    if(layer.hidden){layer.hidden=false;fit()}
    elapsed+=dt
    ctx.clearRect(0,0,w,h)
    for(const kind of kinds){
      const amount=mix[kind]
      if(kind==='snow')snow(amount,dt)
      else if(kind==='stars')starlight(amount,fog)
      else inWorld(kind,amount*(1-fog*.007),elapsed)
    }
    ctx.globalAlpha=1
  }
  return {resize,draw}
}
