// Run the browser simulation four fixed steps per frame. The camera-only
// shots do not move the pilot, every platforming shot uses real movement input.
import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { writeFile } from 'node:fs/promises'

const footage = [
  ['cross', 142],
  ['double', 101],
  ['dash', 93],
  ['glide', 123],
  ['hook', 120],
  ['first', 90],
  ['busy', 105],
  ['assembly', 75],
  ['chrono', 77],
  ['space', 84],
  ['grove', 77],
  ['vault', 74],
  ['reactor', 80],
  ['gravity', 80],
  ['isles', 80],
  ['basin', 80],
]
const start = process.env.RELAY_ORIGIN || 'http://127.0.0.1:5198'
const b = await chromium.launch({
  channel: 'chromium',
  args: ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
})
try {
  const p = await b.newPage({ viewport: { width: 1600, height: 900 } })
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 150))
  })
  await mkdir('build/footage', { recursive: true })
  await p.goto(start + '/play/?capture=1')
  await p.waitForFunction(() => !!window.relay)
  await p.addStyleTag({ content: '#hud,#loading,#toast,#flash{display:none!important}' })
  await p.evaluate(async () => {
    const { g, view, settings } = window.relay
    settings.sound = false
    settings.motion = true
    settings.quality = 'High'
    settings.trails = true
    const { idle } = await import('/game/session.ts')
    const { startMode } = await import('/game/modes.ts')
    const { construct } = await import('/game/infrastructure.ts')
    let scene = '',
      n = 0,
      jumps = 0
    function input(type) {
      const p = g.p
      const c = idle()
      if (g.result) return
      if (type === 'double' || type === 'cross' || type === 'dash') {
        const fast = type === 'double'
        c.x = fast && p[0] > -3.18 && p[2] > -5.4 ? -0.65 : 0
        c.z = -Math.sqrt(1 - c.x * c.x)
        c.press =
          !!(p[6] && p[6] < 5 && p[2] < [-99, -3.62, -9.55, -16.05, -22.7][p[6]]) ||
          !!(fast && jumps === 1 && p[4] <= 1.55 && !p[6])
        if (type === 'dash' && jumps === 2 && p[2] < -11.22 && p[2] > -11.38) c.dash = true
        if (c.press) jumps++
        c.held = true
      }
      if (type === 'glide') {
        c.z = -1
        c.held = true
        c.launch = n === 20
        c.dash = n === 156
        c.press = n === 299
      }
      if (type === 'hook') {
        c.z = -1
        c.held = true
        c.press = n === 59 || n === 179 || n === 249
        c.grapple = n === 132
        c.flight = n > 239 && n < 292
      }
      g.tick(c)
      n++
    }
    window.setup = (type) => {
      n = 0
      jumps = 0
      scene = type
      g.state = startMode('Campaign')
      g.rebuild()

      if (type === 'double' || type === 'dash') {
        g.state.skills = { double: 1, dash: 1 }
        g.refresh()
      }
      const world = {
        glide: 40,
        hook: 20,
        chrono: 60,
        assembly: 10,
        grove: 20,
        space: 70,
        reactor: 30,
        gravity: 50,
        isles: 40,
      }
      if (world[type]) {
        g.state = startMode('Sandbox')
        g.travel(world[type])
      }
      if (['busy', 'first'].includes(type)) {
        for (let i = 0; i < 700 && !g.result; i++) input('cross')
        if (!g.result) throw new Error('First route failed')
        g.state.mode = 'Sandbox'
        g.state.opened = Array.from({ length: 80 }, (_, i) => i)
        for (const [key, socket] of [
          ['pipe', 1],
          ['processor', 2],
          ['power', 3],
        ])
          construct(g.core, g.state, key, socket)
        const list =
          type === 'first' ? [1, 0, 0, 0, 0, 0, 0, 0] : [2250, 1630, 1100, 2020, 3100, 650, 330, 1540]
        list.forEach((v, i) => {
          if (v) g.deploy(0, i, v)
        })
        g.rebuild()
        n = 0
      }
      g.events.length = 0
      view.load(g)
      view.freeCamera = !['cross', 'double', 'dash', 'glide', 'hook'].includes(type)
      view.resetCamera()
      view.t = 0
      view.camera.fov = 58
      view.frame(g, 0)
      if (type === 'hook' || type === 'glide') view.pitch = 0.23
    }
    window.take = (frame, count) => {
      const u = frame / (count - 1),
        cam = view.camera
      if (view.freeCamera) {
        function fly(eye, target, fov = 54) {
          cam.position.set(...eye)
          cam.lookAt(...target)
          cam.fov = fov
          cam.updateProjectionMatrix()
        }
        if (scene === 'first') {
          const line = g.line.best.path,
            pt = g.core.sample(line, ((frame + 1) / 30) * 1.06)
          fly([pt[0] + 4.34, pt[1] + 2.14, pt[2] - 3.42], [pt[0] + 1, pt[1] + 1.2, pt[2]], 45)
        }
        if (scene === 'busy') fly([14 + 4 * u, 8 + 6 * u, -1 - 8 * u], [0, 3.58, -15 - 4.8 * u], 55)
        if (scene === 'assembly') fly([12 - u * 6, 8 + u * 2.72, -2 - u * 14], [-7, 1.6, -24 - u * 3])
        if (scene === 'grove') fly([-8 + 6 * u, 8.4 - u * 2.65, -6 - u * 15], [6, 6, -29 - u * 8])
        if (scene === 'chrono') fly([5.35 - u * 8.36, 5.3 + u * 2, -6 - u * 15], [3, 6, -30 - u * 11], 60)
        if (scene === 'space') fly([-2 + u * 6.2, 6 + u * 4, -1 - u * 22], [18, 17, -76 - u * 6], 52)
        if (scene === 'basin') fly([-8 + 5 * u, 7.1 + 3 * u, 7 - u * 13], [0, 2.3, -22 - u * 15], 56)
        if (scene === 'reactor') fly([11 - 3 * u, 12.4 - u * 4, -2 - u * 13], [-4, 2.5, -28 - u * 6], 57)
        if (scene === 'gravity') fly([-5 + 9 * u, 6 + 4 * u, 4 - u * 17], [4, 7, -31 - u * 12], 59)
        if (scene === 'isles') fly([-3 - u * 5.6, 8.5 - u * 2, 8 - u * 22], [4, 6, -34 - u * 15], 59)
        if (scene === 'vault') fly([6.2 + u * 5, 5.2 + u * 0.62, -13.61 - u * 4.7], [17.49, 5.4, -20.67], 44)
        for (let j = 0; j < 4; j++) g.tick(idle())
      } else {
        for (let j = 0; j < 4; j++) input(scene)
        if (scene === 'glide') view.pitch = 0.21 + 0.34 * Math.sin(u * 2.39)
        if (scene === 'hook') view.pitch = 0.18 + 0.18 * Math.sin(u * 2.88)
        if (scene === 'double') view.yaw = 0.13 * Math.sin(Math.PI * u)
      }
      for (const note of g.events) if (note.position) view.fx.burst(note.position, note.type, view.t)
      g.events.length = 0
      view.frame(g, 1 / 30)
      return {
        falls: g.state.falls,
        pos: g.position,
        PB: g.result?.run.seconds,
        mask: g.p[17],
        fps: view.fps,
      }
    }
  })
  for (const [name, count] of footage) {
    if (process.argv.length > 2 && !process.argv.slice(2).includes(name)) continue
    console.log('Shooting', name)
    await p.evaluate((n) => window.setup(n), name)
    const ff = spawn(
      'ffmpeg',
      [
        '-v',
        'error',
        '-y',
        '-f',
        'image2pipe',
        '-r',
        '30',
        '-c:v',
        'mjpeg',
        '-i',
        'pipe:0',
        '-vf',
        'scale=in_range=full:out_range=tv,format=yuv420p',
        '-c:v',
        'libx264',
        '-threads',
        '5',
        '-preset',
        'veryfast',
        '-crf',
        '15',
        '-movflags',
        '+faststart',
        'build/footage/' + name + '.mp4',
      ],
      { stdio: ['pipe', 'ignore', 'inherit'] },
    )
    const finished = once(ff, 'close')
    let stats
    for (let frame = 0; frame < count; frame++) {
      stats = await p.evaluate(([i, n]) => window.take(i, n), [frame, count])
      const bytes = await p.screenshot({ type: 'jpeg', quality: 96 })
      if (!ff.stdin.write(bytes)) await once(ff.stdin, 'drain')
      if (errors.length) throw Error(errors[0])
    }
    ff.stdin.end()
    const [status] = await finished
    if (status) throw Error('Video export failed')
    console.log(name, stats)
  }
} finally {
  await b.close()
}
