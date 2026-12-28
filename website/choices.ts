import './choices.css'
import { $$, icon } from './shared'
import type { PadOperation } from '../engine/gamepad'

// A select-only ARIA combobox. Native selects are kept as hidden data sources
// so settings, slot changes and form events always have the same value.
let nextId = 0
let opened: Choice | undefined
const all = new WeakMap<HTMLElement, Choice>()
const keys = [
  'Enter',
  ' ',
  'ArrowDown',
  'ArrowUp',
  'ArrowLeft',
  'ArrowRight',
  'PageDown',
  'PageUp',
  'Home',
  'End',
  'Escape',
  'Tab',
]

class Choice {
  readonly trigger = document.createElement('button')
  readonly popup = document.createElement('div')
  readonly title = document.createElement('span')
  private rows: HTMLElement[] = []
  private cursor = 0
  private buffer = ''
  private stamp = 0
  constructor(readonly select: HTMLSelectElement) {
    const button = this.trigger,
      list = this.popup,
      id = 'choice-' + ++nextId
    button.type = 'button'
    button.className = 'choice'
    button.id = id
    button.setAttribute('role', 'combobox')
    button.setAttribute('aria-haspopup', 'listbox')
    button.setAttribute('aria-expanded', 'false')
    const name = select.getAttribute('aria-label') ?? 'Options'
    button.setAttribute('aria-label', name)
    list.setAttribute('role', 'listbox')
    list.className = 'choice-popup'
    list.id = id + '-list'
    list.setAttribute('aria-label', name)
    button.append(this.title)
    button.insertAdjacentHTML('beforeend', icon('chevron-down', 17))
    select.hidden = true
    select.tabIndex = -1
    const label = select.closest('label')
    if (label) label.htmlFor = button.id
    select.after(button)
    select.addEventListener('change', () => this.refresh())
    all.set(button, this)
    this.refresh()
    button.onclick = () => {
      if (opened === this) this.close(true)
      else this.show()
    }
  }
  refresh() {
    this.title.textContent = this.select.selectedOptions[0]?.textContent || 'Choose'
    this.trigger.disabled = this.select.disabled || !this.select.options.length
  }
  show() {
    if (opened === this || this.trigger.disabled) return
    opened?.close(false)
    opened = this
    this.buffer = ''
    const list = this.popup
    list.replaceChildren()
    this.rows = Array.from(this.select.options, (option, i) => {
      const row = document.createElement('div')
      row.id = list.id + '-' + i
      row.setAttribute('role', 'option')
      row.setAttribute('aria-selected', String(option.selected))
      if (option.disabled) row.setAttribute('aria-disabled', 'true')
      row.textContent = option.label
      row.insertAdjacentHTML('beforeend', icon('check', 17))
      row.onpointermove = (e) => {
        if (e.pointerType === 'mouse' && !option.disabled) this.highlight(i, false)
      }
      row.onpointerdown = (e) => {
        if (e.pointerType === 'mouse') e.preventDefault()
      }
      row.onclick = () => this.commit(i)
      list.append(row)
      return row
    })
    this.trigger.setAttribute('aria-expanded', 'true')
    this.trigger.setAttribute('aria-controls', list.id)
    this.trigger.focus({ preventScroll: true })
    ;(this.trigger.closest('dialog') ?? document.body).append(list)
    this.layout()
    this.highlight(Math.max(0, this.select.selectedIndex))
  }
  layout() {
    if (!this.trigger.isConnected) {
      this.close(false)
      return
    }
    const r = this.trigger.getBoundingClientRect(),
      l = this.popup
    const width = window.visualViewport?.width || innerWidth,
      height = window.visualViewport?.height || innerHeight
    const start = window.visualViewport?.offsetLeft || 0,
      top = window.visualViewport?.offsetTop || 0
    if (r.bottom < top || r.top > height + top) {
      this.close(false)
      return
    }
    const max = width - 24
    const available = Math.max(0, height + top - r.bottom - 18),
      above = Math.max(0, r.top - top - 18)
    l.style.minWidth = Math.min(max, Math.max(r.width, 176)) + 'px'
    l.style.maxWidth = max + 'px'
    const up = available < Math.min(l.scrollHeight + 2, 294) && above > available
    const limit = Math.max(64, Math.min(height * 0.58, 330, up ? above : available))
    l.style.maxHeight = limit + 'px'
    l.style.left =
      Math.max(start + 12, Math.min(r.right - l.offsetWidth, start + width - l.offsetWidth - 12)) + 'px'
    l.style.top = Math.max(top + 8, up ? r.top - 7 - l.offsetHeight : r.bottom + 7) + 'px'
    l.classList.toggle('above', up)
  }
  highlight(i: number, scroll = true) {
    const row = this.rows[i]
    if (!row || this.select.options[i].disabled) return
    this.rows[this.cursor]?.classList.remove('highlight')
    row.classList.add('highlight')
    this.cursor = i
    this.trigger.setAttribute('aria-activedescendant', row.id)
    if (scroll) {
      const l = this.popup
      if (row.offsetTop < l.scrollTop + 5) l.scrollTop = row.offsetTop - 5
      if (row.offsetTop + row.offsetHeight > l.scrollTop + l.clientHeight - 5)
        l.scrollTop = row.offsetTop + row.offsetHeight - l.clientHeight + 5
    }
  }
  move(by: number) {
    const len = this.rows.length
    for (let n = 0; n < len; n++) {
      const next = (this.cursor + by + n * Math.sign(by) + len * 10) % len
      if (!this.select.options[next].disabled) {
        this.highlight(next)
        return
      }
    }
  }
  commit(i = this.cursor) {
    if (!this.select.options[i] || this.select.options[i].disabled) return
    const changed = i !== this.select.selectedIndex
    this.select.selectedIndex = i
    this.refresh()
    this.close(true)
    if (changed) {
      this.select.dispatchEvent(new Event('input', { bubbles: true }))
      this.select.dispatchEvent(new Event('change', { bubbles: true }))
    }
  }
  close(restore: boolean) {
    if (opened === this) opened = undefined
    this.trigger.setAttribute('aria-expanded', 'false')
    this.trigger.removeAttribute('aria-controls')
    this.trigger.removeAttribute('aria-activedescendant')
    this.popup.remove()
    if (restore) this.trigger.focus({ preventScroll: true })
  }
  key(e: KeyboardEvent) {
    const key = e.key
    if (key === 'Tab') {
      this.close(false)
      return
    }
    if (key === 'Escape' && opened !== this) return
    if (!keys.includes(key) && key.length !== 1) return
    e.preventDefault()
    e.stopImmediatePropagation()
    if (key === 'Escape') {
      this.close(true)
      return
    }
    if (key === 'Enter' || key === ' ') {
      if (opened === this) this.commit()
      else this.show()
      return
    }
    const fresh = opened !== this
    if (fresh) this.show()
    if (key === 'Home') this.highlight(0)
    else if (key === 'End') this.highlight(this.rows.length - 1)
    else if (key === 'PageUp' || key === 'PageDown') this.move(key === 'PageUp' ? -5 : 5)
    else if (key.startsWith('Arrow')) {
      if (!fresh) this.move(key === 'ArrowDown' || key === 'ArrowRight' ? 1 : -1)
    } else {
      const now = performance.now()
      this.buffer = (now - this.stamp < 700 ? this.buffer : '') + key.toLocaleLowerCase()
      this.stamp = now
      const matches = (prefix: string) =>
        this.rows.findIndex(
          (row, i) =>
            !this.select.options[i].disabled && row.textContent?.trim().toLowerCase().startsWith(prefix),
        )
      let found = matches(this.buffer)
      if (found < 0) {
        this.buffer = key.toLowerCase()
        found = matches(this.buffer)
      }
      if (found >= 0) this.highlight(found)
    }
  }
}
export function enhanceChoices(root: ParentNode = document) {
  for (const s of $$<HTMLSelectElement>('select:not([hidden])', root)) new Choice(s)
}
export function dismissChoice() {
  opened?.close(false)
}
export function chooseWithPad(op: PadOperation) {
  if (!opened) return false
  if (op === 'accept') opened.commit()
  else if (op === 'back' || op === 'start') opened.close(true)
  else if (op === 'up' || op === 'left' || op === 'prev') opened.move(-1)
  else if (op === 'down' || op === 'right' || op === 'next') opened.move(1)
  return true
}
export function scrollChoice(value: number) {
  if (!opened) return false
  opened.popup.scrollTop += value
  return true
}
window.addEventListener(
  'keydown',
  (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return
    const control = opened ?? all.get(e.target as HTMLElement)
    if (control) control.key(e)
  },
  true,
)
document.addEventListener(
  'pointerdown',
  (e) => {
    const target = e.target as Node
    if (opened && !opened.popup.contains(target) && !opened.trigger.contains(target)) opened.close(false)
  },
  true,
)
document.addEventListener('focusin', (e) => {
  if (opened && e.target !== opened.trigger && !opened.popup.contains(e.target as Node)) opened.close(false)
})
document.addEventListener(
  'scroll',
  (e) => {
    if (opened && e.target !== opened.popup) opened.layout()
  },
  true,
)
window.addEventListener('resize', () => opened?.layout())
window.visualViewport?.addEventListener('resize', () => opened?.layout())
