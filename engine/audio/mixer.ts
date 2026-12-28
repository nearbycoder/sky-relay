import type { Cue } from '../../game/session'
import type { Options } from '../input'
// Original Sound masters. Each loop uses a second player for a short crossfade.
type Layer = { players: HTMLAudioElement[]; index: number; amount: number; fade: number }
export class Mixer {
  ctx?: AudioContext
  music: Layer[] = []
  last = new Map<string, number>()
  phase = 0
  unlocked = false
  hidden = false
  constructor(public options: Pick<Options, 'music' | 'sound' | 'effects'>) {
    document.addEventListener('visibilitychange', () => {
      this.hidden = document.hidden
      if (this.hidden) {
        this.music.forEach((l) => l.players.forEach((p) => p.pause()))
        void this.ctx?.suspend()
      } else if (this.options.sound && this.unlocked) this.unlock()
    })
  }
  private layer(i: number) {
    if (!this.music[i]) {
      const path = import.meta.env.BASE_URL + 'audio/' + ['drift', 'flow', 'bloom'][i] + '.mp3'
      const players = [new Audio(path), new Audio(path)]
      players.forEach((p) => {
        p.preload = 'none'
        p.volume = 0
      })
      this.music[i] = { index: 0, players, amount: 0, fade: 0 }
    }
    return this.music[i]
  }
  private start(a: HTMLAudioElement) {
    if (a.paused && !this.hidden) void a.play().catch(() => {})
  }
  unlock() {
    if (!this.options.sound || this.hidden) return
    if (!this.ctx && window.AudioContext) this.ctx = new AudioContext()
    if (this.ctx?.state === 'suspended') void this.ctx.resume().catch(() => {})
    this.unlocked = true
    const layer = this.layer(this.phase)
    if (this.options.music > 0) this.start(layer.players[layer.index])
  }
  update(dt: number, units = 0, sector = 0, quiet = false) {
    if (!this.unlocked || this.hidden) return
    const wanted = units >= 25 || sector >= 4 ? 2 : units > 0 || sector >= 1 ? 1 : 0
    if (this.phase !== wanted) {
      this.phase = wanted
      this.layer(wanted)
    }
    this.music.forEach((l, i) => {
      const a = l.players[l.index],
        b = l.players[l.index ^ 1]
      const goal = this.options.sound && i === wanted ? this.options.music * (quiet ? 0.46 : 0.82) : 0
      l.amount += Math.min(dt * 0.8, 1) * (goal - l.amount)
      if (!this.options.sound || (goal === 0 && l.amount < 0.001)) {
        a.pause()
        b.pause()
        l.amount = 0
        return
      }
      if (a.paused && !a.ended) this.start(a)
      if (a.duration > 0 && a.duration - a.currentTime < 2.5) {
        this.start(b)
        l.fade = Math.min(1, 1 - (a.duration - a.currentTime) / 2.5)
        b.volume = Math.min(1, l.amount * l.fade)
        if (a.ended || l.fade > 0.99) {
          a.pause()
          a.currentTime = 0
          l.index ^= 1
          l.fade = 0
          a.volume = 0
          return
        }
      }
      a.volume = Math.min(1, l.amount * (1 - l.fade))
    })
  }
  sound(type: Cue) {
    const ctx = this.ctx
    if (!ctx || !this.options.sound || this.options.effects === 0 || this.hidden) return
    const t = ctx.currentTime
    if (t - (this.last.get(type) ?? -5) < (type === 'land' ? 0.18 : 0.055)) return
    this.last.set(type, t)
    const ping = (
      freq: number,
      end: number,
      vol: number,
      d: number,
      delay = 0,
      wave: OscillatorType = 'sine',
    ) => {
      const a = ctx.createOscillator(),
        gain = ctx.createGain()
      const start = t + delay
      a.type = wave
      a.frequency.setValueAtTime(freq, start)
      a.frequency.exponentialRampToValueAtTime(end, start + d)
      gain.gain.setValueAtTime(0.0001, start)
      gain.gain.linearRampToValueAtTime(vol * this.options.effects, start + 0.012)
      gain.gain.exponentialRampToValueAtTime(0.0001, start + d)
      a.connect(gain).connect(ctx.destination)
      a.start(start)
      a.stop(start + d + 0.01)
    }
    switch (type) {
      case 'jump':
        ping(277, 723, 0.1, 0.18, 0, 'triangle')
        break
      case 'double':
        ping(486, 1162, 0.102, 0.21)
        ping(802, 1698, 0.06, 0.22, 0.05)
        break
      case 'land':
        ping(148, 57, 0.102, 0.099, 0, 'triangle')
        break
      case 'dash':
      case 'boost':
        ping(132, 1302, 0.09, 0.32, 0, 'triangle')
        ping(815, 144, 0.068, 0.21)
        break
      case 'fall':
      case 'alert':
        ping(343, 99, 0.123, 0.395)
        break
      case 'pickup':
        ping(856, 892, 0.136, 0.33)
        ping(1326, 1341, 0.107, 0.42, 0.055)
        break
      case 'deploy':
        ping(392, 740, 0.13, 0.133)
        ping(555, 886, 0.128, 0.187, 0.103)
        break
      case 'upgrade':
        ping(470, 1213, 0.154, 0.21)
        ping(925, 1861, 0.086, 0.357, 0.075)
        break
      case 'press':
        ping(506, 635, 0.07, 0.105)
        break
      case 'ascend':
        ping(56, 234, 0.23, 2.22)
        ping(119, 1806, 0.075, 1.834, 0.23)
        break
      default:
        ping(382, 673, 0.12, 0.42)
        ping(660, 1100, 0.068, 0.679, 0.13, 'triangle')
        ping(1287, 1523, 0.062, 0.76, 0.21)
    }
  }
}
