import {createHash,randomUUID} from 'node:crypto'
import {lstatSync,mkdirSync,readdirSync,readFileSync,renameSync,unlinkSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {DatabaseSync} from 'node:sqlite'

const audioName=/^clip-[0-9a-f-]{36}\.wav$/
const checksum=wav=>createHash('sha256').update(wav).digest('hex')

// Only opaque synthesis keys, course IDs, and audio metadata belong here.
// Sizes are decimal bytes. The target is consulted only after crossing the limit.
export function openSpeechCache(directory,{limit=500_000_000,target=300_000_000}={}){
  if(!Number.isSafeInteger(limit)||!Number.isSafeInteger(target)||target<0||limit<=target)
    throw RangeError('Expected 0 <= target < limit in bytes.')
  mkdirSync(directory,{recursive:true,mode:0o700})
  const db=new DatabaseSync(join(directory,'speech.sqlite'))

  function valid(row){
    if(!row||!audioName.test(row.file))return false
    try{
      const stat=lstatSync(join(directory,row.file))
      return stat.isFile()&&stat.size===row.bytes
    }catch{return false}
  }
  function remove(file){
    if(!audioName.test(file)&&!(file.endsWith('.tmp')&&audioName.test(file.slice(0,-4))))return
    try{unlinkSync(join(directory,file))}catch{/* A missing file is already clean. Retry other orphans at startup. */}
  }

  // Serialize publishers, readers and startup recovery across companions. Every
  // refresh gets a fresh filename. A failed transaction leaves the old file live.
  function atomic(work){
    const retired=[]
    let pending
    db.exec('BEGIN IMMEDIATE')
    try{
      const result=work({
        retire(rows){for(const {file} of rows)retired.push(file)},
        publish(file,data){
          pending=file
          writeFileSync(join(directory,file+'.tmp'),data,{flag:'wx',mode:0o600,flush:true})
          renameSync(join(directory,file+'.tmp'),join(directory,file))
        }
      })
      db.exec('COMMIT')
      for(const file of retired)remove(file)
      return result
    }catch(error){
      db.exec('ROLLBACK')
      if(pending){remove(pending+'.tmp');remove(pending)}
      throw error
    }
  }

  try{
    db.exec(`
      PRAGMA busy_timeout=3000;
      PRAGMA foreign_keys=ON;
      CREATE TABLE IF NOT EXISTS settings(id INTEGER PRIMARY KEY, enabled INTEGER);
      INSERT OR IGNORE INTO settings(id,enabled) VALUES(1,1);
      CREATE TABLE IF NOT EXISTS clips(
        key TEXT PRIMARY KEY, file TEXT UNIQUE, digest TEXT, bytes INTEGER, touched INTEGER UNIQUE
      );
      CREATE TABLE IF NOT EXISTS refs(
        key TEXT REFERENCES clips ON DELETE CASCADE, course TEXT, PRIMARY KEY(key,course)
      );
      CREATE INDEX IF NOT EXISTS by_course ON refs(course);
      CREATE TABLE IF NOT EXISTS pins(course TEXT PRIMARY KEY);
      CREATE VIEW IF NOT EXISTS inventory AS
        SELECT clips.*, EXISTS(SELECT 1 FROM refs JOIN pins USING(course) WHERE refs.key=clips.key) AS pinned
        FROM clips;
    `)
    atomic(()=>{
      const live=new Set()
      for(const row of db.prepare('SELECT key,file,bytes FROM clips').all()){
        if(valid(row))live.add(row.file)
        else db.prepare('DELETE FROM clips WHERE key=?').run(row.key)
      }
      for(const file of readdirSync(directory))if(!live.has(file))remove(file)
    })
  }catch(error){db.close();throw error}

  const settings=db.prepare('SELECT enabled FROM settings WHERE id=1')
  const find=db.prepare('SELECT * FROM inventory WHERE key=?')
  const linked=db.prepare('INSERT OR IGNORE INTO refs(key,course) VALUES(?,?)')
  const next=db.prepare('SELECT coalesce(max(touched),0)+1 AS n FROM clips')
  const totals=db.prepare(`SELECT count(*) AS count,coalesce(sum(bytes),0) AS bytes,
    coalesce(sum(bytes*pinned),0) AS protected FROM inventory`)
  const drop=db.prepare('DELETE FROM clips WHERE key=? RETURNING file')
  const isPinned=db.prepare('SELECT 1 FROM pins WHERE course=?')

  function has(key){
    return !!settings.get().enabled&&valid(find.get(key))
  }
  function get(key,course){
    return atomic(tx=>{
      if(!settings.get().enabled)return null
      const row=find.get(key)
      if(!row)return null
      let data
      if(valid(row)){
        try{data=readFileSync(join(directory,row.file))}catch{/* Treat a lost file as a miss. */}
      }
      if(!data||checksum(data)!==row.digest){
        tx.retire(drop.all(key))
        return null
      }
      db.prepare('UPDATE clips SET touched=? WHERE key=?').run(next.get().n,key)
      linked.run(key,course)
      return data
    })
  }

  function put(key,course,wav){
    if(!/^[a-f0-9]{64}$/.test(key)||!Buffer.isBuffer(wav)||!wav.length||wav.length>limit)return false
    return atomic(tx=>{
      if(!settings.get().enabled)return false
      const previous=find.get(key)
      const before=totals.get()
      const reserved=before.protected-(previous?.pinned?previous.bytes:0)
      // If the new clip cannot fit even after evicting all other unpinned
      // clips, keep the existing files and allow a future smaller write.
      if(reserved+wav.length>limit)return false
      const file='clip-'+randomUUID()+'.wav'
      // UPSERT keeps course associations intact on an explicit voice refresh.
      db.prepare(`INSERT INTO clips VALUES(?,?,?,?,?)
        ON CONFLICT(key) DO UPDATE SET file=excluded.file,digest=excluded.digest,
          bytes=excluded.bytes,touched=excluded.touched`).run(key,file,checksum(wav),wav.length,next.get().n)
      linked.run(key,course)
      if(previous)tx.retire([previous])
      let bytes=before.bytes-(previous?.bytes||0)+wav.length
      if(bytes>limit){
        // Preserve the paid replacement on refresh. If pinned files alone
        // exceed the target, keep the newest clip within the hard limit.
        for(const row of db.prepare('SELECT key,bytes FROM inventory WHERE pinned=0 ORDER BY touched').all()){
          if(row.key===key&&(previous||reserved>=target))continue
          tx.retire(drop.all(row.key))
          bytes-=row.bytes
          if(bytes<=target)break
        }
        if(!find.get(key))return false
      }
      tx.publish(file,wav)
      return true
    })
  }

  function status(course){
    return atomic(()=>{
      const {enabled}=settings.get()
      const all=totals.get()
      const local=db.prepare(`SELECT count(*) AS count,coalesce(sum(bytes),0) AS bytes
        FROM clips JOIN refs USING(key) WHERE course=?`).get(course)
      return {enabled:!!enabled,bytes:all.bytes,count:all.count,limit,target,pinned:!!isPinned.get(course),
        courseBytes:local.bytes,courseCount:local.count,blocked:all.protected>=limit}
    })
  }
  function setEnabled(value){
    db.prepare('UPDATE settings SET enabled=? WHERE id=1').run(value?1:0)
  }
  function setPinned(course,value){
    if(value)db.prepare('INSERT OR IGNORE INTO pins VALUES(?)').run(course)
    else db.prepare('DELETE FROM pins WHERE course=?').run(course)
  }
  function clear(course){
    atomic(tx=>{
      if(course===undefined)tx.retire(db.prepare('DELETE FROM clips RETURNING file').all())
      else{
        db.prepare('DELETE FROM refs WHERE course=?').run(course)
        tx.retire(db.prepare('DELETE FROM clips WHERE NOT EXISTS(SELECT 1 FROM refs WHERE refs.key=clips.key) RETURNING file').all())
      }
    })
  }
  return {get,has,put,status,setEnabled,setPinned,clear,close:()=>db.close()}
}
