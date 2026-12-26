
// A small orthographic renderer. All coordinates are in medal space. Positive Z
// faces the viewer, and the angular position also drives the metal reflections.
function drawMedal(canvas,{number,unit,accent,gold=true,earned=false,animate=true}){
 const ctx=canvas.getContext('2d')
 if(!ctx)return ()=>{}
 const {cos,sin,PI,abs,max,min,atan2}=Math,turn=2*PI
 const clamp=(n,a,b)=>max(a,min(b,n))
 const tint=/^#[0-9a-f]{6}$/i.test(accent)?accent:'#146f7e'
 const rgb=tint.slice(1).match(/../g).map(v=>parseInt(v,16))
 const shade=(a,b=0)=>'rgb('+rgb.map(x=>clamp(Math.round(a*x+b),0,255)).join(',')+')'
 const [dark,bronze,medium,bright,light,white]=gold?
   ['#60300f','#a95710','#df8f1e','#ffc24c','#ffeb9a','#fffde1']:
   ['#2c3757','#4d6486','#809bb7','#a8cee8','#daeefd','#ffffff']
 const gradient=(g,...colors)=>{
   colors.forEach((c,i)=>g.addColorStop(i/(colors.length-1),c))
   return g
 }
 const linear=(...colors)=>gradient(ctx.createLinearGradient(-15,-80,18,78),...colors)
 function ring(r,fill){
   ctx.beginPath()
   ctx.arc(0,0,r,0,turn)
   ctx.fillStyle=fill
   ctx.fill()
 }
 function polygon(points,fill){
   ctx.beginPath()
   ctx.moveTo(...points[0])
   for(let i=1;i<points.length;i++)ctx.lineTo(...points[i])
   ctx.closePath()
   ctx.fillStyle=fill
   ctx.fill()
 }
 function brilliant(x,y,size,shine){
   ctx.save()
   ctx.translate(x,y)
   ctx.scale(size,size)
   ctx.globalAlpha=shine
   ring(1,gradient(ctx.createRadialGradient(0,0,0,0,0,1),'#fffefaac','#fff7c22b','#fff9e000'))
   ctx.scale(.78,1.2)
   ctx.rotate(.23)
   polygon([[-1,0],[-.11,-.1],[0,-1],[.11,-.1],[1,0],[.11,.1],[0,1],[-.11,.1]],'#fffef3')
   ctx.restore()
 }
 // Recessed enamel and fixed decorations share a high-resolution interior.
 // Keep the animated specular light, letter relief and milled edge separate.
 const face=document.createElement('canvas')
 face.width=face.height=768
 function enamel(c){
   c.setTransform(4,0,0,4,384,384)
   c.beginPath();c.arc(0,0,79,0,turn);c.clip()
   c.fillStyle=gradient(c.createRadialGradient(-23,-37,2,0,0,80),
     shade(1.05,23),shade(.87,10),shade(.74,6),shade(.51,1),shade(.32))
   c.fillRect(-80,-80,160,160)
   for(let i=0;i<72;i++){
     c.rotate(turn/72)
     c.fillStyle=i%2?'#efffff0e':'#0306270b'
     c.beginPath();c.moveTo(0,0);c.lineTo(-3.5,-82);c.lineTo(3.5,-82);c.fill()
   }
   c.strokeStyle='#fffdf335';c.lineWidth=.7
   c.beginPath();c.arc(0,0,75,0,turn);c.stroke()
   // Each leaf has a shaded underside and a folded gold face.
   for(const side of [-1,1]){
     c.save()
     c.scale(side,1)
     c.strokeStyle=bright;c.lineWidth=1.25
     c.beginPath();c.arc(0,-1,65,-.43,1.37);c.stroke()
     for(let i=0;i<10;i++){
       const t=1.30-i*.171
       for(const outside of [false,true]){
         c.save()
         c.translate(65*cos(t),65*sin(t)-1)
         c.rotate(t+(outside?.46:-.51))
         c.scale(outside?1:-1,i===9?1.1:1)
         c.beginPath()
         c.moveTo(0,0)
         c.bezierCurveTo(-2.6,-4,-2,-8,1,-13)
         c.bezierCurveTo(3.8,-7,3.2,-3,0,0)
         c.fillStyle=i%3===0?medium:bright;c.fill()
         c.beginPath();c.moveTo(0,0);c.bezierCurveTo(-2.6,-4,-2,-8,1,-13)
         c.lineTo(0,0);c.fillStyle=light;c.fill()
         c.restore()
       }
     }
     c.restore()
   }
 }
 enamel(face.getContext('2d'))
 function star(x,y,r,tilt=0){
   const points=[]
   for(let i=0;i<10;i++){
     const t=turn*i/10+tilt,h=i%2?r*.49:r
     points.push([x+h*sin(t),y-h*cos(t)])
   }
   ctx.save()
   ctx.translate(.45,1.65);polygon(points,dark);ctx.restore()
   polygon(points,bright)
   const facets=[bright,medium,light,bright,medium,bright,light,white,bright,light]
   for(let i=0;i<10;i++)polygon([[x,y],points[i],points[(i+1)%10]],facets[i])
 }
 function lettering(text,y,fontSize,family,maxWidth,depth,ux,uy,letters=0){
   ctx.font='900 '+fontSize+'px '+family
   ctx.textBaseline='alphabetic'
   ctx.textAlign='center'
   const advance=ctx.measureText(text).width+max(0,text.length-1)*letters
   const scale=min(1,maxWidth/max(1,advance))
   const metrics=ctx.measureText(text)
   const baseline=(metrics.actualBoundingBoxAscent-metrics.actualBoundingBoxDescent)/2
   ctx.save()
   ctx.translate(0,y)
   ctx.scale(scale,1)
   const layer=(x,dy,color)=>{
     ctx.fillStyle=color
     if(!letters)ctx.fillText(text,x/scale,dy+baseline)
     else{
       let cursor=-advance/2
       for(const char of text){
         const w=ctx.measureText(char).width
         ctx.fillText(char,cursor+w/2+x/scale,dy+baseline)
         cursor+=w+letters
       }
     }
   }
   layer(1.4,2.5,'#00092672')
   for(let z=0;z<depth;z+=.75)layer(ux*z,uy*z,z===0?dark:medium)
   layer(ux*depth,uy*depth,gradient(ctx.createLinearGradient(0,-baseline+uy*depth,0,baseline+uy*depth),
     '#ffffff',white,gold?'#ffe9a1':'#c2e2ff'))
   ctx.restore()
 }
 function render(yaw,pitch,t){
   const r=canvas.width/246
   ctx.setTransform(r,0,0,r,123*r,(116+sin(t*1.45)*2)*r)
   ctx.clearRect(-124,-124,248,260)
   ctx.save()
   ctx.translate(1,112-sin(t*1.45)*2)
   ctx.scale(1,.108)
   ring(89,gradient(ctx.createRadialGradient(0,0,0,0,0,89),'#23160e4c','#38291e24','#30201900'))
   ctx.restore()
   // Both faces share one design. Swap the front and rear at a half-turn.
   const angle=yaw-PI*Math.round(yaw/PI)
   const ax=cos(angle),bx=sin(angle),ay=cos(pitch),by=sin(pitch)
   const project=(x,y,z)=>[ax*x+bx*z,by*bx*x+ay*y-by*ax*z]
   const plane=z=>ctx.transform(ax,by*bx,0,ay,bx*z,-by*ax*z)
   // Milled cylinder. Only the viewer-facing half of the outside wall is
   // visible. Orthogonal light strips reflect differently on each cut facet.
   const front=atan2(by,-ay*bx)
   const point=(a,z)=>project(101*cos(a),101*sin(a),z)
   const arc=Array.from({length:97},(_,i)=>front-PI/2+i*PI/96)
   const lower=arc.map(a=>point(a,-9)),upper=arc.map(a=>point(a,9))
   ctx.save();plane(-9);ring(101,medium);ctx.restore()
   polygon([...lower,...upper.slice().reverse()],bronze)
   for(let i=0;i<96;i++){
     const a=arc[i],lightness=.48+.27*cos(3*a+.65)+.20*cos(a-2.8)+.10*sin(7*a)
     const colors=[dark,bronze,medium,bright,light,white]
     const lit=colors[clamp(Math.floor(lightness*5.8),0,5)]
     polygon([lower[i],upper[i],upper[i+1],lower[i+1]],lit)
     ctx.beginPath()
     ctx.moveTo(...point(a,-6.5));ctx.lineTo(...point(a,6.5))
     ctx.strokeStyle=i%2?dark:light;ctx.lineWidth=i%2?.8:.56;ctx.stroke()
   }
   if(ax<.002)return
   ctx.save()
   plane(9)
   const sweep=angle*.82+pitch*.55
   const metal=(offset,colors)=>ctx.createConicGradient?
     gradient(ctx.createConicGradient(sweep+offset,0,0),...colors):linear(...colors.slice(0,6))
   const mirror=metal(.7,[bronze,bright,white,light,medium,bronze,bright,white,bright,medium,light,white,light,bronze])
   const trim=metal(-.1,[medium,bronze,bright,light,medium,white,bright,light,white,medium])
   ring(101,linear(white,bright,medium,dark))
   ring(100,mirror)
   ring(96,linear(white,light,bright,medium,bronze))
   ring(94.7,linear(bronze,dark,bronze,bright))
   ring(93.5,trim)
   ring(85,mirror)
   ring(83.6,linear(dark,medium,white))
   ring(81.4,linear(light,medium,bright,white))
   ring(79.8,linear(bronze,dark,medium))
   for(let i=0;i<64;i++){
     ctx.save();ctx.rotate(turn*i/64)
     const major=i%8===0
     ctx.fillStyle=major?dark:'#5138168c'
     if(major)polygon([[0,-92.8],[2.3,-89.5],[0,-86.2],[-2.3,-89.5]],dark)
     else ctx.fillRect(-.62,-91,1.25,3.5)
     ctx.fillStyle=white
     if(major)polygon([[0,-92.4],[1.75,-89.5],[0,-87.8],[-1.75,-89.5]],white)
     else ctx.fillRect(.63,-91,.65,3.5)
     ctx.restore()
   }
   ctx.drawImage(face,-96,-96,192,192)
   star(0,-49,13)
   star(-26,-44,7.5,-.19)
   star(26,-44,7.5,.19)
   polygon([[-6,63],[0,57],[6,63],[0,69]],bright)
   polygon([[-6,63],[0,57],[6,63],[0,64]],white)
   ctx.save()
   ctx.beginPath();ctx.arc(0,0,79,0,turn);ctx.clip()
   const x=clamp(bx*172,-145,145)
   ctx.fillStyle=gradient(ctx.createLinearGradient(x-53,-27,x+53,27),'#fff0','#fff1','#ffffff2b','#fff0','#fff0')
   ctx.fillRect(-80,-80,160,160)
   ctx.restore()
   // Extrude the lettering parallel to the local Z axis. Keep the relief in
   // the field even when dragging almost all the way to an edge-on view.
   const ux=clamp(bx/ax,-1.7,1.7),uy=clamp(-by/(ay*ax),-1,1)
   lettering(String(number),0,80,'Georgia, "Times New Roman", serif',89,4,ux,uy)
   lettering(String(unit).toUpperCase(),40,13.5,'Arial, sans-serif',80,1.5,ux,uy,1.6)
   const flash=(.5+.5*sin(t*2.1))**6
   const glint=-2.32+.23*bx
   brilliant(96*cos(glint),96*sin(glint),10+flash*7,.72+flash*.28)
   brilliant(91,27,6+flash*5,.52+flash*.35)
   if(earned)brilliant(-31,-45,6,.8*(1-flash))
   ctx.restore()
 }
 let width=0,frame=0,disposed=false,drag=null,yaw=-.32,pitch=.21,previous=0
 const start=performance.now(),events=new AbortController(),options={signal:events.signal}
 const oldTouch=canvas.style.touchAction,oldCursor=canvas.style.cursor
 canvas.style.touchAction='none'
 canvas.style.cursor='grab'
 const refresh=()=>{
   const size=clamp(Math.ceil(canvas.getBoundingClientRect().width*max(2,window.devicePixelRatio||1)),384,1120)
   if(width!==size){width=size;canvas.width=size;canvas.height=size}
   render(yaw,pitch,animate?(performance.now()-start)/1000:0)
 }
 function loop(now){
   if(disposed)return
   if(!drag&&now-previous>=1000/33){
     const t=(now-start)/1000,blend=min(1,(now-previous)/190)
     const target=-.21-.34*cos(t*.93)
     yaw+=(target+turn*Math.round((yaw-target)/turn)-yaw)*blend
     pitch+=(.17+.093*sin(t*1.16)-pitch)*blend
     render(yaw,pitch,t)
     previous=now
   }
   frame=requestAnimationFrame(loop)
 }
 canvas.addEventListener('pointerdown',e=>{
   if(drag||!e.isPrimary||e.button!==0)return
   drag={id:e.pointerId,x:e.clientX,y:e.clientY,yaw,pitch}
   canvas.setPointerCapture(e.pointerId)
   canvas.style.cursor='grabbing'
 },options)
 canvas.addEventListener('pointermove',e=>{
   if(drag?.id!==e.pointerId)return
   const scale=PI/max(80,canvas.getBoundingClientRect().width)
   yaw=drag.yaw+(e.clientX-drag.x)*scale
   pitch=clamp(drag.pitch-(e.clientY-drag.y)*scale,-1.19,1.19)
   refresh()
 },options)
 canvas.addEventListener('lostpointercapture',()=>{
   drag=null
   canvas.style.cursor='grab'
 },options)
 const resize=new ResizeObserver(refresh)
 resize.observe(canvas)
 refresh()
 if(animate)frame=requestAnimationFrame(loop)
 return ()=>{
   disposed=true
   cancelAnimationFrame(frame)
   events.abort()
   resize.disconnect()
   if(drag&&canvas.hasPointerCapture(drag.id))canvas.releasePointerCapture(drag.id)
   canvas.style.touchAction=oldTouch
   canvas.style.cursor=oldCursor
 }
}
