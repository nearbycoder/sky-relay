import { type Session } from '../session'
import { format, fmtTime, log } from '../../engine/core'
import { sectors } from '../../worlds/climate'
import { getRoute, ENDLESS, DAILY } from '../../worlds/routes'
import { lane, junction } from '../../worlds/topology'
import { relic, relics, groves } from '../../worlds/hollows'
import { ascension, achievements, bestCount, gate, routesIn } from '../progression'
import { observatories } from '../../worlds/observatories'
import { orbitCost } from '../modes'
import { resources, population, level } from '../state'
import { icon, asset } from '../../website/shared'
import { type Options } from '../../engine/input'
import { btn, cost, empty, notice, stats, tabs } from './widgets'
import { duration } from '../saves/offline'

const tint = (n: number) => '#' + n.toString(16).padStart(6, '0')
export class Atlas {
  district = 0
  destination = 0
  filter = 'Overview'
  constructor(
    private g: Session,
    private o: Options,
  ) {}
  reset() {
    const r = this.g.route
    this.district = r.id >= ENDLESS ? 8 : r.sector
    this.destination = r.id
  }
  select(index: number) {
    this.district = index
    const s = this.g.state
    this.destination =
      index === 8
        ? (s.opened.filter((id) => id >= ENDLESS).at(-1) ?? ENDLESS)
        : Math.floor(s.route / 10) === index
          ? s.route
          : (s.opened.filter((id) => Math.floor(id / 10) === index).at(-1) ?? index * 10)
  }
  map() {
    const s = this.g.state,
      o = this.o,
      i = this.district,
      here = this.destination
    const ids =
      i === 8 ? s.opened.filter((id) => id >= ENDLESS) : Array.from({ length: 10 }, (_, k) => 10 * i + k)
    const unlocked = s.opened.includes(i * 10) || i === 8
    const strip =
      sectors
        .map((area, n) => {
          const open = s.opened.includes(n * 10)
          const active = i === n
          return `<button style="--hue:${tint(area.accent)}" data-act="sector:${n}" class="zone ${active ? 'selected' : ''}"><span class="pin">${icon(open ? 'map-pin' : 'lock', 17)}</span><span>${area.name}<small>${open ? routesIn(s, n) + ' / 10 online' : 'Offline'}</small></span></button>`
        })
        .join('') +
      (s.opened.some((id) => id >= ENDLESS)
        ? btn(
            'sector:8',
            s.route >= DAILY ? 'Dispatch' : 'Deep orbit',
            'sm ' + (i === 8 ? '' : 'ghost'),
            false,
            'orbit',
          )
        : '')
    let detail = ''
    if (i === 8) {
      detail =
        `<div class="space"><span class="label">Outer sky</span><h2>${s.mode === 'Custom' || s.mode === 'Daily Network' ? s.mode : 'Deep orbit'}</h2><p>Follow the beacon to the next station. Each new orbit requires more throughput.</p></div>` +
        ids
          .slice(-40)
          .reverse()
          .map(
            (id) =>
              `<article class="line spread"><div><h3>${getRoute(id).name}</h3><p>${id < DAILY ? 'Output goal ' + format(orbitCost(id), o.notation) + '/s' : getRoute(id).brief}</p></div>${btn('travel:' + id, 'Travel', 'sm')}</article>`,
          )
          .join('')
    } else {
      const area = sectors[i]
      const photo = `<div class="region" style="--hue:${tint(area.accent)};background-image:linear-gradient(90deg,#081b35e0,#06152a76),url(${asset('art/world-' + i + '.webp')})"><span class="label">${unlocked ? 'Connected' : 'Quiet'} · District ${i + 1}</span><h2>${area.name}</h2><p>${area.story}</p></div>`
      if (!unlocked) {
        if (!i || !this.g.continuous || s.mode === 'Endless') {
          detail =
            photo + empty('lock', 'Outside this dispatch', 'Start a Campaign save to explore every district.')
        } else {
          const q = gate(s, i)
          const current = s.opened.includes((i - 1) * 10)
          detail =
            photo +
            `<article class="line"><h3>Power the crossing</h3><p>Restore the tower in ${sectors[i - 1].name} to bring this skyway online. Your earnings stay in the bank.</p>
      ${stats([
        ['Paths', q.complete + ' / ' + q.need],
        ['Couriers', population(s) + ' / ' + q.crews],
        [
          resources[q.type] + ' earned',
          format(s.earned[q.type], o.notation) + ' / ' + format(q.funds, o.notation),
        ],
      ])}
      ${btn('restore:' + i, 'Restore crossing', '', !current || !q.valid, 'zap')}</article>`
        }
      } else {
        const r = getRoute(here),
          l = s.lines[here],
          visited = s.opened.includes(here)
        let depth = 0
        const origin: Record<number, number> = {}
        for (const id of ids) {
          const k = junction(id)
          if (origin[k] === undefined) {
            const path = getRoute(id)
            origin[k] = depth
            depth -= path.blocks[path.finish].at[2]
          }
        }
        const sx = (x: number) => 250 + x * 2.09
        const tracks = ids
          .map((id) => {
            const a = getRoute(id),
              k = junction(id)
            const pts = a.blocks
              .slice(0, a.finish + 1)
              .map((b) => [sx(b.at[0]), 17 + ((origin[k] - b.at[2]) / depth) * 334])
            return `<polyline points="${pts.map((v) => v.join(',')).join(' ')}" fill="none" stroke="${id === here ? '#ffca31' : s.lines[id] ? '#46f4d2' : s.opened.includes(id) ? '#85baff' : '#446080'}" stroke-width="${id === here ? 5 : 3}" ${s.opened.includes(id) ? '' : 'stroke-dasharray="4 5"'}/><circle cx="250" cy="${pts[0][1]}" r="4" fill="#edffff"/>`
          })
          .join('')
        const names = ids
          .map((id) => {
            const a = getRoute(id),
              k = junction(id) % 6,
              left = lane(id) < 0 || k === 0
            const known = s.opened.includes(id)
            const t = 17 + ((origin[junction(id)] - a.blocks[a.finish].at[2] / 2) / depth) * 334
            return `<button data-act="destination:${id}" class="place ${left ? 'west' : 'east'} ${id === here ? 'picked' : ''} ${known ? 'known' : ''}" style="top:${t / 3.68}%">${icon(s.lines[id] ? 'check' : known ? 'flag' : 'lock', 14)}<span>${a.name}</span></button>`
          })
          .join('')
        detail =
          photo +
          `<div class="chartmap"><svg viewBox="0 0 500 368" preserveAspectRatio="none" aria-hidden="true">${tracks}<circle cx="250" cy="351" r="5" fill="#edffff"/></svg>${names}</div>
     <div class="spread launch"><div><h3>${r.name} ${s.discoveries.includes(here) ? icon('sparkles', 16) : ''}</h3><p>${visited ? r.brief : 'Follow the skyway to discover this junction.'}</p>
      <div class="row"><small>${l ? 'Best ' + fmtTime(l.best.seconds) : 'Par ' + fmtTime(r.par)}</small>${cost(log(r.pay), r.resource, o)}<small>${l ? format(this.g.production.byLine[here], o.notation) + '/s' : 'base pay'}</small></div></div>
     ${btn('travel:' + here, here === s.route ? 'Return to start' : 'Fast travel', '', !visited, 'compass')}</div>`
      }
    }
    return `<div class="scroll atlas"><div class="districts">${strip}</div><div class="details">${detail}</div></div>`
  }
  journal() {
    const s = this.g.state,
      which = this.filter,
      o = this.o
    let body = ''
    if (which === 'Overview') {
      const history = s.history.length
      const pay = ascension(this.g.core, s)
      const variants = [
        'Normal gravity',
        'Triple Matter on courier routes',
        'Low gravity and 5× shortcut loads',
      ]
      const keep = [
        'Cores, hardware, observatory upgrades, awards and permanent skills',
        level(s, 'boots') || s.orbits ? 'Sprint and Double jump' : '',
        s.mode === 'Campaign' && level(s, 'archive')
          ? 'First line and ' + level(s, 'archive') * 2 + ' Runners'
          : '',
        level(s, 'headstart') ? 'Seed capital' : '',
      ].filter(Boolean)
      body =
        stats([
          ['Routes', Object.keys(s.lines).length],
          ['Under par', bestCount(s)],
          ['Time in motion', duration(s.seconds)],
          ['Hidden upgrades', s.discoveries.length + ' / 80'],
        ]) +
        `<div class="line"><div class="spread"><div><span class="label">Ascension ${history + 1}</span><h3>Send the light home</h3></div>${cost(log(pay), 4, o)}</div>
    <p>Reach four districts and earn 100K Energy to ascend. Each Ascension triples all future deliveries. Find more beacons and finish under par for extra Cores.</p>
    <p><b>Kept</b> · ${keep.join(' · ')}</p><p><b>Reset</b> · The four local currencies, map, lines, buildings, caches and standard upgrades.</p>
    <p><b>Current orbit</b> · ${variants[s.variant]}<br><b>Next orbit</b> · ${variants[(s.variant + 1) % 3]}</p>
    <div class="row wrap">${btn('ascend', 'Ascend', '', !pay, 'sparkles') + btn('legacy', 'Core upgrades', 'ghost', false, 'infinite')}</div></div>
    <div class="line"><span class="label">Rekindling · ${s.orbits}</span><h3>Light another sun</h3>
      <p>Deliver Homeward and complete ${3 * (1 + s.orbits)} Ascensions. Reset the same local progress, including any archived route. Keep your Ascension history, Cores, hardware, awards and permanent skills. Every new sun multiplies all output by 20 and grants Dash, memory, survey, Sprint, Double jump and 3,200 extra starting Energy.</p>
      ${btn('rekindle', 'Rekindle', 'ghost', !s.done || history < 3 * (1 + s.orbits) || s.mode !== 'Campaign', 'sun')}</div>`
      if (s.history.length)
        body +=
          '<h3 class="subhead">Ascension log</h3>' +
          s.history
            .slice(-10)
            .reverse()
            .map(
              (h) =>
                `<div class="line spread"><span>${new Date(h.time).toLocaleDateString()}</span><small>${h.routes} paths</small>${cost(log(h.cores), 4, o)}</div>`,
            )
            .join('')
    } else if (which === 'Hardware') {
      body =
        notice(
          'Follow the outlying diamonds. Small paths lead to workshops hidden among cliffs and machines. Each find adds a permanent rank, even across Ascensions.',
          'sparkles',
        ) +
        '<div class="skillgrid">' +
        relics
          .map(([name, symbol, note], id) => {
            const count = relic(s, id)
            return `<div class="skill ${count ? 'bought' : ''}"><div class="row"><span class="badge">${icon(count ? symbol : 'lock', 21)}</span><div><small>${groves[Math.floor(id / 2)]} · ${count}/5</small><h3>${count ? name : 'Undiscovered'}</h3></div></div><p>${count ? note : 'Explore ' + sectors[Math.floor(id / 2)].name + '.'}</p></div>`
          })
          .join('') +
        '</div>'
      body +=
        '<h3 class="subhead">Observatories · ' +
        s.observatories.length +
        ' / 8</h3>' +
        notice(
          'At the last workshop in each district, look up. Climb the winding path to claim a permanent upgrade. The roof pad sends you back to the main switch.',
          'radio-tower',
        ) +
        '<div class="skillgrid">' +
        observatories
          .map(([place, title, detail, symbol], id) => {
            const found = s.observatories.includes(id),
              source = getRoute(id * 10 + 9)
            return (
              '<div class="skill ' +
              (found ? 'bought' : '') +
              '"><div class="row"><span class="badge">' +
              icon(found ? symbol : 'lock', 21) +
              '</span><div><small>' +
              place +
              '</small><h3>' +
              (found ? title : source.name) +
              '</h3></div></div><p>' +
              (found ? detail : 'Search the workshop in ' + sectors[id].name + '.') +
              '</p></div>'
            )
          })
          .join('') +
        '</div>'
    } else {
      const a = achievements(s)
      body =
        notice(
          s.mode === 'Sandbox'
            ? 'Awards are disabled in Sandbox.'
            : s.medals.length + ' of ' + a.length + ' achievements earned. Awards survive Ascension.',
          'medal',
        ) +
        '<div class="skillgrid">' +
        a
          .sort((a, b) => +s.medals.includes(b.key) - +s.medals.includes(a.key))
          .map((m) => {
            const on = s.medals.includes(m.key)
            return `<article class="skill ${on ? 'bought' : ''}"><div class="row"><span class="badge">${icon(on ? 'medal' : 'lock', 22)}</span><h3>${m.name}</h3></div><p>${m.note}</p></article>`
          })
          .join('') +
        '</div>'
    }
    return (
      tabs(['Overview', 'Hardware', 'Achievements'], which, 'journalTab') +
      '<div class="scroll journal-body">' +
      body +
      '</div>'
    )
  }
}
