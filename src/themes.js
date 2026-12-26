const themeDialog=$('themeDialog')
const themeNames=[
 ['sepia','Sepia','Default'],['classic','Classic','Original'],
 ['solar-light','Solarized','Light'],['latte','Catppuccin','Latte'],
 ['solar-dark','Solarized','Dark'],['nord','Nord','Polar Night'],['mocha','Catppuccin','Mocha']
]
for(const [id,name,variant] of themeNames){
 const button=document.createElement('button')
 button.id='theme-'+id
 button.innerHTML='<span class="sample" data-theme="'+id+'" aria-hidden="true">Aa</span>'+name+' <small>'+variant+'</small>'
 button.onclick=()=>{
   applyTheme(id)
   try{localStorage.setItem(themeStorage,id)}catch{}
   closePicker(themeDialog,presenting?'presentTheme':'theme')
 }
 $(['solar-dark','nord','mocha'].includes(id)?'darkThemes':'lightThemes').append(button)
}
function applyTheme(id){
 const entry=themeNames.find(row=>row[0]===id)??themeNames[0]
 document.documentElement.dataset.theme=entry[0]
 for(const [name] of themeNames)$('theme-'+name).setAttribute('aria-pressed',name===entry[0])
 document.querySelector('meta[name=theme-color]').content=getComputedStyle(document.documentElement).getPropertyValue('--chrome').trim()
 $('theme').title=$('presentTheme').title='Reading theme (Y) · '+entry[1]+' '+entry[2]
}
function openTheme(){
 if(themeDialog.open||dialog.open||searchDialog.open)return
 themeDialog.showModal()
 $('theme-'+document.documentElement.dataset.theme).focus({preventScroll:true})
}
$('theme').onclick=$('presentTheme').onclick=openTheme
themeDialog.oncancel=e=>{e.preventDefault();closePicker(themeDialog,presenting?'presentTheme':'theme')}
$('themeClose').onclick=()=>closePicker(themeDialog,presenting?'presentTheme':'theme')
themeDialog.onclick=e=>{
 if(e.target!==themeDialog)return
 const b=themeDialog.getBoundingClientRect()
 if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)closePicker(themeDialog,presenting?'presentTheme':'theme')
}
applyTheme(document.documentElement.dataset.theme)
