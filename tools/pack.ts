import { NodeIO, Document, Logger } from '@gltf-transform/core'
import { MeshoptSimplifier } from 'meshoptimizer'
import { Matrix3, Matrix4, Vector3 } from 'three'
import { writeFile, stat } from 'node:fs/promises'
import assert from 'node:assert/strict'

const names = [
  'torso',
  'helmet',
  'arm',
  'leg',
  'runner',
  'climber',
  'jumper',
  'glider',
  'hauler',
  'synchronizer',
  'architect',
  'quantum',
  'deck',
  'pad',
  'terminal',
  'reactor',
  'gate',
  'rotor',
  'crystal',
  'pine',
  'conduit',
  'sweeper',
  'scarf',
]
const io = new NodeIO().setLogger(new Logger(Logger.Verbosity.ERROR))
await MeshoptSimplifier.ready
const source = await io.read('build/raw.glb')
const nodes = source.getRoot().listNodes()
const doc = new Document()
const scene = doc.createScene('Sky Relay')
const buffer = doc.createBuffer()
const stats: Record<string, unknown> = {}
const out = 'public/models/relay.glb'
const root = doc.getRoot()
for (const [id, name] of names.entries()) {
  const parts = nodes.filter((n) => Math.round(n.getTranslation()[0] / 4) === id)
  assert(parts.length, name + ' missing')
  const bounds = new Vector3(Infinity, Infinity, Infinity),
    peak = new Vector3(-Infinity, -Infinity, -Infinity)
  for (const low of [false, true]) {
    const pos: number[] = [],
      norm: number[] = [],
      col: number[] = [],
      idx: number[] = []
    for (const part of parts) {
      const mat = new Matrix4().fromArray(part.getMatrix())
      mat.elements[12] -= id * 4
      const normalMatrix = new Matrix3().getNormalMatrix(mat)
      const primitive = part.getMesh()!.listPrimitives()[0]
      const ps = primitive.getAttribute('POSITION')!,
        ns = primitive.getAttribute('NORMAL')!
      const color = primitive.getMaterial()!.getBaseColorFactor()
      const points: number[] = [],
        normals: number[] = [],
        local: number[] = []
      const keyMap = new Map<string, number>(),
        welded: number[] = []
      const point = new Vector3(),
        n = new Vector3()
      for (let j = 0; j < ps.getCount(); j++) {
        point.fromArray(ps.getElement(j, [])).applyMatrix4(mat)
        n.fromArray(ns.getElement(j, [])).applyNormalMatrix(normalMatrix)
        const key = [...point, ...n].map((v) => Math.round(v * 10000)).join(',')
        if (!keyMap.has(key)) {
          keyMap.set(key, points.length / 3)
          points.push(...point)
          normals.push(...n)
          bounds.min(point)
          peak.max(point)
        }
        welded.push(keyMap.get(key)!)
      }
      const ids = primitive.getIndices()!.getArray()!
      for (let j = 0; j < ids.length; j++) local.push(welded[ids[j]])
      const budget = low
        ? id === 16
          ? 68
          : 28
        : id === 22
          ? 1150
          : id === 16
            ? 360
            : id < 4
              ? 256
              : id >= 12
                ? 112
                : 116
      let tris = new Uint32Array(local)
      if (tris.length > budget * 3) {
        const [reduced] = MeshoptSimplifier.simplifyWithAttributes(
          tris,
          new Float32Array(points),
          3,
          new Float32Array(normals),
          3,
          [0.046, 0.046, 0.046],
          null,
          budget * 3,
          low ? 0.26 : 0.055,
          ['Permissive', 'RegularizeLight'],
        )
        if (reduced.length > 0) tris = new Uint32Array(reduced)
      }
      const map = new Map<number, number>()
      for (const i of tris) {
        if (!map.has(i)) {
          map.set(i, pos.length / 3)
          pos.push(points[i * 3], points[i * 3 + 1], points[i * 3 + 2])
          norm.push(normals[i * 3], normals[i * 3 + 1], normals[i * 3 + 2])
          for (let ch = 0; ch < 3; ch++) col.push(Math.max(1, Math.min(255, Math.round(color[ch] * 255))))
        }
        idx.push(map.get(i)!)
      }
    }
    const label = name + (low ? '_far' : '')
    assert(idx.length > 0 && idx.length % 3 === 0 && pos.length / 3 < 65536 && pos.every(Number.isFinite))
    const attr = (a: Float32Array<ArrayBuffer> | Uint8Array<ArrayBuffer>) =>
      doc.createAccessor().setBuffer(buffer).setType('VEC3').setArray(a)
    const prim = doc
      .createPrimitive()
      .setAttribute('POSITION', attr(new Float32Array(pos)))
      .setAttribute('NORMAL', attr(new Float32Array(norm)))
      .setAttribute('COLOR_0', attr(new Uint8Array(col)).setNormalized(true))
      .setIndices(doc.createAccessor().setBuffer(buffer).setType('SCALAR').setArray(new Uint16Array(idx)))
    const mesh = doc.createMesh(label).addPrimitive(prim)
    scene.addChild(doc.createNode(label).setMesh(mesh))
    stats[label] = { triangles: idx.length / 3, min: bounds.toArray(), max: peak.toArray() }
  }
}
assert.equal(root.listMeshes().length, names.length * 2)
await io.write(out, doc)
const check = await io.read(out)
assert.equal(check.getRoot().listNodes().length, names.length * 2)
await writeFile(
  'public/models/manifest.json',
  JSON.stringify(stats, (_, v) => (typeof v === 'number' ? +v.toFixed(5) : v), 2) + '\n',
)
console.log('Validated', root.listMeshes().length, 'meshes,', (await stat(out)).size, 'bytes')
