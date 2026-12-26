import assert from 'node:assert/strict'
import {test} from 'node:test'
import {mkdtempSync,readdirSync,readFileSync,rmSync,unlinkSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {openSpeechCache} from '../library/speech-cache.mjs'
import {wave} from '../library/speech.mjs'

const key=n=>n.toString(16).padStart(64,'0')
const clip=(n,length=100)=>wave(Buffer.alloc(length-44,n))
const a='demo-A',b='demo-B'
const limits={limit:500,target:300}
function fixture(t){
  const dir=mkdtempSync(join(tmpdir(),'magpie-audio-'))
  const stores=[]
  t.after(()=>{
    stores.forEach(s=>s.close())
    rmSync(dir,{recursive:true,force:true})
  })
  function open(options=limits){
    const store=openSpeechCache(dir,options)
    stores.push(store)
    return store
  }
  function restart(){
    stores.pop().close()
    return open()
  }
  const files=()=>readdirSync(dir).filter(f=>f.endsWith('.wav')).map(f=>join(dir,f))
  return {dir,open,restart,files}
}

test('defaults are 500 MB and 300 MB. Bad keys, empty audio and oversize clips are skipped',t=>{
  const {open,files}=fixture(t)
  const db=open({})
  assert.deepEqual(db.status(a),{enabled:true,count:0,bytes:0,limit:500_000_000,target:300_000_000,
    pinned:false,courseCount:0,courseBytes:0,blocked:false})
  assert.equal(db.put('../outside',a,clip(1)),false)
  assert.equal(db.put(key(1),a,Buffer.alloc(0)),false)
  assert.equal(open().put(key(2),a,clip(2,502)),false)
  assert.equal(files().length,0)
})

test('multiple companions share references, pins, refreshes and explicit course clearing',t=>{
  const {open,files}=fixture(t)
  const first=open(),second=open()
  first.setPinned(a,true)
  assert.ok(second.status(a).pinned)
  assert.ok(first.put(key(1),a,clip(1)))
  assert.deepEqual(second.get(key(1),b),clip(1))
  assert.ok(second.put(key(1),b,clip(3,120)))
  assert.equal(first.status(a).courseBytes,120)
  assert.equal(second.status(b).bytes,120)
  assert.equal(files().length,1)
  assert.deepEqual(readFileSync(files()[0]),clip(3,120))
  assert.ok(first.put(key(2),a,clip(2)))
  first.clear(a)
  assert.equal(first.status(a).courseCount,0)
  assert.equal(second.status(b).courseCount,1)
  assert.equal(files().length,1)
  assert.deepEqual(second.get(key(1),b),clip(3,120))
  assert.equal(second.get(key(2),b),null)
  first.clear()
  assert.equal(files().length,0)
  assert.equal(second.status(a).pinned,true)
  assert.equal(second.status(b).count,0)
})

test('disabling survives restart, bypasses both reads and writes, and retains prior data',t=>{
  const {open,restart,files}=fixture(t)
  const db=open()
  db.setPinned(a,true)
  db.put(key(1),a,clip(1))
  db.setEnabled(false)
  const next=restart()
  assert.equal(next.status(a).enabled,false)
  assert.equal(next.status(a).pinned,true)
  assert.equal(next.has(key(1)),false)
  assert.equal(next.get(key(1),b),null)
  assert.equal(next.status(b).courseCount,0)
  assert.equal(next.put(key(1),a,clip(2)),false)
  assert.equal(next.put(key(2),a,clip(2)),false)
  assert.equal(files().length,1)
  next.setEnabled(true)
  assert.deepEqual(next.get(key(1),a),clip(1))
})

test('LRU triggers only above the limit, touches actual hits and ignores availability probes',t=>{
  const {open,restart,files}=fixture(t)
  let db=open()
  for(let n=1;n<=5;n++)assert.ok(db.put(key(n),a,clip(n)))
  assert.equal(db.status(a).bytes,500)
  assert.deepEqual(db.get(key(1),b),clip(1))
  assert.ok(db.has(key(2)))
  db=restart()
  assert.ok(db.put(key(6),a,clip(6)))
  assert.equal(db.status(a).bytes,300)
  assert.equal(files().length,3)
  assert.deepEqual([1,2,3,4,5,6].filter(n=>db.has(key(n))),[1,5,6])
})

test('one pinned course protects a shared key once. Unpinning restores normal eviction',t=>{
  const {open}=fixture(t)
  const db=open()
  db.setPinned(a,true)
  db.put(key(1),a,clip(1))
  db.get(key(1),b)
  for(let n=2;n<=6;n++)db.put(key(n),b,clip(n))
  assert.equal(db.status(b).bytes,300)
  assert.deepEqual([1,2,3,4,5,6].filter(n=>db.has(key(n))),[1,5,6])
  db.setPinned(a,false)
  for(let n=7;n<=9;n++)db.put(key(n),b,clip(n))
  assert.equal(db.has(key(1)),false)
  assert.equal(db.status(b).bytes,300)
})

test('pinned capacity never overflows and does not destroy a previous good clip on refresh',t=>{
  const {open,files}=fixture(t)
  const db=open()
  db.setPinned(a,true)
  db.put(key(1),a,clip(1,300))
  db.put(key(2),a,clip(2,200))
  assert.equal(db.status(b).blocked,true)
  assert.equal(db.put(key(3),a,clip(3)),false)
  assert.equal(db.put(key(3),b,clip(3)),false)
  assert.equal(db.put(key(2),b,clip(4,202)),false)
  assert.deepEqual(db.get(key(2),b),clip(2,200))
  assert.equal(db.status(b).bytes,500)
  assert.equal(files().length,2)
  db.setPinned(a,false)
  assert.equal(db.status(b).blocked,false)
  assert.ok(db.put(key(3),b,clip(3)))
  assert.equal(db.status(b).bytes,300)
})

test('missing and same-length corrupt clips are misses. Startup only cleans owned files',t=>{
  const {dir,open,restart,files}=fixture(t)
  let db=open()
  db.put(key(1),a,clip(1))
  writeFileSync(files()[0],clip(3))
  assert.equal(db.get(key(1),a),null)
  assert.equal(files().length,0)
  db.put(key(1),a,clip(1))
  unlinkSync(files()[0])
  assert.equal(db.has(key(1)),false)
  assert.equal(db.get(key(1),a),null)
  db.put(key(2),a,clip(2))
  writeFileSync(files()[0],clip(2).subarray(0,40))
  const orphan=join(dir,'clip-00000000-0000-0000-0000-000000000000.wav')
  const keep=join(dir,'other.wav')
  for(const file of [orphan,orphan+'.tmp',keep])writeFileSync(file,clip(9))
  db=restart()
  assert.equal(db.status(a).count,0)
  assert.deepEqual(files(),[keep])
  assert.equal(readdirSync(dir).some(file=>file.endsWith('.tmp')),false)
})

test('a partial pin over target preserves a paid replacement and permits smaller writes',t=>{
  const {open,files}=fixture(t)
  const db=open()
  db.setPinned(a,true)
  assert.ok(db.put(key(1),a,clip(1,326)))
  assert.ok(db.put(key(2),b,clip(2,70)))
  assert.ok(db.put(key(3),b,clip(3,100)))
  assert.ok(db.put(key(2),b,clip(4,80)))
  assert.deepEqual(db.get(key(2),b),clip(4,80))
  assert.equal(db.get(key(3),b),null)
  assert.equal(db.status(b).bytes,406)
  assert.equal(db.status(b).blocked,false)
  assert.equal(db.put(key(2),b,clip(5,180)),false)
  assert.deepEqual(db.get(key(2),b),clip(4,80))
  assert.ok(db.put(key(6),b,clip(6,60)))
  assert.equal(files().length,3)
})

test('a missing pinned file releases capacity on read or startup',t=>{
  const {open,files,restart}=fixture(t)
  const db=open()
  db.setPinned(a,true)
  assert.ok(db.put(key(1),a,clip(1,500)))
  assert.equal(db.status(a).blocked,true)
  unlinkSync(files()[0])
  assert.equal(db.get(key(1),a),null)
  assert.equal(db.status(a).blocked,false)
  assert.ok(db.put(key(1),a,clip(1,500)))
  unlinkSync(files()[0])
  const repaired=restart()
  assert.equal(repaired.status(a).blocked,false)
  assert.ok(repaired.put(key(1),a,clip(1)))
})

test('a pin above the trim target still allows the newest file to fit under the cap',t=>{
  const db=fixture(t).open()
  db.setPinned(a,true)
  assert.ok(db.put(key(1),a,clip(1,330)))
  assert.ok(db.put(key(2),b,clip(2,160)))
  assert.ok(db.put(key(3),b,clip(3,60)))
  assert.equal(db.has(key(2)),false)
  assert.deepEqual(db.get(key(3),b),clip(3,60))
  assert.equal(db.status(a).bytes,390)
})
