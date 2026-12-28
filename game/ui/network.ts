import { icon } from '../../website/shared'
import { getRoute } from '../../worlds/routes'
import { type Session } from '../session'
import { type Options } from '../../engine/input'
import { format, fmtTime, ZERO, log } from '../../engine/core'
import { population, resources } from '../state'
import { rank, boost } from '../economy/upgrades'
import { performanceFor, couriers, capacity, allowed, deployCost } from '../automation/network'
import { activeLines } from '../progression'
import { btn, stats, fact, notice, empty, opt, tabs } from './widgets'
import { currency } from './hud'

export class Network {
  tab = 'Lines'
  sort = 'Output'
  source = 0
  dest = 0
  model = 0
  amount = 1
  constructor(
    private g: Session,
    private o: Options,
  ) {}
  get state() {
    return this.g.state
  }
  get options() {
    return Object.keys(this.state.lines).map(Number)
  }
  content() {
    const s = this.state,
      o = this.o,
      g = this.g,
      c = g.core,
      prod = g.production
    const total = population(s)
    const cap = capacity(s),
      util = total / cap
    const summary = stats(
      s.rates.slice(0, 4).map((rate, i) => [resources[i], format(rate, o.notation) + '/s']),
    )
    const overview = `<div class="spread network-vitals"><span>${icon('bot', 16)}${total} / ${cap} deployed</span><span>${icon('workflow', 16)}${activeLines(s)} online</span><span>${icon('radio-tower', 16)}${prod.linked} ${s.observatories.includes(3) ? 'linked' : 'under par'}</span><strong>${Math.round(util * 100)}% full</strong></div>`
    let body = ''
    const all = this.options
    if (!all.length)
      body = empty(
        'waypoints',
        'No recordings yet',
        'Land in a glowing ring. Your best crossing becomes a path any compatible courier can learn.',
      )
    else if (this.tab === 'Economy') {
      const factor = `<div class="formgrid">
     ${fact('Hand delivery', format(boost(s, true), o.notation) + '×') + fact('Courier boost', format(boost(s, false), o.notation) + '×') + fact('Turnaround', (1.3 - rank(s, 'recall') * 0.12).toFixed(2) + ' s') + fact('Fleet use', (util * 100).toFixed(1) + '%')}
    </div>`
      const wallet = resources
        .map(
          (name, i) =>
            `<div class="ledger-row"><span>${currency(i, 19)}${name}</span><span>${format(s.balances[i], o.notation)}</span><span>${format(s.earned[i], o.notation)}</span><span>${format(s.rates[i], o.notation)}/s</span></div>`,
        )
        .join('')
      const slow = all
        .filter((i) => s.lines[i].fleet.some(Boolean) && s.lines[i].active)
        .sort(
          (a, b) =>
            g.production.byLine[a] -
            log(s.lines[a].fleet.reduce((x, y) => x + y, 0)) -
            g.production.byLine[b] +
            log(s.lines[b].fleet.reduce((x, y) => x + y, 0)),
        )[0]
      body =
        factor +
        `<div class="ledger"><div class="ledger-row"><span>Resource</span><span>Balance</span><span>Earned</span><span>Output</span></div>${wallet}</div>` +
        notice(
          util >= 0.95
            ? 'All bays are nearly full. Add a hangar or move an existing crew.'
            : prod.linked < 2
              ? 'Run two paths under par, then assign at least one courier to each to produce Resonance.'
              : slow !== undefined
                ? getRoute(slow).name +
                  ' has the lowest raw output per courier. Try a faster recording, a different model or a waypoint boost.'
                : 'No bottlenecks yet.',
          'gauge',
        )
    } else if (this.tab === 'Transfer crew') body = this.redeploy()
    else {
      const statsFor = (id: number) => {
        const l = s.lines[id],
          r = getRoute(id),
          count = l.fleet.reduce((a, b) => a + b, 0)
        const current = g.production.byLine[id]
        const type = l.fleet.findIndex((n) => n > 0)
        let period = 0
        for (const [i, n] of l.fleet.entries()) if (n) period += performanceFor(c, s, id, l, i).cycle * n
        const cycle = count ? period / count : 0
        const perBot = count ? current - log(count) : ZERO
        const efficiency = Math.round((r.par / l.best.seconds) * 100)
        const payback =
          type < 0 || r.resource !== 0 || perBot <= ZERO / 2
            ? '—'
            : format(deployCost(s, type) - perBot, o.notation, 1) + ' s'
        return { id, l, r, count, current, cycle, perBot, efficiency, payback }
      }
      const rows = all.map(statsFor)
      rows.sort((a, b) =>
        this.sort === 'Crew'
          ? b.count - a.count
          : this.sort === 'Efficiency'
            ? a.efficiency - b.efficiency
            : this.sort === 'Path'
              ? a.id - b.id
              : b.current - a.current,
      )
      body =
        `<div class="spread sort"><h3>Recorded paths</h3><select aria-label="Sort routes" data-net="sort">${['Output', 'Crew', 'Efficiency', 'Path'].map((v) => opt(v, v, this.sort === v)).join('')}</select></div>` +
        rows
          .map(({ id, l, r, count, current, cycle, perBot, efficiency, payback }) => {
            const link =
              l.to >= 0 ? ' → ' + getRoute(l.to).name + ' (' + Math.round(l.share * 100) + '%)' : ''
            return `<article class="line throughput">
      <div class="spread"><div><h3><i class="beacon ${count && l.active ? 'online' : ''}"></i>${r.name}</h3><p>${fmtTime(l.best.seconds)} best · ${l.runs} ${l.runs === 1 ? 'run' : 'runs'} · ${count} bots${link}</p></div>
      <strong>${currency(r.resource, 19)}${format(current, o.notation)}/s</strong></div>
      ${stats([
        ['Mean cycle', cycle ? cycle.toFixed(2) + ' s' : '—'],
        ['Par pace', efficiency + '%'],
        ['Per courier', format(perBot, o.notation) + '/s'],
        ['Payback', payback],
      ])}
      <div class="row wrap">${btn('edit:' + id, '3D editor', 'sm', false, 'waypoints') + btn('assign:' + id, 'Assign', 'sm ghost', false, 'bot') + btn('pauseLine:' + id, l.active ? 'Pause' : 'Resume', 'sm ghost', false, l.active ? 'pause' : 'play')}
       ${btn('travel:' + id, 'Travel', 'sm ghost', false, 'compass') + (current > ZERO / 2 ? btn('watch:' + id, 'Courier cam', 'sm ghost', false, 'eye') : '')}</div>
     </article>`
          })
          .join('') +
        '<p class="footnote">Raw line output precedes conversion and transfers. Payback estimates the next Energy courier at the current average rate.</p>'
    }
    return (
      tabs(['Lines', 'Economy', 'Transfer crew'], this.tab, 'networkTab') +
      '<div class="scroll">' +
      summary +
      overview +
      body +
      '</div>'
    )
  }
  private redeploy() {
    const s = this.state,
      paths = this.options
    if (paths.length < 2)
      return empty(
        'workflow',
        'Record two paths',
        'Once a second path is online you can transfer compatible couriers at no cost.',
      )
    if (!paths.includes(this.source)) this.source = paths[0]
    if (!paths.includes(this.dest) || this.source === this.dest)
      this.dest = paths.find((k) => k !== this.source)!
    const path = (id: number, name: string) =>
      `<select aria-label="${name} path" data-net="${name}">${paths
        .filter((k) => name === 'source' || k !== this.source)
        .map((k) => opt(k, getRoute(k).name, k === id))
        .join('')}</select>`
    const from = s.lines[this.source],
      to = s.lines[this.dest]
    const compatible = allowed(s, to, this.model)
    const n = from.fleet[this.model]
    return `<div class="preferences">
    ${fact('From', path(this.source, 'source')) + fact('To', path(this.dest, 'dest'))}
    ${fact('Model', `<select aria-label="Courier model" data-net="model">${couriers.map((v, i) => opt(i, v.name + ' × ' + from.fleet[i], this.model === i)).join('')}</select>`)}
    ${fact('Quantity', `<input type="number" aria-label="Couriers to transfer" min="1" max="${n}" value="${this.amount}" data-net="amount">`)}
    <div class="row wrap">${btn('moveCrew', 'Transfer crew', '', !compatible || n < this.amount || !Number.isInteger(this.amount) || this.amount < 1, 'workflow')}</div>
    ${!compatible ? notice('This model needs Route memory to follow the destination path.') : ''}</div>`
  }
  transfer() {
    const s = this.state,
      from = s.lines[this.source],
      to = s.lines[this.dest],
      i = this.model
    if (
      !Number.isSafeInteger(this.amount) ||
      this.amount < 1 ||
      from.fleet[i] < this.amount ||
      from === to ||
      !allowed(s, to, i)
    )
      return false
    from.fleet[i] -= this.amount
    to.fleet[i] += this.amount
    this.g.refresh()
    return true
  }
}
