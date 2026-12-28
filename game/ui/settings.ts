import { defaults, pretty, type Options, type Action } from '../../engine/input'
import { localGet, localSet } from '../saves/storage'
import { icon } from '../../website/shared'
import { btn, notice, tabs, opt, fact } from './widgets'
import { key, controllerMap } from './button'
import type { Viewport } from '../../engine/rendering/renderer'
import { clamp } from '../../engine/core'
export const optionLists = {
  quality: ['Low', 'Balanced', 'High'],
  backend: ['Auto', 'WebGPU', 'WebGL 2'],
  notation: ['Compact', 'Scientific', 'Engineering'],
}
export const limits = {
  fov: [46, 85, 1],
  distance: [5, 13, 0.1],
  cap: [0, 35, 1],
  music: [0, 1, 0.01],
  effects: [0, 1, 0.01],
  look: [0.2, 2.8, 0.01],
  padLook: [0.3, 2.5, 0.05],
  deadZone: [0.03, 0.4, 0.01],
  touchSize: [0.8, 1.2, 0.05],
}
export function setOption(o: Options, k: string, value: unknown) {
  if (!Object.hasOwn(o, k) || k === 'keys') return false
  if (Object.hasOwn(optionLists, k)) {
    if (!(optionLists[k as keyof typeof optionLists] as string[]).includes(String(value))) return false
  } else if (Object.hasOwn(limits, k)) {
    const [min, max] = limits[k as keyof typeof limits]
    if (!Number.isFinite(Number(value))) return false
    value = clamp(Number(value), min, max)
  } else if (typeof value !== 'boolean') return false
  Object.assign(o, { [k]: value })
  return true
}
export function loadOptions() {
  const o = defaults()
  try {
    const data = JSON.parse(localGet('settings') || '{}')
    for (const [k, v] of Object.entries(data)) setOption(o, k, v)
    const keys = Object.keys(o.keys) as Action[]
    if (
      data.keys &&
      new Set(keys.map((k) => data.keys[k])).size === keys.length &&
      keys.every((k) => /^[A-Za-z0-9]{1,30}$/.test(data.keys[k]))
    ) {
      for (const k of keys) o.keys[k] = data.keys[k]
    }
  } catch {}
  return o
}
export function saveOptions(o: Options) {
  localSet('settings', JSON.stringify(o))
}
const names: Partial<Record<Action, string>> = {
  dive: 'Slide / ground pound',
  grapple: 'Grapple',
  blink: 'Blink',
  flight: 'Powered flight',
  reverse: 'Reverse gravity',
  launch: 'Launch',
  hide: 'Minimal HUD',
  recenter: 'Center camera',
  restart: 'Return to station',
  menu: 'Menu',
  network: 'Production',
}
const readout = (k: string, n: number) =>
  ['music', 'effects', 'deadZone', 'touchSize'].includes(k)
    ? Math.round(100 * n) + '%'
    : k === 'fov'
      ? n + '°'
      : k === 'distance'
        ? n.toFixed(1) + ' m'
        : k === 'cap'
          ? n
            ? n + ' m/s'
            : 'Off'
          : n.toFixed(2) + '×'
export class Settings {
  tab = 'Display'
  capture?: Action
  constructor(
    private o: Options,
    private view: Viewport,
  ) {}
  map(k: Action, code: string) {
    const keys = this.o.keys
    if (
      !Object.hasOwn(keys, k) ||
      !/^[a-zA-Z0-9]+$/.test(code) ||
      code.startsWith('Arrow') ||
      ['Tab', 'Enter', 'MetaLeft', 'MetaRight', 'AltLeft', 'AltRight', 'F5', 'F12'].includes(code)
    )
      return false
    const existing = (Object.keys(keys) as Action[]).find((a) => keys[a] === code)
    if (existing) keys[existing] = keys[k]
    keys[k] = code
    return true
  }
  update(k: string, v: unknown) {
    if (!setOption(this.o, k, v)) return false
    if (k === 'quality' || k === 'adaptive') this.view.resize()
    if (k === 'distance') this.view.radius = this.o.distance
    const hint = document.getElementById('range-' + k)
    if (hint) hint.textContent = readout(k, Number(v))
    return true
  }
  content() {
    const o = this.o,
      tab = this.tab
    const slider = (k: keyof typeof limits, title: string) => {
      const [a, b, step] = limits[k]
      return fact(
        title,
        `<div class="row range"><input type="range" aria-label="${title}" data-option="${k}" min="${a}" max="${b}" step="${step}" value="${o[k]}"><b id="range-${k}">${readout(k, o[k])}</b></div>`,
      )
    }
    const toggle = (k: keyof Options, name: string) =>
      fact(
        name,
        `<button role="switch" aria-label="${name}" aria-checked="${o[k]}" class="switch" data-act="toggle:${k}"><i></i></button>`,
      )
    const choices = (k: keyof typeof optionLists, name: string) =>
      fact(
        name,
        `<select aria-label="${name}" data-option="${k}">${optionLists[k].map((option) => opt(option, option, o[k] === option)).join('')}</select>`,
      )
    let body = ''
    if (tab === 'Display')
      body =
        choices('quality', 'Graphics') +
        choices('backend', 'Renderer') +
        toggle('adaptive', 'Adaptive resolution') +
        notice(
          'Running on ' +
            this.view.backend +
            '. Reload to switch renderers. Adaptive resolution reduces 3D detail during sustained slowdown. High adds contact shadows, volumetric fog, bloom and reflections.',
          'monitor',
        ) +
        slider('fov', 'Field of view') +
        slider('distance', 'Camera distance') +
        toggle('motion', 'Speed effects and flashes') +
        toggle('trails', 'Courier paths') +
        toggle('fps', 'Performance overlay') +
        fact(
          'Fullscreen',
          btn('fullscreen', document.fullscreenElement ? 'Exit' : 'Enter', 'sm ghost', false, 'maximize'),
        )
    if (tab === 'Play')
      body =
        slider('cap', 'Speed limit') +
        slider('look', 'Look sensitivity') +
        toggle('invert', 'Invert vertical look') +
        toggle('assist', 'Follow bends') +
        toggle('minimal', 'Minimal HUD') +
        toggle('hints', 'Show control hints') +
        choices('notation', 'Number format') +
        notice(
          'The speed limit affects walking and sprinting. Dash and launch pads keep their full range. Follow bends gently steers the camera toward the next landing.',
          'wind',
        )
    if (tab === 'Audio')
      body =
        toggle('sound', 'Sound') +
        slider('music', 'Adaptive music') +
        slider('effects', 'Sound effects') +
        notice('The soundtrack changes as you train couriers and bring new districts online.', 'music-2')
    if (tab === 'Keys')
      body =
        notice(
          'Choose an action, then press a key. Reusing a key swaps the two bindings. Escape cancels. Drag to rotate, right-click to dash, middle-click to center the camera and scroll to zoom. Arrow keys also rotate the camera.',
          'keyboard',
        ) +
        '<div class="formgrid">' +
        (Object.keys(o.keys) as Action[])
          .map((a) =>
            fact(
              names[a] || a,
              btn('bind:' + a, this.capture === a ? 'Press a key' : key(pretty(o.keys[a])), 'sm ghost'),
            ),
          )
          .join('') +
        '</div>' +
        '<div class="row wrap">' +
        btn('resetKeys', 'Reset bindings', 'sm ghost', false, 'rotate-ccw') +
        '</div>'
    if (tab === 'Gamepad')
      body =
        notice(
          'Xbox layout · Press a button or move a stick. The prompts switch automatically. Hold X to adjust a value ten steps at once.',
          'gamepad-2',
        ) +
        slider('padLook', 'Stick sensitivity') +
        slider('deadZone', 'Stick dead zone') +
        toggle('rumble', 'Vibration where supported') +
        controllerMap()
    if (tab === 'Touch')
      body =
        notice(
          'Use a thumb to move and a second finger to look around. Pinch the sky to zoom. Hold the gold arrow for a higher jump.',
          'mouse-pointer-click',
        ) +
        slider('touchSize', 'Button size') +
        toggle('touchSprint', 'Sprint at full tilt') +
        toggle('leftHanded', 'Swap movement and action sides') +
        notice(
          'Aiming, moving and jumping work together. New abilities appear as you unlock them. The circular arrow retries a route. The target centers the camera.',
          'footprints',
        ) +
        '<div class="formgrid">' +
        [
          ['arrow-up', 'Jump or glide'],
          ['fast-forward', 'Dash'],
          ['cable', 'Grapple'],
          ['footprints', 'Sprint'],
          ['wind', 'Flight'],
          ['zap', 'Blink'],
          ['globe-2', 'Reverse gravity'],
          ['arrow-down-to-line', 'Slide or dive'],
          ['rocket', 'Launch'],
        ]
          .map(([ic, label]) => fact(label, icon(ic)))
          .join('') +
        '</div>'
    return (
      tabs(['Display', 'Play', 'Audio', 'Keys', 'Gamepad', 'Touch'], tab, 'optionTab') +
      '<div class="scroll preferences">' +
      body +
      '</div>'
    )
  }
}
