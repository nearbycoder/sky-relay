import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { couriers } from '../game/automation/network'
import { asset, $ } from './shared'
export async function mount(node: HTMLElement) {
  const holder = $<HTMLImageElement>('img', node)
  const { scene: library } = await new GLTFLoader().loadAsync(asset('models/relay.glb'))
  const scene = new T.Scene(),
    pivot = new T.Group(),
    stage = new T.Group()
  const render = new T.WebGLRenderer({ alpha: true, antialias: true })
  const surface = render.domElement
  surface.setAttribute('role', 'img')
  surface.tabIndex = 0
  render.outputColorSpace = T.SRGBColorSpace
  render.toneMapping = T.ACESFilmicToneMapping
  render.toneMappingExposure = 1.08
  const camera = new T.PerspectiveCamera(32, 1, 0.1, 35)
  camera.position.set(0, 0.83, 5)
  camera.lookAt(0, -0.09, 0)
  scene.add(new T.HemisphereLight('#e8fbff', '#efc995', 1.86), pivot, stage)
  function light(x: number, y: number, z: number, color: string, strength: number) {
    const light = new T.DirectionalLight(color, strength)
    light.position.set(x, y, z)
    scene.add(light)
  }
  light(3, 4, 4, '#fff1dc', 2.8)
  light(-4, 2, -4, '#75ebff', 4)
  light(3, 2, -4, '#ffe6bb', 2)
  const material = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.46, metalness: 0.09 })
  function ring(inner: number, outer: number, color: string, opacity: number, segments = 1) {
    const element = new T.Mesh(
      new T.RingGeometry(inner, outer, 180, 1, 0, Math.PI * 2 * segments),
      new T.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false }),
    )
    element.rotation.x = -Math.PI / 2
    element.position.set(0, -1.02, 0)
    stage.add(element)
    return element
  }
  ring(0, 1.42, '#3faed1', 0.08)
  ring(1.42, 1.43, '#8feeff', 0.51)
  ring(1.27, 1.3, '#c2f8ff', 0.45, 0.43)
  ring(1.06, 1.07, '#5cdff9', 0.55, 0.69)
  for (let i = 0; i < 20; i++) ring(0, 0.1 + 0.036 * i, '#01162c', 0.034)
  function resize() {
    const w = node.clientWidth,
      h = node.clientHeight
    render.setPixelRatio(Math.min(1.8, devicePixelRatio))
    render.setSize(w, h, false)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
  }
  new ResizeObserver(resize).observe(node)
  resize()
  let angle = -0.52,
    moving = false,
    auto = true,
    start = 0,
    x = 0,
    active = false,
    frame = 0,
    i = 1
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  function paint(time: number) {
    const seconds = reduced.matches ? 0 : time / 1000
    pivot.rotation.y = angle + (auto ? Math.cos(seconds * 0.89) * 0.19 : 0)
    pivot.position.y = i ? 0.02 + Math.sin(seconds * 2.15) * 0.059 : 0
    stage.rotation.y = seconds * 0.18
    render.render(scene, camera)
  }
  function tick(t: number) {
    frame = 0
    if (!active || document.hidden || document.querySelector('dialog[open]')) return
    paint(t)
    if (!reduced.matches) frame = requestAnimationFrame(tick)
  }
  function request() {
    if (!frame) frame = requestAnimationFrame(tick)
  }
  document.addEventListener('visibilitychange', request)
  $('dialog').addEventListener('close', request)
  new IntersectionObserver(([entry]) => {
    active = entry.isIntersecting
    request()
  }).observe(node)
  surface.onpointerdown = (e) => {
    moving = true
    surface.setPointerCapture(e.pointerId)
    start = pivot.rotation.y
    x = e.clientX
    auto = false
  }
  surface.onpointermove = (e) => {
    if (moving) {
      angle = start + (e.clientX - x) * 0.014
      request()
    }
  }
  surface.onlostpointercapture = surface.onpointerup = () => (moving = false)
  surface.onkeydown = (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault()
      auto = false
      angle += (e.key === 'ArrowLeft' ? -1 : 1) * 0.32
      request()
    }
  }
  surface.oncontextmenu = (e) => e.preventDefault()
  surface.addEventListener('webglcontextlost', () => {
    surface.hidden = true
    holder.hidden = false
    $('.spin-cue', node).hidden = true
  })
  return {
    show(index: number, name: string) {
      i = index
      angle = -0.56
      auto = true
      pivot.clear()
      surface.setAttribute('aria-label', name + ' in 3D. Drag or use the arrow keys to rotate.')
      const model = new T.Group()
      const part = (id: string, x = 0, y = 0, z = 0) => {
        const source = library.getObjectByName(id) as T.Mesh<T.BufferGeometry>
        const mesh = new T.Mesh(source.geometry, material)
        mesh.position.set(x, y, z)
        model.add(mesh)
        return mesh
      }
      if (index) part(couriers[index - 1].id)
      else {
        part('torso')
        part('helmet', 0, 0.988, 0.013).rotation.y = 0.16
        part('scarf', 0.016, 0.508, -0.208).rotation.y = -0.77
        for (const side of [-1, 1]) {
          part('arm', side * 0.365, 0.4).rotation.set(side * -0.37, 0, side * 0.22)
          part('leg', side * 0.173, 0).rotation.set(side * 0.16, 0, side * 0.1)
        }
      }
      const bounds = new T.Box3().setFromObject(model)
      const center = bounds.getCenter(new T.Vector3()),
        size = bounds.getSize(new T.Vector3())
      if (!index) center.set(0, 0.42, 0)
      const scale = index ? Math.min(1.69 / size.y, 2.72 / size.x) : 1.9 / size.y
      model.position.copy(center).multiplyScalar(-scale)
      model.scale.setScalar(scale)
      pivot.add(model)
      if (!surface.isConnected) node.append(surface)
      holder.hidden = true
      paint(performance.now())
      request()
    },
  }
}
