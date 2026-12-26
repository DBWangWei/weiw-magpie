// One native executable per helper revision and CPU, shared by installed lessons.
// Keep compiler output and private replies away from terminal and server logs.
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {createHash,randomUUID} from 'node:crypto'
import {chmod,lstat,mkdir,readFile,rename,rm} from 'node:fs/promises'
import {homedir,tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'

const run=promisify(execFile)
const source=fileURLToPath(new URL('./MagpieKeychain.swift',import.meta.url))
const operations=new Set(['load','unlock','edit','remove','status'])

async function executable(env){
  const revision=createHash('sha256').update(await readFile(source)).digest('hex').slice(0,20)
  const dir=join(homedir(),'Library','Application Support','weiw-magpie','native',process.arch+'-'+revision)
  await mkdir(dir,{recursive:true,mode:0o700})
  const folder=await lstat(dir)
  if(!folder.isDirectory()||folder.uid!==process.getuid()||(folder.mode&0o077))throw Error('Unsafe helper directory')
  const file=join(dir,'MagpieKeychain')
  const existing=await lstat(file).catch(e=>{if(e.code!=='ENOENT')throw e})
  if(existing){
    if(!existing.isFile()||existing.uid!==process.getuid()||(existing.mode&0o077))throw Error('Unsafe helper executable')
    return file
  }
  const pending=join(dir,randomUUID())
  try{
    // Check before invoking the compiler shim, which can otherwise prompt for installation.
    await run('/usr/bin/xcode-select',['--print-path'],{env,timeout:5000})
    await run('/usr/bin/swiftc',['-module-name','MagpieKeychain',source,'-o',pending],{env,timeout:120000})
    await chmod(pending,0o700)
    await rename(pending,file)
    return file
  }finally{await rm(pending,{force:true})}
}

export async function macKeychain(){
  if(process.platform!=='darwin')return null
  const env={PATH:'/usr/bin:/bin:/usr/sbin:/sbin',HOME:homedir(),TMPDIR:tmpdir()}
  let file
  try{file=await executable(env)}
  catch{return null}
  return async function invoke(command,signal){
    if(!operations.has(command))return {status:'error'}
    try{
      // execFile creates a private pipe. No shell, secret arguments or inherited key.
      const {stdout}=await run(file,[command],{env,signal,maxBuffer:32768,
        timeout:command==='load'||command==='status'?10000:300000})
      return JSON.parse(stdout)
    }catch{return {status:signal?.aborted?'cancelled':'error'}}
  }
}
