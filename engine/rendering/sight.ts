import * as T from 'three'

type Prop = {
  mesh: T.InstancedMesh
  index: number
  matrix: T.Matrix4
  bounds: T.Box3
  visited: number
}
type Cluster = { parent: T.Object3D; cells: Map<number, Prop[]> }
const cell = (n: number) => Math.floor(n / 12)
const key = (x: number, z: number) => x * 4096 + z
const hidden = new T.Matrix4().makeTranslation(0, -4096, 0)

// The camera retracts against collision surfaces. For non-solid decorations
// take away just the exact instances between lens and scarf. Use local bins
// so neither camera motion nor a world rebase rebuilds the spatial index.
export class Sightline {
  private batches = new Map<T.Object3D, Cluster>()
  private moving = new Set<T.Mesh>()
  private orbs = new Map<T.Object3D, number>()
  private segment = new T.Line3()
  private centre = new T.Vector3()
  private mask = new Set<Prop>()
  private tick = 0
  private ray = new T.Ray()
  private end = new T.Vector3()
  private hit = new T.Vector3()
  private inverse = new T.Matrix4()
  private bounds = new T.Box3()
  private cast = new T.Raycaster()
  private hits: T.Intersection[] = []
  track(parent: T.Object3D, mesh: T.InstancedMesh, matrices: T.Matrix4[]) {
    const geo = mesh.geometry
    if (!geo.boundingBox) geo.computeBoundingBox()
    if (!geo.boundingBox) return
    const cluster = this.batches.get(parent) ?? { parent, cells: new Map<number, Prop[]>() }
    for (const [index, matrix] of matrices.entries()) {
      const box = this.bounds.copy(geo.boundingBox).applyMatrix4(matrix)
      const a = box.min,
        b = box.max
      if (b.y - a.y < 0.45 && b.x - a.x < 0.95 && b.z - a.z < 0.95) continue
      box.expandByScalar(0.32)
      const prop = { mesh, index, matrix, bounds: box.clone(), visited: 0 }
      for (let x = cell(a.x); x <= cell(b.x); x++)
        for (let z = cell(a.z); z <= cell(b.z); z++) {
          const id = key(x, z),
            group = cluster.cells.get(id)
          if (group) group.push(prop)
          else cluster.cells.set(id, [prop])
        }
    }
    if (cluster.cells.size) this.batches.set(parent, cluster)
  }
  orb(group: T.Object3D, radius: number) {
    this.orbs.set(group, radius)
  }
  rotor(mesh: T.Mesh) {
    this.moving.add(mesh)
  }
  release(node: T.Object3D) {
    this.orbs.delete(node)
    this.batches.delete(node)
    if (node instanceof T.Mesh) this.moving.delete(node)
    if (node instanceof T.InstancedMesh)
      for (const prop of this.mask) if (prop.mesh === node) this.mask.delete(prop)
  }
  private visible(node: T.Object3D | null, stage: T.Group) {
    while (node && node !== stage) {
      if (!node.visible) return false
      node = node.parent
    }
    return !!node
  }
  resolve(stage: T.Group, cam: T.Camera, at: T.Vector3, free: boolean) {
    // Update the whole parent/child chain once. Updating a parent in
    // isolation consumes its dirty flag before a rebased chunk's instances
    // have inherited the translation.
    stage.updateMatrixWorld()
    // A large emissive sphere has several independent rings and a halo.
    // Cull the complete group together when an orbiting lens passes inside.
    this.segment.set(cam.position, at)
    for (const [group, radius] of this.orbs) {
      const centre = this.centre.setFromMatrixPosition(group.matrixWorld)
      this.segment.closestPointToPoint(centre, true, this.hit)
      group.visible = free || this.hit.distanceToSquared(centre) > radius * radius
    }
    const frame = ++this.tick,
      ray = this.ray
    if (!free)
      for (const { parent, cells } of this.batches.values()) {
        if (!this.visible(parent, stage)) continue
        this.inverse.copy(parent.matrixWorld).invert()
        const a = ray.origin.copy(cam.position).applyMatrix4(this.inverse)
        const b = this.end.copy(at).applyMatrix4(this.inverse)
        ray.direction.subVectors(b, a).normalize()
        const length = a.distanceToSquared(b)
        const x0 = cell(Math.min(a.x, b.x)),
          x1 = cell(Math.max(a.x, b.x))
        const z0 = cell(Math.min(a.z, b.z)),
          z1 = cell(Math.max(a.z, b.z))
        for (let x = x0; x <= x1; x++)
          for (let z = z0; z <= z1; z++) {
            const group = cells.get(key(x, z))
            if (!group) continue
            for (const prop of group) {
              if (prop.visited === frame) continue
              if (
                prop.bounds.containsPoint(a) ||
                (ray.intersectBox(prop.bounds, this.hit) && this.hit.distanceToSquared(a) < length)
              ) {
                prop.visited = frame
                if (!this.mask.has(prop)) {
                  this.mask.add(prop)
                  prop.mesh.setMatrixAt(prop.index, hidden)
                  prop.mesh.instanceMatrix.needsUpdate = true
                }
              }
            }
          }
      }
    for (const prop of this.mask) {
      if (prop.visited === frame) continue
      prop.mesh.setMatrixAt(prop.index, prop.matrix)
      prop.mesh.instanceMatrix.needsUpdate = true
      this.mask.delete(prop)
    }
    // A box around a wheel includes its open centre. Only test triangles on
    // the few moving parts whose boxes cross the view ray.
    const cast = this.cast
    cast.set(cam.position, ray.direction.subVectors(at, cam.position).normalize())
    cast.far = cam.position.distanceTo(at)
    for (const mesh of this.moving) {
      mesh.visible = true
      if (free || !this.visible(mesh.parent, stage)) continue
      const geo = mesh.geometry
      if (!geo.boundingBox) geo.computeBoundingBox()
      if (!geo.boundingBox) continue
      const box = this.bounds.copy(geo.boundingBox).applyMatrix4(mesh.matrixWorld).expandByScalar(0.3)
      if (
        !box.containsPoint(cam.position) &&
        (!cast.ray.intersectBox(box, this.hit) || this.hit.distanceTo(cam.position) > cast.far)
      )
        continue
      this.hits.length = 0
      mesh.raycast(cast, this.hits)
      mesh.visible = this.hits.length === 0
    }
  }
}
