import { type Action, pretty, type Options } from '../../engine/input'
import { padLabel } from '../../engine/gamepad'
import { escapeText, icon } from '../../website/shared'

const directions = ['Up', 'Right', 'Down', 'Left']
export function xbox(label: string): string {
  if (label.includes('/')) return label.split('/').map(xbox).join('<small>/</small>')
  if (label.includes('+')) return label.split('+').map(xbox).join('<small>+</small>')
  if (directions.includes(label) || label === 'D-pad') {
    const angle = directions.indexOf(label) * 90
    return `<span aria-label="D-pad ${label === 'D-pad' ? '' : label}" class="xbox hat"><svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" style="transform:rotate(${angle}deg)"><path d="M8 1h8v7h7v8h-7v7H8v-7H1V8h7Z" fill="${angle < 0 ? '#e4f0ff' : '#6b83a4'}" stroke="#d6e5ff" stroke-width="1.3"/>${angle >= 0 ? '<path d="M9 2h6v8H9Z" fill="#ffe079"/><path d="m12 3 2.5 4h-5Z" fill="#413519"/>' : ''}</svg></span>`
  }
  const name = escapeText(label)
  if (label === 'Menu' || label === 'View')
    return `<span class="xbox system" aria-label="${name}">${icon(label === 'Menu' ? 'menu' : 'copy', 14)}</span>`
  const shape =
    label.length === 1 ? 'face' : label.endsWith('S') ? 'stick' : label.endsWith('T') ? 'trigger' : 'bumper'
  return `<span class="xbox ${shape} x-${name}" aria-label="${name}">${name}</span>`
}
export function key(name: string) {
  return '<kbd>' + escapeText(name) + '</kbd>'
}
export function control(o: Options, name: Action) {
  const label: Partial<Record<Action, string>> = {
    couriers: 'Couriers',
    upgrades: 'Upgrades',
    map: 'Map',
    build: 'Build',
    network: 'Network',
    grapple: 'Grapple',
    flight: 'Fly',
    dash: 'Dash',
    jump: 'Jump',
    sprint: 'Sprint',
    dive: 'Dive',
    launch: 'Launch',
    blink: 'Blink',
    reverse: 'Reverse gravity',
  }
  return `<span class="touch-only legend-word">${label[name] ?? name}</span><span class="key-help">${key(pretty(o.keys[name]))}</span><span class="pad-help">${xbox(padLabel(name))}</span>`
}
export function controllerMap() {
  const line = (label: string, text: string) => `<div class="bind">${xbox(label)}<span>${text}</span></div>`
  return `<div class="pad-guide">
  <section><h3>Movement</h3>
   ${line('LS', 'Move · click to center camera') + line('RS', 'Look · click for Network') + line('A', 'Jump · hold to glide') + line('B', 'Air dash') + line('X', 'Grapple') + line('Y', 'Upgrades')}
  </section>
  <section><h3>Traversal</h3>
   ${line('LB', 'Sprint') + line('RB', 'Slide or dive') + line('LT', 'Powered flight') + line('RT', 'Blink') + line('Right', 'Launch') + line('LB+Right', 'Reverse gravity')}
  </section>
  <section><h3>Skyways</h3>
   ${line('Up', 'Couriers') + line('Down', 'Build') + line('Left', 'Retry · rerun last delivery') + line('View', 'Map') + line('Menu', 'Pause or resume')}
  </section>
  <section><h3>Menus and editor</h3>
   ${line('D-pad', 'Navigate · change values') + line('A', 'Choose') + line('B', 'Back') + line('LB/RB', 'Previous or next tab') + line('RS', 'Scroll · orbit in editor') + line('LT/RT', 'Previous or next point')}
  </section></div>`
}
