import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs'
import {join, resolve} from 'node:path'
import {buildSync} from 'esbuild'
import katex from 'katex'
import {makeSlides} from './slides.mjs'
import lesson from './lesson.mjs'
import advanced from './advanced.mjs'
import narration from './narration.mjs'

const args=process.argv.slice(2)
if(args.length && (args.length!==2 || args[0]!=='--audio' || !args[1]))
  throw Error('Usage: npm run build [-- --audio directory]')
const audioDir=args.length ? resolve(args[1]) : null
process.chdir(import.meta.dirname)
const read=path=>readFileSync(path,'utf8')
const encode=path=>readFileSync(path).toString('base64')
const combine=names=>names.map(read).join('\n')

// Resolve the complete font set locally. The reader, including its mathematical
// typesetting, can then run from a file URL with no network access.
function font(name, family, style='normal'){
  const path=`../node_modules/@fontsource-variable/${name}/files/${name}-latin-wght-${style}.woff2`
  return `@font-face{font-family:${family};font-weight:200 800;font-style:${style};font-display:swap;src:url(data:font/woff2;base64,${encode(path)}) format("woff2")}`
}
const mathDir='../node_modules/katex/dist/'
const math=read(mathDir+'katex.min.css').replace(/src:url\((fonts\/[^)]+\.woff2)\)[^}]+/g,
  (_,path)=>`src:url(data:font/woff2;base64,${encode(mathDir+path)}) format("woff2")`)
if(math.includes('url(fonts/'))throw Error('Unembedded KaTeX fonts')
const commonCSS=[font('dm-sans','DM'),font('newsreader','NR'),font('newsreader','NR','italic'),math].join('\n')
const license='<!--\n'+['katex','@fontsource-variable/dm-sans','@fontsource-variable/newsreader']
  .map(name=>name+'\n'+read('../node_modules/'+name+'/LICENSE')).join('\n\n')+'\n-->'
const typeset=s=>s.replace(/\$([^$]+)\$/g,(_,formula)=>katex.renderToString(formula,{throwOnError:true,strict:'error'}))

// A cue is the single point of correspondence between a passage, the slide
// region it explains and the two spoken scripts. Reject partial lessons.
const {slides,script,targets}=makeSlides(lesson)
const cues=[], extras=[]
const pages=lesson.map(page=>{
  const {id}=page, mapped=targets[id]
  if(!slides[id] || mapped?.steps.length!==page.steps.length || mapped?.tabs.length!==advanced[id]?.length ||
    narration[id]?.length!==page.steps.length)throw Error('Missing page material for '+id)
  const steps=page.steps.map(([label,...passages],step)=>{
    const speech=narration[id][step]
    if(mapped.steps[step].length!==passages.length || speech.length!==passages.length)
      throw Error('Cue count mismatch on '+id+' step '+step)
    const first=cues.length
    const spans=passages.map((p,i)=>{
      const [say,zh]=speech[i], target=mapped.steps[step][i]
      if(!say || !zh || !target)throw Error('Missing speech or highlight on '+id+' step '+step)
      const n=cues.push({id,step,target,say,zh})-1
      return `<span class="cue" role="button" tabindex="0" data-cue="${n}" title="Listen from here">${typeset(p)}</span>`
    })
    return {label,first,spans}
  })
  const tabs=advanced[id].map((t,j)=>{
    const {lines,linesZh}=t,firstExtra=extras.length
    if(mapped.tabs[j].length!==lines.length || linesZh.length!==lines.length || lines.length!==t.html.split('<p>').length-1)
      throw Error('Advanced narration mismatch on '+id+' tab '+j)
    extras.push(...linesZh)
    return {...t,html:typeset(t.html),targets:mapped.tabs[j],firstExtra}
  })
  return {...page,steps,tabs}
})

// Speech synthesis drives highlights by utterance events. Only the displayed
// seek bar needs estimates. Recorded tracks supply exact cue boundaries.
function timeline(lang){
  const times=[0]
  if(!audioDir){
    for(const {say,zh} of cues){
      const seconds=lang==='en' ? say.split(/\s+/).length/2.6 : [...zh].length/4
      times.push(Math.round((times.at(-1)+Math.max(seconds,2.5))*100)/100)
    }
    return times
  }
  const track=JSON.parse(read(join(audioDir,lang+'.json')))
  if(track.length!==cues.length+1 || track[0]!==0 || track.some((t,i)=>!Number.isFinite(t)||(i&&t<=track[i-1])))
    throw Error('Invalid timing data for '+lang)
  return track
}
const times=timeline('en'),timesZh=timeline('zh')
const recording=lang=>audioDir ? `src="data:audio/mpeg;base64,${encode(join(audioDir,lang+'.mp3'))}"` : ''
const extraMp3=JSON.stringify(audioDir ? extras.map((_,i)=>{
  const path=join(audioDir,'extra-'+i+'.mp3')
  return existsSync(path) ? encode(path) : null
}) : [])
const data=JSON.stringify({pages,cues,slides,slideCSS:read('demo.css'),times,timesZh,hasRecordings:!!audioDir}).replaceAll('<','\\u003c')

const flash=buildSync({absWorkingDir:import.meta.dirname,entryPoints:['flashcards/plugin.mjs'],bundle:true,write:false,format:'iife',target:'es2022',charset:'utf8'}).outputFiles[0].text
const workspace=combine(['workspace.js','search.js','themes.js','study.js','notes.js'])
const player=[
  read('speech-player.js'),
  read('reader.js').replace('/* workspace */',()=>workspace),
  combine(['flashcards/host.js','plugins.js','pomodoro.js','speech-account.js','speech-settings.js','settings.js','activity.js','awards.js','medal.js','progress.js']),
  ';'+flash
].join('\n')
const css=combine(['style.css','workspace.css','study.css','annotations.css','plugins.css','settings.css','progress.css','flashcards/style.css'])
const fields={commonCSS,css,themes:combine(['themes.css','about.css','speech-account.css','speech-settings.css']),script,data,player,license,
  // Show 0.1 for a .0 release and keep later patch or prerelease numbers intact.
  version:JSON.parse(read('../package.json')).version.replace(/^(\d+\.\d+)\.0$/, '$1'),
  icon:encode('../assets/magpie-icon.png'),favicon:encode('../assets/magpie-48.png'),
  mp3:recording('en'),zhMp3:recording('zh'),extraMp3}
const html=read('shell.html').replace(/@@(\w+)@@/g,(_,key)=>{
  if(!Object.hasOwn(fields,key))throw Error('Unknown template field '+key)
  return fields[key]
})
// Keep optional local recordings out of the tracked demo.
const output=audioDir ? 'dist/magpie.html' : 'index.html'
if(audioDir)mkdirSync('../dist',{recursive:true})
writeFileSync('../'+output,html)
console.log(`${output} · ${pages.length} slides · ${cues.length} bilingual cues · ${(Buffer.byteLength(html)/1e6).toFixed(2)} MB`)
