import { Core, STEP, ZERO, log, dist, type Vec } from '../engine/core'
import { fillTiles, pickupPosition, type Route, ENDLESS } from '../worlds/routes'
import { type Progress, type Recording, line, level } from './state'
import { observatories } from '../worlds/observatories'
import { artifactId, relics, relic } from '../worlds/hollows'
import { lane, twin } from '../worlds/topology'
import { WorldStream, worldConnected, upcoming, type Span } from '../worlds/stream'
import { checkOrbit, reveal, medals, openRoute, openSector } from './progression'
import { competitive } from './modes'
import { routeFor } from './infrastructure'
import { buy, configure, rank, boost, specific } from './economy/upgrades'
import { allowed, compute, deploy } from './automation/network'

export type Cue =
  | 'jump'
  | 'double'
  | 'land'
  | 'dash'
  | 'pickup'
  | 'fall'
  | 'finish'
  | 'best'
  | 'upgrade'
  | 'deploy'
  | 'alert'
  | 'boost'
  | 'travel'
  | 'respawn'
  | 'secret'
  | 'ascend'
  | 'medal'
  | 'press'
export interface Notice {
  type: Cue
  text?: string
  position?: Vec
  value?: number
}
export interface Input {
  x: number
  z: number
  lookX: number
  lookZ: number
  press: boolean
  held: boolean
  dash: boolean
  sprint: boolean
  dive: boolean
  grapple: boolean
  flight: boolean
  blink: boolean
  reverse: boolean
  launch: boolean
}
export function idle(): Input {
  return {
    x: 0,
    z: 0,
    lookX: 0,
    lookZ: -1,
    press: false,
    held: false,
    dash: false,
    sprint: false,
    dive: false,
    grapple: false,
    flight: false,
    blink: false,
    reverse: false,
    launch: false,
  }
}
export interface Result {
  run: Recording
  old: number
  reward: number
  resource: number
  adopted: boolean
  newRoute: boolean
  improvement: number
}
export class Session {
  route: Route
  ticks = 0
  time = 0
  elapsed = 0
  started = false
  stream: WorldStream
  receipt: { data: Result; id: number; at: number } | null = null
  arrival: { id: number; at: number } | null = null
  exploring = false
  result: Result | null = null
  collected = new Set<number>()
  switched = false
  shortcut = false
  path: number[] = []
  speedCap = 0
  fallen = 0
  lastSafe = 0
  events: Notice[] = []
  production: ReturnType<typeof compute>
  revision = 0
  networkRevision = 0
  stageRevision = 0
  activeAnchor = -1
  warned = 0
  gateDelay = 0
  cargo = false
  lowGravity = 0
  hazardImmune = 0
  pendingAwards: string[] = []
  economySteps = 0
  constructor(
    public core: Core,
    public state: Progress,
  ) {
    this.stream = new WorldStream(core)
    this.route = routeFor(state)
    this.production = compute(core, state)
    this.refresh()
    this.reset()
  }
  get p() {
    return this.core.player
  }
  get line() {
    return this.state.lines[this.state.route]
  }
  get finish() {
    return this.route.blocks[this.route.finish].at
  }
  get position(): Vec {
    return [this.p[0], this.p[1], this.p[2]]
  }
  private prior: Vec = [0, 0, 1.25]
  // Graphics interpolate only between adjacent 120 Hz poses. Input, collision,
  // timestamps and recorded routes always use the current simulation pose.
  renderPosition(alpha: number): Vec {
    const a = this.prior,
      p = this.p
    return [a[0] + (p[0] - a[0]) * alpha, a[1] + (p[1] - a[1]) * alpha, a[2] + (p[2] - a[2]) * alpha]
  }
  get atTerminal() {
    return this.p[6] === 1 || this.p[6] === this.route.finish + 1 || this.result !== null
  }
  notify(type: Cue, text?: string, position?: Vec, value?: number) {
    this.events.push({ type, text, position, value })
  }
  refresh() {
    configure(this.state, this.core.controls, this.speedCap)
    this.production = compute(this.core, this.state)
    this.state.rates = this.production.rates
    checkOrbit(this.state)
    this.pendingAwards.push(...medals(this.state).map((a) => a.name))
    this.networkRevision++
    this.revision++
  }
  refit() {
    const support = this.route.blocks[this.p[6] - 1]
    this.route = routeFor(this.state)
    this.stream.rebuild(this.state, this.route, this.time, this.switched, [0, 0, 0])
    if (support?.tag === 'made') this.p[6] = 0
    this.stageRevision++
    this.refresh()
  }
  rebuild() {
    this.route = routeFor(this.state)
    this.stageRevision++
    fillTiles(this.route, this.core.tiles, 0, false)
    this.refresh()
    this.reset()
  }
  reset() {
    this.receipt = this.arrival = null
    this.exploring = false
    this.p.fill(0)
    this.p[6] = 1
    this.p[2] = 1.25
    this.prior = this.position
    this.hazardImmune = 0
    this.collected.clear()
    this.path = []
    this.shortcut = false
    this.started = false
    this.elapsed = 0
    this.switched = false
    this.result = null
    this.cargo = false
    this.lowGravity = 0
    this.gateDelay = 0
    this.activeAnchor = -1
    this.warned = 0
    this.fallen = 0
    this.lastSafe = 0
    this.stream.rebuild(this.state, this.route, this.time)
    this.revision++
  }
  travel(id: number) {
    if (!this.state.opened.includes(id) && this.state.mode !== 'Sandbox') return false
    this.state.route = id
    this.route = routeFor(this.state)
    this.stageRevision++
    this.time = 0
    this.reset()
    this.refresh()
    this.notify('travel')
    return true
  }
  // Crossing a shared junction is a translation of the local coordinate
  // frame. Momentum, camera heading, dash timers and jump state all survive.
  private enter(span: Span, support: number, keepRun = false) {
    const p = this.p,
      s = this.state
    const delta = span.offset
    for (let i = 0; i < 3; i++) {
      p[i] -= delta[i]
      this.prior[i] -= delta[i]
      p[20 + i] -= delta[i]
    }
    this.lastSafe -= delta[1]
    if (p[19] > -999) p[19] -= delta[1]
    if (
      span.row === 1 &&
      this.receipt?.data.newRoute &&
      s.mode === 'Campaign' &&
      (span.r.sector !== this.route.sector || span.id === ENDLESS)
    )
      this.arrival = { id: span.id, at: this.time }
    this.route = span.r
    s.route = span.id
    openRoute(s, span.id)
    if (!keepRun) {
      this.path = []
      this.started = false
      this.elapsed = 0
      p[17] = 0
      this.exploring = support !== 0
    }
    this.result = null
    this.switched = false
    this.shortcut = false
    this.cargo = false
    this.warned = 0
    this.activeAnchor = -1
    this.collected.clear()
    p[6] = support + 1
    this.stream.rebuild(s, this.route, this.time, false, delta)
    this.revision++
    this.networkRevision++
  }
  get continuous() {
    return worldConnected(this.state)
  }
  get waitingGate() {
    const s = this.state
    return this.continuous && s.route < 79 && s.route % 10 === 9 && !upcoming(s).length
      ? Math.floor(s.route / 10) + 1
      : 0
  }
  get atJunction() {
    return !this.exploring && this.p[6] === 1 && Math.abs(this.p[2]) < 5.2
  }
  // A receipt is a non-blocking reminder. The player can keep holding forward.
  continueJourney() {
    if (!this.result || !this.continuous) return false
    this.receipt = { data: this.result, id: this.state.route, at: this.time }
    this.result = null
    this.extend()
    const span = this.stream.spans.find((a) => a.row === 1)
    if (span) this.enter(span, 0)
    else {
      this.exploring = true
      this.started = false
      this.path = []
      this.revision++
    }
    return true
  }
  extend() {
    const s = this.state
    if (!this.continuous) return
    const gateId = this.waitingGate
    if (gateId && openSector(s, gateId)) {
      if (this.exploring) this.notify('press', 'Crossing online · Keep going')
      this.refresh()
    }
    checkOrbit(s)
    const next = upcoming(s)
    if (next.length && !this.stream.spans.some((a) => a.row === 1)) {
      this.stream.rebuild(s, this.route, this.time, this.switched, [0, 0, 0])
      if (this.exploring && this.p[6] === this.route.finish + 1)
        this.enter(
          this.stream.spans.find((a) => a.row === 1)!,
          0,
        )
    }
  }
  private crossing() {
    const p = this.p
    if (!this.continuous) return
    const touch = this.stream.support(p[6])
    if (touch && touch.span !== this.stream.current) {
      if (touch.span.row === 0) this.enter(touch.span, touch.index, true)
      else {
        this.enter(touch.span, touch.index)
        this.receipt = null
      }
    } else if (
      lane(this.state.route) &&
      p[6] <= 1 &&
      p[2] > -8.4 &&
      p[2] < 3.75 &&
      p[0] * lane(this.state.route) < -0.72
    ) {
      const other = this.stream.spans.find((b) => b.id === twin(this.state.route))
      if (other) this.enter(other, p[6] - 1, true)
    }
    if (this.exploring && p[6] === 1) {
      this.exploring = false
      this.elapsed = 0
      this.path = []
      this.started = false
      this.collected.clear()
      this.switched = false
      this.cargo = false
      this.shortcut = false
      p[17] = 0
      this.revision++
    }
    if (this.arrival && this.time - this.arrival.at > 6.5) this.arrival = null
    if (
      this.receipt &&
      (this.time - this.receipt.at > 18 || p[2] < -6 || (this.exploring && this.time - this.receipt.at > 10))
    ) {
      this.receipt = null
      this.revision++
    }
  }
  purchase(id: string) {
    if (!buy(this.core, this.state, id)) return false
    if (id === 'extensions') this.refit()
    else this.refresh()
    this.notify('upgrade')
    return true
  }
  deploy(id: number, type = 0, count = 1) {
    if (!deploy(this.core, this.state, id, type, count)) return false
    this.refresh()
    this.notify('deploy')
    return true
  }
  credit(i: number, amount: number) {
    const s = this.state
    s.earned[i] = this.core.add(s.earned[i], amount)
    s.balances[i] = this.core.add(s.balances[i], amount)
    if (i === 0) s.peak = Math.max(s.peak, s.earned[0])
  }
  accrue(seconds: number) {
    const s = this.state
    this.core.accrue(s.balances, s.rates, seconds)
    this.core.accrue(s.earned, s.rates, seconds)
    s.peak = Math.max(s.peak, s.earned[0])
  }
  get missing() {
    const r = this.route
    if (r.condition === 'chain' && this.collected.size < r.pickups.length)
      return 'Find all ' + r.pickups.length + ' diamonds.'
    if (r.condition === 'switch' && !this.switched) return 'Activate the orange switch first.'
    if (r.condition === 'speed' && this.elapsed > r.par)
      return 'Over par. Restart and finish within ' + r.par + ' s.'
    if (r.condition === 'cargo' && !this.cargo) return 'Pick up the marked package first.'
    return ''
  }
  private record() {
    this.path.push(this.elapsed, ...this.position, this.p[16])
  }
  private finishRun() {
    if (this.missing) {
      if (this.warned <= 0) {
        this.notify('alert', this.missing)
        this.warned = 2
      }
      return
    }
    const s = this.state,
      r = this.route,
      existing = this.line
    if (this.path[this.path.length - 5] !== this.elapsed) this.record()
    const issue = this.core.validate(this.path, this.finish, this.elapsed)
    if (issue) {
      this.reset()
      this.notify('alert', 'Signal lost. Record a continuous run.')
      return
    }
    const run: Recording = {
      seconds: this.elapsed,
      path: this.path,
      flags: this.p[17],
      charges: this.collected.size,
      shortcut: this.shortcut,
    }
    const crit = level(s, 'critical'),
      nth = (existing?.runs || 0) + 1
    const double = crit && nth % (11 - crit) === 0 ? log(2) : 0
    const bonus = r.id >= ENDLESS && r.id < 1e6 ? (r.id - ENDLESS) * log(1.85) : 0
    const reward = this.core.reward(
      r.pay,
      run.charges * r.pay * (0.12 + 0.03 * level(s, 'scatter')),
      run.seconds,
      r.par,
      boost(s, true) + specific(s, r.resource) + double + bonus,
    )
    if (r.resource !== 0) this.credit(0, reward + log(0.43))
    if (r.resource !== 1 && run.seconds <= r.par && r.id > 0) this.credit(1, reward + log(0.085))
    s.shards += run.charges
    if (run.charges === r.pickups.length) s.bestCombo = Math.max(s.bestCombo, run.charges)
    this.credit(r.resource, reward)
    const previous = existing?.best.seconds ?? 0
    const before = this.production.byLine[r.id] ?? ZERO
    let adopted = false
    if (!existing) {
      s.lines[r.id] = line(run)
      adopted = true
    } else {
      existing.runs++
      if (
        previous > run.seconds + 0.001 &&
        existing.fleet.every((n, i) => !n || allowed(s, { ...existing, best: run }, i))
      ) {
        existing.previous = existing.best
        existing.best = run
        existing.orders = []
        adopted = true
      } else existing.previous = run
    }
    reveal(s)
    this.refresh()
    this.result = {
      run,
      old: previous,
      reward,
      resource: r.resource,
      newRoute: !existing,
      adopted,
      improvement: before <= ZERO / 2 ? 0 : 10 ** (this.production.byLine[r.id] - before) - 1,
    }
    this.started = false
    this.notify(existing && adopted ? 'best' : 'finish', undefined, this.finish, reward)
  }
  tick(input: Input) {
    const s = this.state,
      c = this.core.controls,
      p = this.p,
      tiles = this.core.tiles,
      r = this.route
    this.prior[0] = p[0]
    this.prior[1] = p[1]
    this.prior[2] = p[2]
    this.ticks++
    this.economySteps++
    if (this.economySteps === 12) {
      this.economySteps = 0
      this.accrue(0.1)
    }
    this.time += STEP
    this.warned -= STEP
    this.gateDelay -= STEP
    this.hazardImmune -= STEP
    if (this.ticks % 120 === 0 && this.continuous) {
      this.extend()
      if (this.route !== r) return
    }
    if (this.ticks % 120 === 0 && Object.values(s.lines).some((l) => l.threshold > 0)) {
      this.production = compute(this.core, s)
      s.rates = this.production.rates
    }
    if (this.result) return
    s.seconds += STEP
    this.stream.tick(this.time, this.switched)
    if (this.fallen > 0) {
      this.fallen -= STEP
      if (this.fallen <= 0) {
        this.reset()
        this.notify('respawn')
      }
      return
    }
    const leaving =
      !this.receipt ||
      p[2] < 0.54 ||
      Math.abs(p[0]) > 1.5 ||
      input.press ||
      input.dash ||
      input.launch ||
      input.blink
    if (
      leaving &&
      !this.exploring &&
      !this.started &&
      (input.press || Math.hypot(input.x, input.z) > 0.05 || input.dash || input.launch || input.blink)
    ) {
      if (competitive(s) && !s.startedAt) s.startedAt = Date.now()
      this.started = true
      this.record()
    }
    c[0] = input.x
    c[1] = input.z
    c[2] = +input.press
    c[3] = +input.held
    c[4] = +input.sprint
    c[5] = +input.dash
    c[6] = +input.dive
    c[7] = +input.grapple
    c[23] = +input.flight
    c[24] = input.lookX
    c[25] = input.lookZ
    c[28] = +input.blink
    c[30] = +input.reverse
    c[38] = +input.launch
    this.environment(input)
    this.core.step(this.stream.count)
    if (p[16] & 16 && s.observatories.includes(2)) p[9] = Math.max(0, p[9] - 1)
    if (p[16] & 256 && s.observatories.includes(5)) p[24] = c[22]
    if (input.flight && p[24] > 0 && s.mode !== 'Sandbox' && !p[6]) {
      if (s.balances[0] > log(STEP)) s.balances[0] = this.core.subtract(s.balances[0], log(STEP))
    }
    if (p[16] & 1) this.notify(p[9] ? 'double' : 'jump', undefined, this.position)
    if (p[16] & 2) {
      this.notify('land', undefined, this.position)
      // Give a buffered jump time to fire when a rotating bar crosses a landing.
      this.hazardImmune = 0.135
    }
    if (p[16] & (4 | 16 | 64 | 256)) this.notify('dash', undefined, this.position)
    if (p[16] & 8) {
      const pad = this.stream.support(p[38])
      if (pad?.span === this.stream.current) {
        const source = r.blocks[pad.index]
        if (source.tag === 'return' && source.target !== undefined) {
          const b = r.blocks[source.target]
          const gravity = (24 - rank(s, 'feather') * 0.65) * (s.variant === 2 ? 0.85 : 1)
          const t = this.core.returnArc(b.at, gravity)
          if (b.drift) {
            const wave = Math.sin((2 * Math.PI * (this.time + t)) / (b.period || 4))
            this.core.returnArc(b.at.map((v, i) => v + wave * b.drift![i]) as Vec, gravity)
          }
        } else this.shortcut = true
      }
      this.notify('boost', undefined, this.position)
    }
    this.crossing()
    if (this.route !== r) return
    // Residual momentum can carry a pilot off a station between recordings.
    if (p[6]) this.lastSafe = p[1]
    const below = p[1] < Math.min(-4.25, this.lastSafe - 6.5) && !this.stream.landingBelow()
    if (below || (this.elapsed > 299 && !this.exploring)) {
      this.fallen = 0.35
      s.falls++
      this.notify('fall')
      return
    }
    if (!this.started && !this.exploring) return
    this.elapsed += STEP
    if (!this.exploring && this.elapsed - this.path[this.path.length - 5] >= 1 / 15 - 1e-6) this.record()
    const found = r.pickups
    for (let i = 0; i < found.length; i++) {
      if (this.collected.has(i)) continue
      const point = pickupPosition(r, tiles, i)
      if (
        Math.hypot(p[0] - point[0], p[2] - point[2]) < 1.53 + 0.3 * level(s, 'magnet') + 0.32 * relic(s, 1) &&
        Math.abs(p[1] + 0.86 - point[1]) < 2.0
      ) {
        this.collected.add(i)
        if (s.observatories.includes(4)) p[11] = Math.max(0, p[11] - 1)
        if (level(s, 'battery')) p[24] = Math.min(c[22], p[24] + 2)
        if (i === 1 && r.condition === 'cargo') {
          this.cargo = true
          this.notify('press', 'Package secured')
        }
        this.notify('pickup', undefined, point)
      }
    }
    const standing = r.blocks[p[6] - 1]
    if (standing?.kind === 'plate' && !this.switched) {
      this.switched = true
      this.notify('press', 'Switch on · Relay powered')
    }
    if (standing?.kind === 'field') this.lowGravity = 1.52
    if (standing?.hazard && this.hazardImmune <= 0) {
      const i = (p[6] - 1) * 12
      const dx = p[0] - tiles[i],
        dz = p[2] - tiles[i + 2]
      if (
        Math.abs(dx * Math.sin(this.time * 1.68) + dz * Math.cos(this.time * 1.68)) < 0.35 &&
        Math.hypot(dx, dz) < standing.size[0] * 0.53
      ) {
        this.fallen = 0.3
        s.falls++
        this.notify('fall', 'Jump the orange bar.')
        return
      }
    }
    if (standing?.kind === 'secret' && !s.secrets.includes(r.id)) {
      const reward = (5 + r.sector * 12) * 2 ** level(s, 'relic')
      s.secrets.push(r.id)
      this.credit(1, log(reward))
      this.notify('secret', 'Hidden cache  ·  +' + reward + ' Flux', this.position)
      this.revision++
    }
    if (standing?.tag === 'hollow' && !s.discoveries.includes(r.id) && dist(p, standing.at) < 2.53) {
      s.discoveries.push(r.id)
      const type = artifactId(r.id),
        item = relics[type]
      this.refresh()
      this.notify('secret', item[0] + ' found · ' + item[2], this.position)
    }
    if (
      standing?.tag === 'observatory' &&
      !s.observatories.includes(r.sector) &&
      dist(p, standing.at) < 2.8
    ) {
      s.observatories.push(r.sector)
      const [, perk, description] = observatories[r.sector]
      this.refresh()
      this.notify('secret', perk + ' · ' + description, this.position)
    }
    if (!this.exploring && p[6] === r.finish + 1 && dist(p, this.finish) <= 2.85) this.finishRun()
  }

  private environment(input: Input) {
    const s = this.state,
      c = this.core.controls,
      p = this.p,
      r = this.route
    this.lowGravity = Math.max(0, this.lowGravity - STEP)
    this.activeAnchor = -1
    p[23] = 0
    let best = -1
    for (let i = 0; i < r.anchors.length; i++) {
      const a = r.anchors[i],
        distance = dist(a, p)
      if (distance > c[26] || distance < 1.5) continue
      const dot = ((a[0] - p[0]) * input.lookX + (a[2] - p[2]) * input.lookZ) / distance
      const score = dot - distance * 0.009
      if (score > best && dot > 0.01) {
        best = score
        this.activeAnchor = i
        p[20] = a[0]
        p[21] = a[1]
        p[22] = a[2]
        p[23] = 1
      }
    }
    if (c[7] && this.activeAnchor < 0 && this.warned <= 0 && c[26] > 0) {
      this.notify('alert', 'Face a cyan anchor within ' + c[26] + ' m.')
      this.warned = 1.5
    }
    for (const b of s.works[r.id] || []) {
      if (b.key === 'gravity' && dist(p, b.at) < 3 + 2 * b.rank) this.lowGravity = 0.44
      if (b.key === 'portal' && this.gateDelay <= 0 && dist(p, b.at) < 0.93 && p[6]) {
        const target = r.blocks[Math.min(r.finish, b.socket + 2 + b.rank)].at
        const travel = Math.max(0.2, dist(b.at, target) / 38)
        p[3] = (target[0] - p[0]) / travel
        p[5] = (target[2] - p[2]) / travel
        p[4] = (target[1] - p[1] + 0.42) / travel
        p[6] = 0
        p[10] = travel
        this.gateDelay = 1.8
        p[17] = p[17] | 32
        this.notify('dash', undefined, this.position)
      }
    }
    c[16] = (24 - rank(s, 'feather') * 0.65) * (this.lowGravity > 0 ? 0.49 : 1) * (s.variant === 2 ? 0.85 : 1)
    if (s.balances[0] < log(STEP) && s.mode !== 'Sandbox') c[23] = 0
  }
}
