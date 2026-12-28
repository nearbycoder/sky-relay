import { format } from '../../engine/core'
import { Inspection } from '../../engine/rendering/inspection'
import type { Options } from '../../engine/input'
import type { Viewport } from '../../engine/rendering/renderer'
import type { Session } from '../session'
import { couriers } from '../automation/network'
import { resources } from '../state'
import { $, asset, icon } from '../../website/shared'
import { getRoute } from '../../worlds/routes'
import { opt } from './widgets'
import { currency, round } from './hud'
import { xbox } from './button'

export class CourierCamera {
  camera: Inspection
  from = 'network'
  private fingers = new Map<number, { x: number; y: number }>()
  get active() {
    return this.camera.active
  }
  constructor(
    private g: Session,
    view: Viewport,
    private o: Options,
  ) {
    const camera = (this.camera = new Inspection(g, view))
    const root = $('#screen')
    root.addEventListener('pointerdown', (e) => {
      if (!this.active || !(e.target as HTMLElement).matches('.delivery-camera')) return
      root.setPointerCapture(e.pointerId)
      this.fingers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    })
    const gap = () => {
      const [a, b] = this.fingers.values()
      return a && b ? Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)) : 1
    }
    root.addEventListener('pointermove', (e) => {
      const finger = this.fingers.get(e.pointerId)
      if (!this.active || !finger) return
      const prev = gap()
      if (this.fingers.size === 1) camera.orbit(e.clientX - finger.x, e.clientY - finger.y)
      finger.x = e.clientX
      finger.y = e.clientY
      if (this.fingers.size === 2) camera.scale(Math.log(prev / gap()) * 780)
    })
    root.addEventListener('lostpointercapture', (e) => this.fingers.delete(e.pointerId))
    root.addEventListener(
      'wheel',
      (e) => {
        if (!this.active || (e.target as HTMLElement).closest('.choice-popup')) return
        e.preventDefault()
        camera.scale(e.deltaY)
      },
      { passive: false },
    )
  }
  close() {
    this.fingers.clear()
    this.camera.close()
  }
  get total() {
    const { id, type } = this.camera.selection
    return this.g.state.lines[id].fleet[type]
  }
  content() {
    const cam = this.camera,
      { id, type, index, solo } = cam.selection
    const lines = cam.routes,
      models = cam.models(id)
    const r = getRoute(id),
      perf = cam.info,
      label = couriers[type].name
    const chooser = (group: string, names: number[], value: number, get: (n: number) => string) =>
      names.length > 1
        ? `<select data-camera="${group}" aria-label="${group}">${names.map((n) => opt(n, get(n), n === value)).join('')}</select>`
        : `<strong>${get(value)}</strong>`
    return `<i id="pod-mark" aria-hidden="true">${icon('chevron-down', 26)}</i>
     <header class="cam-corner">
       <div class="cam-plate feed-name"><span class="label"><i></i> Courier cam</span>
       ${chooser('Delivery route', lines, id, (n) => getRoute(n).name)}</div>
       <div class="cam-actions">
        <button aria-pressed="${solo}" aria-label="Solo" title="Show only this courier" data-act="camSolo">${icon('target')}<span>Solo</span></button>
        <button aria-pressed="${cam.wide}" aria-label="Wide" title="Wide view" data-act="camWide">${icon('expand')}<span>Wide</span></button>
        ${round('camBack', 'Return to ' + (this.from === 'network' ? 'Network' : 'Couriers'), 'x', 24)}
       </div>
     </header>
     <footer class="cam-bottom">
       <div class="cam-plate cam-details">
         <div class="unit-portrait"><img alt="" src="${asset('art/unit-' + (type + 2) + '.webp')}"></div>
         <div class="unit-model">
          ${chooser('Courier model', models, type, (n) => couriers[n].name)}
          <span class="unit-profit" title="${resources[r.resource]} per delivery">${currency(r.resource, 17)} ${format(perf.payload, this.o.notation)} per trip</span>
         </div>
         <div class="cycle-strip"><div class="spread"><strong id="cam-stage">Outbound</strong><b>${perf.cycle.toFixed(2)} s</b></div>
          <div class="loop-track"><i style="left:${100 * (1 - perf.recall / perf.cycle)}%"></i><div id="cam-progress"></div></div>
         </div>
         <div class="unit-id ${this.total >= 10000 ? 'large-fleet' : ''}" aria-label="${label} number">
           <button data-act="camMove:-1" aria-label="Previous courier" ${this.total === 1 ? 'disabled' : ''}>${icon('chevron-left')}</button>
           <div>
             <span class="label">Courier</span>
             <b><span id="cam-number">${index + 1}</span><span class="crew-total"> / ${this.total}</span></b>
             ${this.total > 1 ? `<input class="unit-slider" data-camera="Courier" aria-label="Courier number" type="range" min="1" max="${this.total}" value="${index + 1}">` : ''}
           </div>
           <button data-act="camMove:1" aria-label="Next courier" ${this.total === 1 ? 'disabled' : ''}>${icon('chevron-right')}</button>
         </div>
       </div>
       <div class="cam-guide"><span class="key-help">Drag to orbit　·　Scroll to zoom　·　Esc to return</span>
        <span class="touch-only">Drag to orbit　·　Pinch to zoom</span>
        <span class="pad-help">${xbox('RS')} Orbit　${xbox('LT')}${xbox('RT')} Courier　${xbox('B')} Back</span></div>
     </footer>`
  }
  chooseUnit(index: number) {
    this.camera.change(index)
    const next = String(this.camera.selection.index + 1)
    $('#cam-number').textContent = next
    const range = $<HTMLInputElement>('.unit-slider')
    if (range) range.value = next
  }
  select(el: HTMLSelectElement | HTMLInputElement) {
    const value = Number(el.value)
    switch (el.dataset.camera) {
      case 'Delivery route':
        return this.camera.open(value)
      case 'Courier model':
        return this.camera.open(this.camera.selection.id, value)
      case 'Courier':
        this.chooseUnit(value - 1)
        break
    }
    return false
  }
  tick(dt: number) {
    const { phase, at } = this.camera.tick(dt),
      { cycle, recall } = this.camera.info
    const mark = $('#pod-mark')
    mark.hidden = !at.visible
    if (at.visible) mark.style.transform = 'translate3d(' + at.x + 'px,' + at.y + 'px,0)'
    $('#cam-progress').style.transform = 'scaleX(' + phase / cycle + ')'
    const stage = $('#cam-stage')
    const name = phase > cycle - recall ? 'Returning' : 'Outbound'
    if (stage.textContent !== name) stage.textContent = name
  }
}
