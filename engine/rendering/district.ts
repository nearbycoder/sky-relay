import * as T from 'three'
import { type Session } from '../../game/session'
import { type Vec, random } from '../core'
import { Library, Batch, billboard, radial, pebble, rect, shaft, disc, shape, TAU } from './art'
import { sectors } from '../../worlds/climate'
import { type Route, getRoute } from '../../worlds/routes'
import { twin } from '../../worlds/topology'
import { population } from '../../game/state'

// Each sector adds a silhouette family. Spacing is relative to the playable
// route's envelope so a turn cannot send the camera through a scenic building.
export class District {
  moving: { obj: T.Object3D; speed: number; axis: 'x' | 'y' | 'z' }[] = []
  power: T.Group = new T.Group()
  sparks: T.Sprite[] = []
  lights: T.PointLight[] = []
  constructor(parent: T.Group, lib: Library, g: Session, route: Route = g.route) {
    const id = route.sector,
      cl = sectors[id],
      rng = random(983 + id * 39)
    const batch = new Batch(lib),
      live = new Batch(lib)
    const friend = twin(route.id)
    const coords = [...route.blocks, ...(friend >= 0 ? getRoute(friend).blocks : [])]
      .filter((b) => !b.tag || !['trail', 'hollow', 'return'].includes(b.tag))
      .map((b) => b.at)
    const west = Math.min(...coords.map((c) => c[0])) - 12
    const east = Math.max(...coords.map((c) => c[0])) + 12
    const north = Math.min(...coords.map((c) => c[2])) - 10
    const [fx, fy] = route.blocks[route.finish].at
    const indigo = 0x162a49,
      steel = 0x607996,
      orange = cl.accent,
      glow = cl.signal
    const halo = radial('#' + glow.toString(16).padStart(6, '0'), 0.13)
    parent.add(this.power)
    const wheel = (x: number, y: number, z: number, d: number, speed: number, rx = 0, ry = 0, rz = 0) => {
      const m = lib.model(parent, 'gate', [x, y, z], [d, d, d])
      m.rotation.set(rx, ry, rz)
      m.castShadow = false
      this.moving.push({ obj: m, speed, axis: 'z' })
      return m
    }
    const tower = (x: number, y: number, z: number, w: number, h: number) => {
      batch.put('reactor', x, y, z, w, h, w, 0xffffff, 0, 0, 0, true, false)
      live.put(disc, x, y + h * 0.8, z, w * 0.26, h * 0.52, w * 0.26, glow, 0, 0, 0, false, false)
      this.sparks.push(billboard(this.power, halo, x, y + h * 0.77, z, w * 1.05, h * 1.85, 0.54, true))
    }
    const trunk = (x: number, z: number, h: number) => {
      batch.put(shaft, x, h / 2 - 6, z, 4.2, h + 5, 4.2, 0x63453c, 0, 0.09)
      for (let j = 0; j < 6; j++) {
        const a = (j * TAU) / 6,
          x1 = x + Math.cos(a) * 5.2,
          z1 = z + Math.sin(a) * 5.2,
          ht = h - 4 + rng() * 6
        batch.beam([x, h * 0.52, z], [x1, ht - 2, z1], 1.42, 0x765341)
        const leaf = new T.Color(cl.leaf).lerp(new T.Color(0xd1ff64), rng() * 0.75)
        batch.put(pebble, x1, ht, z1, 5.45, 3.58, 4.32, leaf, a, 0.16)
        batch.put(pebble, x1 + 0.9, ht + 1.95, z1, 4.05, 2.33, 3.74, leaf.clone().multiplyScalar(1.25), a)
        for (let v = 0; v < 4; v++) {
          const off = 2.1 * Math.sin(v * 1.7),
            len = 5 + rng() * 9
          batch.put(shaft, x1 + off, ht - len * 0.49, z1 + off, 0.153, len, 0.19, 0x268264, a)
          batch.put(pebble, x1 + off - 0.16, ht - len + 0.21, z1 + off, 0.4, 0.56, 0.31, 0xa5f441)
        }
      }
      batch.put(disc, x, h * 0.49, z, 7, 0.84, 7, 0xf2edda)
      batch.put(disc, x, h * 0.49 + 0.38, z, 7.2, 0.25, 7.2, 0xff922b)
    }
    const crane = (x: number, z: number, h: number, d: number) => {
      for (const sign of [-1, 1]) batch.put(rect, x + sign * 1.23, h / 2 - 4, z, 0.48, h + 8, 0.64, orange)
      for (let i = 0; i < 8; i++) {
        const ya = -3 + (i * h) / 8
        batch.beam([x - 1.2, ya, z], [x + 1.2, ya + h / 8, z], 0.38, steel, rect)
        batch.beam([x + 1.2, ya, z], [x - 1.2, ya + h / 8, z], 0.38, orange, rect)
      }
      batch.put(rect, x + d * 1.6, h - 2, z, 15, 0.88, 1.69, orange)
      batch.put(rect, x - d * 3.7, h - 0.7, z, 4.66, 1.78, 2.36, indigo)
      batch.beam([x, h, z], [x + d * 8, h - 2, z], 0.21, indigo)
      batch.put(shaft, x + d * 6, h - 4.94, z, 0.12, 5.74, 0.12, steel)
      batch.put(rect, x + d * 6, h - 8.8, z, 2.4, 2.4, 2.4, 0xff784a)
      for (let j = 0; j < 3; j++)
        batch.put(rect, x + d * 6 + 0.63 * (j - 1), h - 8.8, z, 0.122, 2.5, 2.51, indigo)
    }
    const chrono = (x: number, y: number, z: number, d: number) => {
      wheel(x, y, z, d, 0.052)
      for (let j = 0; j < 60; j++) {
        const a = (j * TAU) / 60,
          major = j % 5 === 0
        batch.put(
          rect,
          x + Math.sin(a) * d * 0.308,
          y + Math.cos(a) * d * 0.308,
          z,
          major ? 0.39 : 0.17,
          d * (major ? 0.122 : 0.043),
          0.48,
          major ? 0xffe093 : 0xffab32,
          0,
          -a,
          0,
          false,
          false,
        )
      }
      for (let j = 0; j < 2; j++) {
        const hand = new T.Group()
        parent.add(hand)
        hand.position.set(x, y, z + 0.29 * j)
        const length = d * (j ? 0.19 : 0.27)
        const needle = shape(
          hand,
          rect,
          new T.MeshBasicMaterial({ color: j ? 0xffcb63 : 0xe9fcff }),
          0,
          length * 0.5,
          0,
        )
        needle.scale.set(0.34, length, 0.36)
        hand.rotation.z = j ? 0.65 : -1.3
        this.moving.push({ obj: hand, axis: 'z', speed: j ? -0.025 : -0.31 })
      }
    }
    const columns = Math.min(9, Math.max(1, Math.floor((Math.abs(north) - 4) / 23)))
    for (let i = 0; i < columns; i++) {
      for (const d of [-1, 1]) {
        const x = (d < 0 ? west : east) + d * (2 + rng() * 5.6),
          y = rng() * 3.14,
          z = 5 - (i + 0.6) * 23
        if (id === 0 && i === 0 && route.id === 0) continue
        if (id === 1) {
          if (i % 2 === 0) crane(x, z, 13 + y, -d)
          for (let j = 0; j < 4; j++) {
            const stack = 7 + rng() * 12
            batch.put(shaft, x + d * 6, stack / 2 - 4, z - j * 3, 2.44, stack, 2.44, steel)
            for (let s = 0; s < 3; s++)
              batch.put(
                disc,
                x + d * 6,
                stack - 4 - s * 0.83,
                z - j * 3,
                2.35,
                0.42,
                2.35,
                s % 2 ? 0xfff1ca : 0xe9542b,
              )
          }
          tower(x, 1, z - 9, 7, 11)
        } else if (id === 2) {
          trunk(x, z, 12 + y * 1.9)
          trunk(x + d * 9, z - 7.4, 22 + rng() * 13)
          batch.beam([x, 6, z], [x + d * 9, 11, z - 7.4], 0.78, 0xfad064, 'conduit_far')
        } else if (id === 3) {
          tower(x, y, z, 8, 16)
          batch.put(disc, x, y + 14, z, 2.48, 7, 2.48, glow, 0, 0, 0, false, false)
          for (let j = 0; j < 3; j++) {
            wheel(
              x,
              y + 10.5 + j * 3.2,
              z,
              11 - j * 1.35,
              d * (0.25 + j * 0.041),
              Math.PI / 2 + 0.19 * d,
              0,
              0.25,
            )
          }
          batch.beam([x, 3, z - 3], [x, 5, z - 21], 1.42, 0xffffff, 'conduit')
          billboard(parent, halo, x, 14, z, 18, 24, 0.57, true)
        } else if (id === 4) {
          const cz = z + 5,
            cy = 1.25 + rng() * 11.7
          batch.put(pebble, x, cy, cz, 3.87, 5.64, 3.65, 0xed634f, i)
          for (let j = 0; j < 6; j++) {
            const a = (j * TAU) / 6
            batch.put(
              pebble,
              x + 2.14 * Math.cos(a),
              cy + 0.14,
              cz + 2.14 * Math.sin(a),
              1.23,
              5.4,
              1.23,
              j % 2 ? 0xffc535 : 0xffeee2,
              a,
            )
          }
          batch.put(rect, x, cy - 7.77, cz, 2, 1.83, 2, indigo)
          for (const side of [-1, 1])
            batch.beam([x + side * 1.63, cy - 3, cz], [x + side * 0.98, cy - 7.7, cz], 0.095, 0xeeb450)
          for (let j = 0; j < 8; j++) {
            const size = 2.7 + rng() * 4.8
            batch.put(
              'crystal',
              x + d * (4 + rng() * 9),
              y - 4 + rng() * 17,
              z - rng() * 17,
              size * 0.67,
              size * 1.62,
              size * 0.69,
              0xe665de,
              0,
              rng() * 0.46,
            )
          }
        } else if (id === 5) {
          for (let j = 0; j < 3; j++) {
            wheel(x, y + 5, z, 15 - j * 3, d * (j + 1) * 0.18, j * 1.14, 0.82 - j * 0.34, j * 0.22)
          }
          batch.put(rect, x, y + 5, z, 3.74, 3.74, 3.74, glow, 0.78, 0.63, 0, false, false)
        } else if (id === 6) {
          if (i % 2 === 0) chrono(x, y + 6, z, 15 + y)
          else tower(x, y, z, 6, 21)
          batch.put(shaft, x, y - 10, z, 1.28, 31, 1.28, orange)
        } else if (id === 7) {
          for (let j = 0; j < 4; j++) {
            const h = 6 + rng() * 24
            batch.put(rect, x + d * 3 * j, y, z - 4.9 * j, 2.29, h, 3.44, 0x1f163f, i, 0.12 * d)
            batch.put(
              rect,
              x + d * 3 * j,
              y + 0.52 * h,
              z - 4.9 * j,
              2.36,
              0.29,
              3.52,
              glow,
              i,
              0.12 * d,
              0,
              false,
              false,
            )
          }
        } else if (route.id !== 0) {
          tower(x, y - 4, z, 7.6, 7 + y)
        }
        if (i === 0 || i === columns - 1) {
          const lamp = new T.PointLight(glow, 18, 12)
          lamp.position.set(x - d * 5, y + 4, z)
          this.lights.push(lamp)
        }
      }
    }
    if (id === 7) {
      const anomaly = new T.Group()
      anomaly.position.set(fx + 29, fy + 32, north - 5)
      parent.add(anomaly)
      lib.sight.orb(anomaly, 28)
      shape(
        anomaly,
        new T.SphereGeometry(9.16, 42, 30),
        new T.MeshBasicMaterial({ color: 0x06061a, fog: false }),
      )
      for (let j = 0; j < 7; j++) {
        const torus = shape(
          anomaly,
          new T.TorusGeometry(9.2 + j * 1.77, j === 0 ? 0.34 : 0.079, 8, 108),
          new T.MeshBasicMaterial({
            color: new T.Color(j % 2 ? 0xbd65ff : 0xff91f6).multiplyScalar(2.33),
            fog: false,
          }),
        )
        torus.rotation.set(0.02 + j * 0.177, 0.06 + j * 0.05, 0)
        this.moving.push({ obj: torus, speed: 0.031 * (j + 1), axis: 'y' })
      }
      billboard(anomaly, halo, 0, 0, -7, 55, 55, 0.95, true)
    }
    if (id === 6) chrono(fx + (route.id % 2 ? -1 : 1) * 36, fy + 14, north + 11, 33)
    if (id >= 3 && id !== 4) {
      const dust = new T.BufferGeometry(),
        pts = []
      for (let i = 0; i < 1740; i++) pts.push(rng() * 234 - 117, rng() * 96 + 7, -108 + rng() * 173)
      dust.setAttribute('position', new T.Float32BufferAttribute(pts, 3))
      parent.add(
        new T.Points(
          dust,
          new T.PointsMaterial({ color: 0xf6eaff, size: 0.213, fog: false, depthWrite: false }),
        ),
      )
    }
    for (let i = 0; i < route.finish; i++) {
      const a = route.blocks[i].at,
        b = route.blocks[i + 1].at
      for (const dir of [-1, 1]) {
        const p: Vec = [a[0] + dir * 3.17, a[1] - 1.6, a[2]],
          q: Vec = [b[0] + dir * 3.17, b[1] - 1.6, b[2]]
        live.beam(p, q, 0.47, 0xffffff, 'conduit_far')
        live.put(pebble, ...p, 0.27, 0.27, 0.27, glow, 0, 0, 0, false)
      }
    }
    for (const part of this.moving) if (part.obj instanceof T.Mesh) lib.sight.rotor(part.obj)
    this.power.visible = false
    batch.bake(parent)
    live.bake(this.power)
  }
  tick(g: Session, t: number, dt: number, id = g.route.id) {
    const count = population(g.state)
    const live = (k: number) => {
      const line = g.state.lines[k]
      return line?.active && line.fleet.some((n) => n > 0)
    }
    this.power.visible = !!(live(id) || live(twin(id)))
    const power = 1 + Math.min(Math.log2(1 + count) / 8, 1.5)
    for (const a of this.moving) a.obj.rotation[a.axis] += dt * a.speed * power
    for (const [i, lamp] of this.lights.entries()) lamp.intensity = power * (24 + Math.sin(t + i) * 6)
    for (const sprite of this.sparks) sprite.material.opacity = 0.48 + Math.sin(t * 3) * 0.13
  }
}
