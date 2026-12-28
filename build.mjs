import {readFileSync,writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const read = file => readFileSync(file,'utf8')
const encoded = file => readFileSync('media/'+file).toString('base64')
const views=JSON.parse(read('src/scenes.json'))
const data=Object.fromEntries(views.flatMap(v=>[v.base,v.audio]).map(k=>[k,encoded(k+'.m4a')]))
if(Object.keys(data).length!==views.length*2||views[0].base!=='rain')throw Error('Expected two unique tracks per scene')
if(views.some(v=>!v.place||!v.country||!(Math.abs(v.lat)<=90&&Math.abs(v.lon)<=180)))throw Error('Invalid destination')
const esc=value=>value.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;')
const shortcuts='1234567890-'
const thumbnails=views.map((v,i)=>
  `<button aria-label="${esc(v.name)}" aria-keyshortcuts="${shortcuts[i]}" aria-description="${i+1}/${views.length} ${esc(v.country+' · '+v.place)}" title="${esc(v.name+' · '+v.country+' '+v.place)} (${shortcuts[i]})" aria-pressed="${!i}"><img width="1672" height="941" style="object-position:${v.anchor*100}% 50%" src="data:image/jpeg;base64,${encoded(v.photo+'.jpg')}" alt="${esc(v.alt)}"${i?'':' fetchpriority="high"'}></button>`
).join('\n        ')
const css = ['src/player.css','tokens.css','base.css'].map(read)
const script = ['light','glass','weather','globe','audio','timer','player','plans'].map(s=>read('src/'+s+'.js')).join('\n')
const notices=['LICENSE','NOTICE.md','licenses/three-globe.txt'].map(read).join('\n').replaceAll('--','—')
const html = read('src/window.html')
  .replace('<!doctype html>',()=>'<!doctype html>\n<!--\n'+notices+'\n-->')
  .replace('EARTH_IMAGE',()=>encoded('earth.jpg')).replace('NIGHT_IMAGE',()=>encoded('night.jpg'))
  .replace('/* STYLE */',()=>css[0].replace('/* BASE */',()=>css.slice(1).join('\n')))
  .replace('<!-- WINDOWS -->',()=>thumbnails)
  .replace('/* CODE */',()=>"'use strict';\nconst views="+JSON.stringify(views).replaceAll('<','\\u003c')+";\nconst recordings="+JSON.stringify(data)+";\n"+script)
if(/<!-- WINDOWS -->|\/\* (STYLE|CODE|BASE) \*\//.test(html)||!html.includes('data:image/jpeg;base64,'))throw Error('Missing resource')
writeFileSync('雨窗.html',html)
console.log('雨窗.html', (Buffer.byteLength(html)/1048576).toFixed(2),'MiB')
