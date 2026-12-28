// Unit sphere, Y north, Greenwich on +X. The camera and route use one frame.
function globeRoute(origin,destination,initialRight){
  const rad=Math.PI/180,cos=Math.cos,sin=Math.sin
  const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
  const unit=v=>{const m=Math.hypot(...v)||1;return v.map(k=>k/m)}
  function axes({lat,lon}){
    const a=lat*rad,b=lon*rad
    return {eye:[cos(a)*cos(b),sin(a),cos(a)*sin(b)],east:[-sin(b),0,cos(b)]}
  }
  const start=axes(origin),end=axes(destination)
  if(initialRight)start.east=unit(initialRight)
  const axis=unit(cross(start.eye,end.eye)),angle=Math.acos(Math.max(-1,Math.min(1,dot(start.eye,end.eye))))
  function spin(v,k,a){
    const c=cos(a),s=sin(a),side=cross(k,v),t=dot(k,v)*(1-c)
    return v.map((x,i)=>x*c+side[i]*s+k[i]*t)
  }
  const at=t=>spin(start.eye,axis,t*angle)
  // Parallel transport avoids a longitude discontinuity at either pole.
  const east=spin(start.east,axis,angle)
  const twist=Math.atan2(dot(end.eye,cross(east,end.east)),dot(east,end.east))
  const mid=at(.5),midRight=spin(spin(start.east,axis,angle*.5),mid,twist*.5)
  const side=dot(axis,cross(midRight,mid))>=0?-1:1
  function frame(t){
    let front=at(t)
    let right=spin(spin(start.east,axis,t*angle),front,twist*t)
    // Look obliquely across the route, then arrive looking straight down.
    const bend=side*(.27+.13*Math.max(0,1-angle/.95))*sin(Math.PI*t)
    const tangent=angle<1e-6?right:unit(cross(front,axis))
    front=spin(front,tangent,bend)
    right=spin(right,tangent,bend)
    const up=cross(right,front)
    return {front,right,up,project:p=>[dot(right,p),dot(up,p),dot(front,p)]}
  }
  return {angle,at,frame}
}

function globeGPU(canvas,day,night){
  const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,depth:false,powerPreference:'low-power'})
  if(!gl)throw Error('WebGL2 unavailable')
  const program=gl.createProgram()
  function shader(type,code){
    const s=gl.createShader(type)
    gl.shaderSource(s,'#version 300 es\nprecision highp float;\n'+code)
    gl.compileShader(s)
    if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s))
    gl.attachShader(program,s);gl.deleteShader(s)
  }
  shader(gl.VERTEX_SHADER,`
    out vec2 uv;
    void main(){
      uv=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));
      gl_Position=vec4(uv*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);
    }`)
  shader(gl.FRAGMENT_SHADER,`
    in vec2 uv;out vec4 result;
    uniform sampler2D land,lights;
    uniform vec2 size,center;
    uniform vec3 east,north,eye;
    uniform float radius;
    float hash(vec2 a){
      vec3 p=fract(a.xyx*vec3(.1073,.1131,.1099));
      p+=dot(p,p.yzx+31.17);return fract((p.x+p.y)*p.z);
    }
    float dust(vec2 xy,float scale){
      vec2 f=xy/scale,g=floor(f);
      vec2 q=(fract(f)-.16-.68*vec2(hash(g+.63),hash(g+53.)))*scale;
      float h=hash(g);
      return pow(h,7.)*exp(-dot(q,q)*mix(4.2,1.08,h));
    }
    void main(){
      vec2 px=uv*size;
      vec2 p=(px-center)*vec2(1.,-1.)/radius;
      float d=length(p),gap=max(0.,d-1.);
      vec3 sky=vec3(.008,.019,.041)+vec3(.012,.027,.055)*exp(-gap*2.);
      sky+=(.55*dust(px,28.)+.29*dust(px,12.))*vec3(.88,.94,1.);
      vec3 sun=normalize(vec3(-.80,.48,.54));
      float ray=.17+.83*smoothstep(-.4,.93,dot(normalize(vec3(p,.0001)),sun));
      sky+=ray*(vec3(.12,.42,.84)*exp(-gap*95.)+vec3(.055,.21,.47)*exp(-gap*16.));
      if(d>1.004){result=vec4(sky,1.);return;}
      vec3 n=vec3(p,sqrt(max(0.,1.-d*d)));
      vec3 q=normalize(east*n.x+north*n.y+eye*n.z);
      vec2 st=vec2(.5+atan(q.z,q.x)/6.283185307,.5-asin(clamp(q.y,-1.,1.))/3.141592654);
      float lod=max(0.,log2(490./radius)+1.18*(1.-n.z)-.3);
      vec3 tex=textureLod(land,st,lod).rgb,night=textureLod(lights,st,max(0.,lod-.55)).rgb;
      float light=dot(n,sun),day=smoothstep(-.24,.27,light);
      vec3 dark=night*vec3(1.35,1.3,1.31)+vec3(.005,.012,.033);
      dark+=vec3(1.,.65,.28)*smoothstep(.19,.76,night.r)*.48;
      float ocean=smoothstep(.024,.19,tex.b-tex.r);
      vec3 lit=tex*vec3(.93,1.03,1.14)*(.54+.58*max(0.,light));
      lit+=ocean*vec3(.01,.085,.14);
      float spec=pow(max(0.,dot(n,normalize(sun+vec3(0.,0.,1.)))),24.);
      lit+=ocean*spec*vec3(.27,.35,.38);
      vec3 c=mix(dark,lit,day);
      float fresnel=1.-n.z;
      c+=vec3(.115,.39,.78)*pow(fresnel,2.85)*(.24+.96*ray);
      c+=vec3(.42,.66,.79)*pow(fresnel,12.)*ray;
      result=vec4(mix(c,sky,smoothstep(1.-1./radius,1.+.75/radius,d)),1.);
    }`)
  gl.linkProgram(program)
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program))
  gl.useProgram(program)
  const u=Object.fromEntries(['size','center','radius','east','north','eye','land','lights'].map(k=>[k,gl.getUniformLocation(program,k)]))
  for(const [i,img] of [day,night].entries()){
    gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,gl.createTexture())
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR)
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img);gl.generateMipmap(gl.TEXTURE_2D)
    gl.uniform1i(i?u.lights:u.land,i)
  }
  return (w,h,x,y,r,basis)=>{
    gl.viewport(0,0,canvas.width,canvas.height)
    gl.uniform2f(u.size,w,h);gl.uniform2f(u.center,x,y);gl.uniform1f(u.radius,r)
    gl.uniform3fv(u.east,basis.right);gl.uniform3fv(u.north,basis.up);gl.uniform3fv(u.eye,basis.front)
    gl.drawArrays(gl.TRIANGLES,0,3)
  }
}

// Project the same geographic data in software when WebGL is unavailable.
function globeCPU(canvas,day){
  const ctx=canvas.getContext('2d'),tile=document.createElement('canvas'),c=tile.getContext('2d')
  tile.width=1536;tile.height=768;c.drawImage(day,0,0,1536,768)
  const tex=c.getImageData(0,0,1536,768).data
  const N=512
  tile.width=tile.height=N
  const image=c.createImageData(N,N),data=image.data
  return (w,h,x,y,r,{front:F,right:R,up:U})=>{
    for(let j=0;j<N;j++)for(let i=0;i<N;i++){
      const a=(i+.5)*2/N-1,b=1-(j+.5)*2/N,t=1-a*a-b*b
      if(t<=0)continue
      const z=Math.sqrt(t),lon=Math.atan2(a*R[2]+b*U[2]+z*F[2],a*R[0]+b*U[0]+z*F[0])
      const lat=Math.asin(Math.max(-1,Math.min(1,a*R[1]+b*U[1]+z*F[1])))
      const k=((Math.min(767,Math.floor(384-lat*768/Math.PI))*1536)+Math.floor(768+lon*768/Math.PI)%1536)*4
      const m=(j*N+i)*4,light=Math.max(.18,.48-.62*a+.36*b+.39*z),rim=(1-z)**3
      data[m]=tex[k]*light+20*rim;data[m+1]=tex[k+1]*light+95*rim
      data[m+2]=tex[k+2]*light+22+164*rim;data[m+3]=255
    }
    c.putImageData(image,0,0)
    ctx.setTransform(canvas.width/w,0,0,canvas.height/h,0,0)
    const g=ctx.createRadialGradient(x,y,r*.96,x,y,r*1.18)
    g.addColorStop(0,'#3785c2');g.addColorStop(.26,'#102c4c');g.addColorStop(1,'#030914')
    ctx.fillStyle=g;ctx.fillRect(0,0,w,h);ctx.drawImage(tile,x-r,y-r,2*r,2*r)
  }
}

function earthVoyage(root){
  let planet=root.querySelector('#planet'),render,raf=0,trip=null
  const day=root.querySelector('#earthDay'),night=root.querySelector('#earthNight')
  const overlay=root.querySelector('#route'),ctx=overlay.getContext('2d'),caption=root.querySelector('#arrival')
  const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v))
  const smooth=t=>{t=clamp(t);return t*t*(3-2*t)}
  const coord=v=>Math.abs(v.lat).toFixed(2)+'° '+(v.lat<0?'S':'N')+'　'+Math.abs(v.lon).toFixed(2)+'° '+(v.lon<0?'W':'E')
  function cancel(){
    if(raf)cancelAnimationFrame(raf)
    trip=null;raf=0;root.hidden=true
    document.querySelector('main').classList.remove('travelling')
  }
  function fallback(){
    const el=document.createElement('canvas');el.id='planet';planet.replaceWith(el);planet=el
    render=globeCPU(planet,day);planet.dataset.engine='canvas'
  }
  function setup(){
    if(render)return
    try{
      render=globeGPU(planet,day,night)
      planet.dataset.engine='webgl'
      planet.addEventListener('webglcontextlost',e=>{e.preventDefault();cancel();fallback()},{once:true})
    }catch{fallback()}
  }
  function go(source,target){
    const previous=trip?.pose
    const from=previous?.center??views[source]
    const to=views[target]
    cancel()
    if(document.hidden)return
    const path=globeRoute(from,to,previous?.right)
    const next={path,source:views[source],to,started:null,previous,duration:2400+360*path.angle/Math.PI}
    trip=next
    function launch(){
      if(trip!==next)return
      try{
        setup()
        root.hidden=false
        document.querySelector('main').classList.add('travelling')
        raf=requestAnimationFrame(tick)
      }catch{cancel()}
    }
    if(day.naturalWidth&&night.naturalWidth)launch()
    else Promise.all([day.decode(),night.decode()]).then(launch,()=>{if(trip===next)cancel()})
  }
  function tick(now){
    if(!trip)return
    trip.started??=now
    const t=clamp((now-trip.started)/trip.duration)
    if(t>=1)return cancel()
    try{paint(t)}catch(e){console.warn('Earth transition unavailable',e);cancel();return}
    raf=requestAnimationFrame(tick)
  }
  function paint(t){
    const {path,source,to,previous}=trip
    const w=root.clientWidth,h=root.clientHeight
    const mobile=w<810||w/h<1.13
    const scale=Math.min(devicePixelRatio||1,1.65,Math.sqrt(2100000/(w*h)))
    for(const c of [overlay,planet]){
      const pw=Math.max(1,Math.round(w*scale)),ph=Math.max(1,Math.round(h*scale))
      if(c.width!==pw||c.height!==ph){c.width=pw;c.height=ph}
    }
    const portrait=mobile&&h>w
    const bottom=portrait?document.querySelector('footer').getBoundingClientRect().top:h
    const x=mobile?w*.5:Math.min(w*.635,w*.5+242),y=portrait?bottom*.49:h*.46
    const radius=portrait?Math.max(44,Math.min(w*.425,bottom*.49-78)):Math.min(w*.246,h*.338)
    const out=(1-clamp(t/.26))**3,into=clamp((t-.745)/.255)**3
    const p=smooth((t-.115)/.669),basis=path.frame(p)
    const zoom=1+((previous?.zoom??3.65)-1)*out+2.6*into,r=radius*zoom
    const opacity=(1-(1-(previous?.opacity??0))*(1-smooth(t/.145)))*(1-smooth((t-.845)/.155))
    root.style.opacity=opacity
    const eye=basis.front
    const center={lat:Math.asin(clamp(eye[1],-1,1))*180/Math.PI,lon:Math.atan2(eye[2],eye[0])*180/Math.PI}
    trip.pose={center,right:basis.right,zoom,opacity}
    render(w,h,x,y,r,basis)
    ctx.setTransform(overlay.width/w,0,0,overlay.height/h,0,0)
    ctx.clearRect(0,0,w,h)
    const project=u=>{
      const [a,b,c]=basis.project(path.at(u))
      return {x:x+r*a,y:y-r*b,visible:c>0,z:c}
    }
    const pos=smooth((t-.17)/.57)
    function arc(end,color,width){
      let pen=false
      ctx.beginPath()
      for(let i=0;i<=100;i++){
        const point=project(end*i/100)
        if(point.visible){
          if(pen)ctx.lineTo(point.x,point.y)
          else ctx.moveTo(point.x,point.y)
        }
        pen=point.visible
      }
      ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke()
    }
    function dot(a,r,color){
      if(!a.visible)return
      ctx.fillStyle=color;ctx.beginPath();ctx.arc(a.x,a.y,r,0,Math.PI*2);ctx.fill()
    }
    ctx.lineCap='round';ctx.lineJoin='round'
    ctx.shadowBlur=5;ctx.shadowColor='#000a'
    arc(1,'rgba(255,246,218,.55)',1.2);arc(pos,'#ffda94',2)
    const a=project(0),b=project(1),head=project(pos)
    if(!previous)dot(a,3.3,'#fff7e7')
    dot(b,4.2,'#ffdc99')
    ctx.shadowColor='#ffbe71';ctx.shadowBlur=12;dot(head,4.4,'#fff9e9');ctx.shadowBlur=0
    const departing=t<.40,marker=departing?a:b,v=departing?source:to
    const show=marker.visible&&(!departing||!previous)?smooth((marker.z-.04)/.25)*smooth((Math.abs(t-.40)-.015)/.10):0
    caption.style.opacity=show
    if(show>0){
      if(caption.dataset.view!==v.photo){
        caption.dataset.view=v.photo
        caption.firstElementChild.textContent=v.country+' · '+v.place
        caption.lastElementChild.textContent=coord(v)
      }
      const cw=caption.offsetWidth,ch=caption.offsetHeight
      const left=portrait?(w-cw)/2:clamp(marker.x+(mobile?17:44),16,w-cw-28)
      // Put the callout on the other side of the line. Keep a steady
      // caption under the sphere when a portrait viewport has little width.
      const under=departing?path.frame(0).project(path.at(.12))[1]>0:path.frame(1).project(path.at(.88))[1]>0
      const top=portrait?Math.min(y+radius+24,bottom-ch-14):
        clamp(marker.y+(under?33:-ch-33),Math.max(62,h*.085),h*.74-ch)
      caption.style.left=left+'px';caption.style.top=top+'px'
      ctx.globalAlpha=show
      ctx.strokeStyle='#ffe2ad';ctx.lineWidth=1.15
      if(!portrait){
        const edge=under?top-6:top+ch+6
        ctx.beginPath();ctx.moveTo(marker.x,marker.y)
        ctx.lineTo(left+2,edge);ctx.lineTo(left+cw,edge);ctx.stroke()
      }
      ctx.beginPath();ctx.arc(marker.x,marker.y,9+3*Math.sin(11*t),0,Math.PI*2);ctx.stroke()
      ctx.globalAlpha=1
    }
  }
  document.addEventListener('visibilitychange',()=>{if(document.hidden)cancel()})
  return {go,cancel}
}
