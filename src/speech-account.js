// The page can request a native operation and display its outcome. The password
// field and the Keychain checkbox live exclusively in the macOS helper.
function openDoubaoAccount(trigger,onChange){
 const modal=document.createElement('dialog')
 modal.id='accountDialog'
 modal.setAttribute('aria-labelledby','accountTitle')
 modal.innerHTML=`
   <div class="dialog-head">
     <div><div class="accountKicker">Narration · 豆包语音</div><h2 id="accountTitle">Doubao Account</h2></div>
     <button id="accountClose" aria-label="Close account settings" autofocus>${icon('close')}</button>
   </div>
   <div class="accountCard">
     <svg aria-hidden="true" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
       <rect x="5" y="10" width="14" height="11" rx="3"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3"/>
     </svg>
     <div><strong id="accountSource">Checking local service…</strong><p id="accountDescription"></p></div>
   </div>
   <p id="accountHelp"></p>
   <div class="accountActions">
     <button id="accountUnlock" hidden>Unlock Keychain</button>
     <button id="accountEdit" disabled>Save API Key</button>
     <button id="accountTest" disabled>Test connection</button>
     <button id="accountRemove" disabled>Remove key</button>
   </div>
   <div id="accountChallenge" hidden>
     <p>Test Vivi 2.0 · 东北话 with “今天的天空很蓝。” This sends one new request to Doubao and may incur a charge. No lesson text is sent.</p>
     <div class="accountActions"><button id="accountConfirm">Run test</button><button id="accountCancel">Cancel</button></div>
   </div>
   <div id="accountFeedback" role="status"></div>
   <div class="accountLinks">
     <a href="https://console.volcengine.com/speech/new/overview?projectName=default" target="_blank" rel="noopener noreferrer">Volcengine console ↗</a>
     <a href="https://console.volcengine.com/finance/fund/recharge" target="_blank" rel="noopener noreferrer">Top up · 充值 ↗</a>
   </div>`
 document.body.append(modal)
 const el=id=>modal.querySelector('#account'+id)
 const update=el('Edit'),remove=el('Remove'),unlock=el('Unlock'),test=el('Test')
 const challenge=el('Challenge'),feedback=el('Feedback')
 const controller=new AbortController()
 let busy=false,info=null
 function paint(){
   const data=info?.account
   const locked=busy||!challenge.hidden
   const source=data?.source
   const active=!!info?.configured
   update.disabled=locked||!data?.native
   update.textContent=active||data?.saved?'Replace key':'Save API Key'
   remove.disabled=locked||!data?.native||!(active||data.saved||data.locked)
   unlock.hidden=!data?.native||!(data.locked||data.issue)
   unlock.disabled=locked
   test.disabled=locked||!active||!data
   const labels={
     keychain:['Saved in macOS Keychain','Magpie will retrieve this key when the local service starts.'],
     session:['Session only',data?.saved?'The previous Keychain entry will be used on the next launch.':'This key expires when the local service stops.'],
     environment:['Server environment','The local service uses DOUBAO_SPEECH_API_KEY. Saving a key here takes priority without changing your shell.'],
     none:['No API key',data?.hasEnvironment?'The environment key will be available after restarting the service.':'A speech API key lets you generate new audio. Existing recordings play without it.']
   }
   const [title,detail]=labels[source]||['Local service required','On Mac, launch Start Magpie with Doubao.command and open its local reader.']
   el('Source').textContent=title
   el('Description').textContent=detail
   el('Help').textContent=!data?'Keep the API key out of this page. Manage it from the local reader.':
     !data.native?'Keychain entry requires macOS and Apple Command Line Tools. You can also set the key in the server environment.':
     data.locked||data.issue?'Magpie could not read the saved key. Choose Unlock Keychain to allow access on this Mac.':
     'Enter the key in the macOS password window. Leave “Remember in macOS Keychain” checked to save it securely, or uncheck it for this session.'
 }
 async function run(operation){
   if(busy)return
   busy=true
   challenge.hidden=true
   feedback.textContent=operation==='test'?'Contacting Doubao…':operation?'Complete the request in the macOS window.':''
   if(operation)paint()
   try{
     const command=operation?{action:'account',operation,...(operation==='test'?{confirmed:true}:{})}:null
     info=await speechInfo(command,controller.signal)
     if(!modal.open)return
     const replies={
       verified:'Connection verified. Doubao returned audio for the test sentence.',
       cancelled:'Cancelled. Your key is unchanged.',
       missing:'No saved key was found.',
       denied:'Access denied. Your active key is unchanged.',
       error:'The macOS operation failed. The active key is unchanged.',
       unavailable:'Keychain is unavailable. Check the local service on this Mac.',
       ok:operation==='remove'?'Key removed. Cached audio is unchanged.':operation==='unlock'?'Keychain unlocked.':
          info.account?.saved&&info.account.source==='keychain'?'Saved securely in Keychain.':'Using this key for the current session.'
     }
     feedback.textContent=replies[info.result]||''
   }catch(error){
     if(modal.open)feedback.textContent=error.message
   }finally{
     busy=false
     if(modal.open)paint()
   }
 }
 function close(){modal.close()}
 el('Close').onclick=close
 modal.oncancel=e=>{e.preventDefault();close()}
 modal.onclick=e=>{
   if(e.target!==modal)return
   const r=modal.getBoundingClientRect()
   if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close()
 }
 modal.onclose=()=>{
   controller.abort()
   modal.remove()
   trigger.focus({preventScroll:true})
   if(speechToken)onChange()
 }
 update.onclick=()=>run('edit')
 remove.onclick=()=>run('remove')
 unlock.onclick=()=>run('unlock')
 test.onclick=()=>{
   challenge.hidden=false
   feedback.textContent=''
   paint()
   el('Cancel').focus()
 }
 el('Cancel').onclick=()=>{challenge.hidden=true;paint();test.focus()}
 el('Confirm').onclick=()=>run('test')
 modal.showModal()
 if(speechToken)run()
 else paint()
}
