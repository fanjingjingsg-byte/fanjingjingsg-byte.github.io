const $ = selector => document.querySelector(selector)
const root = document.documentElement
const theme = document.querySelector('#themeBtn')
function syncTheme() {
  const dark = root.dataset.theme === 'dark'
  theme.setAttribute('aria-pressed',String(dark))
  theme.setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode')
}
syncTheme()
theme.onclick = () => {
  root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark'
  syncTheme()
  try { localStorage.setItem('theme', root.dataset.theme) } catch {}
}

const menu = document.querySelector('#menuBtn')
const nav = document.querySelector('#navLinks')
function openMenu(open) {
  nav.classList.toggle('open', open)
  menu.setAttribute('aria-expanded', String(open))
  menu.querySelector('use').setAttribute('href', open ? '#close' : '#menu')
}
menu.onclick = () => openMenu(!nav.classList.contains('open'))
document.addEventListener('click', e => {
  if (!menu.contains(e.target) && nav.classList.contains('open')) openMenu(false)
})
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && nav.classList.contains('open')) {
    openMenu(false)
    menu.focus()
  }
})
const links = [...nav.querySelectorAll('a')]
const sections = [...document.querySelectorAll('main section')]
const header = $('header')
function markSection() {
  const offset = Math.max(0, innerHeight * .175 - 24 - scrollY)
  header.style.setProperty('--nav-offset', offset + 'px')
  header.classList.toggle('docked', offset === 0)
  const current = sections.filter(el => el.getBoundingClientRect().top <= 112).pop()
  const atEnd = scrollY + innerHeight >= root.scrollHeight - 2
  const id = atEnd ? 'contact' : current?.id || 'home'
  for (const link of links) {
    if (link.hash === '#' + id) link.setAttribute('aria-current', 'location')
    else link.removeAttribute('aria-current')
  }
}
window.addEventListener('scroll', markSection, { passive: true })
window.addEventListener('resize', markSection)
window.addEventListener('hashchange', markSection)
markSection()

const views = document.querySelectorAll('.views button')
const projects = document.querySelector('.projects')
const gallery = document.querySelector('.gallery')
const deck = gallery.querySelector('.deck')
const preview = document.querySelector('dialog')
const cards = [...projects.querySelectorAll('.card')]

function showProject(card, cover = card.querySelector('.cover')) {
  const article = preview.querySelector('article')
  const body = card.querySelector('.card-body').cloneNode(true)
  const title = body.querySelector('h3')
  title.textContent = title.textContent.trim()
  title.id = 'previewTitle'
  article.replaceChildren(cover.cloneNode(true), body)
  preview.showModal()
  preview.scrollTop = 0
}
cards.forEach(card => {
  card.querySelector('button').onclick = () => showProject(card)
})

const slides = [...deck.querySelectorAll('.slide')]
const dot = deck.querySelector('.pointer')
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const compact = matchMedia('(max-width: 550px)')
const bound = v => Math.max(0,Math.min(slides.length - 1,v))
const ease = t => 1 - (1-t)**3.3
let position = reduced.matches ? 2 : 0
let target = position, selected = -1, motion = null, drag = null
let visible = false, manual = false, blockClick = false, hovering = -1
let mouseInside = false
let wheelEnd
let elapsed = 0, lastTime = 0, step = 0, raf = 0
const ticks = slides.map((slide,i) => {
  const tick = document.createElement('button')
  tick.setAttribute('aria-label', 'Show ' + slide.querySelector('img').alt)
  tick.onclick = () => { takeControl(); goTo(i) }
  $('.gallery .ticks').append(tick)
  slide.onclick = e => {
    if (blockClick && e.detail) return
    takeControl()
    goTo(i)
    const title = document.createElement('h3')
    title.id = 'previewTitle'
    const img = slide.querySelector('img').cloneNode()
    title.textContent = img.alt
    preview.querySelector('article').replaceChildren(img,title)
    preview.classList.add('art')
    preview.showModal()
  }
  return tick
})
preview.addEventListener('close',()=>preview.classList.remove('art'))

// Recorded cue times in ms. The two ends of the row do not wrap.
const cues = [[230,1],[1140,2],[1770,3],[2630,4],[3250,5],
              [7050,4],[7750,3],[8340,2],[8980,1],[9690,0],
              [11360,1],[12030,2],[12710,3],[13410,4],[14050,5],
              [14800,4],[15430,3],[16060,2],[16690,1],[17320,0]]
const cursorPath = [
  [0,.70,.025],[1570,.71,.03],[2160,.71,.03],[2900,.93,.03],
  [3190,.64,.03],[4060,.17,.07],[5160,.19,.06],[6360,.19,.06],
  [7360,-.62,-.08],[9850,-.58,-.09],[10430,.52,-.11],[11080,.74,-.11],
  [12500,.75,-.08],[13400,.89,.02],[14000,.2,.02],[14600,-.67,.02],
  [16800,-.66,.02],[17600,.70,.025]
]
const lift = slides.map(()=>0)
function render(dt=0) {
  const current = Math.round(position)
  const keyboard = deck.contains(document.activeElement) && document.activeElement.matches(':focus-visible')
  const sideStep = compact.matches ? .35 : .50
  const nextStep = compact.matches ? .39 : .566
  let animate = false
  slides.forEach((slide,i)=>{
    const d = i-position, depth = Math.abs(d), near = Math.min(1,depth)
    const side = Math.sign(d)
    const x = side * (near*sideStep + Math.max(0,depth-1)*nextStep)
    const s = 1 - near*.14 - Math.max(0,depth-1)*.072
    const a = -side*near*46
    const up = !reduced.matches && !drag && hovering === i ? 1 : 0
    lift[i] += (up-lift[i]) * (1-Math.exp(-dt/65))
    if (Math.abs(up-lift[i])>.001) animate=true
    const y = -lift[i]*(1-.18*near)*3.6
    slide.style.transform = 'translate3d('+(x*100-50)+'%,'+y+'%,0) perspective('+(slideSize*3.4)+'px) rotateY('+a+'deg) scale('+s+')'
    slide.style.zIndex = 1000-Math.round(depth*100)
    if (selected!==current) {
      slide.tabIndex = current===i ? 0 : -1
      slide.toggleAttribute('data-front',current===i)
      ticks[i].setAttribute('aria-pressed',String(i===current))
    }
  })
  if (selected!==current) {
    selected = current
    if (manual) $('#galleryStatus').textContent = slides[current].querySelector('img').alt
    if (keyboard && !drag) slides[current].focus({preventScroll:true})
  }
  return animate
}
let slideSize = deck.offsetHeight
function point(x,y,visible) {
  dot.style.opacity = visible ? '1' : '0'
  dot.style.transform = 'translate(-50%,-50%) translate3d('+x+'px,'+y+'px,0)'
}
function demoCursor() {
  const k = cursorPath.findIndex(p=>p[0]>elapsed)
  if (k<1) return
  const [t0,x0,y0] = cursorPath[k-1], [t1,x1,y1] = cursorPath[k]
  const t = (elapsed-t0)/(t1-t0)
  const mix = t*t*(3-2*t)
  const x = (x0+(x1-x0)*mix)*(compact.matches ? .81 : 1)
  const y = y0+(y1-y0)*mix
  point(x*slideSize,y*slideSize,true)
  hovering = bound(Math.round(position) + (Math.abs(x)>.5 ? Math.sign(x) : 0))
  if (Math.abs(x)>.5 && hovering===Math.round(position)) hovering=-1
}
function running() {
  return visible && !gallery.hidden && !document.hidden
}
function start() {
  if (running() && !raf) raf=requestAnimationFrame(update)
}
function update(now) {
  raf=0
  if (!running()) { lastTime=0; return }
  const dt=lastTime ? Math.max(0,Math.min(64,now-lastTime)) : 0
  lastTime=now
  const auto = !manual && !reduced.matches
  if (auto) {
    elapsed+=dt
    if (elapsed>=17600) { elapsed-=17600; step=0 }
    if (step<cues.length && elapsed>=cues[step][0]) goTo(cues[step++][1])
    if (!mouseInside) demoCursor()
  }
  if (motion) {
    motion.age+=dt
    const t=Math.min(1,motion.age/motion.duration)
    position=motion.from+(target-motion.from)*ease(t)
    if (t===1) { position=target; motion=null }
  }
  const lifting=render(dt)
  if (auto || motion || lifting) start()
  else lastTime=0
}
function goTo(i) {
  target=bound(i)
  const distance=Math.abs(target-position)
  if (reduced.matches || distance<.001) {
    motion=null
    position=target
    render()
  } else {
    motion={from:position,age:0,duration:Math.min(740,280+95*distance)}
    start()
  }
}
function takeControl() {
  clearTimeout(wheelEnd)
  if (!manual && !mouseInside) { hovering=-1; point(0,0,false) }
  manual=true
  start()
}
function replay() {
  clearTimeout(wheelEnd)
  manual=false
  mouseInside=false
  elapsed=step=lastTime=0
  if (reduced.matches) goTo(2)
  else { position=target=0; motion=null; render(); start() }
}
new IntersectionObserver(([entry])=>{
  visible=entry.intersectionRatio>=.42
  lastTime=0
  if (visible) start()
},{threshold:[0,.42]}).observe(deck)
new ResizeObserver(()=>{
  if (!deck.offsetHeight) return
  slideSize=deck.offsetHeight
  render()
}).observe(deck)
document.addEventListener('visibilitychange',()=>{lastTime=0; start()})
reduced.addEventListener('change',()=>{ takeControl(); goTo(Math.round(position)) })

// Use the trackpad's own momentum. Snap only after its last scroll event.
gallery.addEventListener('wheel', e => {
  if (drag || preview.open || e.ctrlKey || e.metaKey || !slideSize) return
  const dx = e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX
  if (!dx || (!e.shiftKey && Math.abs(dx) <= Math.abs(e.deltaY))) return
  e.preventDefault()
  takeControl()
  motion = null
  const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? slideSize : 1
  const spacing = slideSize * (compact.matches ? .35 : .50)
  position = bound(position + dx * unit / spacing)
  target = Math.round(position)
  hovering = -1
  point(0, 0, false)
  render()
  wheelEnd = setTimeout(() => goTo(target), 110)
}, {passive:false})

deck.addEventListener('keydown',e=>{
  if (!['ArrowLeft','ArrowRight','Home','End',' '].includes(e.key)) return
  e.preventDefault()
  if (e.key===' ') {
    if (manual) replay()
    else { takeControl(); goTo(Math.round(position)) }
    return
  }
  takeControl()
  goTo(e.key==='Home'?0:e.key==='End'?slides.length-1:target+(e.key==='ArrowLeft'?-1:1))
})
deck.addEventListener('focusin', e=>{
  if (e.target.matches(':focus-visible') && !manual) {
    takeControl()
    goTo(Math.round(position))
  }
})
deck.addEventListener('pointerdown', e=>{
  if (!e.isPrimary || drag || e.button!==0) return
  takeControl()
  blockClick=false
  const node=e.target.closest('.slide') || deck
  node.setPointerCapture(e.pointerId)
  drag={id:e.pointerId,x:e.clientX,last:e.clientX,t:e.timeStamp,speed:0}
})
deck.addEventListener('pointermove',e=>{
  if (!e.isPrimary) return
  if (!drag) {
    if (e.pointerType==='touch' || reduced.matches) return
    const b=deck.getBoundingClientRect()
    if (manual || e.movementX || e.movementY) {
      mouseInside=true
      hovering=slides.indexOf(e.target.closest('.slide'))
      point(e.clientX-b.left-b.width/2,e.clientY-b.top-b.height/2,true)
      start()
    }
    return
  }
  if (drag.id!==e.pointerId) return
  if (!blockClick) {
    if (Math.abs(e.clientX-drag.x)<6) return
    blockClick=true
    drag.from=position
    motion=null
    deck.classList.add('dragging')
    point(0,0,false)
  }
  drag.speed=drag.speed*.3+.7*(drag.last-e.clientX)/Math.max(8,e.timeStamp-drag.t)
  drag.last=e.clientX
  drag.t=e.timeStamp
  position=bound(drag.from+(drag.x-e.clientX)/(slideSize*.59))
  render()
})
deck.addEventListener('pointerleave',()=>{
  mouseInside=false
  if (!manual) return
  hovering=-1
  point(0,0,false)
  start()
})
function release(e) {
  if (!drag || e.pointerId!==drag.id) return
  const gesture=drag
  drag=null
  deck.classList.remove('dragging')
  if (!blockClick) return
  const speed=e.type==='pointerup' && e.timeStamp-gesture.t<100 ? gesture.speed : 0
  goTo(Math.round(position+Math.max(-.64,Math.min(.64,speed*90/slideSize))))
}
for (const type of ['pointerup','lostpointercapture','pointercancel']) deck.addEventListener(type,release)

function setView(button) {
  const view=button.dataset.view
  gallery.hidden=view!=='play'
  $('.work-panel').hidden=view!=='work'
  $('.intro-panel').hidden=view!=='bio'
  views.forEach((item,i)=>{
    item.setAttribute('aria-pressed',String(item===button))
    if (item===button) item.parentElement.style.setProperty('--offset',i*100+'%')
  })
  if (view==='play') replay()
  else if (!reduced.matches) {
    const panel=view==='work'?$('.work-panel'):$('.intro-panel')
    panel.animate([{opacity:0,transform:'translateY(8px)'},{opacity:1,transform:'none'}],{duration:300,easing:'ease-out'})
  }
  markSection()
}
views.forEach(button=>button.onclick=()=>setView(button))
const layouts=document.querySelectorAll('.layouts button')
layouts.forEach((button,i)=>button.onclick=()=>{
  projects.classList.toggle('list',i===1)
  layouts.forEach(item=>item.setAttribute('aria-pressed',String(item===button)))
  markSection()
})
render()
preview.querySelector('button').onclick = () => preview.close()
preview.onclick = e => {
  const box = preview.getBoundingClientRect()
  if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom) preview.close()
}

const copy = document.querySelector('#copyEmail')
const notice = document.querySelector('#notice')
let timer
copy.onclick = async () => {
  const address = copy.querySelector('span')
  try {
    await navigator.clipboard.writeText(address.textContent)
    notice.textContent = 'Email copied'
  } catch {
    window.getSelection().selectAllChildren(address)
    notice.textContent = 'Address selected. Copy to clipboard.'
  }
  clearTimeout(timer)
  timer = setTimeout(() => { notice.textContent = '' }, 2400)
}
document.querySelector('#year').textContent = new Date().getFullYear()
