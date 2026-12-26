import {createServer} from 'node:http'
import {randomUUID} from 'node:crypto'
import {readFileSync,mkdirSync} from 'node:fs'
import {homedir} from 'node:os'
import {dirname,join,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {openLibrary} from './database.mjs'
import * as doubao from './doubao.mjs'
import {speechEndpoint} from './speech.mjs'
import {openSpeechCache} from './speech-cache.mjs'
import {createSpeechAccount} from './speech-account.mjs'

// Serve one installed reader and its local library and voice controls. No file
// browser, script upload, cross-origin requests or SQL from the renderer.
export function companion({reader,filename,speech=doubao,cacheDir=filename===':memory:'?null:join(dirname(filename),'speech-cache')}){
  const token=randomUUID()
  const original=readFileSync(reader,'utf8')
  if(!original.includes('name="reader-library" content=""'))throw Error('This reader needs the flashcards extension.')
  const html=original.replace('name="reader-library" content=""','name="reader-library" content="'+token+'"')
  const library=openLibrary(filename)
  let cache
  if(cacheDir){
    try{cache=openSpeechCache(cacheDir)}
    catch{console.warn('Speech cache unavailable. Reading and uncached previews still work.')}
  }
  const handleSpeech=speechEndpoint(speech,original,cache)
  const server=createServer(async(req,res)=>{
    const host='127.0.0.1:'+server.address().port
    const reply=(status,data)=>{
      res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'})
      res.end(JSON.stringify(data))
    }
    res.setHeader('Cache-Control','no-store')
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('Referrer-Policy','no-referrer')
    res.setHeader('Content-Security-Policy',"frame-ancestors 'none'; object-src 'none'; base-uri 'none'; connect-src 'self'")
    if(req.headers.host!==host)return reply(403,{error:'Local requests only'})
    if(req.url==='/'&&req.method==='GET'){
      res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'})
      return res.end(html)
    }
    const voice=req.url==='/api/speech'
    if(!voice&&req.url!=='/api/library')return reply(404,{error:'Unknown endpoint'})
    if(req.headers['x-reader-library']!==token||req.headers['sec-fetch-site']==='cross-site')
      return reply(403,{error:'Restarted library. Reload the reader.'})
    if(req.method==='GET')return reply(200,voice?handleSpeech.info():library.read())
    if(req.method!=='POST'||req.headers.origin!=='http://'+host||req.headers['content-type']!=='application/json')
      return reply(403,{error:'Expected a local reader command'})
    try{
      const chunks=[]
      let length=0
      for await(const chunk of req){
        length+=chunk.length
        if(voice&&length>2048)return reply(413,{error:'Speech command too large'})
        if(length>16*1024*1024)return reply(413,{error:'Import exceeds 16 MiB'})
        chunks.push(chunk)
      }
      let input
      try{input=JSON.parse(Buffer.concat(chunks))}
      catch{return reply(400,{error:'Invalid JSON command'})}
      if(voice)return await handleSpeech(input,res,reply)
      const {version,command}=input
      reply(200,library.apply(version,command))
    }catch(e){reply(e.status||400,{error:e.message})}
  })
  server.once('close',()=>{library.close();cache?.close()})
  return server
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  process.umask(0o077)
  const root=process.env.MAGPIE_DATA_DIR||join(homedir(),'.weiw-magpie')
  mkdirSync(root,{recursive:true,mode:0o700})
  const here=dirname(fileURLToPath(import.meta.url))
  const reader=join(here,'..','index.html')
  const cacheDir=join(process.env.MAGPIE_DATA_DIR||join(homedir(),'.weiw-magpie'),'speech-cache')
  const speech=await createSpeechAccount()
  const server=companion({reader,filename:join(root,'learning.sqlite'),cacheDir,speech})
  const port=Number(process.env.MAGPIE_PORT||45732)
  server.once('error',e=>{
    console.error(e.code==='EADDRINUSE'?'Port '+port+' is busy. If the library is open, use its existing window.':e.message)
    server.close()
    process.exitCode=1
  })
  server.listen(port,'127.0.0.1',async()=>{
    const url='http://127.0.0.1:'+server.address().port+'/'
    console.log('Magpie learning library • '+url+'\nKeep this window open while studying. Press Control-C to stop.')
    if(process.argv.includes('--open')&&process.platform==='darwin'){
      const {spawn}=await import('node:child_process')
      const env={...process.env}
      delete env.DOUBAO_SPEECH_API_KEY
      delete env.DOUBAO_TEST_AUDIO_URL
      spawn('/usr/bin/open',[url],{stdio:'ignore',env}).on('error',()=>console.log('Open '+url+' in your browser.'))
    }
  })
  for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>server.close())
}
