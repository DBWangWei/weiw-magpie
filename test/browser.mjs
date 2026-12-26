import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'

const root=fileURLToPath(new URL('../',import.meta.url))
const scripts=[
  'test/reader-browser.mjs',
  'test/speech-browser.mjs',
  'test/account-browser.mjs',
  'test/speech-cache-browser.mjs',
  'test/about-browser.mjs',
  'test/annotation-browser.mjs',
  'test/margin-browser.mjs',
  'test/plugin-browser.mjs',
  'test/progress-browser.mjs',
  'flash-tests/browser.mjs',
  'flash-tests/workflows.mjs'
]
for(const file of scripts){
  execFileSync(process.execPath,[file],{cwd:root,stdio:'inherit'})
  if(file==='test/margin-browser.mjs')
    execFileSync(process.execPath,[file,'index.html','webkit'],{cwd:root,stdio:'inherit'})
}
