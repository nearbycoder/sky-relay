import '../website/base.css'
import './ui/hud.css'
import './ui/panels.css'
import './ui/tools.css'
import './ui/workshop.css'
import './ui/input.css'
import './ui/courier-camera.css'
import { MenuInput } from './ui/navigation'
import { loadOptions, saveOptions } from './ui/settings'
import { Commands } from './ui/commands'
import { SaveStore } from './saves/storage'
import { catchUp } from './saves/offline'
import { finishMode, parseChallenge } from './modes'
import { remember } from '../website/scores'
import { Core, STEP, log } from '../engine/core'
import { Viewport } from '../engine/rendering/renderer'
import { Controls } from '../engine/input'
import { Mixer } from '../engine/audio/mixer'
import { population } from './state'
import { skills } from './economy/upgrades'
import { Session } from './session'
import { Hud } from './ui/hud'
import { Panels } from './ui/panels'
import { asset, $, site, escapeText } from '../website/shared'

async function main() {
  const stage = (text: string) => {
    $('#loadinfo').textContent = text
  }
  const canvas = $<HTMLCanvasElement>('#world')
  if (!window.WebAssembly) throw Error('This browser needs WebAssembly to run Sky Relay.')
  const settings = loadOptions()
  const mixer = new Mixer(settings)
  const [core, view] = await Promise.all([Core.load(), Viewport.create(canvas, settings, stage)])
  stage('Aligning the stepping stones')
  const store = new SaveStore(core, (msg) => hud?.toast(msg, 4000))
  const loaded = await store.init()
  const g = new Session(core, loaded.state)
  g.speedCap = settings.cap
  g.refresh()
  const hud: Hud = new Hud(g, view, settings),
    panels = new Panels(g, hud, settings, store)
  const nav = new MenuInput(panels, dispatch)
  const controls = new Controls(
    view,
    settings,
    dispatch,
    () => mixer.unlock(),
    nav,
    () => {
      hud.lastRev = -1
    },
  )
  const commands = new Commands(panels, controls, show)
  view.load(g)
  view.frame(g, 0)
  hud.tick(0, false)
  const loading = $('#loading')
  loading.style.opacity = '0'
  loading.style.pointerEvents = 'none'
  setTimeout(() => loading.remove(), 520)
  const focus = () => canvas.focus({ preventScroll: true })
  let backToMenu = false
  function show(page: string) {
    if (page === 'menu' || page === '') backToMenu = false
    if (panels.page === 'menu' && page) backToMenu = true
    const wasEditing = panels.workshop.active
    controls.clear()
    controls.capture = panels.settings.capture = undefined
    panels.show(page)
    if (wasEditing && !panels.workshop.active) view.frame(g, 0, true)
    if (!page) focus()
  }
  function restart() {
    g.reset()
    view.resetCamera()
    show('')
    hud.mount()
  }
  function dispatch(action: string) {
    const [a, k] = action.split(':'),
      s = g.state
    const delegate = (act: string) =>
      void commands.run(act).catch((e) => {
        if (e?.name !== 'AbortError') hud.toast(e.message || 'Could not finish that action.', 4300)
      })
    if (commands.busy) return
    if (a === 'key') {
      delegate(action)
      return
    }
    if (a === 'watch') {
      const feed = panels.feed
      const type = panels.page === 'couriers' ? panels.type : -1
      if (!feed.camera.open(+k, type)) return
      feed.from = panels.page
      show('watch')
      return
    }
    if (panels.feed.active) {
      const feed = panels.feed,
        cam = feed.camera
      if (['camBack', 'padBack', 'close', 'menu'].includes(a)) {
        show(feed.from)
        return
      }
      if (a === 'camMove') {
        feed.chooseUnit(cam.selection.index + Number(k))
        return
      }
      if (a === 'camSolo' || a === 'camWide') {
        if (a === 'camSolo') cam.selection.solo = !cam.selection.solo
        else cam.overview()
        panels.draw(true)
        return
      }
    }
    if (a === 'padBack') {
      if (panels.page === 'confirm') delegate('cancel')
      else if (panels.page === 'edit') show('network')
      else if (panels.page === 'challenge') show('modes')
      else if (backToMenu && panels.page !== 'menu') show('menu')
      else show(g.result ? 'result' : '')
      return
    }
    if (panels.page === 'confirm' && !['confirm', 'cancel', 'enter', 'padNext', 'padPrev'].includes(a)) {
      if (a === 'menu' || a === 'close') delegate('cancel')
      return
    }
    if (a === 'menu') {
      if (!panels.open) show('menu')
      else if (panels.page === 'result') show('menu')
      else show(g.result ? 'result' : '')
      return
    }
    if (a === 'close') {
      show(g.result ? 'result' : '')
      return
    }
    if (a === 'restart') {
      restart()
      return
    }
    if (a === 'enter') {
      const btn = document.activeElement as HTMLButtonElement
      if (btn?.matches('#screen button')) btn.click()
      else if (g.result) restart()
      else if (panels.open) show('')
      return
    }
    if (a === 'recenter') {
      view.resetCamera()
      return
    }
    if (a === 'hide') {
      settings.minimal = !settings.minimal
      saveOptions(settings)
      hud.mount()
      return
    }
    if (a === 'fullscreen') {
      if (document.fullscreenElement) void document.exitFullscreen()
      else if (document.documentElement.requestFullscreen)
        void document.documentElement
          .requestFullscreen()
          .catch(() => hud.toast('Fullscreen is unavailable here.'))
      else hud.toast('Use your browser’s fullscreen control.')
      return
    }
    if (a === 'sound') {
      settings.sound = !settings.sound
      if (settings.sound) mixer.unlock()
      saveOptions(settings)
      hud.mount()
      return
    }
    if (['upgrades', 'map', 'couriers', 'network', 'controls', 'build', 'settings', 'journal'].includes(a)) {
      if (panels.page === a) {
        show(g.result ? 'result' : '')
        return
      }
      if (a === 'upgrades') panels.branch = 'Mobility'
      if (a === 'couriers') {
        panels.type = 0
        panels.buyCount = 1
      }
      show(a)
      return
    }
    if (a === 'fastbuy' && g.receipt) {
      if (g.purchase('double')) hud.toast('Double jump equipped', 1300)
      return
    }
    if (a === 'fastdeploy' && g.receipt) {
      if (g.deploy(g.receipt.id)) hud.toast('Runner online', 1300)
      return
    }
    if (a === 'rerun' && g.receipt) {
      g.travel(g.receipt.id)
      view.resetCamera()
      hud.mount()
      return
    }
    if (a === 'assign') {
      show('couriers')
      panels.selected = +k
      panels.draw()
      return
    }
    if (!panels.open) return
    if (a === 'branch') panels.branch = k as typeof panels.branch
    else if (a === 'buy') {
      if (g.purchase(k)) hud.toast((skills.find((v) => v.id === k)?.name ?? k) + ' installed', 1300)
      else hud.toast('More resources needed.')
    } else if (a === 'type') panels.type = +k
    else if (a === 'count') panels.buyCount = +k
    else if (a === 'deploy') {
      const result = panels.page === 'result'
      const n = result ? 1 : panels.buyCount
      if (g.deploy(result ? s.route : panels.selected, result ? 0 : panels.type, n))
        hud.toast(n === 1 ? 'Courier online' : n + ' couriers online', 1400)
      else hud.toast('Check capacity, route abilities and Energy.')
    } else {
      delegate(action)
      return
    }
    panels.draw(true)
  }
  document.addEventListener('fullscreenchange', () => {
    view.resize()
    hud.mount()
  })
  window.addEventListener('resize', () => view.resize())
  document.addEventListener('click', (e) => {
    const target = (e.target as HTMLElement).closest<HTMLElement>('[data-act]')
    if (!target || target.matches(':disabled')) return
    mixer.unlock()
    mixer.sound('press')
    dispatch(target.dataset.act!)
    if (!panels.open) focus()
  })
  document.addEventListener('change', (e) => {
    const target = e.target as HTMLSelectElement
    if (panels.feed.active && target.dataset.camera) {
      if (panels.feed.select(target)) panels.draw(true)
      return
    }
    commands.change(target)
    if (target.dataset.field === 'line') {
      panels.selected = +target.value
      panels.draw(true)
    }
  })
  document.addEventListener('input', (e) => {
    if (e.target instanceof HTMLInputElement && e.target.type === 'range') {
      if (panels.feed.active && e.target.dataset.camera) panels.feed.select(e.target)
      else commands.change(e.target)
    }
  })
  let hiddenAt = 0,
    saveAt = performance.now(),
    lastRev = g.revision,
    awardAt = 0
  let clock = performance.now(),
    acc = 0,
    menuClock = 0,
    lastThreshold = 0
  const persist = () => {
    if (commands.busy || store.protected || (document.hidden && hiddenAt)) return
    void store.save(g.state)
    lastRev = g.revision
    saveAt = performance.now()
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      controls.clear()
      persist()
      if (!commands.busy) store.checkpoint(g.state)
      hiddenAt = Date.now()
    } else if (hiddenAt) {
      const report = catchUp(core, g.state)
      hiddenAt = 0
      g.refresh()
      clock = performance.now()
      if (report && report.elapsed >= 60 && !['confirm', 'challenge'].includes(panels.page)) {
        panels.library.offline = report
        show('offline')
      }
      persist()
    }
  })
  window.addEventListener('pagehide', () => {
    if (!hiddenAt && !commands.busy) {
      persist()
      store.checkpoint(g.state)
    }
  })
  const query = new URL(location.href).searchParams
  const challenge = parseChallenge(query.get('challenge') || '')
  if (challenge) {
    await panels.library.load()
    panels.library.config = challenge
    show('challenge')
  } else if (query.get('mode') === 'daily') {
    await panels.library.load()
    const day = new Date().toISOString().slice(0, 10)
    const index = panels.library.saves.findIndex(
      (s) => s?.mode === 'Daily Network' && s.day === day && !s.done,
    )
    if (index >= 0) await commands.run('slot:' + (index + 1))
    else if (panels.library.saves.includes(undefined)) await commands.start('Daily Network')
    else {
      show('modes')
      hud.toast('All slots are in use. Choose a slot to start the daily dispatch.', 5500)
    }
    history.replaceState(null, '', location.pathname)
  } else if (loaded.offline && loaded.offline.elapsed >= 60) {
    panels.library.offline = loaded.offline
    show('offline')
  } else if (store.warning) hud.toast(store.warning, 6500)
  if (!store.protected) persist()
  const flash = $('#flash')
  clock = performance.now()
  function render(now: number) {
    if (import.meta.env.DEV && query.has('capture')) return
    const dt = Math.min(0.12, Math.max(0, (now - clock) / 1000))
    clock = now
    if (document.hidden) {
      requestAnimationFrame(render)
      return
    }
    controls.pad(dt)
    if (finishMode(g.state)) {
      remember(g.state)
      g.refresh()
      g.notify('best', undefined, g.position)
      show('score')
      persist()
    }
    if (!panels.open) {
      acc += dt
      while (acc + 1e-9 >= STEP) {
        controls.steer(g, STEP)
        g.tick(controls.read(STEP))
        acc -= STEP
        if (g.result && !g.continueJourney()) {
          show('result')
          acc = 0
          break
        }
      }
    } else {
      menuClock += dt
      if (menuClock >= 0.1) {
        g.accrue(menuClock)
        menuClock = 0
        if (now - lastThreshold > 1000) {
          lastThreshold = now
          if (Object.values(g.state.lines).some((l) => l.threshold > 0)) g.refresh()
        }
        panels.wallet()
      }
    }
    for (const e of g.events) {
      mixer.sound(e.type)
      controls.feedback(e.type)
      if (e.text) hud.toast(e.text, e.type === 'secret' ? 3600 : undefined)
      if (e.position) view.fx.burst(e.position, e.type, view.t)
      if (e.type === 'respawn' || e.type === 'travel') view.resetCamera()
      if (e.type === 'fall' && settings.motion) {
        flash.classList.remove('fire')
        flash.animate(
          [
            { opacity: 0 },
            { opacity: 0.96, backgroundColor: '#102747', offset: 0.54 },
            { opacity: 0.94, backgroundColor: '#102747', offset: 0.67 },
            { opacity: 0 },
          ],
          { duration: 548 },
        )
      }
      if (e.type === 'pickup') hud.burst(log(g.route.pay * 0.12))
      if (['boost', 'best', 'finish', 'ascend'].includes(e.type) && settings.motion) {
        flash.classList.remove('fire')
        void flash.offsetWidth
        flash.classList.add('fire')
      }
    }
    g.events.length = 0
    if (!panels.open && now > awardAt && g.pendingAwards.length && !g.receipt && !hud.showingToast) {
      const count = g.pendingAwards.length
      hud.toast('Award · ' + g.pendingAwards.shift() + (count > 1 ? '  +' + (count - 1) + ' more' : ''), 2450)
      g.pendingAwards = []
      mixer.sound('medal')
      awardAt = now + 3500
    }
    if ((now - saveAt > 10000 || (lastRev !== g.revision && now - saveAt > 480)) && !store.protected)
      persist()
    mixer.update(dt, population(g.state), g.route.sector, panels.open)
    if (panels.feed.active) panels.feed.tick(dt)
    else if (panels.workshop.active) panels.workshop.plan.tick(dt)
    else if (!panels.open || g.result || view.freeCamera) {
      if (!panels.open) view.adapt(dt)
      view.frame(g, dt, panels.open && !g.result, panels.open ? 1 : Math.max(0, Math.min(1, acc / STEP)))
      hud.tick(dt, controls.gamepad)
    }
    requestAnimationFrame(render)
  }
  if (import.meta.env.DEV)
    Object.assign(window, { relay: { g, hud, panels, view, controls, dispatch, settings, store, commands } })
  requestAnimationFrame(render)
}
main().catch((err) => {
  console.error(err)
  const boot = $('.boot')
  boot.innerHTML = `<img src="${asset('mark.svg')}" alt=""><strong>Launch interrupted</strong><p id="loadinfo">${escapeText(err.message)}<br>Use a current browser with hardware acceleration and WebGL 2 or WebGPU enabled.</p><a class="action" href="">Retry</a><a class="action ghost" href="${site()}">Back home</a>`
})
