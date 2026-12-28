import { Core, format } from '../engine/core'
import { newGame } from '../game/state'
import { Session } from '../game/session'
import { performanceFor } from '../game/automation/network'
import { runOpening } from '../game/automation/demonstration'
import { $, $$, icon } from './shared'

// Two performances of the actual first route, in a private simulation. The
// slider is a what-if calculation, independent of the saved campaign's hangar.
export async function lab() {
  const c = await Core.load(),
    s = newGame(),
    g = new Session(c, s)
  if (!runOpening(g) || !g.purchase('double')) throw Error('Missing first route')
  const first = g.line.best
  g.reset()
  if (!runOpening(g, true)) throw Error('Missing shortcut')
  const fast = g.line.best
  const canvas = $<HTMLCanvasElement>('#bots')
  const ctx = canvas.getContext('2d')!
  const input = $<HTMLInputElement>('#fleet')
  const buttons = $$('#cycle button')
  const motion = $('#lab-motion')
  let shortcut = false,
    count = 8,
    shown = false,
    frame = 0,
    time = 0,
    prev = 0,
    running = !matchMedia('(prefers-reduced-motion: reduce)').matches
  let bot = performanceFor(c, s, 0, g.line, 0)
  const xy = (x: number, y: number, z: number) => [
    88 - z * 17.56 + 4 * x,
    269 + z * 2.63 - y * 16.7 + x * 4.2,
  ]
  function oval(x: number, y: number, w: number, h: number, color: string) {
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.ellipse(x, y, w, h, 0, 0, Math.PI * 2)
    ctx.fill()
  }
  function block(x: number, y: number, w: number, h: number, r: number, fill: string) {
    ctx.fillStyle = fill
    ctx.beginPath()
    ctx.roundRect(x, y, w, h, r)
    ctx.fill()
  }
  function platform(at: number[], large: boolean, boost: boolean) {
    const [x, y] = xy(at[0], at[1], at[2])
    const w = large ? 61 : 46
    oval(x, y + 33, w * 0.76, 10, '#041b3380')
    oval(x, y + 19, w * 0.85, 15, '#041e39')
    oval(x, y + 13, w, 18, '#417caa')
    oval(x, y + 8, w, 18, boost ? '#ffb901' : '#71c6ea')
    oval(x, y + 5, w, 18, '#0d2d53')
    oval(x, y, w, 18, boost ? '#ffe76a' : '#ddecf7')
    oval(x, y, w * 0.71, 12, '#80a4ca')
    oval(x, y, w * 0.69, 11.5, boost ? '#ffc831' : '#143e6e')
    oval(x, y, w * 0.42, 7, boost ? '#fff7db' : '#34e5ec')
    if (large) {
      ctx.save()
      ctx.translate(x, y - 18)
      ctx.rotate(Math.PI / 4)
      block(-9, -9, 18, 18, 3, '#ffc32b')
      block(-7, -7, 10, 10, 2, '#fff5b6')
      ctx.restore()
    }
  }
  function paint() {
    const { width: w, height: h } = canvas
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, w, h)
    const sc = Math.min(w / 720, h / 410)
    ctx.setTransform(sc, 0, 0, sc, (w - sc * 720) / 2, (h - sc * 410) * 0.5)
    for (const [i, b] of g.route.blocks.slice(0, 6).entries()) platform(b.at, i === 0 || i === 4, i === 5)
    for (const route of [shortcut ? first : fast, g.line.best]) {
      const chosen = route === g.line.best
      ctx.beginPath()
      const path = route.path
      for (let i = 0; i < path.length; i += 5) {
        const [x, y] = xy(path[i + 1], path[i + 2] + 1.76, path[i + 3])
        if (i) ctx.lineTo(x, y)
        else ctx.moveTo(x, y)
      }
      ctx.strokeStyle = chosen ? '#ffcc36' : '#6eecff77'
      ctx.lineJoin = 'round'
      ctx.lineWidth = chosen ? 4 : 3
      ctx.setLineDash(chosen ? [] : [8, 9])
      ctx.stroke()
    }
    ctx.setLineDash([])
    const dots = Math.min(110, count)
    const density = Math.min(1, dots / 47)
    for (let i = 0; i < dots; i++) {
      const t = (time + (i / dots) * bot.cycle) % bot.cycle
      const back = Math.max(0, (t - (bot.cycle - bot.recall)) / bot.recall)
      const pt = c.sample(bot.plan.path, Math.min(t * bot.pace, bot.plan.seconds))
      let [x, y] = xy(pt[0], pt[1] + 1.76, pt[2])
      if (back > 0) {
        x += (67 - x) * back
        y += (245 - y) * back - 115 * Math.sin(Math.PI * back)
      }
      ctx.save()
      ctx.translate(
        x + Math.cos(i * 7) * 15 * density,
        y + Math.sin(i * 91) * 52 * density + Math.sin(6 * time + i * 9) * 4,
      )
      const size = (back > 0 ? 0.64 : 1) * (1.2 - 0.51 * density)
      ctx.scale(size, size)
      ctx.rotate(0.08 * Math.sin(i + time * 4))
      ctx.globalAlpha = back ? 0.72 : 1
      oval(0, 14, 6, 2, '#37fffd')
      block(-21, -3, 42, 8, 4, '#c3eef8')
      block(-14, -12, 28, 23, 8, '#ffbb1c')
      block(-12, -12, 24, 7, 5, '#fff186')
      block(-12, -8, 24, 16, 6, '#082349')
      for (const q of [-1, 1]) block(q * 4.6 - 1.7, -4, 3.4, 8, 2, '#76ffff')
      ctx.restore()
    }
  }
  function update() {
    count = Math.round(10 ** (Number(input.value) / 25) - 1)
    g.line.best = shortcut ? fast : first
    g.line.fleet[0] = count
    bot = performanceFor(c, s, 0, g.line, 0)
    $('#count').textContent = count.toLocaleString('en-US')
    input.setAttribute('aria-valuetext', count + ' couriers')
    $('#income').textContent = format(bot.rate)
    $('#lap').textContent = g.line.best.seconds.toFixed(2) + ' s per run'
    buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(Boolean(i) === shortcut)))
    paint()
  }
  buttons.forEach(
    (b, i) =>
      (b.onclick = () => {
        shortcut = !!i
        update()
      }),
  )
  input.oninput = update
  function advance(t: number) {
    frame = 0
    if (!shown || !running || document.hidden || document.querySelector('dialog[open]')) return
    time += Math.min(0.1, (t - prev) / 1000)
    prev = t
    paint()
    frame = requestAnimationFrame(advance)
  }
  function start() {
    if (!frame && shown && running) frame = requestAnimationFrame(advance)
  }
  function toggle() {
    motion.innerHTML = icon(running ? 'pause' : 'play', 17)
    motion.setAttribute('aria-label', (running ? 'Pause' : 'Animate') + ' couriers')
    start()
  }
  motion.onclick = () => {
    running = !running
    toggle()
  }
  new IntersectionObserver(([entry]) => {
    shown = entry.isIntersecting
    start()
  }).observe(canvas)
  new ResizeObserver(() => {
    const ratio = Math.min(2, devicePixelRatio)
    canvas.width = canvas.clientWidth * ratio
    canvas.height = canvas.clientHeight * ratio
    paint()
  }).observe(canvas)
  document.addEventListener('visibilitychange', start)
  $('dialog').addEventListener('close', start)
  toggle()
  update()
}
