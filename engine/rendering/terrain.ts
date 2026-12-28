import { WaterMesh } from 'three/addons/objects/WaterMesh.js'
import { riverbed } from './light'
import * as T from 'three'
import { type Vec, random } from '../core'
import {
  Batch,
  Library,
  TAU,
  vec,
  pebble,
  shape,
  rect,
  shaft,
  disc,
  unitPanel,
  radial,
  billboard,
  stamp,
} from './art'
import { base } from '../../worlds/topology'
import { type Climate } from '../../worlds/climate'
import type { Route } from '../../worlds/routes'

// Irregular terraced basalt, grass, and flower silhouettes bake to a shared mesh.
class Terrain {
  vertices: number[] = []
  colors: number[] = []
  face(a: Vec, b: Vec, c: Vec, color: T.Color, bl = 1, cl = 1) {
    this.vertices.push(...a, ...b, ...c)
    const { r, g, b: blue } = color
    this.colors.push(r, g, blue, r * bl, g * bl, blue * bl, r * cl, g * cl, blue * cl)
  }
  bake(group: T.Group, lib: Library, existing?: T.Mesh) {
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute(this.vertices, 3))
    geometry.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3))
    const uv: number[] = []
    for (let i = 0; i < this.vertices.length; i += 3) {
      const [x, y, z] = [this.vertices[i], this.vertices[i + 1], this.vertices[i + 2]]
      uv.push((x + 0.287 * z) * 0.13, (y + 0.341 * z) * 0.11)
    }
    geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    geometry.computeVertexNormals()
    const mesh = existing ?? shape(group, geometry, lib.surface.basalt())
    if (existing) {
      mesh.geometry.dispose()
      mesh.geometry = geometry
      group.add(mesh)
    }
    mesh.receiveShadow = true
    return mesh
  }
}

export class Landscape {
  rotors: T.Mesh[] = []
  water: T.Texture
  stars: T.Points
  private buffers: T.InstancedMesh[]
  private ground: T.Mesh
  private lake?: T.Group
  private lagoon?: WaterMesh
  dispose() {
    if (this.lagoon) (this.lagoon as unknown as { _reflector: { dispose(): void } })._reflector.dispose()
  }
  constructor(
    parent: T.Group,
    lib: Library,
    r: Route,
    cl: Climate,
    detail: number,
    seed: number,
    previous?: Landscape,
  ) {
    const rng = random(1187 + seed)
    const batch = new Batch(lib),
      terrain = new Terrain()
    const rock = new T.Color(cl.rock),
      shade = new T.Color(cl.shade),
      lime = new T.Color(cl.turf),
      leaf = new T.Color(cl.leaf)
    const coords = r.blocks.map((b) => b.at)
    const north = Math.min(...coords.map((p) => p[2])),
      south = Math.max(...coords.map((p) => p[2]))
    const middle = (north + south) / 2
    const avoid = (x: number, z: number, d: number) =>
      coords.some((p) => Math.hypot(x - p[0], z - p[2]) < d + 9.2)
    const far = r.blocks[r.finish].at[2]
    // Preserve the original island and flower seeding independently of
    // whether this renderer has already uploaded the waterfall texture.
    for (let i = 0; i < 72 * 5; i++) rng()
    const water = stamp('waterfall', 128, 256, (c) => {
      const rng = random(1187)
      c.fillStyle = '#69cee9'
      c.fillRect(0, 0, 128, 256)
      for (let i = 0; i < 72; i++) {
        c.globalAlpha = rng() * 0.64
        c.fillStyle = '#f6ffff'
        c.fillRect(rng() * 128, rng() * 256, 1.1 + rng() * 5.6, 10 + rng() * 120)
      }
    })
    water.wrapS = water.wrapT = T.RepeatWrapping
    water.repeat.set(1, 3)
    this.water = water
    const fallmat = {
      map: water,
      side: T.DoubleSide,
      transparent: true,
      opacity: 0.87,
      depthWrite: false,
    }
    const mist = radial('#edfaff', 0.43)
    function falls(x: number, y: number, z: number, w: number, ang: number) {
      const m = shape(parent, unitPanel, new T.MeshBasicMaterial(fallmat), x, y - 17, z)
      m.name = 'Waterfall'
      m.scale.set(w, 34, 1)
      m.rotation.y = ang
      lib.sight.waterfall(
        m,
        billboard(parent, mist, x, y - 21.8, z, w * 3.3, 13, 0.74),
        billboard(parent, mist, x, y - 1, z, w * 1.6, 1.6, 0.68, true),
      )
    }
    function blossom(x: number, y: number, z: number, a: number) {
      const h = 0.128 + rng() * 0.574
      const wind = rng() * 0.42
      terrain.face(
        [x, y, z],
        [x + 0.096 * Math.cos(a), y, z + 0.096 * Math.sin(a)],
        [x - wind, y + h, z],
        leaf,
        0.82,
        2.32,
      )
      if (rng() > 0.9) {
        const col = new T.Color(rng() > 0.25 ? 0xffce26 : 0xfff9dc)
        const pp: Vec = [x - wind, y + h, z]
        for (let k = 0; k < 4; k++) {
          const az = k * 1.57 + a
          terrain.face(
            pp,
            [pp[0] + Math.cos(az) * 0.173, pp[1] + 0.151, pp[2] + Math.sin(az) * 0.173],
            [pp[0] + Math.cos(az + 1.06) * 0.164, pp[1] + 0.082, pp[2] + Math.sin(az + 1.06) * 0.174],
            col,
            1.2,
            1,
          )
        }
      }
    }
    const island = (
      x: number,
      y: number,
      z: number,
      radius: number,
      height: number,
      near = false,
      trees = 4,
    ) => {
      const count = near ? 26 : 12
      const rings: Vec[][] = []
      const start = rng() * 3
      const profile = Array.from({ length: count }, (_, i) => [
        start + (TAU * i) / count,
        radius * (0.892 + rng() * 0.158),
      ])
      for (let l = 0; l < 6; l++) {
        const ring: Vec[] = []
        for (const [a, r] of profile) {
          const d = r * ([0.87, 1.01, 1.0, 0.97, 0.88, 0.66][l] + rng() * (l === 0 ? 0 : 0.08))
          const drop = [
            0,
            0.08,
            0.36 + rng() * 0.45,
            height * 0.3,
            height * 0.85,
            height * (1 + rng() * 0.32),
          ][l]
          ring.push([x + d * Math.cos(a), y - drop, z + d * Math.sin(a) * (near ? 0.747 : 1)])
        }
        rings.push(ring)
      }
      for (let j = 0; j < count; j++) {
        const next = (j + 1) % count
        terrain.face([x, y, z], rings[0][next], rings[0][j], lime, 0.99, 0.96)
        for (let h = 0; h < 5; h++) {
          const a = rings[h][j],
            b = rings[h + 1][j],
            c = rings[h + 1][next],
            d = rings[h][next]
          const tint =
            h === 0
              ? lime.clone()
              : h === 1
                ? leaf.clone().lerp(lime, rng())
                : rock.clone().lerp(shade, 0.12 + rng() * 0.72)
          terrain.face(a, b, d, tint, 0.89, 1.07)
          terrain.face(b, c, d, tint, 0.96, 1.24)
        }
        if (j % 2 === 0 || near) {
          const v = rings[2][j],
            h = height * (0.42 + rng() * 0.72)
          const w = radius * (0.134 + rng() * 0.25)
          batch.put(
            shaft,
            v[0],
            v[1] - h / 2 - 0.17,
            v[2],
            w,
            h,
            w * 0.86,
            rock.clone().lerp(shade, rng() * 0.46),
            rng() * 6.2,
            0.035 * (rng() - 0.5),
            0,
            true,
            false,
          )
          batch.put(
            pebble,
            v[0],
            v[1] - 0.04,
            v[2],
            w * 0.48,
            0.58,
            w * 0.45,
            leaf.clone().lerp(lime, rng()),
            rng(),
            0,
            0,
            true,
            false,
          )
        }
      }
      for (let j = 0; j < trees; j++) {
        const a = rng() * TAU,
          d = (0.45 + rng() * 0.37) * radius
        const h = near ? 1.6 + rng() * 3.6 : 2 + rng() * 4.73
        const tx = x + Math.cos(a) * d,
          tz = z + Math.sin(a) * d * (near ? 0.747 : 1)
        if (near && Math.abs(tx - x) < 5.45) continue
        if (r.sector === 4 || r.sector === 7) {
          batch.put(
            'crystal',
            tx,
            y + h * 0.34,
            tz,
            h * 0.38,
            h * 0.61,
            h * 0.38,
            cl.signal,
            a,
            0.19,
            0,
            true,
            near,
          )
        } else if ([1, 3, 5, 6].includes(r.sector)) {
          batch.put(shaft, tx, y + h * 0.38, tz, h * 0.28, h * 0.76, h * 0.28, cl.shade, a)
          batch.put(disc, tx, y + h * 0.695, tz, h * 0.3, h * 0.093, h * 0.3, cl.signal, 0, 0, 0, false)
        } else batch.put(near ? 'pine' : 'pine_far', tx, y, tz, h, h, h, 0xffffff, a, 0, 0, true, near)
      }
      if (near)
        for (let i = 0; i < 420 * detail; i++) {
          const a = rng() * TAU,
            d = (0.43 + rng() * 0.43) * radius
          const fx = x + d * Math.cos(a),
            fz = z + d * Math.sin(a) * (near ? 0.747 : 1)
          if (Math.abs(fx - x) > 5.33) blossom(fx, y - 0.022, fz, a)
        }
    }
    // Start and destination islands frame the traversable airspace.
    island(0, -0.26, 1.14, 9.41, 24, true, 13)
    const [ex, ey, ez] = r.blocks[r.finish].at
    island(ex, ey - 0.46, ez - 1.1, 7.5, 26, true, 7)
    for (let j = 0; j < 2; j++) {
      const d = j === 0 ? -1 : 1
      for (let i = 0; i < 34 * detail; i++) {
        const x = d * (5.45 + rng() * 2.55),
          z = 4.8 - rng() * 7.94
        const size = 0.17 + rng() * 0.69
        batch.put(
          pebble,
          x,
          -0.28,
          z,
          size,
          0.12 + size * 0.61,
          size * 0.88,
          leaf.clone().lerp(lime, rng()),
          rng() * TAU,
          0,
          0,
        )
      }
    }
    // Break the skyline with suspended factories and cloud plateaus.
    const turbine = (x: number, y: number, z: number, h: number, w: number) => {
      batch.put(shaft, x, y + h / 2, z, 0.92, h, 0.92, 0xeaf3ef)
      batch.put(shaft, x, y + h * 0.79, z, 0.829, h * 0.06, 0.829, 0xfc7527)
      const rot = lib.model(parent, 'rotor', [x, y + h, z + 0.42], [w, w, w])
      rot.rotation.z = rng() * TAU
      rot.rotation.y = rng() * 0.9 - 0.35
      rot.castShadow = false
      this.rotors.push(rot)
    }
    const factory = (x: number, y: number, z: number, size: number, h: number) => {
      batch.put('reactor', x, y + h * 0.41, z, size, h, size, 0xffffff, 0, 0, 0, true, false)
      batch.put(
        shaft,
        x + size * 0.192,
        y + 1.208 * h,
        z,
        0.24,
        h * 0.47,
        0.24,
        0xf5f9ea,
        0,
        0,
        0,
        true,
        false,
      )
      batch.put(pebble, x + size * 0.192, y + 1.445 * h, z, 0.24, 0.22, 0.24, 0xff6931, 0, 0, 0, false, false)
    }
    if (r.id === 0) {
      island(-21.8, -1.6, -18.1, 8.6, 29, false, 7)
      island(22.5, -1.9, -25, 10.7, 24, false, 6)
      turbine(-21.3, -1.64, -15.75, 12, 13.6)
      factory(-24.3, -1.7, -19.1, 6.5, 7.5)
      factory(23.5, -2.3, -27.4, 9, 10.7)
      factory(27.6, -2.3, -28.5, 5.1, 6.74)
      turbine(23.3, -2.1, -19.4, 9.5, 9.3)
      falls(-13.05, -1.73, -15.65, 2.36, 1.05)
      falls(17.73, -2.01, -15.23, 3.25, -0.44)
      // The upper spillway partially veils the first secret workshop.
      batch.put(pebble, 16.82, 7.12, -18.75, 3.58, 1.19, 1.75, rock, 0.15)
      batch.put(pebble, 19.4, 2.53, -18.5, 1.14, 5.56, 1.57, shade)
      batch.put(pebble, 14.44, 6.87, -18.7, 1.17, 0.88, 1.46, lime)
      falls(16.48, 7.41, -17.4, 4.84, 0.13)
    }
    if (r.id === 0) {
      island(10.6, -6.4, far - 26.3, 13.4, 32, false, 13)
      batch.put('gate', -9.3, 10.97, far - 37.4, 23, 23, 23, 0xffffff, 0.21, 0, 0, true, false)
      for (let j = 0; j < 2; j++) {
        const d = j ? 1 : -1
        factory(d * 5.42, -7.1, far - 21, 6.35, 6.84)
        batch.beam([d * 10 + 5.76, 1.2, far - 23], [d * 18.3, -1.7, far - 16.1], 0.74, 0xd3e2e2)
      }
    }
    for (let i = 0; i < 14 + Math.floor(detail * 7); i++) {
      const a = (TAU * i) / 21 + 0.16,
        d = 39 + rng() * 54
      const x = Math.cos(a) * d,
        z = middle + Math.sin(a) * d
      if (Math.abs(x) < 16 && z < 4) continue
      const y = -2.9 + rng() * 14.3
      const radius = 4.2 + 9 * rng()
      if (avoid(x, z, radius)) continue
      island(x, y, z, radius, 34, false, r.sector >= 3 ? 0 : Math.floor(8 * rng()))
      if (i % 4 === 0 && r.sector === 0) turbine(x, y, z, 11, 12)
      else if (i % 3 === 0 && [0, 1, 3, 5, 6].includes(r.sector)) factory(x, y, z, 8, 10)
      if (i % 4 === 1 && r.sector < 4) falls(x, y, z + radius, 2.7, 0)
    }
    for (let i = 0; i < 46; i++) {
      const a = i * 2.39,
        d = 94 + rng() * 72
      const h = 24 + rng() * 44
      if (avoid(Math.cos(a) * d, middle + Math.sin(a) * d, 31)) continue
      batch.put(
        pebble,
        Math.cos(a) * d,
        -26,
        middle + Math.sin(a) * d,
        9 + rng() * 22,
        h,
        19,
        new T.Color(0x185083).lerp(shade, rng()),
        a,
        0.16 * rng(),
        0,
        true,
        false,
      )
    }
    // Suspension lines loop from the outer towers behind the course.
    if (r.id === 0)
      for (const d of [-1, 1]) {
        let last: Vec = [d * 21, 1.7, -20]
        for (let j = 1; j <= 14; j++) {
          const u = j / 14,
            pt: Vec = [d * (21 - 4 * u), 1.7 - 7 * Math.sin(u * Math.PI), -20 + (far - 2) * u]
          batch.beam(last, pt, 0.125, 0x3d6071)
          if (j % 3 === 0) batch.put(rect, ...pt, 0.29, 0.36, 0.32, 0xffbe41, 0, 0, 0, false, false)
          last = pt
        }
      }
    this.ground = terrain.bake(parent, lib, previous?.ground)
    this.buffers = previous?.buffers ?? []
    batch.bake(parent, this.buffers)
    // WaterMesh owns a reflector, a render target and a node graph. Retain
    // all three when the world origin moves. A fresh renderer quality or
    // a fast travel still takes the full load path.
    const wet = r.sector < 4
    if (previous?.lake) {
      this.lake = previous.lake
      this.lagoon = previous.lagoon
      previous.lagoon = undefined
      previous.lake = undefined
    } else if (wet) {
      this.lake = new T.Group()
      const bed = shape(
        this.lake,
        new T.PlaneGeometry(420, 486),
        riverbed(lib.surface, new T.Color(0x026e8c)),
        0,
        -2.72,
        0,
      )
      bed.rotation.x = -Math.PI / 2
      bed.receiveShadow = true
      if (detail > 0.5) {
        const water = new WaterMesh(new T.PlaneGeometry(412, 482), {
          waterNormals: lib.surface.maps.lagoon.normal,
          waterColor: 0x027598,
          alpha: 0.608,
          sunDirection: vec(-16, 27, 9).normalize(),
          sunColor: 0xfff5d3,
          distortionScale: 2.75,
          size: 7.4,
          resolutionScale: detail > 1 ? 0.58 : 0.34,
          fog: true,
        })
        water.rotation.x = -Math.PI / 2
        water.material.depthWrite = false
        this.lake.add(water)
        this.lagoon = water
      }
    }
    if (this.lake) {
      this.lake.visible = wet
      this.lake.position.set(0, -3.14 - (r.id < 80 ? base(r.id) : 0), middle)
      parent.add(this.lake)
    }
    const fireflies = new T.BufferGeometry()
    const loc = []
    for (let j = 0; j < 320 * detail; j++)
      loc.push((rng() - 0.5) * 61, (rng() - 0.35) * 14, middle + (rng() - 0.5) * (Math.abs(far) + 27))
    fireflies.setAttribute('position', new T.Float32BufferAttribute(loc, 3))
    this.stars = new T.Points(
      fireflies,
      new T.PointsMaterial({
        color: 0xffffd3,
        size: 0.065,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      }),
    )
    parent.add(this.stars)
  }
  tick(t: number, dt: number, powered: boolean) {
    for (const rotor of this.rotors) rotor.rotation.z -= dt * (powered ? 1.04 : 0.24)
    this.water.offset.y = t * 0.45
    this.stars.position.set(Math.sin(t * 0.6) * 1.7, Math.sin(t * 0.8) * 0.72, Math.cos(t * 0.32) * 0.78)
  }
}
