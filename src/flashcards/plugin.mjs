import {course} from './course.mjs'
import workshop from '../../library/search-workshop.json'
import {connect} from './storage.mjs'
import {merge} from './model.mjs'
import {candidates} from './graph.mjs'
import {unique,esc,button,deckIcon,delay} from './view.mjs'
import {study,attempt,reviewHTML,cardsHTML,diagnostic} from './practice.mjs'
import {connectionsHTML} from './connections.mjs'
import {editorHTML,libraryHTML} from './library-view.mjs'

const importLimit=15*1024*1024
const manifest={
  apiVersion:1,id:'flashcards',title:'Spaced flashcards',
  settings:{
    profile:{type:'text',maxLength:100,label:'Study profile',description:'A local name separates your reviews. Use the same name to return to them.',default:'Me'},
    retention:{type:'number',label:'Target recall',description:'Higher targets bring reviews forward.',default:90,min:80,max:97,step:1,unit:'%'},
    daily:{type:'number',label:'New cards per day',description:'Across all courses. Zero keeps scheduled reviews only.',default:10,min:0,max:100,step:1},
    offer:{type:'boolean',label:'Offer a question after focusing',description:'Show an optional flashcard prompt when a Pomodoro focus session ends.',default:false},
    count:{type:'boolean',label:'Show ready card count',description:'Include due reviews and available new cards on the toolbar.',default:true}
  },
  commands:{
    createFromSelection:{label:'Create flashcard',shortcut:'K'},
    reviewDue:{label:'Review flashcards',shortcut:'Shift+K'},
    reviewCurrentSlide:{label:'Practice the current slide'},
    cards:{label:'Browse flashcards'},
    connections:{label:'Concepts and prerequisites'},
    library:{label:'Learning library and backups'},
    getStatistics:{label:'Read flashcard statistics',menu:false}
  }
}
const views={review:reviewHTML,cards:cardsHTML,connections:connectionsHTML,library:libraryHTML,editor:editorHTML}
function activate(ctx){
  const openButton=document.createElement('button')
  openButton.id='fcOpen'
  openButton.innerHTML=deckIcon+'<span></span>'
  ctx.toolbar.append(openButton)
  const panel=document.createElement('dialog')
  panel.id='fcPanel'
  panel.setAttribute('aria-labelledby','fcTitle')
  panel.innerHTML=`<div class="fcHead"><h2 id="fcTitle">${deckIcon} Spaced flashcards</h2>
    <button data-do="settings" aria-label="Flashcard settings">${ctx.icon('gear')}</button>
    <button data-do="close" aria-label="Close flashcards">${ctx.icon('close')}</button></div>
    <nav aria-label="Flashcard views">${Object.keys(views).filter(v=>v!=='editor').map(v=>button(v[0].toUpperCase()+v.slice(1),'tab',v)).join('')}</nav>
    <div id="fcNotice" role="status" hidden></div>
    <div id="fcContent" tabindex="-1"></div>
    <div class="fcFoot"><span></span><span></span></div>`
  ctx.overlay.append(panel)
  const $=selector=>panel.querySelector(selector),body=$('#fcContent')
  let store,data,busy=false,ui={},opening=0
  function notice(text='',error=false){
    const bar=$('#fcNotice')
    bar.textContent=text;bar.hidden=!text;bar.classList.toggle('fcError',error)
  }
  function warn(error){
    if(panel.open)notice(error.message,true)
    else ctx.notice(error.message)
  }
  function update(state){
    const profile=ctx.setting('profile').trim()||'Me'
    data=study(state,profile,{retention:ctx.setting('retention'),dailyLimit:ctx.setting('daily'),slide:ctx.lesson().slide})
    const s=data.summary()
    const caption=s.ready+' ready · '+s.due+' due and '+s.newCards+' new'
    openButton.title='Spaced flashcards (Shift+K) · '+caption
    openButton.setAttribute('aria-label',openButton.title)
    openButton.querySelector('span').textContent=ctx.setting('count')?s.ready:''
  }
  async function refresh(){
    store??=await connect(course)
    const state=await store.read()
    if(!data||state.version>=data.state.version)update(state)
  }
  const init=refresh().catch(()=>{
    openButton.title='Open flashcards to reconnect'
    openButton.setAttribute('aria-label',openButton.title)
  })
  async function save(cmd){
    update(await store.commit(data.state.version,cmd))
  }
  function paint(keepScroll=false){
    const top=body.scrollTop
    const tab=ui.tab==='editor'?'cards':ui.tab
    for(const b of panel.querySelectorAll('[data-do=tab]'))b.setAttribute('aria-pressed',b.dataset.id===tab)
    body.innerHTML=views[ui.tab](data,ui)
    $('.fcFoot span:first-child').textContent=data.learner+' · '+store.label
    $('.fcFoot span:last-child').textContent=data.prefs.retention+'% recall target'
    body.scrollTop=keepScroll?top:0
    if(ui.tab==='editor'){
      editorRequirements()
      $('textarea[name=prompt]').focus({preventScroll:true})
    }
  }
  function review(card){
    ui.tab='review';ui.manual=!!card
    const next=card||data.due(ui.scope)[0]
    ui.turn=next?attempt(next):null
    paint()
    body.focus({preventScroll:true})
  }
  function tab(name){
    notice();ui.tab=name
    if(name==='review')return review()
    paint()
  }
  function draft(source){
    const {slide,step,cue}=ctx.lesson()
    const match=data.state.cards.find(c=>c.courseId===course.id&&c.cue===(source?.cue??cue)&&!c.archived)
    ui.draft={courseId:course.id,slide,step,cue,quote:'',goalId:match?.goalId,...source}
    tab('editor')
  }
  async function open(name,scope='*',selection){
    offer.hidden=true
    const token=++opening
    ui={}
    ctx.beginStudy()
    if(!panel.open)panel.showModal()
    notice()
    body.textContent='Opening library…'
    try{
      await init;await refresh()
      if(token!==opening||ctx.signal.aborted||!panel.open)return
      ui={scope,store:store.label,count:0,archived:false,goal:'greedy.goal.calculate'}
      if(name==='editor')draft(selection)
      else tab(name)
    }catch(e){
      body.innerHTML=button('Reconnect','reconnect')
      notice(e.message,true)
    }
  }
  async function grade(rating){
    const {card,assisted,confidence,shown}=ui.turn
    if(!shown)return
    const event={id:unique('review'),learner:data.learner,cardId:card.id,at:Date.now(),
      rating,assisted,confidence,scheduler:'adaptive-1'}
    await save({type:'review',event})
    ui.count++
    const feedback='Saved · Next review in '+delay(data.stats(card.id).dueAt-event.at)
    const probe=rating==='again'||assisted?diagnostic(data,card):null
    if(!panel.open)return
    if(ui.quick){
      ui.quick=false
      panel.close()
      ctx.notice(feedback)
      return
    }
    if(probe){
      ui.turn=null
      body.innerHTML=`<div class="fcPaper"><div class="fcKicker">Optional diagnostic</div>
       <h3>${esc(data.state.goals.find(g=>g.id===probe.goalId).name)}</h3>
       <p>This skill appears in a solution route for the question you just tried. Check it separately, or continue your queue.</p>
       <div class="fcActions">${button('Try a short check','practice',probe.id,'fcMain')}${button('Continue','continue')}</div></div>`
      body.scrollTop=0
    }else review()
    notice(feedback)
  }
  function activatePath(goal){
    Object.assign(ui,{goal,paths:true,addEdge:false,from:null,evidence:''})
    tab('connections')
  }
  async function handle(action,id,element){
    if(action==='close')return panel.close()
    if(action==='settings'){panel.close();return ctx.openSettings()}
    if(action==='reconnect')return open('review')
    if(!ui.tab)return
    notice()
    const s=data.state,card=s.cards.find(c=>c.id===id)
    switch(action){
      case 'tab':return tab(id)
      case 'browseAll':ui.scope='*';ui.archived=false;return tab('cards')
      case 'course':ui.scope=id;ui.archived=false;return tab('cards')
      case 'source':panel.close();return ctx.goToSource(card)
      case 'create':return draft()
      case 'variant':return draft(card)
      case 'archive':await save({type:'archive',id,value:!card.archived});paint(true);return notice(card.archived?'Restored.':'Archived. Review history kept.')
      case 'archives':ui.archived=!ui.archived;return paint()
      case 'practice':return review(card)
      case 'continue':return review()
      case 'hint':ui.turn.assisted=true;return paint(true)
      case 'reveal':ui.turn.shown=true;paint();body.focus({preventScroll:true});return $('.fcRatings').scrollIntoView({block:'nearest'})
      case 'grade':return grade(id)
      case 'match':ui.paths=false;return paint()
      case 'path':return activatePath(id)
      case 'paths':return activatePath(ui.goal)
      case 'log':$('#fcLog').open=true;return $('#fcLog').scrollIntoView({block:'start'})
      case 'undo':{
        const {a,b}=s.decisions.find(d=>d.id===id)
        await decide(a,b,'undo','Previous decision withdrawn')
        ui.pair={a,b};ui.log=true;paint();return notice('Decision withdrawn. Groups recalculated from the remaining links.')
      }
      case 'later':{
        const hits=candidates(s.concepts,s.decisions)
        if(hits.length)ui.pair=hits[(hits.findIndex(h=>h.a===ui.pair?.a&&h.b===ui.pair?.b)+(ui.pair?1:2))%hits.length]
        return paint()
      }
      case 'addEdge':ui.addEdge=!ui.addEdge;return paint()
      case 'suggest':ui.addEdge=true;ui.from=id;ui.evidence=element.textContent;return paint()
      case 'unlink':{
        if(!element.hasAttribute('data-confirm')){
          element.setAttribute('data-confirm','');element.textContent='Confirm removal';return
        }
        await save({type:'unlink',id,actor:data.learner,at:Date.now(),changeId:unique('change')})
        paint();return notice('Link removed. Evidence remains in relationship history.')
      }
      case 'workshop':
        await save({type:'import',data:workshop})
        ui.pair=null;ui.paths=false;tab('connections')
        return notice('Five search cards added. Compare the two courses below.')
      case 'export':{
        const a=document.createElement('a')
        const file=new Blob([JSON.stringify(s)],{type:'application/json'})
        if(file.size>importLimit && !confirm('This library exceeds the 15 MiB import limit. You can save an archive, but this version cannot restore it through the reader. Save anyway?'))return
        a.href=URL.createObjectURL(file)
        a.download='learning-library-'+new Date().toISOString().slice(0,10)+'.json'
        a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);return
      }
      case 'import':return $('#fcFile').click()
      case 'cancel':ui.pending=null;return paint()
      case 'confirm':
        await save({type:'import',data:ui.pending.input});ui.pending=null;ui.pair=null
        paint();return notice('Library combined. Duplicate records were skipped.')
    }
  }
  async function decide(a,b,relation,reason){
    if(a>b){
      ;[a,b]=[b,a]
      if(relation==='narrower')relation='broader'
      else if(relation==='broader')relation='narrower'
    }
    await save({type:'decide',decision:{a,b,relation,reason,id:unique('decision'),actor:data.learner,at:Date.now()}})
  }
  async function submit(form){
    const fields=Object.fromEntries(new FormData(form))
    if(form.id==='fcCompare'){
      await decide(fields.a,fields.b,fields.relation,fields.reason)
      ui.pair=null;ui.log=false;paint();notice('Decision saved. Review grades are unchanged.')
    }else if(form.id==='fcEdge'){
      const edge={id:unique('edge'),from:fields.from,to:ui.goal,route:fields.route.trim(),kind:fields.kind,evidence:fields.evidence}
      await save({type:'link',edge,actor:data.learner,at:Date.now(),changeId:unique('change')})
      activatePath(ui.goal);notice('Link added.')
    }else if(form.id==='fcEditor'){
      const {courseId,slide,step,cue,block,quote,familyId}=ui.draft
      const {prompt,answer,hint}=fields
      const concept=fields.goal||fields.concept?null:{id:unique('concept'),name:fields.name.trim(),definition:fields.definition,
        aliases:fields.aliases.split(/[,，]/).map(a=>a.trim()).filter(Boolean),domain:fields.domain}
      const goal=fields.goal?null:{id:unique('goal'),conceptId:fields.concept||concept.id,name:fields.objective.trim(),rubric:answer}
      const id=unique('card')
      const card={id,courseId,slide,step,cue,quote,prompt,answer,hint,familyId:familyId||id,goalId:fields.goal||goal.id,kind:'Personal'}
      if(block!==undefined)card.block=block
      await save({type:'create',concept,goal,card})
      ui.archived=false;ui.scope=courseId;tab('cards')
      const saved=body.querySelector('[data-id="'+id+'"]').closest('details')
      saved.open=true;saved.scrollIntoView({block:'center'});notice('Card saved. Practice now or return when it appears in your queue.')
    }
  }
  function editorRequirements(){
    for(const field of ['objective','name','domain','definition']){
      const input=$('#fcEditor [name='+field+']')
      input.required=!input.closest('[hidden]')
    }
  }
  async function change(el){
    if(el.id==='fcScope'){ui.scope=el.value;return tab(ui.tab)}
    if(el.id==='fcGoal')return activatePath(el.value)
    if(el.id==='fcConfidence'){ui.turn.confidence=el.value;return}
    if(el.id==='fcFile'){
      const file=el.files[0]
      if(!file)return
      if(file.size>importLimit)throw Error('Choose a JSON file under 15 MiB.')
      const input=JSON.parse(await file.text()),s=data.state,next=merge(s,input)
      const note=['courses','concepts','cards','events','edges','decisions'].map(k=>(next[k].length-s[k].length)+' '+k).join(' · ')
      ui.pending={input,note};paint();return $('[data-do=confirm]').scrollIntoView({block:'center'})
    }
    if(el.id==='fcLeads'){
      if(el.value){
        const [a,b]=el.value.split('|')
        ui.pair={a,b};paint()
      }
      return
    }
    if(el.name==='goal')$('#fcNewGoal').hidden=!!el.value
    if(el.name==='concept')$('#fcNewConcept').hidden=!!el.value
    if(ui.tab==='editor')editorRequirements()
    if(el.name==='a'||el.name==='b'){
      const form=el.form
      ui.pair={a:form.elements.a.value,b:form.elements.b.value}
      paint()
    }
  }
  async function run(fn){
    if(busy)return
    busy=true;panel.setAttribute('aria-busy','true')
    try{await fn()}catch(e){warn(e)}
    finally{busy=false;panel.removeAttribute('aria-busy')}
  }
  panel.onclick=e=>{
    const b=e.target.closest('button[data-do]')
    if(b)run(()=>handle(b.dataset.do,b.dataset.id,b))
  }
  panel.onsubmit=e=>{e.preventDefault();run(()=>submit(e.target))}
  panel.onchange=e=>{if(e.target.matches('select,input[type=file]'))run(()=>change(e.target))}
  panel.oninput=e=>{
    if(e.target.id==='fcAnswer')ui.turn.answer=e.target.value
    if(e.target.id==='fcFilter'){
      const terms=e.target.value.trim().toLowerCase().split(/\s+/)
      let visible=false
      for(const row of body.querySelectorAll('[data-words]')){
        row.hidden=!terms.every(term=>row.dataset.words.includes(term))
        visible||=!row.hidden
      }
      $('#fcEmpty').hidden=visible
    }
  }
  panel.onkeydown=e=>{
    if(e.altKey||e.metaKey||e.ctrlKey||e.isComposing||e.target.matches('input,textarea,select')||ui.tab!=='review'||!ui.turn)return
    if(e.key===' '&&!ui.turn.shown&&!e.target.closest('button')){
      e.preventDefault();if(!e.repeat)run(()=>handle('reveal'))
    }
    if(ui.turn.shown&&/^[1-4]$/.test(e.key)){
      e.preventDefault();if(!e.repeat)run(()=>grade(['again','hard','good','easy'][Number(e.key)-1]))
    }
  }
  panel.onclose=()=>{if(panel.open)return;opening++;ui={};body.replaceChildren()}
  const createFromSelection=(selection=ctx.selection())=>open('editor','*',selection)
  ctx.addSelectionAction('Card','Create flashcard (K)',createFromSelection)
  const offer=document.createElement('div')
  offer.id='fcOffer';offer.hidden=true
  offer.innerHTML='One question before your break?'+button('Review','quick','','fcMain')+button('Skip','skip')
  ctx.overlay.append(offer)
  let hideOffer
  offer.onclick=e=>{
    const b=e.target.closest('button')
    if(!b)return
    offer.hidden=true
    if(b.dataset.do==='quick')open('review').then(()=>{ui.quick=true})
  }
  ctx.onEvent('pomodoro.completed',({phase})=>{
    if(phase!=='focus'||!ctx.setting('offer')||!data?.summary().ready||document.hidden||panel.open)return
    clearTimeout(hideOffer);offer.hidden=false
    hideOffer=setTimeout(()=>offer.hidden=true,30000)
  })
  const reviewDue=()=>open('review')
  openButton.onclick=reviewDue
  ctx.onSetting(()=>{if(data)update(data.state)})
  const timer=setInterval(()=>{if(data&&!panel.open&&!document.hidden)update(data.state)},30000)
  window.addEventListener('focus',()=>{if(!panel.open&&!busy&&data)refresh().catch(warn)},{signal:ctx.signal})
  ctx.signal.addEventListener('abort',()=>{clearInterval(timer);clearTimeout(hideOffer);store?.close?.();panel.close()})
  return {reviewDue,createFromSelection,reviewCurrentSlide:()=>open('review','@'),
    cards:()=>open('cards'),connections:()=>open('connections'),library:()=>open('library'),
    async getStatistics(){await init;if(!data)await refresh();return data.summary()}}
}
window.ReaderPlugins.register(manifest,activate)
