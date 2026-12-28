import * as T from 'three'
import { random } from '../core'
import { stamp, radial, billboard, shape, TAU } from './art'
import { type Climate } from '../../worlds/climate'

function cloud(seed: number) {
  const rng = random(seed)
  return stamp('cloud' + seed, 768, 312, (c) => {
    const puffs: { x: number; y: number; r: number }[] = []
    for (let i = 0; i < 52; i++) {
      const a = rng() * 2 - 1
      const r = (1 - a * a) * (25 + rng() * 55) + 13
      puffs.push({ x: 384 + a * 318, y: 218 - r * rng() * 1.25, r })
    }
    puffs.push({ x: 372, y: 132, r: 97 }, { x: 479, y: 181, r: 85 })
    c.filter = 'blur(2px)'
    for (const p of puffs.sort((a, b) => a.y - b.y)) {
      const g = c.createRadialGradient(p.x - p.r * 0.14, p.y - p.r * 0.8, p.r * 0.13, p.x, p.y, p.r * 1.12)
      g.addColorStop(0, '#fffef0')
      g.addColorStop(0.52, '#f3fcff')
      g.addColorStop(1, '#bad9f1')
      c.fillStyle = g
      c.beginPath()
      c.ellipse(p.x, p.y, p.r * 1.25, p.r, 0, 0, TAU)
      c.fill()
    }
    c.filter = 'none'
    c.globalCompositeOperation = 'destination-in'
    const m = c.createLinearGradient(0, 0, 0, 303)
    m.addColorStop(0, 'white')
    m.addColorStop(0.57, 'white')
    m.addColorStop(1, 'transparent')
    c.fillStyle = m
    c.fillRect(0, 0, 768, 312)
  })
}
// One sky dome follows the player through the entire stream. The next
// district changes the gradient, haze and cloud tint, never the camera.
export class Sky {
  root = new T.Group()
  private dome = new T.SphereGeometry(248, 48, 56)
  private bands: Float32Array
  private shades: Float32Array
  private weights: Float32Array
  private clouds: T.Sprite[] = []
  private sun: T.Mesh<T.SphereGeometry, T.MeshBasicMaterial>
  private light: T.Sprite
  private previous?: Climate
  private cloudTint = new T.Color()
  private sunTint = new T.Color()
  private mistTint = new T.Color()
  private opacity = 0.65
  constructor(parent: T.Object3D, cl: Climate, seed: number) {
    parent.add(this.root)
    const rng = random(seed)
    const positions = this.dome.getAttribute('position')
    this.bands = new Float32Array(positions.count * 3)
    this.shades = this.bands.slice()
    this.weights = Float32Array.from({ length: positions.count }, (_, j) => {
      const y = positions.getY(j) / 248
      return y > 0 ? Math.min(1, Math.pow(y * 2.6, 0.52)) : Math.max(-1, y * 4)
    })
    this.dome.setAttribute('color', new T.BufferAttribute(this.bands, 3))
    const dome = shape(
      this.root,
      this.dome,
      new T.MeshBasicMaterial({ vertexColors: true, side: T.BackSide, depthWrite: false, fog: false }),
    )
    dome.renderOrder = -10
    const clouds = [cloud(444), cloud(87), cloud(385)]
    for (let i = 0; i < 40; i++) {
      const a = i * 2.39996,
        r = 109 + rng() * 57,
        y = i < 22 ? (0.128 + rng() * 0.411) * r : -(0.125 + rng() * 0.108) * r
      const w = 52 + rng() * 66
      const m = billboard(
        this.root,
        clouds[i % 3],
        Math.sin(a) * r,
        y,
        -Math.cos(a) * r,
        w,
        w * (i < 22 ? 0.31 : 0.42),
      )
      m.material.fog = false
      m.renderOrder = -7
      this.clouds.push(m)
    }
    this.light = billboard(this.root, radial('#ffffff', 0.085), -68, 61, -101, 141, 141, 0.74, true)
    this.light.renderOrder = -6
    this.sun = shape(
      this.root,
      new T.SphereGeometry(7.1, 24, 24),
      new T.MeshBasicMaterial({ fog: false, depthWrite: false }),
      -68,
      61,
      -101,
    )
    this.sun.renderOrder = -5
    this.tint(cl, 1)
  }
  tint(cl: Climate, amount: number) {
    if (this.previous !== cl) {
      const top = new T.Color(cl.sky),
        fog = new T.Color(cl.horizon),
        base = new T.Color(cl.floor),
        col = new T.Color()
      for (let j = 0; j < this.weights.length; j++) {
        const k = this.weights[j]
        col
          .copy(fog)
          .lerp(k > 0 ? top : base, Math.abs(k))
          .toArray(this.shades, j * 3)
      }
      const night = top.g < 0.027 && top.r < 0.025
      this.cloudTint.set(night ? cl.fog : cl.floor).lerp(new T.Color(0xffffff), night ? 0.04 : 0.26)
      this.sunTint.setHex(night ? 0x9cbbff : 0xfffce9)
      this.mistTint.setHex(night ? 0xb8c8ff : 0xfff8c8)
      this.opacity = night ? 0.17 : 0.65
      this.previous = cl
    }
    for (let j = 0; j < this.bands.length; j++) this.bands[j] += (this.shades[j] - this.bands[j]) * amount
    this.dome.attributes.color.needsUpdate = true
    for (const sprite of this.clouds) {
      const m = sprite.material
      m.color.lerp(this.cloudTint, amount)
      m.opacity += (this.opacity - m.opacity) * amount
    }
    this.sun.material.color.lerp(this.sunTint, amount)
    this.light.material.color.lerp(this.mistTint, amount)
  }
  tick(camera: T.Camera) {
    this.root.position.copy(camera.position)
  }
}
