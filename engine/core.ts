/** Host for the freestanding Blood library. Distances are metres, times are seconds. */
export const STEP = 1 / 120
export const ZERO = -1e30
export const log = (n: number) => (n > 0 ? Math.log10(n) : ZERO)
export const quantity = (n: number) => (n <= ZERO / 2 ? 0 : 10 ** Math.min(n, 308))
export const fmtTime = (seconds: number) => {
  const s = Math.max(0, Math.round(seconds * 100))
  return (
    [Math.floor(s / 6000), Math.floor(s / 100) % 60].map((v) => String(v).padStart(2, '0')).join(':') +
    '.' +
    String(s % 100).padStart(2, '0')
  )
}
export type Notation = 'Compact' | 'Scientific' | 'Engineering'
const suffixes = [
  '',
  'K',
  'M',
  'B',
  'T',
  'Qa',
  'Qi',
  'Sx',
  'Sp',
  'Oc',
  'No',
  'Dc',
  'Ud',
  'Dd',
  'Td',
  'Qad',
  'Qid',
  'Sxd',
  'Spd',
  'Ocd',
  'Nod',
  'Vg',
]
export function format(logValue: number, mode: Notation = 'Compact', digits = 2): string {
  if (logValue <= ZERO / 2 || !Number.isFinite(logValue)) return '0'
  const round = (v: number, d: number) => Number(v.toFixed(d)).toString()
  if (logValue < 3 && logValue >= -2) {
    const v = 10 ** logValue
    const val = round(v, v >= 100 ? Math.min(1, digits) : digits)
    if (Number(val) < 1000) return val
    logValue = 3
  }
  let e = mode === 'Scientific' ? Math.floor(logValue) : Math.floor(logValue / 3) * 3
  let n = Number(round(10 ** (logValue - e), digits))
  const cap = mode === 'Scientific' ? 10 : 1000
  if (n >= cap) {
    n = 1
    e += cap === 10 ? 1 : 3
  }
  if (mode === 'Compact' && e >= 0 && e / 3 < suffixes.length) return n + suffixes[e / 3]
  return n + 'e' + e
}
export const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x))
export type Vec = [number, number, number]
export const dist = (a: ArrayLike<number>, b: ArrayLike<number>) =>
  Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
export function random(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}
export type View = Float64Array<ArrayBuffer>
type Fn = (...args: number[]) => number
type Lib = Record<`relay_${string}`, Fn> & {
  memory: WebAssembly.Memory
  blood_alloc: Fn
  __wasm_call_ctors: Fn
}
export class Core {
  static active: Core
  private constructor(
    readonly lib: Lib,
    private module: WebAssembly.Module,
  ) {
    this.region = lib.blood_alloc(65536 * 8, 16) >>> 0
    if (!this.region) throw Error('Could not allocate simulation memory')
    this.player = this.view(0, 40)
    this.controls = this.view(40, 48)
    this.tiles = this.view(88, 12 * 512)
    this.money = this.view(6250, 5)
    this.rates = this.view(6255, 5)
    this.sampleResult = this.view(6260, 8)
    this.trace = this.view(6300, 24000)
  }
  static async load(bytes?: BufferSource) {
    const source =
      bytes ??
      (await (async () => {
        const r = await fetch(import.meta.env.BASE_URL + 'relay.wasm?v=' + import.meta.env.RELAY_ENGINE)
        if (!r.ok) throw Error('Could not load the game engine')
        return r.arrayBuffer()
      })())
    const result = await WebAssembly.instantiate(source, {})
    const lib = result.instance.exports as unknown as Lib
    lib.__wasm_call_ctors?.()
    const core = new Core(lib, result.module)
    Core.active = core
    return core
  }
  // A second view can stream a remote route without moving the pilot or
  // invalidating typed array views held by the active simulation.
  fork() {
    const lib = new WebAssembly.Instance(this.module, {}).exports as unknown as Lib
    lib.__wasm_call_ctors?.()
    return new Core(lib, this.module)
  }
  // One allocation up front. No allocations in the frame loop.
  private region: number
  private view(offset: number, n: number): View {
    return new Float64Array(this.lib.memory.buffer as ArrayBuffer, this.region + offset * 8, n)
  }
  readonly player: View
  readonly controls: View
  readonly tiles: View
  readonly money: View
  readonly rates: View
  readonly sampleResult: View
  readonly trace: View
  private active: readonly number[] | undefined
  layout(pattern: string, sector: number, bend: number, seed: number) {
    if (pattern.length < 2 || pattern.length > 128) throw Error('Invalid route length')
    const recipe = new TextEncoder().encode(pattern)
    const input = new Uint8Array(this.lib.memory.buffer, this.region + 32000 * 8, recipe.length)
    const result = this.view(32500, recipe.length * 6)
    input.set(recipe)
    this.lib.relay_layout(
      input.byteOffset,
      input.length,
      result.byteOffset,
      result.length,
      sector,
      bend,
      seed,
    )
    return [...result].map((n) => +n.toFixed(4))
  }
  observatory(sector: number) {
    const points = this.view(32500, 5 * 17)
    const rows = this.lib.relay_observatory(points.byteOffset, points.length, sector)
    if (rows < 10 || rows > 17) throw Error('Unknown observatory')
    return Array.from(points.subarray(0, rows * 5), (v) => +v.toFixed(4))
  }
  connect(data: number[], depth: number, rise: number, lane: number, shape: number, base: number) {
    const points = this.view(32500, data.length)
    points.set(data)
    this.lib.relay_connect(points.byteOffset, data.length, depth, rise, lane, shape, base)
    return Array.from(points, (v) => +v.toFixed(4))
  }
  checksum(json: string) {
    const b = new TextEncoder().encode(json)
    const mem = new Uint8Array(this.lib.memory.buffer, this.region + 35000 * 8, 131072)
    let state = 1
    for (let i = 0; i < b.length; i += mem.length) {
      const bytes = b.subarray(i, i + mem.length)
      mem.set(bytes)
      state = this.lib.relay_checksum(mem.byteOffset, bytes.length, state) >>> 0
    }
    return state.toString(16).padStart(8, '0')
  }
  away(delta: number, rank: number, storage: number) {
    return this.lib.relay_away(delta, rank, storage)
  }
  step(count: number) {
    this.lib.relay_step(
      this.player.byteOffset,
      40,
      this.controls.byteOffset,
      48,
      this.tiles.byteOffset,
      count * 12,
      STEP,
    )
  }
  returnArc(target: Vec, gravity: number) {
    return this.lib.relay_return_arc(this.player.byteOffset, this.player.length, ...target, gravity, STEP)
  }
  private path(points: readonly number[]) {
    if (points.length > this.trace.length) throw Error('Route exceeds recording capacity')
    if (this.active !== points) {
      this.trace.set(points)
      this.active = points
    }
    return this.trace.byteOffset
  }
  validate(points: readonly number[], finish: Vec, time: number, speed = 55) {
    if (points.length > this.trace.length) return 1
    this.active = undefined
    return this.lib.relay_validate(this.path(points), points.length, ...finish, time, speed)
  }
  sample(points: readonly number[], t: number) {
    this.lib.relay_sample(this.path(points), points.length, t, this.sampleResult.byteOffset, 8)
    return this.sampleResult
  }
  add(a: number, b: number) {
    return this.lib.relay_plus(a, b)
  }
  subtract(a: number, b: number) {
    return this.lib.relay_minus(a, b)
  }
  price(cost: number, scale: number, lvl: number, discount = 1) {
    return this.lib.relay_price(cost, scale, lvl, discount)
  }
  reward(amount: number, charges: number, elapsed: number, par: number, boost: number) {
    return this.lib.relay_reward(amount, charges, elapsed, par, boost)
  }
  rate(count: number, load: number, period: number, efficiency = 1) {
    return this.lib.relay_rate(count, load, period, efficiency)
  }
  cycle(time: number, pace: number, hold = 0, recall = 1) {
    return this.lib.relay_cycle(time, pace, hold, recall)
  }
  cores(peak: number, worlds: number, medals: number, level: number) {
    return this.lib.relay_excess(peak, worlds, medals, level)
  }
  accrue(balances: number[], rates: number[], seconds: number) {
    this.money.set(balances)
    this.rates.set(rates)
    this.lib.relay_accrue(this.money.byteOffset, 5, this.rates.byteOffset, 5, seconds)
    for (let i = 0; i < 5; i++) balances[i] = this.money[i]
  }
}
