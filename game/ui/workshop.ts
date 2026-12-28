import { icon, asset, $ } from '../../website/shared'
import { getRoute } from '../../worlds/routes'
import { sectors } from '../../worlds/climate'
import { type Session } from '../session'
import { type Progress, type Line, type Order, resources } from '../state'
import { type Hud, round } from './hud'
import { btn, notice, fact, stats, opt, tabs, cost } from './widgets'
import { type Options } from '../../engine/input'
import { Planner } from '../../engine/rendering/planner'
import { log, ZERO, format, dist, clamp } from '../../engine/core'
import { compute, couriers, performanceFor } from '../automation/network'
import { orderAt, nudge, branch, schedule, stations } from '../automation/editor'
import {
  baysNeeded,
  buildLimit,
  allowedSite,
  changeBuild,
  construct,
  components,
  component,
  grades,
  quote,
} from '../infrastructure'
import { rank, unlockedWorlds } from '../economy/upgrades'

export class Workshop {
  plan: Planner
  id = 0
  lane?: Line
  points: number[] = []
  focus = 0
  tab = 'Waypoints'
  command: Order['command'] = 'Boost'
  value = 1
  type = 'bridge'
  selected = -1
  build = false
  crew = -1
  transfer = -1
  share = 0.25
  threshold = 0
  active = false
  constructor(
    private g: Session,
    private hud: Hud,
    private o: Options,
  ) {
    this.plan = new Planner(hud.view, g)
    const screen = $('#screen')
    screen.addEventListener('pointerdown', (e) => {
      if (!this.active || (e.target as HTMLElement).closest('button,select,input,.bench')) return
      this.plan.drag = { pointer: e.pointerId, x: e.clientX, y: e.clientY }
      screen.setPointerCapture(e.pointerId)
    })
    screen.addEventListener('pointermove', (e) => {
      const d = this.plan.drag
      if (!this.active || !d || e.pointerId !== d.pointer) return
      this.plan.orbit(e.clientX - d.x, e.clientY - d.y)
      d.x = e.clientX
      d.y = e.clientY
    })
    screen.addEventListener('lostpointercapture', () => (this.plan.drag = undefined))
    screen.addEventListener(
      'wheel',
      (e) => {
        if (!this.active || (e.target as HTMLElement).closest('.bench')) return
        e.preventDefault()
        this.plan.scale(e.deltaY)
      },
      { passive: false },
    )
  }
  get state() {
    return this.g.state
  }
  get draft(): Progress {
    const s = this.state
    return this.lane ? { ...s, lines: { ...s.lines, [this.id]: this.lane } } : s
  }
  open(build: boolean, id = this.g.state.route) {
    this.build = build
    this.active = true
    this.id = id
    this.plan.reset()
    this.crew = -1
    this.selected = -1
    if (build) {
      this.type = 'bridge'
      this.tab = 'Place'
      this.lane = undefined
      this.focus = Math.max(0, Math.min(this.g.route.finish - 1, this.g.p[6] - 1))
    } else {
      this.tab = 'Waypoints'
      this.focus = 0
      this.lane = structuredClone(this.state.lines[id])
      this.transfer = this.lane.to
      this.share = this.lane.share || 0.25
      this.threshold = this.lane.threshold
      this.points = this.waypoints()
      this.focus = Math.floor(this.points.length / 2)
      this.select(this.focus)
    }
  }
  close() {
    this.active = false
    this.plan.clear()
    this.plan.drag = undefined
  }
  waypoints() {
    const l = this.lane!
    return [...new Set([...stations(l.best.path, 7), ...l.orders.map((o) => o.at)])].sort((a, b) => a - b)
  }
  select(n: number) {
    this.focus = n
    if (!this.build) {
      const cmd = this.lane!.orders.find((o) => o.at === this.points[n])
      this.command = cmd?.command || 'Boost'
      this.value = cmd?.value || 1
    }
  }
  get current() {
    return this.state.works[this.id] || []
  }
  get room() {
    const s = this.state
    return (
      s.mode === 'Sandbox' ||
      s.lines[this.id] ||
      rank(s, 'farbuild') > 0 ||
      dist(this.g.position, this.g.route.blocks[this.focus].at) < 10
    )
  }
  content() {
    const l = this.lane,
      build = this.build
    const r = getRoute(this.id)
    this.plan.preview(this.draft, this.id, l, this.focus, this.points, build ? this.type : '', this.crew)
    const points = this.plan.points
    const name = build ? 'Build' : 'Edit path'
    const index = this.focus
    const markers = points
      .map((_pos, i) => {
        const assigned = build
          ? this.current.some((b) => b.socket === i)
          : l!.orders.some((o) => o.at === this.points[i])
        return `<button class="${i === index ? 'here' : ''} ${assigned ? 'assigned' : ''}" aria-label="${build ? 'Site' : 'Waypoint'} ${i + 1}" data-act="point:${i}">${i + 1}</button>`
      })
      .join('')
    const header = `<div class="spread bench-head"><div><span class="label">${r.name}</span><h2>${name}</h2></div>${round('close', 'Close editor', 'x')}</div>`
    const indexer = `<div class="row seek">${round('point:' + ((index + points.length - 1) % points.length), 'Previous', 'chevron-left', 15)}
    <div><strong>${build ? 'Site' : 'Waypoint'} ${index + 1} / ${points.length}</strong><small>${points[index].map((v) => v.toFixed(1)).join(' · ')} m</small></div>
    ${round('point:' + ((index + 1) % points.length), 'Next', 'chevron-right', 15)}</div>`
    const buttons = `<div class="row survey-tools"><span>Drag to orbit</span>${round('zoom:1', 'Zoom in', 'plus', 17)}${round('zoom:-1', 'Zoom out', 'minus', 17)}${round('zoom:0', 'Reset view', 'target', 17)}</div>`
    const viewTabs = build ? ['Place', 'Installed', 'Blueprint'] : ['Waypoints', 'Transfers', 'Crew']
    return `<div class="point-holder">${markers}</div>${buttons}<div class="bench">${header}${tabs(viewTabs, this.tab, 'benchTab')}<div class="scroll">${indexer}${build ? this.construction() : this.routeEditor()}</div>
   ${build ? '' : `<div class="row commit-plan">${btn('undoPlan', 'Revert', 'ghost', false, 'undo-2') + btn('savePlan', 'Save path', '', false, 'check')}</div>`}</div>`
  }
  private routeEditor() {
    const l = this.lane!,
      s = this.draft,
      g = this.g,
      c = g.core,
      id = this.id,
      o = this.o
    const r = getRoute(id),
      before = g.production.byLine[id],
      after = compute(c, s)
    const simulated = after.byLine[id]
    const flight = schedule(s, l)
    const field = this.points[this.focus],
      order = l.orders.find((o) => o.at === field)
    const type =
      this.crew >= 0
        ? this.crew
        : Math.max(
            0,
            l.fleet.findIndex((v) => v > 0),
          )
    const perf = performanceFor(c, s, id, l, type)
    const t = l.best.path[field * 5]
    const effect = before > ZERO / 2 && simulated > ZERO / 2 ? (10 ** (simulated - before) - 1) * 100 : 0
    const comparison = stats([
      ['Current', format(before, o.notation) + '/s'],
      ['Preview', format(simulated, o.notation) + '/s'],
      ['Change', (effect > 0 ? '+' : '') + effect.toFixed(1) + '%'],
    ])
    const orderList = l.orders
      .map(
        (cmd) =>
          `<button class="entry" data-act="point:${this.points.indexOf(cmd.at)}">${icon('flag', 14)}${l.best.path[cmd.at * 5].toFixed(2)} s · ${cmd.command} ×${cmd.value}</button>`,
      )
      .join('')
    if (this.tab === 'Crew') {
      return (
        comparison +
        `<div class="inspect-crew"><select data-bench="crew" aria-label="Isolate courier">${opt(-1, 'All models', this.crew === -1) + couriers.map((u, i) => opt(i, u.name + ' × ' + l.fleet[i], this.crew === i)).join('')}</select>
    <div class="row"><img src="${asset('art/unit-' + (type + 2) + '.webp')}" alt=""><div><h3>${couriers[type].name}</h3><p>${couriers[type].tag}</p></div></div>
     ${fact('Cycle', perf.cycle.toFixed(2) + ' s') + fact('Carry', format(perf.payload, o.notation)) + fact('Speed', perf.pace.toFixed(2) + '×') + fact('Return', perf.recall.toFixed(2) + ' s') + fact('Per bot', format(perf.payload - log(perf.cycle), o.notation) + '/s')}
    <p>The cyan line follows your edited recording. Orange marks the other run. The inspector draws up to seven bots per model.</p></div>`
      )
    }
    if (this.tab === 'Transfers') {
      const other = Object.keys(s.lines).filter((x) => +x !== id)
      const options = other.map((k) => opt(k, getRoute(+k).name, this.transfer === +k)).join('')
      const merged = after.rates
        .map((v, i) =>
          i < 4 && (v > ZERO / 2 || this.state.rates[i] > ZERO / 2)
            ? fact(
                resources[i],
                format(this.state.rates[i], o.notation) + ' → ' + format(v, o.notation) + '/s',
              )
            : '',
        )
        .join('')
      return `<div class="prefs-compact">
    ${fact(
      'Priority',
      `<select aria-label="Resource priority" data-bench="priority">${
        opt(-1, 'Native · ' + resources[r.resource], l.priority < 0) +
        resources
          .slice(0, 4)
          .map((n, i) => opt(i, n, l.priority === i))
          .join('')
      }</select>`,
    )}
    ${fact('Send to', `<select aria-label="Transfer target" data-bench="transfer">${opt(-1, 'None', this.transfer === -1) + options}</select>`)}
    ${fact('Send share', `<select aria-label="Transfer share" data-bench="share">${[0.1, 0.25, 0.5, 0.75, 0.9].map((v) => opt(v, Math.round(v * 100) + '%', this.share === v)).join('')}</select>`)}
    ${fact('Until balance', `<input type="number" min="0" max="1000000" aria-label="Stop transfers at" data-bench="threshold" value="${this.threshold}">`)}
    <p>${other.length ? 'Zero keeps transfers on. Transfers convert 85% of the share into the receiving line’s resource. A different local priority converts the rest at 68%.' : 'Record a second path to link the stations.'}</p>
    <h3>Network preview</h3>${merged}</div>`
    }
    return (
      comparison +
      `<div class="prefs-compact">
    ${fact('Action at ' + t.toFixed(2) + ' s', `<select aria-label="Waypoint command" data-bench="command">${['Boost', 'Collect', 'Hold', 'Transfer'].map((name) => opt(name, name, this.command === name)).join('')}</select>`)}
    ${fact(this.command === 'Hold' ? 'Delay' : 'Strength', `<select aria-label="Command value" data-bench="value">${[0.5, 1, 2, 3, 4, 5].map((v) => opt(v, String(v) + (this.command === 'Hold' ? ' seconds' : '×'), v === this.value)).join('')}</select>`)}
    <p>${this.command === 'Boost' ? 'Faster for 1.45 s. Costs up to 7% of payload per step.' : this.command === 'Collect' ? 'Stop for 0.43 s per step to add 14.5% payload.' : this.command === 'Transfer' ? 'Adds 9% payload per step with a transfer link. Takes 0.24 s per step.' : 'Pause here to synchronize deliveries.'}</p>
    <div class="row wrap">${btn('applyOrder', order ? 'Update' : 'Add command', 'sm', false, 'plus') + btn('clearOrder', 'Clear', 'sm ghost', !order, 'x')}</div>
    <div class="row axes">${['X', 'Y', 'Z'].map((v, j) => `<div>${btn('nudge:' + j + ':-1', '−', 'sm ghost')}<b>${v}</b>${btn('nudge:' + j + ':1', '+', 'sm ghost')}</div>`).join('')}</div>
    <small>Fine tune by 0.25 m. Endpoints are fixed.</small>
    <div class="row path-timing">${icon('timer', 16)}${l.best.seconds.toFixed(2)} s recorded · ${flight.seconds.toFixed(2)} s edited</div>
    <input type="range" aria-label="Insert waypoint" data-bench="sample" min="1" max="${l.best.path.length / 5 - 2}" value="${clamp(field, 1, l.best.path.length / 5 - 2)}">
    <small>Select any sample in the recording</small>${orderList}
   </div>`
    )
  }
  private construction() {
    const key = this.type,
      s = this.state,
      o = this.o,
      item = component(key)!
    if (this.tab === 'Blueprint')
      return `<h3>Share the layout</h3><p>Export the installed items and grades, or combine them with a saved design. Each structure uses the same site number in its new location. You’ll see a quote before you pay.</p>
    <div class="row wrap">${btn('saveLayout', 'Export', 'sm ghost', !this.current.length, 'download') + btn('readLayout', 'Import', 'sm', false, 'upload')}</div>`
    if (this.tab === 'Installed') {
      const list = this.current
        .map((b, i) => {
          const v = component(b.key)!,
            price = quote(s, b.key, b.rank + 1),
            needed = baysNeeded(s, b)
          return `<article class="line"><div class="spread"><span class="label">Site ${b.socket + 1} · ${grades[b.rank - 1]}</span>${btn('point:' + b.socket, 'Locate', 'sm ghost', false, 'target')}</div><h3>${v.name}</h3>
      <p>${v.desc}</p><div class="row wrap">
      ${b.rank < 3 ? btn('grade:' + i, cost(price, v.res, o), 'sm', s.mode !== 'Sandbox' && s.balances[v.res] < price, 'chevrons-up') : ''}
      ${btn('relocate:' + i, 'Move to ' + (this.focus + 1), 'sm ghost', b.socket === this.focus || !this.room || !allowedSite(s, this.id, this.focus, b.key, i), 'move-3d')}
      ${btn('remove:' + i, 'Salvage ' + cost(b.paid + log(0.95), v.res, o), 'sm ghost', !!needed, 'trash-2')}</div>${needed ? '<p class="warn">Add ' + needed + ' more courier bays before salvaging this station.</p>' : ''}</article>`
        })
        .join('')
      return list || notice('The skyway is clear. Pick a numbered site and open Place.', 'construction')
    }
    const price = quote(s, key)
    const reason =
      unlockedWorlds(s) <= item.sector
        ? 'Reach ' + sectors[item.sector].name + '.'
        : !this.room
          ? 'Stand nearby, complete this path or unlock Remote console.'
          : !allowedSite(s, this.id, this.focus, key)
            ? 'That site is occupied. Pick another number.'
            : this.current.length >= buildLimit(s)
              ? 'Upgrade Zoning for more space.'
              : s.mode !== 'Sandbox' && s.balances[item.res] < price
                ? 'Earn more ' + resources[item.res] + '.'
                : ''
    return `<div class="spread provision"><h3>${item.name}</h3><small>${this.current.length}/${buildLimit(s)} installed</small></div>
    <p>${item.desc}</p>
    <div class="catalog">${components.map((c) => `<button class="${c.id === key ? 'selected' : ''}" data-act="part:${c.id}" title="${c.name}">${icon(c.sector >= unlockedWorlds(s) ? 'lock' : c.icon, 20)}${c.name}</button>`).join('')}</div>
    ${reason ? notice(reason, 'info') : ''}
    ${btn('construct', 'Build ' + cost(price, item.res, o), 'place-order', !!reason, 'construction')}`
  }
  change(t: HTMLInputElement | HTMLSelectElement) {
    const l = this.lane!,
      k = t.dataset.bench,
      v = Number(t.value)
    if (k === 'crew') this.crew = v
    else if (k === 'command') this.command = t.value as Order['command']
    else if (k === 'value') this.value = v
    else if (k === 'priority') l.priority = v
    else if (k === 'sample') {
      this.points = [...new Set([...this.waypoints(), v])].sort((a, b) => a - b)
      this.select(this.points.indexOf(v))
    } else if (k === 'transfer' || k === 'share' || k === 'threshold') {
      const to = k === 'transfer' ? v : this.transfer,
        cut = k === 'share' ? v : this.share,
        cap = k === 'threshold' ? v : this.threshold
      if (!branch(this.draft, this.id, to, cut, cap)) {
        this.hud.toast('Choose a valid destination and avoid circular transfers.')
        return
      }
      this.transfer = to
      this.share = cut
      this.threshold = cap
    }
  }
  action(action: string) {
    const [a, k, d] = action.split(':'),
      c = this.g.core,
      s = this.state,
      l = this.lane!,
      idx = this.points[this.focus]
    if (a === 'zoom') {
      if (+k) this.plan.scale(-310 * Number(k))
      else this.plan.reset()
      return
    }
    if (a === 'point') this.select(+k)
    if (a === 'benchTab') this.tab = k
    if (a === 'part') this.type = k
    if (a === 'nudge' && !nudge(c, this.id, l, idx, +k, +d * 0.25))
      this.hud.toast('That move changes an endpoint or exceeds the travel limit.')
    if (a === 'clearOrder' || a === 'applyOrder') {
      if (!orderAt(l, idx, a === 'clearOrder' ? 'Clear' : this.command, this.value))
        this.hud.toast('Up to 12 commands are allowed on each path.')
    }
    if (a === 'savePlan') {
      s.lines[this.id] = l
      this.g.refresh()
      this.g.notify('press', 'Courier plan saved')
    }
    if (a === 'undoPlan') this.open(false, this.id)
    if (a === 'construct' || a === 'grade' || a === 'relocate' || a === 'remove') {
      const ok =
        a === 'construct'
          ? !!this.room && construct(c, s, this.type, this.focus)
          : changeBuild(c, s, +k, a, this.focus)
      if (ok) {
        this.g.refit()
        this.g.notify(
          'upgrade',
          a === 'remove'
            ? '95% recovered'
            : a === 'relocate'
              ? 'Moved'
              : a === 'grade'
                ? 'Grade improved'
                : 'Installed',
        )
        this.tab = 'Installed'
      } else this.hud.toast('Check this site and your available materials.')
    }
  }
}
