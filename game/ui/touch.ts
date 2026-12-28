import { $, icon } from '../../website/shared'
import { rank } from '../economy/upgrades'
import type { Progress } from '../state'
import type { Action, Options } from '../../engine/input'

// Keep these DOM nodes outside the replaceable HUD. Pointer capture survives
// switching districts, spending Energy and receiving an automatic payout.
const buttons: [Action, string, string, string?][] = [
  ['jump', 'Jump', 'arrow-up'],
  ['dash', 'Dash', 'fast-forward', 'dash'],
  ['grapple', 'Grapple', 'cable', 'hook'],
  ['dive', 'Slide or dive', 'arrow-down-to-line', 'slide'],
  ['sprint', 'Sprint', 'footprints', 'sprint'],
  ['flight', 'Fly', 'wind', 'flight'],
  ['blink', 'Blink', 'zap', 'blink'],
  ['launch', 'Launch', 'rocket', 'launch'],
  ['reverse', 'Reverse gravity', 'globe-2', 'reverse'],
  ['recenter', 'Center camera', 'target'],
  ['restart', 'Retry', 'rotate-ccw'],
]
export function touch(s: Progress, o: Options) {
  const box = $('#touch')
  if (!box.firstElementChild) {
    box.innerHTML =
      '<div id="stick" data-touch="stick" aria-label="Move"><i id="thumb"></i></div>' +
      buttons
        .map(
          ([key, label, symbol]) =>
            `<button data-touch="${key}" tabindex="-1" aria-label="${label}" title="${label}">${icon(symbol, key === 'jump' ? 32 : 21)}</button>`,
        )
        .join('')
  }
  box.classList.toggle('southpaw', o.leftHanded)
  box.style.setProperty('--target', String(o.touchSize))
  for (const [key, , , skill] of buttons) {
    if (!skill) continue
    const control = $('[data-touch="' + key + '"]', box)
    control.hidden =
      (!rank(s, skill) && !(key === 'dive' && rank(s, 'pound'))) || (key === 'sprint' && o.touchSprint)
  }
}
