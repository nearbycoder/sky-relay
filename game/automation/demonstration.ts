import { Session, idle } from '../session'
// Plain controller input for the website demo, capture and loop regression.
export function runOpening(g: Session, fast = false, debug = false) {
  const i = idle()
  let prev = -1
  let jumps = 0
  for (let tick = 0; tick < 1200 && !g.result; tick++) {
    const p = g.p
    if (debug && p[6] !== prev)
      console.log(
        tick,
        p[6],
        g.position.map((x) => x.toFixed(2)),
      )
    prev = p[6]
    i.x = fast && p[0] > -3.18 && p[2] > -5.4 ? -0.65 : 0
    i.z = -Math.sqrt(1 - i.x ** 2)
    i.press =
      !!(p[6] && p[6] < 5 && p[2] < [-99, -3.62, -9.55, -16.05, -22.7][p[6]]) ||
      !!(fast && jumps === 1 && p[4] <= 1.55 && !p[6])
    if (i.press) jumps++
    i.held = true
    g.tick(i)
    if (g.fallen > 0) return false
  }
  return !!g.result
}
