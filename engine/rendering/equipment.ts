import * as T from 'three'
import { Library, Batch, radial, billboard, shape, disc, shaft, pebble, rect, TAU, vec } from './art'
import type { Session } from '../../game/session'
import type { Route } from '../../worlds/routes'
import type { Vec } from '../core'

// Physical attachments share mesh buffers with the environment kit. Movement
// surfaces and anchor positions come from the same recipe as the Blood tiles.
export class Equipment {
  anchors: T.Group[] = []
  pulsing: T.Mesh[] = []
  rotors: T.Mesh[] = []
  tether: T.Mesh
  private arch?: T.Group
  private archAt?: Vec
  relic?: T.Group
  prize?: T.Group
  id: number
  constructor(parent: T.Group, lib: Library, g: Pick<Session, 'state' | 'route'>, r: Route = g.route) {
    this.id = r.id
    const bright = new T.MeshBasicMaterial({ color: new T.Color(0x39f9fc).multiplyScalar(2.3) })
    const lit = new T.MeshBasicMaterial({ color: new T.Color(0xf789fc).multiplyScalar(2) })
    const white = new T.MeshBasicMaterial({ color: 0xf6ffff })
    const batch = new Batch(lib)
    const halo = radial('#16ffff', 0.08)
    this.tether = shape(parent, shaft, bright)
    const nook = r.blocks.find((b) => b.tag === 'hollow')
    if (nook) {
      const [x, y, z] = nook.at,
        sign = x > 0 ? 1 : -1
      const relic = (this.relic = new T.Group())
      parent.add(relic)
      relic.position.fromArray(nook.at)
      lib.model(relic, 'terminal', [sign * 1.86, 0, -0.53], [0.76, 0.76, 0.76])
      lib.model(relic, 'gate', [0, 1.98, 0], [1.21, 1.21, 1.21])
      shape(relic, pebble, lit, 0, 1.98, 0).scale.set(0.26, 0.45, 0.26)
      billboard(relic, radial('#ec7bff', 0.14), 0, 1.91, 0, 3.43, 3.49, 0.94, true)
      const rock = [0x405677, 0x744348, 0x2c6056, 0x403553, 0x634773, 0x273660, 0x705056, 0x281c46][r.sector]
      // The camouflaged rock door sinks into the ledge as Mica approaches.
      // Keep it open after the discovery, including on a later visit.
      const door = new Batch(lib)
      this.archAt = nook.at
      this.arch = new T.Group()
      parent.add(this.arch)
      for (let j = 0; j < 8; j++) {
        const a = -1.42 + 0.419 * j,
          px = x + sign * 3.61 * Math.cos(a),
          pz = z + 3.82 * Math.sin(a)
        door.put(pebble, px, y - 1, pz, 1.54, 4.84 + Math.sin(j + 0.59), 1.38, rock, j, 0.21)
        door.put(pebble, px, y + 3.36, pz, 1.73, 1.17, 1.76, rock, j * 0.6)
        door.put(
          'crystal',
          px - 0.99 * sign,
          y + 0.32 + Math.sin(j) * 0.31,
          pz,
          0.63,
          1.66,
          0.78,
          0xbe89fe,
          j,
          0.21,
        )
      }
      door.bake(this.arch)
      for (let j = 0; j < 9; j++) {
        const a = (j * TAU) / 9
        batch.put(
          pebble,
          x + 2.21 * Math.sin(a),
          y + 0.094,
          z + 2.21 * Math.cos(a),
          0.099,
          0.082,
          0.099,
          0xfa99fb,
          a,
          0,
          0,
          false,
        )
      }
    }
    const roof = r.blocks.find((b) => b.tag === 'observatory')
    if (roof) {
      const ascent = r.blocks.filter((b) => b.tag === 'ascent')
      const span = (axis: number) => ascent.map((b) => b.at[axis])
      const mid = (axis: number) => (Math.max(...span(axis)) + Math.min(...span(axis))) / 2
      const x = mid(0),
        z = mid(2),
        y = roof.at[1],
        base = ascent[0].at[1] - 13
      const tint = [0xffbf31, 0xff895c, 0x61ff88, 0xfa476e, 0xff95ee, 0x53ffed, 0xf2b44a, 0xbd71ff][r.sector]
      const tree = r.sector === 2,
        island = r.sector === 4 || r.sector === 7
      if (!island) {
        batch.put(
          tree ? shaft : 'reactor',
          x,
          (base + y) / 2,
          z,
          6.34,
          y - base + 1.7,
          6.34,
          tree ? 0x705454 : 0xffffff,
        )
        for (let i = 0; i < 5; i++) {
          const h = base + ((y - base) * (i + 1)) / 5
          batch.put(disc, x, h, z, 6.78, 0.42, 6.78, tint, 0, 0, 0, false)
          for (let k = 0; k < 6; k++) {
            const a = ((i + k) * TAU) / 6 + 0.32 * i
            if (tree)
              batch.put(
                pebble,
                x + 3.65 * Math.sin(a),
                h + 2,
                z + 3.65 * Math.cos(a),
                1.75,
                1.6,
                2.47,
                k % 2 ? 0x45bd63 : 0x248764,
                a,
              )
            else
              batch.put(
                rect,
                x + 2.97 * Math.sin(a),
                h - 1.63,
                z + 2.97 * Math.cos(a),
                0.32,
                2.55,
                0.38,
                tint,
                a,
                0,
                0,
                false,
              )
          }
        }
      } else {
        for (let i = 0; i < 9; i++) {
          const a = i * 2.46,
            d = 2.2 + (i % 3) * 0.86
          batch.put(
            'crystal',
            x + d * Math.cos(a),
            base + 1 + ((y - base) * i) / 8,
            z + d * Math.sin(a),
            2.7,
            7.1,
            2.7,
            tint,
            a,
            0.4,
          )
        }
      }
      const core = lib.model(parent, r.sector === 0 ? 'rotor' : 'gate', [x, y + 4, z], [10, 10, 2])
      this.rotors.push(core)
      if (r.sector !== 0) batch.put('crystal', x, y + 4, z, 3.18, 6.29, 3.18, tint)
      const [rx, ry, rz] = roof.at
      batch.put('reactor', rx, ry - 4.4, rz, 5.29, 7.83, 5.29)
      batch.put(disc, rx, ry + 0.1, rz, 3.17, 0.14, 3.17, 0x152a50)
      for (let j = 0; j < 16; j++) {
        const a = (j * TAU) / 16
        batch.put(
          rect,
          rx + 1.43 * Math.cos(a),
          ry + 0.185,
          rz + 1.43 * Math.sin(a),
          0.074,
          0.043,
          0.251,
          tint,
          -a,
          0,
          0,
          false,
        )
      }
      const prize = (this.prize = new T.Group())
      parent.add(prize)
      prize.position.fromArray(roof.at)
      lib.model(prize, 'crystal', [0, 2.1, 0], [1.47, 1.72, 1.47])
      for (let j = 0; j < 3; j++) {
        const hoop = shape(
          prize,
          new T.TorusGeometry(1.13 + 0.23 * j, 0.036, 6, 52),
          j ? lit : white,
          0,
          2.1,
          0,
        )
        hoop.rotation.set(0.63 * j, j * 0.8, 0.27)
      }
      billboard(prize, radial('#ffca72', 0.17), 0, 2, 0, 4.69, 4.82, 0.93, true)
    }
    for (const at of r.anchors) {
      const anchor = new T.Group()
      anchor.position.fromArray(at)
      parent.add(anchor)
      this.anchors.push(anchor)
      lib.model(anchor, 'gate', [0, 0, 0], [1.64, 1.64, 1.64])
      shape(anchor, pebble, bright).scale.set(0.24, 0.43, 0.26)
      shape(anchor, new T.TorusGeometry(0.94, 0.032, 6, 36), white)
      billboard(anchor, halo, 0, 0, 0, 3.5, 3.5, 0.89, true)
      lib.model(anchor, 'pad', [0, 1.05, 0], [1.11, 1.2, 1.11])
    }
    for (const item of g.state.works[r.id] || []) {
      const [x, y, z] = item.at,
        scale = 0.6 + 0.19 * item.rank
      if (item.key === 'portal') {
        const goal = r.blocks[Math.min(r.finish, item.socket + 2 + item.rank)].at
        for (const [px, py, pz] of [item.at, goal]) {
          const wheel = lib.model(parent, 'gate', [px, py + 1.35, pz], [2.68, 2.68, 2.68])
          this.rotors.push(wheel)
          shape(
            parent,
            new T.CircleGeometry(1.07, 32),
            new T.MeshBasicMaterial({
              color: 0xba4cff,
              side: T.DoubleSide,
              opacity: 0.42,
              transparent: true,
              depthWrite: false,
            }),
            px,
            py + 1.34,
            pz,
          )
          this.pulsing.push(shape(parent, new T.TorusGeometry(1.05, 0.068, 6, 42), lit, px, py + 1.34, pz))
        }
      } else if (item.key === 'gravity') {
        const d = 3 + item.rank * 2
        for (let j = 0; j < 3; j++) {
          const orbit = shape(parent, new T.TorusGeometry(d, 0.052, 6, 60), bright, x, y, z)
          orbit.rotation.set(Math.PI / 2, 0, j * 1.047)
          orbit.rotateY(j * 1.047)
          this.pulsing.push(orbit)
        }
        shape(
          parent,
          new T.SphereGeometry(d, 24, 14),
          new T.MeshBasicMaterial({
            color: 0x3ae9ff,
            transparent: true,
            opacity: 0.073,
            depthWrite: false,
            side: T.DoubleSide,
          }),
          x,
          y,
          z,
        )
      } else if (['pipe', 'processor', 'power', 'storage', 'hangar'].includes(item.key)) {
        const deck = r.blocks[item.socket]
        batch.put('deck', x, y, z, 3.14, 2.33, 3.21)
        batch.beam([x, y - 0.12, z], [deck.at[0], deck.at[1] - 0.37, deck.at[2]], 2.53, 0xffffff, 'conduit')
        if (item.key === 'pipe') {
          const to = g.route.blocks[item.socket + 1].at
          batch.beam([x, y + 0.96, z], [to[0], to[1] - 0.55, to[2]], 4.8 * scale, 0xffffff, 'conduit')
          batch.put('terminal', x, y, z, scale, scale, scale)
        } else if (item.key === 'processor') {
          batch.put('reactor', x, y + 1.93 * scale, z, 2.53, 4.24 * scale, 2.53)
          batch.put(disc, x, y + 4.81 * scale, z, 0.45, 0.33, 0.45, 0xff8729, 0, 0, 0, false)
        } else if (item.key === 'power') {
          batch.put('terminal', x, y, z, 1, 1, 1)
          const crystal = lib.model(parent, 'crystal', [x, y + 2.47, z], [scale, scale, scale])
          this.rotors.push(crystal)
          billboard(parent, halo, x, y + 2.47, z, 3.66, 3.66, 1, true)
        } else if (item.key === 'storage') {
          const h = 3.4 * scale
          batch.put(disc, x, y + h * 0.5, z, 2.31, h, 2.31, 0xc9e4f2)
          for (let i = 0; i < 5; i++)
            batch.put(disc, x, y + 0.18 + h * 0.231 * i, z, 2.37, 0.111, 2.37, i % 2 ? 0xffbb1e : 0x163258)
        } else {
          batch.put('pad', x, y + 0.15, z, 2.84, 1.21, 2.84)
          for (let j = 0; j < item.rank; j++)
            batch.put('runner', x + 0.81 * (j - 0.5 * (item.rank - 1)), y + 0.65, z, 0.64, 0.64, 0.64)
        }
        for (let j = 0; j < item.rank; j++)
          batch.put(
            rect,
            x + 0.32 * j - 0.32,
            y - 0.26,
            z + 1.62,
            0.22,
            0.15,
            0.046,
            0xffcd35,
            0,
            0,
            0,
            false,
          )
      }
    }
    batch.bake(parent)
  }
  tick(t: number, g: Session, offset: Vec = [0, 0, 0]) {
    if (this.relic) {
      const locked = !g.state.discoveries.includes(this.id)
      if (this.arch && this.archAt) {
        const [x, y, z] = this.archAt,
          p = g.p
        const d = Math.hypot(x + offset[0] - p[0], y + offset[1] - p[1], z + offset[2] - p[2])
        const k = locked ? T.MathUtils.smoothstep(d, 6.35, 12.85) : 0
        this.arch.position.y = -5.14 * (1 - k)
      }
      for (let j = 1; j < this.relic.children.length; j++) this.relic.children[j].visible = locked
      this.relic.children[1].rotation.y = t * 1.55
    }
    if (this.prize) {
      this.prize.visible = !g.state.observatories.includes(Math.floor(this.id / 10))
      this.prize.rotation.y = t * 1.37
    }
    const active = this.id === g.route.id
    this.anchors.forEach((anchor, i) => {
      anchor.scale.setScalar(active && i === g.activeAnchor ? 1.24 : 0.97)
      anchor.children[0].rotation.z = t * 1.31
      anchor.children[2].visible = active && i === g.activeAnchor
    })
    const p = g.p
    this.tether.visible = active && p[31] > 0.1 && p[14] > 0 && !!(p[17] & 16)
    if (this.tether.visible) {
      const at = vec(p[0], p[1] + 1.3, p[2]),
        end = vec(p[20], p[21], p[22])
      this.tether.position.copy(at).lerp(end, 0.5)
      const dir = end.sub(at)
      this.tether.scale.set(0.064, dir.length(), 0.064)
      this.tether.quaternion.setFromUnitVectors(vec(0, 1, 0), dir.normalize())
    }
    for (const m of this.rotors) m.rotation.z = t * 1.55
    for (const m of this.pulsing) m.scale.setScalar(1 + Math.sin(t * 4.3) * 0.05)
  }
}
