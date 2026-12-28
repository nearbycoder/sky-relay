import { type PadNavigation, type Direction, type PadOperation } from '../../engine/gamepad'
import type { Panels } from './panels'
import { xbox } from './button'
import { $, $$ } from '../../website/shared'
import { chooseWithPad, scrollChoice } from '../../website/choices'
import { clamp } from '../../engine/core'

const selectable = 'button:not(:disabled),a[href],select:not(:disabled),input:not(:disabled)'
const isVisible = (el: HTMLElement) => !el.closest('[hidden],.point-holder') && el.getClientRects().length > 0
const slot = (root: HTMLElement) => $$<HTMLElement>(selectable, root).filter(isVisible)
const active = () => document.activeElement as HTMLElement | null
export function markFocus(root: HTMLElement) {
  const node = active()
  if (!node || !root.contains(node)) return
  const name = node.getAttribute('aria-label')
  return { action: node.dataset.act, name, index: slot(root).indexOf(node) }
}
function focus(el?: HTMLElement | null) {
  if (!el) return
  el.focus({ preventScroll: true })
  el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' })
}
export function restoreFocus(root: HTMLElement, previous?: ReturnType<typeof markFocus>) {
  const controller = document.body.dataset.input === 'pad'
  if (document.body.dataset.input === 'touch' && !previous) return
  const list = slot(root)
  let selected: HTMLElement | undefined
  if (previous) {
    selected = list.find((el) =>
      previous.action
        ? el.dataset.act === previous.action
        : previous.name && el.getAttribute('aria-label') === previous.name,
    )
    if (!selected && document.body.dataset.input !== 'touch')
      selected = list[clamp(previous.index, 0, list.length - 1)]
  }
  if (!selected && (controller || document.body.dataset.input === 'keys'))
    selected =
      list.find((el) =>
        el.matches(
          '.resume button:first-child,[data-act="cancel"],.tabrow .active,.roster .active,.mode-card,[data-act="deploy"]',
        ),
      ) ??
      list.find((el) => !el.matches('.round')) ??
      list[0]
  if (selected) focus(selected)
}
export function legend(edit: boolean, tabs: boolean) {
  return `<div class="pad-legend" aria-hidden="true"><span>${xbox('D-pad')} Move</span><span>${xbox('A')} Select</span><span>${xbox('B')} Back</span>${tabs ? `<span>${xbox('LB')}${xbox('RB')} Tabs</span>` : ''}<span>${xbox('RS')} ${edit ? 'Orbit' : 'Scroll'}</span>${edit ? `<span>${xbox('LT')}${xbox('RT')} Point</span>` : ''}</div>`
}
function adjust(el: HTMLElement, direction: number, fast: boolean) {
  if (el instanceof HTMLSelectElement) {
    let i = el.selectedIndex
    for (let n = 0; n < el.options.length; n++) {
      i = (i + direction + el.options.length) % el.options.length
      if (!el.options[i].disabled) break
    }
    if (i !== el.selectedIndex) {
      el.selectedIndex = i
      el.dispatchEvent(new Event('change', { bubbles: true }))
    }
    return true
  }
  if (el instanceof HTMLInputElement && ['range', 'number'].includes(el.type)) {
    const before = el.value
    const step = fast ? 10 : 1
    if (direction < 0) el.stepDown(step)
    else el.stepUp(step)
    if (before !== el.value) el.dispatchEvent(new Event('change', { bubbles: true }))
    return true
  }
  return false
}
function move(root: HTMLElement, dir: Direction, fast = false) {
  const here = active()
  if (!here || !root.contains(here)) {
    focus(slot(root).find((e) => !e.matches('.round')))
    return
  }
  const horizontal = dir === 'left' || dir === 'right'
  const sign = dir === 'up' || dir === 'left' ? -1 : 1
  if (horizontal && adjust(here, sign, fast)) return
  // A settings row is one action even when sliders and switches differ in width.
  if (!horizontal && here.closest('.settings')) {
    const fields = slot($('.preferences', root))
    const fieldIndex = fields.indexOf(here)
    if (dir === 'down' && here.closest('.tabrow')) {
      focus(fields[0])
      return
    }
    if (fieldIndex === 0 && sign < 0) {
      focus($('.tabrow .active', root))
      return
    }
    if (fieldIndex >= 0 && fields[fieldIndex + sign]) {
      focus(fields[fieldIndex + sign])
      return
    }
  }
  const buttons = slot(root)
  const src = here.getBoundingClientRect()
  const x = src.left + src.width / 2,
    y = src.top + src.height / 2
  let next: HTMLElement | undefined,
    best = Infinity
  for (const btn of buttons) {
    if (btn === here) continue
    const dst = btn.getBoundingClientRect()
    const dx = dst.left + dst.width / 2 - x,
      dy = dst.top + dst.height / 2 - y
    const dist = sign * (horizontal ? dx : dy),
      shift = Math.abs(horizontal ? dy : dx)
    if (dist < 5) continue
    // Prefer a shared row/column across irregular grids, then the nearest item.
    const aligned = shift < 0.49 * (horizontal ? src.height + dst.height : src.width + dst.width)
    const metric = dist + shift * (aligned ? 0.54 : 3.3) + (aligned ? 0 : 90)
    if (metric < best) {
      best = metric
      next = btn
    }
  }
  if (!next) next = buttons[(buttons.indexOf(here) + sign + buttons.length) % buttons.length]
  focus(next)
}
export class MenuInput implements PadNavigation {
  constructor(
    private panels: Panels,
    private dispatch: (a: string) => void,
  ) {
    // A panel is an aria-modal dialog over a live canvas. Preserve the
    // browser's normal tab order between controls, wrapping the two ends.
    // An open combobox handles its own dismissal in the capture phase.
    panels.element.addEventListener('keydown', (e) => {
      if (e.key !== 'Tab' || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || !panels.open) return
      const fields = slot(panels.element)
      const here = active()
      if (!fields.length || here !== (e.shiftKey ? fields[0] : fields.at(-1))) return
      e.preventDefault()
      focus(e.shiftKey ? fields.at(-1) : fields[0])
    })
  }
  perform(op: PadOperation, fast = false) {
    const p = this.panels,
      root = p.element,
      el = active()
    if (!p.open) return
    if (chooseWithPad(op)) return
    if (op === 'refresh') {
      restoreFocus(root)
      return
    }
    if (op === 'back' || op === 'start') {
      this.dispatch(op === 'back' ? 'padBack' : 'menu')
      return
    }
    if (op === 'accept') {
      if (!el || !root.contains(el) || !el.matches(selectable)) {
        restoreFocus(root)
        return
      }
      if (!adjust(el, 1, fast)) el.click()
      return
    }
    if (op === 'next' || op === 'prev') {
      const dir = op === 'next' ? 1 : -1
      const tabs = $$('.tabrow button:not(:disabled)', root)
      if (tabs.length) {
        const target =
          tabs[(tabs.findIndex((b) => b.classList.contains('active')) + dir + tabs.length) % tabs.length]
        target.click()
      } else {
        const list = slot(root)
        focus(list[(list.indexOf(el!) + dir + list.length) % list.length])
      }
      return
    }
    if (op === 'zoom') {
      if (p.workshop.active) p.workshop.plan.reset()
      if (p.feed.active) p.feed.camera.reset()
      return
    }
    if (op === 'switch') {
      if (p.feed.active) {
        this.dispatch('camMove:' + (fast ? 1 : -1))
        return
      }
      if (p.workshop.active) {
        const workshop = p.workshop,
          n = workshop.plan.points.length
        if (n) this.dispatch('point:' + ((workshop.focus + (fast ? 1 : -1) + n) % n))
      } else {
        const scroll = $('.scroll', root)
        if (scroll) scroll.scrollTop += (fast ? 1 : -1) * scroll.clientHeight * 0.74
      }
      return
    }
    move(root, op, fast)
  }
  analog(x: number, y: number, delta: number, dt: number) {
    if (scrollChoice(y * dt * 570)) return
    if (this.panels.feed.active) {
      const camera = this.panels.feed.camera
      camera.orbit(x * dt * 340, y * dt * 270)
      if (delta) camera.scale(delta * dt * 740)
      return
    }
    if (this.panels.workshop.active) {
      const plan = this.panels.workshop.plan
      plan.orbit(dt * x * 330, dt * y * 295)
      if (delta) plan.scale(680 * dt * delta)
      return
    }
    if (y || x) {
      const root = this.panels.element
      const el = $('.scroll', root) ?? $('.panel', root)
      if (el) {
        el.scrollTop += y * dt * 650
        el.scrollLeft += x * dt * 530
      }
    }
  }
}
