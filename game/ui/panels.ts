import { enhanceChoices, dismissChoice } from '../../website/choices'
import { markFocus, restoreFocus, legend } from './navigation'
import { xbox } from './button'
import { Network } from './network'
import { CourierCamera } from './courier-camera'
import { preview } from '../economy/preview'
import { Workshop } from './workshop'
import { Atlas } from './atlas'
import { LibraryScreens } from './library'
import { Settings } from './settings'
import type { SaveStore } from '../saves/storage'
import { competitive } from '../modes'
import { btn, cost, empty } from './widgets'
import { icon, asset, site, $, $$, escapeText } from '../../website/shared'
import { format, fmtTime, log } from '../../engine/core'
import { type Options, type Action } from '../../engine/input'
import { resources, population } from '../state'
import { type Session } from '../session'
import { rank, skills, skillCost, lockReason, branches, type Branch } from '../economy/upgrades'
import { couriers, capacity, allowed, deployCost, performanceFor } from '../automation/network'
import { sectors } from '../../worlds/climate'
import { getRoute } from '../../worlds/routes'
import { type Hud, control, round, tokens, currency } from './hud'

export class Panels {
  element = $('#screen')
  page = ''
  prev = ''
  branch: Branch = 'Mobility'
  type = 0
  selected = 0
  buyCount = 1
  network: Network
  feed: CourierCamera
  workshop: Workshop
  atlas: Atlas
  settings: Settings
  library: LibraryScreens
  constructor(
    public g: Session,
    public hud: Hud,
    public opts: Options,
    public store: SaveStore,
  ) {
    this.network = new Network(g, opts)
    this.feed = new CourierCamera(g, hud.view, opts)
    this.workshop = new Workshop(g, hud, opts)
    this.atlas = new Atlas(g, opts)
    this.settings = new Settings(opts, hud.view)
    this.library = new LibraryScreens(g, store, opts)
  }
  get open() {
    return !!this.page
  }
  show(page: string, keep = false) {
    const s = this.g.state
    if (!keep) {
      this.prev = this.page
      this.page = page
      if (this.feed.active && page !== 'watch') this.feed.close()
      this.element.classList.toggle('watching', page === 'watch')
      if (page === 'build') this.workshop.open(true)
      else if (page === 'edit') this.workshop.open(false, this.selected)
      else if (this.workshop.active) this.workshop.close()
      this.element.classList.toggle('survey', this.workshop.active)
      if (page === 'map') this.atlas.reset()
      if (this.prev !== 'watch' && ['couriers', 'network'].includes(page))
        this.selected = this.g.receipt?.id ?? (this.g.line ? s.route : +(Object.keys(s.lines)[0] || s.route))
    }
    dismissChoice()
    this.element.hidden = !this.open
    document.body.classList.toggle('open', this.open)
    if (!page) {
      this.element.innerHTML = ''
      return
    }
    this.draw(keep)
  }
  close() {
    this.show(this.g.result ? 'result' : '')
  }
  header(title: string, symbol: string, eyebrow: string, closable = true) {
    return `<div class="panelhead"><div class="row"><div class="badge">${icon(symbol, 24)}</div><div><span class="label">${eyebrow}</span><h2>${title}</h2></div></div>
   <div class="row"><div class="balance">${tokens(this.g.state, this.opts)}</div>${closable ? round('close', 'Close', 'x') : ''}</div></div>`
  }
  draw(keep = false) {
    dismissChoice()
    const scroll = keep ? this.element.querySelector('.scroll')?.scrollTop : 0
    const prevFocus = keep ? markFocus(this.element) : undefined
    let body = ''
    switch (this.page) {
      case 'watch':
        body = this.feed.content()
        break
      case 'build':
      case 'edit':
        body = this.workshop.content()
        break
      case 'result':
        body = this.result()
        break
      case 'upgrades':
        body = this.upgrades()
        break
      case 'couriers':
        body = this.couriers()
        break
      case 'network':
        body = this.header('Network', 'network', 'Production dashboard') + this.network.content()
        break
      case 'menu':
        body = this.menu()
        break
      case 'map':
        body = this.header('Skyways', 'map', 'Travel map') + this.atlas.map()
        break
      case 'journal':
        body = this.header('Logbook', 'book-open', 'Ascension and discoveries') + this.atlas.journal()
        break
      case 'settings':
        body = this.header('Settings', 'settings', 'Flight deck') + this.settings.content()
        break
      case 'saves':
        body =
          this.header('Saves', 'save', this.store.driver + ' · Slot ' + this.store.slot) +
          this.library.slots()
        break
      case 'modes':
        body = this.header('Play mode', 'gamepad-2', 'New journey') + this.library.modes()
        break
      case 'challenge':
        body = this.header('Custom challenge', 'pencil-line', 'Dispatch desk') + this.library.challenge()
        break
      case 'offline':
        body = this.library.report()
        break
      case 'confirm':
        body = this.library.confirm()
        break
      case 'score':
        body = this.library.score()
        break
      default:
        body = this.header('Flight manual', 'book-open', 'Sky Relay') + this.controls()
    }
    this.element.innerHTML = `<section class="${this.feed.active ? 'delivery-camera' : this.workshop.active ? 'survey-plane' : 'panel'} ${this.page}" role="dialog" aria-modal="true" aria-label="${escapeText(this.page)}">${body}</section>${this.feed.active ? '' : legend(this.workshop.active, body.includes('class="tabrow"'))}`
    enhanceChoices(this.element)
    const list = $<HTMLElement>('.scroll', this.element)
    if (scroll && list) list.scrollTop = scroll
    restoreFocus(this.element, prevFocus)
  }
  result() {
    const g = this.g,
      s = g.state,
      r = g.route,
      data = g.result!,
      first = r.id === 0,
      l = g.line
    const newTime = data.run.seconds,
      record = data.old ? data.adopted : false
    const gains = data.improvement > 0 ? '+' + (data.improvement * 100).toFixed(1) + '% production' : ''
    const intro = first && (!rank(s, 'double') || !population(s))
    const preview = first && rank(s, 'double') && !data.run.shortcut
    const goal = intro
      ? 'Equip Double jump and send a Runner along your recording.'
      : preview
        ? 'Try the launch pad on the left. Jump again near the top of your first jump.'
        : record
          ? 'Your couriers now follow the faster path.'
          : 'Your route is saved. Couriers can run it while you explore.'
    const title = record ? 'New best!' : data.newRoute ? 'Relay online!' : 'Route complete'
    const quick = (id: string, paid: boolean, ic: string, name: string, price: number) =>
      `<button data-act="${id}" class="quick ${paid ? 'paid' : ''}" ${paid || s.balances[0] + 1e-8 < price ? 'disabled' : ''}>${icon(paid ? 'check' : ic, 23)}<span>${name}<small>${paid ? (id === 'deploy' ? 'Earning ' + format(s.rates[0], this.opts.notation) + '/s' : 'Equipped') : id === 'deploy' ? 'Deploy courier' : 'Learn ability'}</small></span>${paid ? '' : cost(price, 0, this.opts)}</button>`
    return `<div class="result-top"><div class="badge">${icon(record ? 'trophy' : 'flag', 30)}</div>
  <div class="label">${r.name}</div><h2>${title}</h2>
  <div class="payout">${currency(data.resource, 30)} +${format(data.reward, this.opts.notation)} ${resources[data.resource]}</div></div>
  <div class="summary"><div><small>Run time</small><b>${fmtTime(newTime)}</b></div><div><small>Best time</small><b>${fmtTime(l.best.seconds)}</b></div><div><small>Collected</small><b>${data.run.charges} / ${r.pickups.length}</b></div></div>
  ${gains ? `<div class="gains">${icon('trending-up', 18)} ${gains}</div>` : ''}
  <div class="result-copy"><p>${goal}</p></div>
  ${
    first
      ? `<div class="row purchases">${quick('buy:double', !!rank(s, 'double'), 'chevrons-up', 'Double jump', log(24))}${quick('deploy', population(s) > 0, 'bot', 'Runner', deployCost(s, 0))}</div>`
      : `<div class="row purchases">${btn('upgrades', 'Upgrades', 'ghost', false, 'chevrons-up')}${btn('couriers', 'Couriers', 'ghost', false, 'bot')}</div>`
  }
  <div class="result-foot">${btn('restart', preview ? 'Try shortcut' : 'Run again', '', false, 'rotate-ccw')}${btn('map', 'Route map', 'ghost', false, 'map')}</div>`
  }
  upgrades() {
    const g = this.g,
      s = g.state,
      o = this.opts
    const tiles = skills
      .filter((k) => k.branch === this.branch)
      .map((k) => {
        const lvl = rank(s, k.id),
          price = skillCost(g.core, s, k),
          why = lockReason(s, k)
        const max = lvl === k.max,
          ready = !why && (s.mode === 'Sandbox' || s.balances[k.resource] + 1e-9 >= price)
        const detail = why || preview(g.core, s, k, o.notation)
        const attr = why ? '' : ' data-cost="' + price + '" data-resource="' + k.resource + '"'
        const button = btn('buy:' + k.id, cost(price, k.resource, o), 'sm', !ready, 'plus').replace(
          '<button',
          '<button aria-label="Buy ' + k.name + '"' + attr,
        )
        return `<article class="skill ${max ? 'bought' : ready ? 'buyable' : ''}"><div class="row"><div class="badge">${icon(k.icon, 24)}</div><div><h3>${k.name}</h3><span class="sub">${max ? 'Equipped' : k.max === 1 ? 'Ability' : 'Rank ' + lvl + ' / ' + k.max}</span></div></div>
    <p>${k.effect.replace(/\b(Shift|E|Q|F|L|T|G|V)\b/g, (code) => control(o, ({ Shift: 'sprint', E: 'dash', Q: 'dive', F: 'grapple', L: 'launch', T: 'blink', G: 'reverse', V: 'flight' } as Record<string, Action>)[code]))}</p><div class="spread"><small class="${!why ? 'impact' : ''}">${detail}</small>
    ${max ? icon('check', 21) : button}</div></article>`
      })
      .join('')
    return (
      this.header('Upgrades', 'chevrons-up', 'Relay terminal') +
      `<div class="tabrow">${branches
        .filter((b) => skills.some((k) => k.branch === b))
        .map(
          (b) => `<button data-act="branch:${b}" class="${b === this.branch ? 'active' : ''}">${b}</button>`,
        )
        .join('')}</div>
  <div class="scroll"><div class="skillgrid">${tiles}</div></div>`
    )
  }
  couriers() {
    const g = this.g,
      s = g.state,
      l = s.lines[this.selected],
      u = couriers[this.type],
      o = this.opts
    const header = this.header('Couriers', 'bot', population(s) + ' / ' + capacity(s) + ' deployed')
    if (!l)
      return (
        header +
        empty(
          'route',
          'Record a run first',
          'Reach the glowing ring to save your path. Then you can deploy a courier.',
        )
      )
    const price = deployCost(s, this.type, this.buyCount)
    const perf = performanceFor(g.core, s, this.selected, l, this.type)
    const attach = allowed(s, l, this.type)
    const full = population(s) + this.buyCount > capacity(s)
    const disabled = !attach || (s.mode !== 'Sandbox' && s.balances[0] + 1e-9 < price) || full
    const action = btn(
      'deploy',
      s.mode === 'Sandbox' ? 'Deploy' : 'Deploy ' + cost(price, 0, o),
      '',
      disabled,
    )
    const deployButton =
      full || !attach ? action : action.replace('<button', '<button data-cost="' + price + '"')
    return (
      header +
      `<div class="scroll"><div class="hangar">
    <div class="roster">${couriers.map((v, i) => `<button data-act="type:${i}" class="${i === this.type ? 'active' : ''}"><img src="${asset('art/unit-' + (i + 2) + '.webp')}" alt=""><b>${v.name}</b>${!allowed(s, l, i) ? icon('lock', 15) : '<span>×' + l.fleet[i] + '</span>'}</button>`).join('')}</div>
    <div class="unitinfo"><div class="profile"><img alt="${u.name}" src="${asset('art/unit-' + (this.type + 2) + '.webp')}"><div><span class="label">${u.tag}</span><h2>${u.name}</h2></div></div>
    <p>${u.hint}</p><div class="summary"><div><small>Speed</small><b>${perf.pace.toFixed(2)}×</b></div><div><small>Cycle</small><b>${perf.cycle.toFixed(2)} s</b></div>
    <div><small>Unit output</small><b>${format(perf.payload - log(perf.cycle), o.notation)}/s</b></div></div>
    <div class="row selectline">${icon('route', 20)}<select aria-label="Assign route" data-field="line">${Object.keys(
      s.lines,
    )
      .map(
        (id) =>
          `<option value="${id}" ${this.selected === +id ? 'selected' : ''}>${getRoute(+id).name}</option>`,
      )
      .join('')}</select></div>
    ${attach ? '' : '<p class="warn">Requires ' + (s.opened.some((id) => Math.floor(id / 10) >= u.sector) ? 'Route memory' : (sectors[u.sector]?.name ?? 'a later sector')) + '</p>'}
    <div class="row units">${[1, 10, 100, 1000].map((n) => btn('count:' + n, '×' + n, 'sm ' + (n === this.buyCount ? '' : 'ghost'))).join('')}${deployButton}</div>
    ${full ? '<p class="warn">Not enough bays. Upgrade hangar capacity or select a smaller group.</p>' : ''}
    <div class="row wrap">${btn('edit:' + this.selected, '3D editor', 'sm ghost', false, 'waypoints') + btn('network', 'Network', 'sm ghost', false, 'network') + (l.active && l.fleet.some((n, i) => n && allowed(s, l, i)) ? btn('watch:' + this.selected, 'Courier cam', 'sm ghost', false, 'eye') : '')}</div>
    </div></div></div>`
    )
  }
  // Update affordability while a panel is open, without replacing focused
  // controls or stealing the scroll position from the player.
  wallet() {
    const s = this.g.state,
      o = this.opts
    for (const b of $$<HTMLElement>('.balance b[data-wallet]', this.element))
      b.textContent = s.mode === 'Sandbox' ? '∞' : format(s.balances[+b.dataset.wallet!], o.notation)
    for (const b of $$<HTMLButtonElement>('[data-cost]', this.element)) {
      const can =
        s.mode === 'Sandbox' || s.balances[+(b.dataset.resource || 0)] + 1e-9 >= Number(b.dataset.cost)
      if (b.disabled === can) {
        b.disabled = !can
        b.closest('article')?.classList.toggle('buyable', can)
      }
    }
  }
  menu() {
    const s = this.g.state
    const heading = competitive(s) && s.startedAt && !s.done ? 'Dispatch live' : 'Flight deck'
    const items = [
      ['map', 'Skyways', 'map'],
      ['upgrades', 'Upgrades', 'chevrons-up'],
      ['couriers', 'Couriers', 'bot'],
      ['build', 'Build', 'construction'],
      ['network', 'Network', 'network'],
      ['journal', 'Logbook', 'book-open'],
      ['modes', 'Play mode', 'gamepad-2'],
      ['saves', 'Saves', 'save'],
      ['settings', 'Settings', 'settings'],
      ['controls', 'How to play', 'help-circle'],
    ]
    return `<div class="menuinner"><div class="spread"><div><span class="label">${s.mode} · Slot ${this.store.slot}</span><h2>${heading}</h2></div>${round('close', 'Close menu', 'x')}</div>
    ${competitive(s) && s.startedAt && !s.done ? '<p>The challenge clock keeps running in menus.</p>' : ''}
    <div class="row resume">${btn('close', 'Resume', '', false, 'play') + btn('restart', 'Retry', 'ghost', false, 'rotate-ccw')}</div>
    <div class="menugrid">${items.map(([a, k, ic]) => btn(a, k, 'ghost', false, ic)).join('')}</div>
    <a class="row backsite" href="${site()}" target="_top">${icon('home', 16)} Back to website</a>
   </div>`
  }
  controls() {
    const o = this.opts
    return `<div class="scroll flight-guide">
     <div class="manual-intro"><span class="label">Pilot guide</span><h2>Follow the light</h2><p>Mica is carrying the first parcel since the flood. The old skyway wakes up wherever you go.</p></div>
     <div class="line"><h3>Jump the gaps</h3><p><span class="keys-only">Move with ${control(o, 'forward')} ${control(o, 'left')} ${control(o, 'back')} ${control(o, 'right')}. Hold ${control(o, 'jump')} for a full jump. Drag to look, right-click to dash and scroll to zoom. Press ${control(o, 'recenter')} to center the camera or ${control(o, 'restart')} to return to your station.</span><span class="pad-help guide-pad">Use ${xbox('LS')} to move and ${xbox('RS')} to look. Hold ${xbox('A')} for a full jump, click the left stick to center the camera, and press ${xbox('Left')} to retry.</span><span class="touch-only">Slide the left stick to move. Drag across open sky to look or pinch to zoom. Hold the gold arrow for a full jump. Use the circular arrow to retry a run.</span></p></div>
     <div class="line"><h3>Follow the ring</h3><p>Land in the glowing ring to save the flight and bank your diamonds. Keep moving while the payout is on screen. At a fork, follow either line to the next island. The other path will be waiting if you turn back.</p></div>
     <div class="line"><h3>Teach a courier</h3><p>Open ${control(o, 'couriers')} to put a bot on any recorded path. A faster run automatically replaces a slower path if the crew can follow it. Open ${control(o, 'network')} for transfers, flight commands and performance.</p></div>
     <div class="line"><h3>Look beyond the path</h3><p>Use ${control(o, 'upgrades')} for Double jump. Jump again near the apex to reach the left pad at Sunrise Steps. The other side has a clue hidden in the spray. Violet terminals hold permanent upgrades. Look for a second trail above each district’s last workshop.</p></div>
     <div class="line"><h3>Restore the skyway</h3><p>Two lines beating par with active bots make Resonance. In Assembly Fields, gather Matter to build with ${control(o, 'build')}. Check ${control(o, 'map')} for tower requirements and fast travel. Ascension lives in the Logbook.</p></div>
     <div class="row wrap">${btn('keySetup', 'Keyboard', 'ghost', false, 'keyboard') + btn('padSetup', 'Xbox controller', 'ghost', false, 'gamepad-2') + btn('touchSetup', 'Touch', 'ghost', false, 'mouse-pointer-click')}</div></div>`
  }
}
