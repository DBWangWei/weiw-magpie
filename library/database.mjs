import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {tables,empty,transition,validate,packageOf} from '../src/flashcards/model.mjs'
import {course} from '../src/flashcards/course.mjs'

// The DB is private to the broker. Browser and server share validation rules.
// Insert new records only. Corrections are explicit entries in the decision log.
export function openLibrary(filename){
  const db=new DatabaseSync(filename)
  function atomic(fn){
    db.exec('BEGIN IMMEDIATE')
    try{ const value=fn();db.exec('COMMIT');return value }
    catch(error){db.exec('ROLLBACK');throw error}
  }
  function read(){
    const state=empty()
    state.version=db.prepare('SELECT revision FROM version').get().revision
    for(const key of tables)
      state[key]=db.prepare('SELECT data FROM '+key+' ORDER BY rowid').all().map(r=>JSON.parse(r.data))
    return state
  }
  function apply(version,cmd){
    return atomic(()=>{
      const before=read()
      if(before.version!==version)throw Object.assign(Error('Library changed. Reopen the panel to refresh before saving.'),{status:409})
      const next=transition(before,cmd)
      const active=new Set(next.edges.map(e=>e.id))
      for(const old of before.edges)
        if(!active.has(old.id))db.prepare('DELETE FROM edges WHERE id=?').run(old.id)
      for(const key of tables){
        const old=new Map(before[key].map(r=>[r.id,r]))
        const insert=db.prepare('INSERT INTO '+key+'(id,data) VALUES(?,?)')
        for(const row of next[key]){
          if(old.has(row.id)){
            if(key==='cards'&&old.get(row.id).archived!==row.archived)
              db.prepare('UPDATE cards SET data=? WHERE id=?').run(JSON.stringify(row),row.id)
            continue
          }
          insert.run(row.id,JSON.stringify(row))
          if(key==='concepts'){
            const alias=db.prepare('INSERT OR IGNORE INTO aliases VALUES(?,?)')
            for(const label of [row.name,...row.aliases])alias.run(row.id,label)
          }
        }
      }
      db.prepare('UPDATE version SET revision=?').run(next.version)
      return next
    })
  }
  try{
    db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=3000;')
    const v=db.prepare('PRAGMA user_version').get().user_version
    if(!v)atomic(()=>db.exec(readFileSync(new URL('./schema.sql',import.meta.url),'utf8')))
    else if(v!==1)throw Error('Unsupported library format. Please update the companion.')
    const initial=validate(read())
    if(!initial.courses.some(c=>c.id===course.id))
      apply(initial.version,{type:'import',data:packageOf(course)})
  }catch(e){db.close();throw e}
  return {read,apply,close:()=>db.close()}
}
