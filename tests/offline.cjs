// No browser or network required. Test the actual distributed file.
const fs=require('node:fs'),assert=require('node:assert/strict'),vm=require('node:vm')
const html=fs.readFileSync('雨窗.html','utf8')
const markup=html.slice(0,html.indexOf('<script>'))
const raw=html.split('<script>')[1].split('</script>')[0]
new vm.Script(raw)
const recordings=JSON.parse(raw.match(/^const recordings=(.*);/m)[1])
const views=JSON.parse(raw.match(/^const views=(.*);/m)[1])
const photos=Array.from(markup.matchAll(/data:image\/jpeg;base64,([A-Za-z0-9+/=]+)/g),r=>r[1])
const images=['earth','night',...views.map(v=>v.photo)]
assert.deepEqual(views,JSON.parse(fs.readFileSync('src/scenes.json')))
assert.equal(photos.length,images.length)
assert.equal(Object.keys(recordings).length,views.length*2)
assert.equal(new Set(views.map(v=>v.effect)).size,views.length)
assert.equal(new Set(views.map(v=>v.place)).size,views.length)
for(const key of views.flatMap(v=>[v.base,v.audio])){
  assert.ok(fs.readFileSync('media/'+key+'.m4a').equals(Buffer.from(recordings[key],'base64')),key)
}
for(const key of images)assert.ok(photos.includes(fs.readFileSync('media/'+key+'.jpg').toString('base64')),key)
assert.ok(!/(?:src|href)=["'](?:https?:|\.\.?\/|file:)/.test(markup))
assert.ok(!/\b(?:fetch|XMLHttpRequest|WebSocket)\s*\(/.test(raw))
for(const license of ['LICENSE','licenses/three-globe.txt'])assert.ok(html.includes(fs.readFileSync(license,'utf8')))
console.log('PASS: single HTML, exact match for '+photos.length+' JPEGs and '+Object.keys(recordings).length+' audio tracks, '+views.length+' unique destinations, licenses and no external requests')
