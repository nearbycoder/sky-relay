// Only the 3D framebuffer changes size. Leave input, simulation ticks, the
// camera aspect and the HTML overlay in CSS pixels.
const scales = [1, 0.89, 0.78, 0.68] as const
export class AdaptiveResolution {
  private base = 1
  private level = 0
  private elapsed = 0
  private frames = 0
  private slow = 0
  private fast = 0
  private sinceRaise = Infinity
  private recovery = 6

  get ratio() {
    return Math.min(this.base, Math.max(0.6, this.base * scales[this.level]))
  }
  get scale() {
    return this.ratio / this.base
  }
  reset(base: number) {
    this.base = base
    this.level = this.elapsed = this.frames = this.slow = this.fast = 0
    this.sinceRaise = Infinity
    this.recovery = 6
  }
  sample(dt: number) {
    if (!(dt > 0 && dt <= 0.12) || this.base <= 0.6) return false
    this.elapsed += dt
    this.frames++
    if (this.elapsed < 1 - 1e-8) return false
    const fps = this.frames / this.elapsed
    this.frames = this.elapsed = 0
    this.sinceRaise++
    // An isolated stall or a single window of shader compilation is harmless.
    this.slow = fps < 50 ? this.slow + 1 : 0
    this.fast = fps >= 57 ? this.fast + 1 : 0
    if (this.level === 0 && this.fast >= 6) this.recovery = 6
    if (this.slow >= 2 && this.level < scales.length - 1 && this.ratio > 0.6) {
      // Back off if the last attempt to restore detail immediately cost frames.
      if (this.sinceRaise <= 3) this.recovery = Math.min(48, this.recovery * 2)
      this.sinceRaise = Infinity
      this.level++
    } else if (this.fast >= this.recovery && this.level > 0) {
      this.level--
      this.sinceRaise = 0
    } else return false
    this.slow = this.fast = 0
    return true
  }
}
