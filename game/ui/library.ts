import { type Session } from '../session'
import { format, ZERO } from '../../engine/core'
import { type Options } from '../../engine/input'
import { type Progress, resources, population, type Challenge, newGame } from '../state'
import { modes, challengeCode, kinds, scoreText } from '../modes'
import { slots, fileSyncAvailable, SaveStore } from '../saves/storage'
import { duration, offlineLimit, type OfflineReport } from '../saves/offline'
import { getRoute } from '../../worlds/routes'
import { icon, escapeText, asset, playUrl } from '../../website/shared'
import { btn, notice, opt, fact, cost } from './widgets'
import { recordLink } from '../../website/scores'
export interface Confirmation {
  title: string
  copy: string
  action: string
  accept: () => void | Promise<void>
  cancel?: string
}
export class LibraryScreens {
  saves: (Progress | null | undefined)[] = []
  prior?: Progress
  config: Challenge = { ...newGame().challenge }
  targetSlot = 1
  offline?: OfflineReport
  confirmation?: Confirmation
  constructor(
    public g: Session,
    public store: SaveStore,
    private o: Options,
  ) {}
  async load() {
    this.saves = await this.store.list()
    this.prior = await this.store.backup()
    const first = this.saves.findIndex((s) => s === undefined)
    this.targetSlot = first >= 0 ? first + 1 : this.store.slot
  }
  slots() {
    const store = this.store,
      s = this.g.state
    const cards = slots
      .map((id, index) => {
        const active = id === store.slot
        const value = active ? s : this.saves[index]
        const present = !!value
        return `<article class="save-card ${active ? 'current' : ''}">
     <div class="row"><span class="badge">${icon(value ? modes.find((m) => m.name === value.mode)!.icon : 'plus', 19)}</span><div><span class="label">Slot ${id} ${active ? ' · Active' : ''}</span><h3>${value?.mode ?? (value === null ? 'Unreadable' : 'New journey')}</h3></div></div>
     <p>${value ? getRoute(value.route).name + '<br>' + duration(value.seconds) + ' · ' + population(value) + ' couriers' : value === null ? 'Use a backup or import a file.' : 'Start in any mode.'}</p>
     ${active ? btn('saveNow', 'Save now', 'sm', store.protected, 'save') : present ? btn('slot:' + id, 'Load', 'sm ghost', false, 'play') : btn('newslot:' + id, 'Choose mode', 'sm ghost', false, 'plus')}
    </article>`
      })
      .join('')
    const warning = [store.warning, store.mirrorWarning]
      .filter(Boolean)
      .map((message) => notice(escapeText(message), 'triangle-alert'))
      .join('')
    return `<div class="scroll">${warning}<div class="slotgrid">${cards}</div>
   <div class="row wrap">${btn('export', 'Export', 'sm ghost', false, 'download') + btn('import', 'Import', 'sm ghost', false, 'upload') + btn('backup', 'Restore backup', 'sm ghost', !this.prior, 'undo-2') + btn('reset', 'Reset slot', 'sm ghost', false, 'trash-2')}</div>
   ${notice('Autosaves in ' + store.driver + ' every ten seconds and after major changes. Export a copy before clearing browser storage. ' + (offlineLimit(this.g.core, s) ? 'Offline limit · ' + duration(offlineLimit(this.g.core, s)) : 'This mode has no offline income.'), 'save')}
   <article class="line"><div class="spread"><h3>Cloud folder</h3>${store.linked ? btn('unlink', 'Disconnect', 'sm ghost') : fileSyncAvailable() ? btn('mirror', 'Link file', 'sm ghost', false, 'cloud') : ''}</div>
   <p>${store.linked ? 'Writing to ' + escapeText(store.linked) + ' every minute while this tab is open.' : 'Choose a new file in an iCloud Drive, OneDrive or other synced folder. Your device handles syncing. Import that file on another device to resume.'} ${fileSyncAvailable() ? 'An external edit pauses the mirror.' : 'This browser supports manual export and import only.'}</p></article></div>`
  }
  slotChooser() {
    return `<label class="spread save-dest">Save destination<select aria-label="Save destination" data-field="slot">${slots.map((n, i) => opt(n, 'Slot ' + n + ' · ' + (this.saves[i]?.mode ?? (this.saves[i] === null ? 'Unreadable' : 'Empty')), n === this.targetSlot)).join('')}</select></label>`
  }
  modes() {
    return `${this.slotChooser()}<div class="scroll modes-grid">${modes.map((m, i) => `<button class="mode-card" data-act="mode:${m.name}"><div style="background-image:url(${asset('art/world-' + [0, 4, 3, 1, 2, 5, 7, 6][i] + '.webp')})"><i>${icon(m.icon, 24)}</i></div><section><h3>${m.name}</h3><p>${m.desc}</p></section></button>`).join('')}</div>`
  }
  challenge() {
    const cfg = this.config
    const input = (k: keyof Challenge, name: string, lo: number, hi: number) =>
      fact(
        name,
        `<input aria-label="${name}" type="number" min="${lo}" max="${hi}" data-challenge="${k}" value="${cfg[k]}">`,
      )
    return (
      this.slotChooser() +
      `<div class="scroll preferences">
    ${input('seed', 'World seed', 1, 9999999)}
    ${fact('Challenge', `<select aria-label="Challenge" data-challenge="kind">${kinds.map((k) => opt(k, k, cfg.kind === k)).join('')}</select>`)}
    ${input('target', cfg.kind === 'Factory' ? 'Production per second' : cfg.kind === 'Sprint' ? 'Finish within seconds' : 'Total parts allowed', 1, 1e8)}
    ${input('budget', 'Starting Energy', 0, 1e8)}
    ${input('limit', 'Courier limit', 1, 5000)}
    ${notice('The seed determines the terrain and its local delivery condition. Your challenge adds a second objective. Playtest the target before sharing.', 'waypoints')}
    <div class="row wrap">${btn('startCustom', 'Start challenge', '', false, 'play') + btn('copyChallenge', 'Copy link', 'ghost', false, 'copy')}</div>
    <input class="permalink" aria-label="Challenge link" value="${escapeText(this.challengeLink())}" readonly></div>`
    )
  }
  challengeLink() {
    return new URL(playUrl() + '?challenge=' + challengeCode(this.config), location.href).href
  }
  report() {
    const f = this.offline!,
      s = this.g.state
    return `<div class="scroll"><div class="row report-top"><span class="badge">${icon('clock-3', 27)}</span><div><span class="label">Welcome back</span><h2>While you were away</h2></div></div>
    <p>Your ${f.active} active ${f.active === 1 ? 'line was' : 'lines were'} online for ${duration(f.paid)} during your ${duration(f.elapsed)} away.</p>
    <div class="offline-amounts">${f.amounts.map((n, i) => (n > ZERO / 2 ? fact(resources[i], cost(n, i, this.o)) : '')).join('')}</div>
    ${f.orders.length ? notice('New production milestone · ' + f.orders.map((i) => format(s.earned[i], this.o.notation) + ' ' + resources[i]).join(' and '), 'trophy') : ''}
    ${f.awards.length ? notice('Awards earned · ' + f.awards.slice(0, 3).join(', '), 'award') : ''}
    ${f.available.length ? notice('New purchases available · ' + f.available.slice(0, 4).join(', '), 'chevrons-up') : ''}
    <div class="row wrap">${btn('close', 'Keep exploring', '', false, 'play') + btn('upgrades', 'Upgrades', 'ghost', false, 'chevrons-up')}</div></div>`
  }
  confirm() {
    const q = this.confirmation!
    return `<div class="scroll"><span class="badge">${icon('triangle-alert', 24)}</span><h2>${escapeText(q.title)}</h2><p>${escapeText(q.copy)}</p>
   <div class="row wrap">${btn('cancel', 'Cancel', 'ghost') + btn('confirm', escapeText(q.action), '')}</div></div>`
  }
  score() {
    const s = this.g.state
    const link = recordLink(s)
    return `<div class="scroll"><span class="badge">${icon('trophy', 30)}</span><span class="label">${s.mode} · ${s.day}</span><h2>Dispatch complete</h2>
    <div class="payout">${scoreText(s.mode, s.score)}</div><p>${Object.keys(s.lines).length} paths · ${population(s)} couriers · ${format(s.earned[0], this.o.notation)} Energy earned</p>
    <div class="row wrap">${btn('modes', 'Play again', '', false, 'play') + btn('close', 'Keep exploring', 'ghost')}</div>
    ${link ? `<a class="action ghost" target="_blank" rel="noopener" href="${escapeText(link)}">${icon('trophy', 17)}Submit score</a><p>Opens a public GitHub issue for you to review before submitting. Community times are self-reported.</p>` : ''}</div>`
  }
}
