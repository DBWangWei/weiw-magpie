
// Original enamel pins. Keep the silhouettes and emblems legible in the small gallery.
function badgeArt(b){
 const id='pin-'+b.id
 const brass=b.gold?['#ffec94','#dd9429','#96511e']:['#e9faf8','#a5bec6','#5c7587']
 const shape=['book','gem','mountain','cap'].includes(b.art)?
  'M48 8 80 19 79 48Q77 72 48 84 19 72 17 48L16 19Z':
  'M48 8A37 37 0 1 1 47.99 8Z'
 const emblem={
  book:'<path d="M27 33Q39 31 48 37Q57 31 69 33V57Q58 55 48 61Q38 55 27 57Z"/><path d="M48 37V61" stroke="'+b.accent+'" stroke-width="3"/>',
  clock:'<circle cx="48" cy="46" r="17" fill="none" stroke="#fffbdd" stroke-width="4"/><path d="M48 35V47L57 52" stroke="#fffbdd" stroke-linecap="round" stroke-width="4" fill="none"/>',
  sun:'<circle cx="48" cy="45" r="11"/>'+Array.from({length:8},(_,i)=>'<path transform="rotate('+45*i+' 48 45)" d="M46 30 48 21 50 30Z"/>').join(''),
  books:'<path d="M30 30H38V60H30ZM41 34H49V60H41ZM51 32L59 30 67 58 59 60Z"/><path stroke="'+b.accent+'" stroke-width="2" d="M30 37H38M41 52H49M53 38 61 36"/>',
  fire:'<path d="M50 21Q55 32 47 41Q56 38 58 31C83 61 42 77 33 56Q28 46 37 36L38 45Q49 36 50 21Z"/><path d="M47 46C31 63 62 69 53 48L50 55Z" fill="#fa9b3d"/>',
  gem:'<path d="M27 40 36 29H60L69 40 48 64Z"/><path d="M27 40H69M36 29 43 40 48 64 54 40 60 29M43 40 48 29 54 40" stroke="'+b.accent+'" stroke-width="1.7" fill="none"/>',
  mountain:'<path d="M25 58 43 29 51 43 57 35 71 58Z"/><path fill="'+b.accent+'" d="m32 55 8-12 4 3 3-4 7 13Z"/><circle cx="57" cy="28" r="4"/>',
  cap:'<path d="M23 40 48 28 73 40 48 52ZM33 49 48 56 63 49V57Q48 67 33 57Z"/><path d="M68 43V58" stroke="#fff9d8" stroke-width="3"/>'
 }
 return '<svg viewBox="0 0 96 96" aria-hidden="true" class="badgeArt">'+
   '<defs><linearGradient id="'+id+'-rim" x2=".65" y2="1">'+brass.map((v,i)=>'<stop offset="'+i/2+'" stop-color="'+v+'"/>').join('')+
   '</linearGradient><linearGradient id="'+id+'-face" x2=".33" y2="1"><stop stop-color="white" stop-opacity=".26"/><stop offset=".5" stop-color="white" stop-opacity="0"/><stop offset="1" stop-color="#111526" stop-opacity=".38"/></linearGradient></defs>'+
   '<path fill="'+b.accent+'" d="m24 57 23 9-14 26-6-11-13 1Zm48 0-23 9 14 26 6-11 13 1Z"/>'+
   '<path d="'+shape+'" stroke="'+brass[2]+'" stroke-width="1.6" fill="url(#'+id+'-rim)"/>'+
   '<g transform="translate(48 46) scale(.84) translate(-48 -46)"><path d="'+shape+'" fill="'+b.accent+'" stroke="'+brass[0]+'" stroke-width="2"/>'+
   '<path d="'+shape+'" fill="url(#'+id+'-face)"/></g><g fill="#fff9de">'+emblem[b.art]+'</g>'+
   '<path d="m48 64 1.6 4 4 .3-3 2.6.9 3.7-3.5-2-3.5 2 .9-3.7-3-2.6 4-.3Z" fill="'+brass[0]+'"/>'+
   '<path d="m31 19 2-6 2 6 6 2-6 2-2 6-2-6-6-2Z" fill="#fffbe5"/></svg>'
}
