const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const globeRoute=vm.runInNewContext(fs.readFileSync('src/globe.js','utf8')+';globeRoute')
const views=JSON.parse(fs.readFileSync('src/scenes.json'))
const dot=(a,b)=>a.map((v,i)=>v*b[i]).reduce((a,b)=>a+b,0)
function near(a,b){assert.ok(Math.abs(a-b)<1e-7, a+' != '+b)}
function vector(actual,expected){actual.forEach((v,i)=>near(v,expected[i]))}
function sphere(v){
 const a=v.lat*Math.PI/180,b=v.lon*Math.PI/180
 return [Math.cos(a)*Math.cos(b),Math.sin(a),Math.cos(a)*Math.sin(b)]
}
let routes=0,redirects=0
for(const a of views)for(const b of views){
 if(a===b)continue
 const path=globeRoute(a,b)
 vector(path.at(0),sphere(a));vector(path.at(1),sphere(b))
 vector(path.frame(0).project(sphere(a)),[0,0,1])
 vector(path.frame(1).project(sphere(b)),[0,0,1])
 for(let i=0;i<=20;i++){
  const {front,right,up}=path.frame(i/20)
  near(dot(front,front),1);near(dot(right,right),1);near(dot(up,up),1)
  near(dot(front,right),0);near(dot(front,up),0);near(dot(right,up),0)
  if(i===0||i===20)continue
  const pose={lat:Math.asin(front[1])*180/Math.PI,lon:Math.atan2(front[2],front[0])*180/Math.PI}
  for(const c of views){
    const change=globeRoute(pose,c,right)
    vector(change.frame(0).front,front)
    vector(change.frame(0).right,right)
    vector(change.frame(0).up,up)
    vector(change.frame(1).project(sphere(c)),[0,0,1])
    redirects++
  }
 }
 routes++
}
assert.equal(routes,views.length*(views.length-1))
assert.equal(redirects,routes*19*views.length)
console.log('PASS: '+routes+' routes, '+redirects+' redirects, geographic endpoints, continuity, orthogonal frames')
