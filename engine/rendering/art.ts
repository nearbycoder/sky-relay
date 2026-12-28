import * as T from 'three'
import { Sightline } from './sight'
import { SurfaceLibrary, enamel, translucent } from './light'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { type Vec, random } from '../core'

export const TAU = Math.PI * 2
export type RGB = number | string | T.Color
export const vec = (...a: Vec) => new T.Vector3(...a)
export const solid = (color: RGB, opts: T.MeshStandardMaterialParameters = {}) =>
  new T.MeshStandardMaterial({ color, roughness: 0.82, ...opts })
export function canvasMap(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const el = document.createElement('canvas')
  el.width = w
  el.height = h
  draw(el.getContext('2d')!)
  const tex = new T.CanvasTexture(el)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}
// These small, immutable stamps have a finite palette. Never redraw or
// re-upload them when a neighbouring island reaches the camera.
const stamps = new Map<string, T.CanvasTexture>()
const retained = new WeakSet<T.Texture>()
export function stamp(key: string, w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const cached = stamps.get(key)
  if (cached) return cached
  const tex = canvasMap(w, h, draw)
  stamps.set(key, tex)
  retained.add(tex)
  return tex
}
export function radial(hue: string, falloff = 0.2) {
  return stamp('glow' + hue + '-' + falloff, 128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64)
    g.addColorStop(0, hue + 'ff')
    g.addColorStop(falloff, hue + 'aa')
    g.addColorStop(1, hue + '00')
    c.fillStyle = g
    c.fillRect(0, 0, 128, 128)
  })
}
export function billboard(
  parent: T.Object3D,
  map: T.Texture,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  opacity = 1,
  add = false,
) {
  const sp = new T.Sprite(
    new T.SpriteMaterial({
      map,
      transparent: true,
      opacity,
      depthWrite: false,
      blending: add ? T.AdditiveBlending : T.NormalBlending,
      fog: !add,
    }),
  )
  sp.position.set(x, y, z)
  sp.scale.set(w, h, 1)
  parent.add(sp)
  return sp
}
export function shape<G extends T.BufferGeometry, M extends T.Material>(
  parent: T.Object3D,
  geo: G,
  mat: M,
  x = 0,
  y = 0,
  z = 0,
) {
  const mesh = new T.Mesh(geo, mat)
  mesh.position.set(x, y, z)
  parent.add(mesh)
  return mesh
}
export const rect = new T.BoxGeometry(1, 1, 1),
  pebble = new T.DodecahedronGeometry(1, 0)
export const unitPanel = new T.PlaneGeometry(1, 1)
export const shaft = new T.CylinderGeometry(0.43, 0.5, 1, 9, 1)
export const disc = new T.CylinderGeometry(0.5, 0.5, 1, 42)
export class Library {
  sight = new Sightline()
  models = new Map<string, T.BufferGeometry>()
  batchMaterials = new Map<string, T.Material>()
  skin = enamel()
  crystal = translucent('crystal')
  surface!: SurfaceLibrary
  static async load() {
    const lib = new Library()
    const [gltf, surface] = await Promise.all([
      new GLTFLoader().loadAsync(import.meta.env.BASE_URL + 'models/relay.glb'),
      SurfaceLibrary.load(),
    ])
    lib.surface = surface
    gltf.scene.traverse((obj) => {
      if (obj instanceof T.Mesh) {
        const geom = obj.geometry as T.BufferGeometry
        geom.computeBoundingSphere()
        lib.models.set(obj.name, geom)
      }
    })
    if (!lib.models.get('helmet')) throw Error('The mesh library is incomplete')
    return lib
  }
  geometry(name: string) {
    const geo = this.models.get(name)
    if (!geo) throw Error('Missing model ' + name)
    return geo
  }
  model(parent: T.Object3D, name: string, pos: Vec = [0, 0, 0], scale: Vec = [1, 1, 1]) {
    const m = shape(parent, this.geometry(name), this.skin, ...pos)
    m.scale.set(...scale)
    m.castShadow = true
    m.receiveShadow = true
    return m
  }
}
// Group by material, geometry and spatial cell for instancing and coarse culling.
const tmp = new T.Object3D(),
  axis = vec(0, 1, 0),
  dir = new T.Vector3()
export class Batch {
  groups = new Map<
    string,
    { g: T.BufferGeometry; list: T.Matrix4[]; color: T.Color[]; lit: boolean; shadow: boolean }
  >()
  constructor(private lib: Library) {}
  put(
    model: T.BufferGeometry | string,
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    color: RGB = 0xffffff,
    ry = 0,
    rz = 0,
    rx = 0,
    lit = true,
    shade = true,
  ) {
    const g = typeof model === 'string' ? this.lib.geometry(model) : model
    tmp.position.set(x, y, z)
    tmp.scale.set(sx, sy, sz)
    tmp.rotation.set(rx, ry, rz, 'YXZ')
    tmp.updateMatrix()
    this.append(g, tmp.matrix, color, lit, shade)
  }
  beam(from: Vec, to: Vec, thick: number, color: RGB, model: T.BufferGeometry | string = shaft) {
    tmp.position.fromArray(from).lerp(dir.fromArray(to), 0.5)
    dir.fromArray(to).sub(vec(...from))
    tmp.scale.set(thick, dir.length(), thick)
    tmp.quaternion.setFromUnitVectors(axis, dir.normalize())
    tmp.updateMatrix()
    this.append(typeof model === 'string' ? this.lib.geometry(model) : model, tmp.matrix, color, true, false)
  }
  private append(g: T.BufferGeometry, m: T.Matrix4, color: RGB, lit: boolean, shadow: boolean) {
    const cell = Math.floor((m.elements[12] + 48) / 96) + ',' + Math.floor((m.elements[14] + 48) / 96)
    const key = g.uuid + cell + lit + shadow
    let data = this.groups.get(key)
    if (!data) {
      data = { g, list: [], color: [], lit, shadow }
      this.groups.set(key, data)
    }
    data.list.push(m.clone())
    data.color.push(new T.Color(color))
  }
  bake(parent: T.Object3D, buffers?: T.InstancedMesh[]) {
    const materials = this.lib.batchMaterials
    // Carry the landscape's live GPU buffers across origin changes. An
    // unmatched buffer stays on the previous parent for ordinary disposal.
    const available = buffers?.splice(0).sort((a, b) => a.instanceMatrix.count - b.instanceMatrix.count)
    for (const { g, list, color, lit, shadow } of this.groups.values()) {
      // Reserve light transmission for foreground foliage. Distant pines
      // share the ordinary diffuse shader with the other island props.
      const tree = g === this.lib.geometry('pine')
      const vc = !!g.getAttribute('color'),
        key = lit + ':' + vc + ':' + tree
      let m = materials.get(key)
      if (!m) {
        m = tree
          ? translucent('leaves')
          : lit
            ? new T.MeshLambertMaterial({ vertexColors: vc })
            : new T.MeshBasicMaterial({ vertexColors: vc })
        materials.set(key, m)
      }
      const candidate =
        available?.findIndex(
          (mesh) =>
            mesh.geometry === g &&
            mesh.material === m &&
            mesh.castShadow === shadow &&
            mesh.instanceMatrix.count >= list.length,
        ) ?? -1
      const cached = candidate >= 0 ? available!.splice(candidate, 1)[0] : undefined
      const capacity = buffers ? Math.max(4, T.MathUtils.ceilPowerOfTwo(list.length)) : list.length
      const group = cached ?? new T.InstancedMesh(g, m, capacity)
      if (cached) this.lib.sight.release(group)
      group.count = list.length
      buffers?.push(group)
      for (let j = 0; j < list.length; j++) {
        group.setMatrixAt(j, list[j])
        group.setColorAt(j, color[j])
      }
      if (cached) {
        group.instanceMatrix.needsUpdate = true
        group.instanceColor!.needsUpdate = true
      }
      group.castShadow = shadow
      group.receiveShadow = shadow
      group.computeBoundingSphere()
      parent.add(group)
      this.lib.sight.track(parent, group, list)
    }
    this.groups.clear()
  }
}
export function deckMap(dark = false) {
  return stamp('deck' + dark, 768, 768, (c) => {
    c.fillStyle = dark ? '#455975' : '#f5f3e7'
    c.fillRect(0, 0, 768, 768)
    const rand = random(49)
    c.fillStyle = dark ? '#263952' : '#a7bbc2'
    for (let i = 0; i < 2000; i++) {
      c.globalAlpha = rand() * 0.25
      c.fillRect(rand() * 768, rand() * 768, rand() * 21, 1.4)
    }
    c.globalAlpha = 1
    for (let i = 0; i < 3; i++)
      for (let j = 0; j < 3; j++) {
        const x = i * 256,
          y = j * 256
        c.lineWidth = 3.35
        c.strokeStyle = dark ? '#283449' : '#c2c9c6'
        c.beginPath()
        c.roundRect(x + 1.1, y + 1.1, 254, 254, 6)
        c.stroke()
        c.lineWidth = 1.55
        c.strokeStyle = dark ? '#6c8293' : '#ffffff'
        c.beginPath()
        c.roundRect(x + 4, y + 4, 249, 249, 6)
        c.stroke()
        c.fillStyle = dark ? '#233044' : '#91a6ad'
        for (const k of [13, 243])
          for (const l of [13, 243]) {
            c.beginPath()
            c.arc(x + k, y + l, 3.73, 0, TAU)
            c.fill()
            c.fillStyle = dark ? '#667d88' : '#788696'
            c.fillRect(x + k - 2.5, y + l - 0.55, 5, 1.1)
          }
      }
    for (let i = 0; i < 4; i++) {
      c.save()
      c.translate(384, 384)
      c.rotate((i * Math.PI) / 2)
      c.fillStyle = dark ? '#b3d3dd' : '#476074'
      for (let j = 0; j < 8; j++) c.fillRect(139 + j * 10, -367, 5, 28)
      c.fillStyle = dark ? '#ffc73a' : '#ff9630'
      c.fillRect(-88, -382, 176, 13)
      c.restore()
    }
  })
}
export function arrows(color: string) {
  return stamp('arrows' + color, 256, 256, (c) => {
    for (let i = 0; i < 3; i++) {
      c.fillStyle = color
      c.globalAlpha = 1 - i * 0.18
      const y = i * 66 + 15
      c.beginPath()
      c.moveTo(26, y + 44)
      c.lineTo(128, y)
      c.lineTo(230, y + 44)
      c.lineTo(230, y + 79)
      c.lineTo(128, y + 37)
      c.lineTo(26, y + 79)
      c.fill()
    }
  })
}
const shared = new Set<T.BufferGeometry>([shaft, pebble, rect, unitPanel, disc])
export function disposeTree(node: T.Object3D, lib: Library, keep: Set<T.Material> = new Set()) {
  const geos = new Set(lib.models.values()),
    mats = new Set<T.Material>(),
    sharedMaterials = new Set(lib.batchMaterials.values())
  node.traverse((o) => {
    lib.sight.release(o)
    if (o instanceof T.Mesh || o instanceof T.Line || o instanceof T.Points || o instanceof T.Sprite) {
      if (o instanceof T.InstancedMesh) o.dispose()
      if (!(o instanceof T.Sprite) && !shared.has(o.geometry) && !geos.has(o.geometry)) o.geometry.dispose()
      for (const m of Array.isArray(o.material) ? o.material : [o.material])
        if (!keep.has(m) && m !== lib.skin && m !== lib.crystal && !sharedMaterials.has(m)) mats.add(m)
    }
  })
  mats.forEach((m) => {
    const map = (m as T.MeshBasicMaterial).map
    if (map && !retained.has(map)) map.dispose()
    m.dispose()
  })
  node.removeFromParent()
}
