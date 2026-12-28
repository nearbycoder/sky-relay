import { $, $$, asset, escapeText, github, icon, playUrl } from './shared'
import { competitions, communityScores, localScores, scoreLabel, sorted, type Score } from './scores'
import { sectors } from '../worlds/climate'
import { couriers } from '../game/automation/network'
import { enhanceChoices } from './choices'
import { pages } from './pages'

const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const pressed = (buttons: HTMLElement[], i: number) =>
  buttons.forEach((b, n) => b.setAttribute('aria-pressed', String(n === i)))
const wrap = (i: number, n: number) => (i + n) % n
const art = (file: string) => asset('art/' + file + '.webp')
const district = (i: number) => art('world-' + i)
const bar = $('#bar'),
  burger = $('#burger')
const nav = $$<HTMLAnchorElement>('#nav a')
const sections = nav.map((a) => $(a.hash))
for (const el of $$('[data-icon]')) el.innerHTML = icon(el.dataset.icon!)
for (const link of $$<HTMLAnchorElement>('[data-repo]')) link.href = github + link.dataset.repo
const dialog = $<HTMLDialogElement>('#overlay'),
  content = $('#dialog-content')
function menu(on: boolean) {
  bar.classList.toggle('open', on)
  burger.innerHTML = icon(on ? 'x' : 'menu')
  burger.setAttribute('aria-expanded', String(on))
  burger.setAttribute('aria-label', on ? 'Close navigation' : 'Open navigation')
}
burger.onclick = () => menu(!bar.classList.contains('open'))
document.addEventListener('click', (e) => {
  const el = e.target as Element
  if (!e.composedPath().includes(burger) && bar.classList.contains('open')) menu(false)
  const name = el.closest<HTMLElement>('[data-open]')?.dataset.open
  if (name) open(name)
})
document.addEventListener('keydown', (e) => {
  if (e.code === 'Escape' && bar.classList.contains('open')) {
    menu(false)
    burger.focus()
  }
  if (dialog.open && dialog.classList.contains('gallery') && e.code.startsWith('Arrow')) {
    changeWorld(world + (['ArrowLeft', 'ArrowUp'].includes(e.code) ? -1 : 1))
  }
})
let last = -1
function scroll() {
  const here = sections.reduce(
    (i, s, n) => (s.getBoundingClientRect().top <= Math.min(185, innerHeight / 3) ? n : i),
    0,
  )
  bar.classList.toggle('scrolled', scrollY > 50)
  if (last === here) return
  last = here
  nav.forEach((a, i) => {
    a.classList.toggle('active', i === here)
    if (i === here) a.setAttribute('aria-current', 'location')
    else a.removeAttribute('aria-current')
  })
}
window.addEventListener('scroll', scroll, { passive: true })
window.addEventListener('resize', scroll)
scroll()
let notice = 0
function announce(message: string) {
  clearTimeout(notice)
  $('#announce').textContent = message
  notice = window.setTimeout(() => ($('#announce').textContent = ''), 3200)
}

// Music is opt-in. Only one source should play across the site, player and game.
const sound = $('#sound')
const music = new Audio()
music.preload = 'none'
music.loop = true
music.volume = 0.42
music.src = asset('audio/flow.mp3')
let listen = false
function syncAudio() {
  if (listen && !document.hidden && !dialog.open)
    void music.play().catch((e) => {
      if (e.name === 'AbortError') return
      listen = false
      syncAudio()
      announce('Music playback is unavailable.')
    })
  else music.pause()
  sound.setAttribute('aria-pressed', String(listen))
  sound.innerHTML = icon(listen ? 'volume-2' : 'volume-x')
  sound.title = listen ? 'Pause music' : 'Play music'
  sound.setAttribute('aria-label', sound.title)
}
sound.onclick = () => {
  listen = !listen
  syncAudio()
}

let scene = 0
const slides = [
  ['sky-relay', 'Mica and Runner'],
  ['world-0', sectors[0].name],
  ['world-3', sectors[3].name],
  ['world-4', sectors[4].name],
]
const images = [$<HTMLImageElement>('.hero-art')]
$('#thumbnails').innerHTML = slides
  .map(
    ([id, title]) =>
      `<button aria-label="Show ${title}" title="${title}"><img width="128" height="80" alt="" src="${art(id)}"></button>`,
  )
  .join('')
const thumbs = $$('#thumbnails button')
function changeScene(to: number) {
  scene = wrap(to, slides.length)
  pressed(thumbs, scene)
  if (!images[scene]) {
    const img = new Image()
    img.className = 'hero-art'
    img.alt = ''
    img.src = art(slides[scene][0])
    $('.scenes').append(img)
    images[scene] = img
  }
  const wanted = scene
  function show() {
    if (scene !== wanted) return
    $('.hero').classList.toggle('scene', scene > 0)
    images.forEach((el, i) => el.classList.toggle('current', i === scene))
  }
  const img = images[scene]
  if (img.complete) show()
  else img.onload = show
}
thumbs.forEach((b, i) => (b.onclick = () => changeScene(i)))
for (const b of $$('[data-slide]')) b.onclick = () => changeScene(scene + Number(b.dataset.slide))
changeScene(0)

const moves = [
  [
    'double',
    'Double jump',
    'chevrons-up',
    'Space × 2',
    'Kick off in midair to reach the raised launch pad on Sunrise Steps. Unlock for 24 Energy.',
  ],
  [
    'dash',
    'Air dash',
    'fast-forward',
    'E',
    'Burst forward to catch the next platform. Upgrade the thrusters for a longer reach.',
  ],
  [
    'hook',
    'Grappling hook',
    'cable',
    'F',
    'Pull toward a floating anchor and use the extra height to reach the canopy.',
  ],
  [
    'glide',
    'Glide',
    'wind',
    'Hold Space',
    'Open the Airfoil as you fall. Drift across the Fractured Isles and land on distant outcrops.',
  ],
]
const demo = $<HTMLVideoElement>('#move-video')
// Some browser builds ship without a system H.264 or AAC decoder.
// Choose the compatible file before assigning src to avoid two downloads.
function videoSource(name: string, withSound = false) {
  const mp4 = withSound ? 'video/mp4; codecs="avc1.640028, mp4a.40.2"' : 'video/mp4; codecs="avc1.640028"'
  const webm = withSound ? 'video/webm; codecs="vp9, opus"' : 'video/webm; codecs="vp9"'
  const suffix = !demo.canPlayType(mp4) && demo.canPlayType(webm) ? '.webm' : '.mp4'
  return asset('media/' + name + suffix)
}
const motion = $('#motion')
let paused = reduced.matches,
  visible = false,
  move = 0
$('#moves').innerHTML = moves
  .map(
    ([, name, id, key, hint], i) =>
      `<article><button aria-controls="explain-${i} move-video">${icon(id)}${name}<kbd>${key}</kbd></button><p id="explain-${i}" hidden>${hint}</p></article>`,
  )
  .join('')
function syncDemo() {
  const wants = !paused && visible && !document.hidden && !dialog.open
  if (visible && demo.dataset.clip !== moves[move][0]) {
    demo.dataset.clip = moves[move][0]
    demo.src = videoSource(demo.dataset.clip)
    demo.setAttribute('aria-label', moves[move][1] + ' in Sky Relay')
    demo.preload = 'metadata'
    demo.muted = true
  }
  if (wants)
    void demo.play().catch((e) => {
      if (e.name !== 'AbortError') {
        paused = true
        syncDemo()
      }
    })
  else demo.pause()
  motion.innerHTML = icon(paused ? 'play' : 'pause')
  motion.setAttribute('aria-label', paused ? 'Play demonstration' : 'Pause demonstration')
}
motion.onclick = () => {
  paused = !paused
  syncDemo()
}
const moveButtons = $$('#moves button')
function selectMove(i: number) {
  move = i
  pressed(moveButtons, i)
  $$('#moves p').forEach((p, n) => (p.hidden = n !== i))
  syncDemo()
}
moveButtons.forEach((btn, i) => (btn.onclick = () => selectMove(i)))
selectMove(0)
new IntersectionObserver((entries) => {
  visible = entries[0].isIntersecting
  syncDemo()
}).observe(demo)
document.addEventListener('visibilitychange', () => {
  syncAudio()
  syncDemo()
})

let world = 0
const places = $('#places')
places.innerHTML = sectors
  .map(
    (s, i) =>
      `<button title="${s.name}" aria-label="${s.name}"><img loading="lazy" src="${district(i)}" alt=""></button>`,
  )
  .join('')
const placeButtons = $$('#places button')
function changeWorld(i: number) {
  world = wrap(i, sectors.length)
  const sector = sectors[world]
  pressed(placeButtons, world)
  const image = $<HTMLImageElement>('#panorama')
  image.alt = sector.name + ' in Sky Relay'
  image.src = district(world)
  $('#district-copy').innerHTML = `<h2 class="display">${sector.name}</h2><p class="lead">${sector.story}</p>`
  $('#world-no').textContent = '0' + (world + 1)
  if (dialog.open && dialog.classList.contains('gallery')) {
    const pic = $<HTMLImageElement>('img', content)
    pic.src = image.src
    pic.alt = image.alt
    $('#slide-name').textContent = sector.name
    dialog.setAttribute('aria-label', image.alt)
  }
}
placeButtons.forEach((b, i) => (b.onclick = () => changeWorld(i)))
for (const b of $$('[data-world]')) b.onclick = () => changeWorld(world + Number(b.dataset.world))
changeWorld(0)

let chosen = 1
const names = ['Mica', ...couriers.map((c) => c.name)]
const turntable = $('#turntable')
let exhibit: Awaited<ReturnType<typeof import('./turntable').mount>> | undefined
$('#profiles').innerHTML = names
  .map(
    (name, i) =>
      `<button aria-label="Meet ${name}"><img loading="lazy" src="${art('unit-' + (i + 1))}" alt=""><span>${name}</span></button>`,
  )
  .join('')
const profiles = $$('#profiles button')
function selectProfile(i: number) {
  chosen = i
  pressed(profiles, i)
  const c = couriers[i - 1],
    name = names[i]
  const img = $<HTMLImageElement>('img', turntable)
  img.src = art('unit-' + (i + 1))
  img.alt = name
  const stats = c
    ? ['Speed', c.speed + '×', 'Payload', c.carry + '×', 'Base cost', c.cost.toLocaleString('en-US')]
    : ['First stop', sectors[0].name]
  $('#description').innerHTML = `<div class="label">${c?.tag ?? 'Pilot · You'}</div><h3>${name}</h3>
 <p>${c?.hint ?? 'A courier with a red scarf and one last package to deliver. Find a path between the wind farms and the heart of the sky.'}</p>
 <div class="ratings">${stats.map((label, j) => (j % 2 ? '' : `<div><small>${label}</small>${stats[j + 1]}</div>`)).join('')}</div>`
  exhibit?.show(i, name)
}
profiles.forEach((b, i) => (b.onclick = () => selectProfile(i)))
selectProfile(1)
function near(el: Element, fn: () => Promise<void>) {
  const observer = new IntersectionObserver(
    (entries) => {
      if (entries[0].isIntersecting) {
        observer.disconnect()
        void fn()
      }
    },
    { rootMargin: '260px' },
  )
  observer.observe(el)
}
near(turntable, async () => {
  try {
    exhibit = await (await import('./turntable')).mount(turntable)
    exhibit.show(chosen, names[chosen])
  } catch {
    $('.spin-cue').hidden = true
  }
})
near($('#bots'), async () => {
  try {
    await (await import('./lab')).lab()
  } catch {
    $('.diagram').innerHTML =
      '<p class="fallback">This demo needs WebAssembly and Canvas. Try a current browser.</p>'
  }
})

const picker = $<HTMLSelectElement>('#competition')
picker.innerHTML = competitions.map((m) => `<option>${m}</option>`).join('')
let published: Score[] | undefined,
  loading = false,
  error = false
function records() {
  const mode = competitions[picker.selectedIndex]
  const today = new Date().toISOString().slice(0, 10)
  const rows = sorted([...localScores(), ...(published ?? [])], mode)
    .filter((r) => mode !== 'Daily Network' || r.day === today)
    .slice(0, 6)
  const lines = rows.map(
    (r, i) =>
      `<div class="record"><b>0${i + 1}</b>${r.url ? `<a href="${r.url}">${escapeText(r.pilot)}</a>` : 'You'}<strong>${scoreLabel(r.mode, r.value)}</strong></div>`,
  )
  const blank = published
    ? 'No records here yet. Be the first to post a run.'
    : 'Finish a challenge to record your best run on this device.'
  $('#records').innerHTML = `${mode === 'Daily Network' ? `<span class="label">${today} · UTC</span>` : ''}
 ${lines.join('') || `<p>${blank}</p>`}
 ${error ? '<p>GitHub is unavailable. Your local results are still here.</p>' : ''}
 <button id="load-board" class="ink-link" ${loading ? 'disabled' : ''}>${loading ? 'Checking GitHub…' : (published ? 'Refresh' : 'Load') + ' community scores'}${icon('refresh-cw', 15)}</button>
 <small>Local runs and self-reported scores from public GitHub issues.</small>`
  $('#load-board').onclick = async () => {
    loading = true
    error = false
    records()
    try {
      published = await communityScores()
    } catch {
      error = true
    }
    loading = false
    records()
  }
}
picker.onchange = records
enhanceChoices()
records()
window.addEventListener('storage', (e) => {
  if (e.key === 'sky-relay.records') records()
})
$('#watch').onclick = () => open('trailer')
$('#dismiss').onclick = () => dialog.close()
dialog.addEventListener('click', (e) => {
  if (e.target === dialog) {
    const r = dialog.getBoundingClientRect()
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dialog.close()
  }
})
dialog.addEventListener('close', () => {
  content.replaceChildren()
  syncDemo()
  syncAudio()
  records()
})
function open(kind: string) {
  let body = '',
    label = '',
    type = ''
  if (kind === 'trailer' || kind === 'tour') {
    label = kind === 'tour' ? 'A tour of the skyways' : 'Sky Relay · Gameplay trailer'
    type = 'video'
    body = `<div class="toolbar">${label}</div><video controls autoplay playsinline aria-label="${label}" poster="${art(kind === 'tour' ? 'world-0' : 'sky-relay')}" src="${videoSource(kind, true)}"></video>`
  } else if (kind === 'play') {
    label = 'Play Sky Relay'
    type = 'game'
    body = `<div class="toolbar">Sky Relay<a href="${playUrl()}">Full page ${icon('arrow-up-right', 17)}</a></div><iframe src="${playUrl()}" allow="fullscreen; gamepad; autoplay" allowfullscreen title="${label}"></iframe>`
  } else if (kind === 'gallery') {
    type = 'gallery'
    label = sectors[world].name
    body = `<div class="toolbar"><button class="circle" aria-label="Previous screenshot" id="prev">${icon('chevron-left')}</button><button class="circle" id="next" aria-label="Next screenshot">${icon('chevron-right')}</button><span id="slide-name">${label}</span></div><img src="${district(world)}" alt="${label} in Sky Relay">`
  } else {
    if (!Object.hasOwn(pages, kind)) return
    const info = pages[kind]
    label = info[0]
    body = `<article class="pagelet"><h2>${label}</h2>${info[1]}</article>`
  }
  dialog.className = type
  dialog.setAttribute('aria-label', label)
  content.innerHTML = body
  dialog.showModal()
  dialog.scrollTop = 0
  if (type === 'gallery') {
    $('#prev').onclick = () => changeWorld(world - 1)
    $('#next').onclick = () => changeWorld(world + 1)
  }
  if (type === 'game') $('iframe', dialog).focus()
  syncDemo()
  syncAudio()
}
