import { $, icon, crystal } from '../../website/shared'
import { format, log, fmtTime, quantity, dist, ZERO } from '../../engine/core'
import type { Session } from '../session'
import { resources, icons, population } from '../state'
import { rank, skillCost, skills, lockReason } from '../economy/upgrades'
import type { Viewport } from '../../engine/rendering/renderer'
import { allowed, capacity, deployCost } from '../automation/network'
import { modeHint } from '../modes'
import { gate, activeLines } from '../progression'
import { touch } from './touch'
import { control, xbox } from './button'
import { pretty, type Options, type Action } from '../../engine/input'
import { artifactId, relics } from '../../worlds/hollows'
import { lane, twin } from '../../worlds/topology'
import { observatories } from '../../worlds/observatories'
import { ENDLESS } from '../../worlds/routes'
import { sectors } from '../../worlds/climate'
export { control, key } from './button'
export function currency(id: number, size = 21) {
  return id === 0 ? crystal(size) : icon(icons[id], size, 'currency c' + id)
}
export function round(action: string, label: string, symbol: string, size = 20) {
  return `<button class="round" aria-label="${label}" data-act="${action}" title="${label}">${icon(symbol, size)}</button>`
}
export function tokens(s: Session['state'], opts: Options) {
  return s.balances
    .map((b, i) =>
      i === 0 || b > ZERO / 2 || s.rates[i] > ZERO / 2
        ? `<span class="token" title="${resources[i]}">${currency(i, 20)}<b data-wallet="${i}">${s.mode === 'Sandbox' ? '∞' : format(b, opts.notation)}</b></span>`
        : '',
    )
    .join('')
}
export class Hud {
  element = $('#hud')
  private toastEl = $('#toast')
  lastRev = -1
  timeout = 0
  private amount = 0
  private lastCount = ''
  private lastHint = ''
  private lastRate = 0
  private route = -1
  constructor(
    public g: Session,
    public view: Viewport,
    public opts: Options,
  ) {
    this.amount = quantity(g.state.balances[0])
    this.mount()
  }
  mount() {
    const { opts: o, g } = this
    const r = g.route
    const tool = (a: Action, label: string, symbol: string, extra = '') =>
      `<button id="btn-${a}" data-act="${a}" class="tool ${extra}" aria-label="${label}" title="${label} · ${pretty(o.keys[a])}">${icon(symbol, 22)}<span>${label}</span>${control(o, a)}</button>`
    this.element.className = o.minimal ? 'minimal' : ''
    this.element.innerHTML = `
   <div class="tl"><button class="statusbox location" data-act="map" title="Choose a route">
     <div class="location-icon">${icon('map-pin', 24)}</div>
     <div><span class="label">${sectors[r.sector].name}</span><h2>${r.name}</h2></div>${icon('chevron-down', 17)}
   </button>
   <div id="objective" class="hint objective"></div><div id="mode-hint" class="hint"></div><aside id="reward"></aside></div>
   <button class="statusbox wallet" data-act="network" aria-label="Production details">
    <div class="energy-icon">${crystal(30)}</div>
    <span><small class="label">Energy</small><strong id="energy">0</strong></span>
    <span id="rate">+0/s</span>
    <span class="bank" id="bank"></span>
   </button>
   <div class="tr">
    <div class="row">${round('sound', o.sound ? 'Mute' : 'Unmute', o.sound ? 'volume-2' : 'volume-x')}${round('fullscreen', 'Fullscreen', document.fullscreenElement ? 'minimize' : 'maximize')}${round('menu', 'Pause menu', 'menu', 22)}</div>
    <div class="pad-help pause-tag">${xbox('Menu')} Menu</div><div id="clock"></div><span id="stats"></span>
    <aside id="arrival" role="status" hidden></aside>
   </div>
   <div class="world-label" id="target"></div>
   <div class="world-label" id="nook-label"></div>
   <div class="world-label" id="tower-label"></div>
   <div class="world-label" id="anchor-label"></div>
   <div class="world-label side-label" id="fork-left"></div><div class="world-label side-label" id="fork-right"></div>
   <div class="world-label" id="pad-label"></div>
   <div class="world-label" id="terminal-label"></div>
   <div id="dock">${tool('upgrades', 'Upgrades', 'chevrons-up', 'hot')}${tool('couriers', 'Couriers', 'bot')}${tool('map', 'Map', 'map')}${tool('build', 'Build', 'construction')}</div>
   <div id="help"></div><div id="abilities"></div>
  `
    if (g.arrival && !o.minimal) {
      const epilogue = g.arrival.id === ENDLESS
      const index = epilogue ? 7 : Math.floor(g.arrival.id / 10)
      const area = sectors[index],
        el = $('#arrival')
      el.innerHTML =
        '<small>' +
        icon(epilogue ? 'sparkles' : 'radio-tower', 14) +
        (epilogue ? 'Homeward delivered' : 'District 0' + (index + 1) + ' online') +
        '</small>' +
        '<strong>' +
        (epilogue ? 'The light returns' : area.name) +
        '</strong>' +
        '<p>' +
        (epilogue
          ? 'The wind farm lights up below. Beyond the last ring, a new signal calls Mica into Deep Orbit.'
          : area.story) +
        '</p>'
      el.hidden = false
      if (o.motion) el.classList.add('arriving')
    }
    this.route = r.id
    this.lastRev = -1
    this.lastCount = ''
    this.lastHint = ''
    this.lastRate = -1
    this.refresh()
  }
  refresh() {
    const g = this.g,
      s = g.state,
      r = g.route,
      o = this.opts,
      l = g.line
    touch(s, o)
    const n = population(s)
    const id = twin(r.id)
    let hint = g.exploring
      ? 'Exploring · Return to launch to record a run.'
      : g.receipt && id >= 0 && g.p[2] > -4.2
        ? 'Head left or right. Both paths rejoin.'
        : ''
    if (g.waitingGate && g.line) {
      const goal = gate(s, g.waitingGate)
      hint =
        'Restore ' +
        sectors[g.waitingGate].name +
        ' · ' +
        goal.complete +
        '/' +
        goal.need +
        ' routes · ' +
        n +
        '/' +
        goal.crews +
        ' bots · ' +
        format(s.earned[goal.type], o.notation) +
        '/' +
        format(goal.funds, o.notation) +
        ' ' +
        resources[goal.type]
    }
    $('#objective').innerHTML = hint
      ? '<span class="dot"></span><span>' + hint + '</span>'
      : `<span class="dot"></span><span>${l && r.id === 0 && !l.best.shortcut && rank(s, 'double') ? 'Double jump to the high pad on the left.' : l ? 'Beat your best time of ' + fmtTime(l.best.seconds) : r.brief}</span>`
    const reward = $('#reward'),
      current = g.receipt
    reward.hidden = !current || o.minimal
    if (current) {
      const data = current.data,
        line = s.lines[current.id]
      const record = data.adopted && data.old > 0
      const dbl = rank(s, 'double')
      const unit = deployCost(s, 0),
        unlocked = allowed(s, line, 0)
      const paid = line.fleet.some((n) => n > 0)
      const value = data.improvement > 0 ? ' · +' + Math.round(data.improvement * 100) + '% flow' : ''
      reward.innerHTML =
        '<div class="spread"><strong>' +
        icon(record ? 'trophy' : 'flag', 15) +
        ' ' +
        (record ? 'New best!' : data.newRoute ? 'Relay online!' : 'Delivered') +
        '</strong><span>' +
        fmtTime(data.run.seconds) +
        '</span></div>' +
        '<div class="earned">' +
        currency(data.resource, 18) +
        ' +' +
        format(data.reward, o.notation) +
        ' ' +
        resources[data.resource] +
        value +
        '</div>' +
        (current.id === 0 && !dbl
          ? '<button data-act="fastbuy" ' +
            (s.balances[0] < log(24) ? 'disabled' : '') +
            '>' +
            icon('chevrons-up', 16) +
            ' Double jump <span>' +
            crystal(14) +
            '24</span></button>'
          : '') +
        (paid
          ? '<small>' +
            icon('bot', 15) +
            ' ' +
            format(g.production.byLine[current.id], o.notation) +
            '/s · Couriers online</small>'
          : unlocked
            ? '<button data-act="fastdeploy" ' +
              (s.balances[0] < unit || n >= capacity(s) ? 'disabled' : '') +
              '>' +
              icon('bot', 16) +
              ' Deploy Runner <span>' +
              crystal(14) +
              format(unit, o.notation) +
              '</span></button>'
            : '<button data-act="assign:' +
              current.id +
              '">' +
              icon('bot', 16) +
              ' Choose a courier</button>') +
        '<button class="rerun" data-act="rerun">' +
        icon('rotate-ccw', 15) +
        '<span class="pad-help">' +
        xbox('Left') +
        '</span>' +
        (current.id === 0 && dbl && !data.run.shortcut ? 'Try shortcut' : 'Run again') +
        '</button>'
    }
    for (const [el, dir] of [
      ['#fork-left', -1],
      ['#fork-right', 1],
    ] as const) {
      const a = g.stream.spans.find((v) => v.row === 0 && lane(v.id) === dir)
      const e = $(el)
      e.hidden = true
      if (a) e.innerHTML = '<div>' + currency(a.r.resource, 15) + ' ' + a.r.name + '</div><i></i>'
    }
    $('#anchor-label').innerHTML =
      '<div>' + icon('cable', 14) + ' Grapple ' + control(o, 'grapple') + '</div><i></i>'
    $('#tower-label').innerHTML =
      '<div>' + icon('radio-tower', 15) + ' ' + observatories[r.sector][0] + '</div><i></i>'
    $('#nook-label').innerHTML =
      '<div>' + icon('sparkles', 15) + ' ' + relics[artifactId(r.id)][0] + '</div><i></i>'
    const ability = (id: string, name: string, action: Action, symbol: string) =>
      rank(s, id) ? `<div data-ability="${id}">${icon(symbol, 19)}${name} ${control(o, action)}</div>` : ''
    $('#abilities').innerHTML =
      ability('double', 'Double jump', 'jump', 'chevrons-up') +
      ability('dash', 'Dash', 'dash', 'fast-forward') +
      ability('hook', 'Grapple', 'grapple', 'cable') +
      ability('flight', 'Fly', 'flight', 'rocket')
    $('#btn-couriers>span').textContent = n ? 'Couriers · ' + n : 'Couriers'
    $('#btn-build').hidden = r.sector === 0 && !l && !n && s.mode !== 'Sandbox'
    $('#target').innerHTML = `<div>${icon('flag', 13, 'solid')}<span>Relay</span><b></b></div><i></i>`
    $('#pad-label').innerHTML =
      `<div>${icon(rank(s, 'double') ? 'chevrons-up' : 'lock', 14)}<span>${rank(s, 'double') ? 'Launch pad' : 'Double jump'}</span></div><i></i>`
    $('#terminal-label').innerHTML =
      `<button data-act="upgrades">${icon('chevrons-up', 15)}<span>Upgrades</span>${control(o, 'upgrades')}</button><i></i>`
    $('#rate').textContent = '+' + format(s.rates[0], o.notation) + '/s'
    $('#stats').hidden = !o.fps
    this.lastRev = g.revision
  }
  get showingToast() {
    return this.toastEl.classList.contains('shown')
  }
  toast(message: string, ms = 2300) {
    clearTimeout(this.timeout)
    this.toastEl.textContent = message
    this.toastEl.classList.add('shown')
    this.timeout = window.setTimeout(() => this.toastEl.classList.remove('shown'), ms)
  }
  burst(value: number) {
    const e = document.createElement('div')
    e.className = 'receipt'
    e.innerHTML = crystal(20) + ' +' + format(value, this.opts.notation)
    this.element.appendChild(e)
    setTimeout(() => e.remove(), 1100)
  }
  tick(dt: number, gamepad: boolean) {
    const { g, view, opts: o } = this,
      s = g.state,
      r = g.route,
      p = g.p
    if (this.route !== r.id) this.mount()
    else if (this.lastRev !== g.revision) this.refresh()
    if (!g.arrival) $('#arrival').hidden = true
    this.amount += (quantity(s.balances[0]) - this.amount) * Math.min(1, dt * 12)
    const cash = s.balances[0] > 100 || this.amount < 0.005 ? s.balances[0] : Math.log10(this.amount)
    $('#energy').textContent = s.mode === 'Sandbox' ? '∞' : format(cash, o.notation, 1)
    $('#stats').textContent = o.fps
      ? view.backend +
        ' · ' +
        Math.round(view.fps) +
        ' FPS' +
        (view.resolutionScale < 1 ? ' · ' + Math.round(view.resolutionScale * 100) + '%' : '')
      : ''
    const info = fmtTime(g.elapsed)
    const clocks = $('#clock')
    const count = g.collected.size + '/' + r.pickups.length
    if (this.lastCount !== count) {
      clocks.innerHTML = `<span>${icon('timer', 17)}<b>${info}</b></span><span>${crystal(18)}${count}</span>`
      this.lastCount = count
    } else $('b', clocks).textContent = info
    const now = Math.floor(view.t * 5)
    if (now !== this.lastRate) {
      this.lastRate = now
      const extra = modeHint(s)
      $('#mode-hint').textContent = extra
      $('#mode-hint').hidden = !extra
      $('#rate').title = activeLines(s) + ' active production networks'
      if (r.id < 80 && r.id % 10 === 9 && s.discoveries.includes(r.id)) {
        const b = r.blocks[p[6] - 1]
        const onTower = b && ['ascent', 'observatory', 'hollow'].includes(b.tag || '')
        const text = s.observatories.includes(r.sector)
          ? 'Step onto the return pad to fly to the switch.'
          : 'Follow the outer steps up to ' + observatories[r.sector][0] + '.'
        const hint = this.element.querySelector<HTMLElement>('#objective span:last-child')
        if (hint && onTower) {
          hint.dataset.original ??= hint.textContent ?? ''
          hint.textContent = text
        } else if (hint && hint.dataset.original && p[6]) {
          hint.textContent = hint.dataset.original
          delete hint.dataset.original
        }
      }
      if (g.receipt) {
        const deploy = this.element.querySelector<HTMLButtonElement>('[data-act=fastdeploy]')
        if (deploy) deploy.disabled = s.balances[0] < deployCost(s, 0) || population(s) >= capacity(s)
        const buy = this.element.querySelector<HTMLButtonElement>('[data-act=fastbuy]')
        if (buy) buy.disabled = s.balances[0] < log(24)
      }
      $('#bank').innerHTML = s.balances
        .map((b, i) =>
          i > 0 && b > ZERO / 2
            ? `<span>${currency(i, 18)}${s.mode === 'Sandbox' ? '∞' : format(b, o.notation, 1)}</span>`
            : '',
        )
        .join('')
      $('#btn-upgrades').classList.toggle(
        'ready',
        skills.some((k) => !lockReason(s, k) && s.balances[k.resource] >= skillCost(g.core, s, k)),
      )
    }
    const terminal = dist(p, [-3.56, 0, -1.38]) < 2.8 && !g.receipt
    const loc = (selector: string, v: ReturnType<Viewport['project']>, visible: boolean) => {
      const el = $(selector)
      const narrow = innerWidth < 570,
        compact = innerHeight < 520
      const minY = compact
        ? 107
        : narrow
          ? 185
          : innerWidth <= 1250 && s.balances.some((b, i) => i > 0 && b > ZERO / 2)
            ? 154
            : 101
      el.hidden =
        !v.visible || !visible || v.y < minY || v.y > innerHeight - 82 || v.x < 43 || v.x > innerWidth - 43
      if (!el.hidden) el.style.transform = 'translate(' + v.x + 'px,' + v.y + 'px) translate(-50%,-100%)'
    }
    loc('#terminal-label', view.project([-3.56, 2.21, -1.38]), terminal)
    loc('#target', view.project(g.finish, 5.48), dist(p, g.finish) > 7 && (!lane(r.id) || p[2] < -4.2))
    $('#target b').textContent = Math.round(dist(p, g.finish)) + ' m'
    const vault = r.blocks.find((b) => b.tag === 'hollow')
    if (vault)
      loc(
        '#nook-label',
        view.project(vault.at, 2.85),
        !s.discoveries.includes(r.id) && (rank(s, 'finder') > 0 || dist(p, vault.at) < 9) && !o.minimal,
      )
    else $('#nook-label').hidden = true
    const tower = r.blocks.find((b) => b.tag === 'observatory')
    if (tower)
      loc(
        '#tower-label',
        view.project(tower.at, 3.77),
        !s.observatories.includes(r.sector) &&
          !o.minimal &&
          (s.discoveries.includes(r.id) || rank(s, 'finder') > 0),
      )
    else $('#tower-label').hidden = true
    if (g.activeAnchor !== -1 && r.anchors[g.activeAnchor])
      loc('#anchor-label', view.project(r.anchors[g.activeAnchor], 1.43), !o.minimal)
    else $('#anchor-label').hidden = true
    if (lane(r.id)) {
      for (const a of g.stream.spans) {
        if (a.row !== 0) continue
        loc(
          lane(a.id) < 0 ? '#fork-left' : '#fork-right',
          view.project(a.r.blocks[1].at, 1.74),
          p[2] > -4.2 && !o.minimal,
        )
      }
    }
    const pad = r.blocks.find((b) => b.kind === 'boost' && b.tag !== 'return')
    if (pad)
      loc(
        '#pad-label',
        view.project(pad.at, 1.12),
        p[2] > pad.at[2] + 1 && !o.minimal && (!lane(r.id) || p[2] < -4.2),
      )
    else $('#pad-label').hidden = true
    let which = gamepad
      ? 'pad'
      : terminal
        ? 'terminal'
        : !g.started
          ? 'idle'
          : g.fallen > 0
            ? 'fall'
            : g.elapsed < 11 && !g.line
              ? 'start'
              : 'run'
    if (this.lastHint !== which) {
      this.lastHint = which
      const hint =
        which === 'pad'
          ? xbox('LS') + ' Move <i></i>' + xbox('A') + ' Jump <i></i>' + xbox('RS') + ' Look'
          : which === 'terminal'
            ? control(o, 'upgrades') + ' Open terminal'
            : which === 'idle'
              ? control(o, 'forward') +
                control(o, 'left') +
                control(o, 'back') +
                control(o, 'right') +
                ' Move <i></i>' +
                control(o, 'jump') +
                ' Jump <i></i>' +
                icon('mouse', 17) +
                ' Drag to look'
              : which === 'start'
                ? control(o, 'jump') + ' Hold for a higher jump <i></i>' + control(o, 'restart') + ' Retry'
                : which === 'fall'
                  ? 'Returning to launch…'
                  : control(o, 'restart') + ' Retry <i></i>' + control(o, 'recenter') + ' Center camera'
      $('#help').innerHTML = hint
      $('#help').hidden = !o.hints
    }
  }
}
