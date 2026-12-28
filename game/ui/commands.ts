import { blueprint, install } from '../infrastructure'
import { format } from '../../engine/core'
import { resources } from '../state'
import { type Action, type Controls } from '../../engine/input'
import type { Panels } from './panels'
import { type Progress, type Mode } from '../state'
import { type Confirmation } from './library'
import { encode, decode } from '../saves/codec'
import { upload, download } from '../saves/storage'
import { catchUp, type OfflineReport } from '../saves/offline'
import { startMode, modes, parseChallenge, challengeCode } from '../modes'
import { ascend, ascension, openSector, rekindle } from '../progression'
import { getRoute } from '../../worlds/routes'
import { saveOptions } from './settings'
import { bindings } from '../../engine/input'

export class Commands {
  busy = false
  constructor(
    private p: Panels,
    private controls: Controls,
    private show: (page: string) => void,
  ) {}
  get g() {
    return this.p.g
  }
  get store() {
    return this.p.store
  }
  toast(text: string) {
    this.p.hud.toast(text, 3100)
  }
  ask(q: Confirmation) {
    q.cancel ??= this.p.page
    this.p.library.confirmation = q
    this.show('confirm')
  }
  async loadPage(page: string, slot = 0) {
    await this.p.library.load()
    if (slot) this.p.library.targetSlot = slot
    this.show(page)
  }
  apply(s: Progress, report?: OfflineReport) {
    const g = this.g
    g.state = s
    g.pendingAwards = []
    g.events = []
    g.time = 0
    g.economySteps = 0
    g.rebuild()
    this.p.hud.view.resetCamera()
    this.p.hud.mount()
    this.p.library.offline = report
    this.show(report && report.elapsed >= 60 ? 'offline' : '')
  }
  async start(mode: Mode) {
    if (!modes.some((m) => m.name === mode)) return
    const l = this.p.library,
      n = l.targetSlot
    if (mode === 'Custom' && !parseChallenge(challengeCode(l.config))) {
      this.toast('Check the limits in your challenge.')
      return
    }
    const launch = async () => {
      this.busy = true
      try {
        if (!this.store.protected && !(await this.store.save(this.g.state, true)))
          throw Error('Export your current journey before switching slots.')
        const next = startMode(mode, l.config)
        await this.store.replace(n, next)
        this.apply(next)
        if (location.search) history.replaceState(null, '', location.pathname)
        this.toast(mode + ' · Slot ' + n)
      } finally {
        this.busy = false
      }
    }
    if (l.saves[n - 1] !== undefined) {
      this.ask({
        title: 'Replace slot ' + n + '?',
        copy:
          'The existing journey in this slot will be replaced by ' +
          mode +
          '. Export a copy first to keep it.',
        action: 'Replace save',
        accept: launch,
      })
    } else await launch()
  }
  async restore(s: Progress) {
    const offline = catchUp(this.g.core, s)
    await this.store.replace(this.store.slot, s)
    this.apply(s, offline)
  }
  change(t: HTMLInputElement | HTMLSelectElement) {
    const l = this.p.library
    const net = this.p.network
    if (t.dataset.net) {
      const k = t.dataset.net
      if (k === 'sort') net.sort = t.value
      else if (['source', 'dest', 'model', 'amount'].includes(k)) Object.assign(net, { [k]: Number(t.value) })
      this.p.draw(true)
      return
    }
    if (t.dataset.bench) {
      this.p.workshop.change(t)
      this.p.draw(true)
      return
    }
    if (t.dataset.option) {
      const key = t.dataset.option
      const value = t instanceof HTMLInputElement && t.type === 'checkbox' ? t.checked : t.value
      if (this.p.settings.update(key, value)) {
        this.g.speedCap = this.p.opts.cap
        this.g.refresh()
        this.p.hud.mount()
        saveOptions(this.p.opts)
      }
      return
    }
    if (t.dataset.field === 'slot') l.targetSlot = Number(t.value)
    if (t.dataset.challenge) {
      const k = t.dataset.challenge
      if (k === 'kind' || ['seed', 'target', 'budget', 'limit'].includes(k)) {
        Object.assign(l.config, { [k]: k === 'kind' ? t.value : Math.floor(+t.value) })
        t.classList.toggle('invalid', !parseChallenge(challengeCode(l.config)))
        if (k === 'kind') this.p.draw(true)
        const link = this.p.element.querySelector<HTMLInputElement>('.permalink')
        if (link) link.value = l.challengeLink()
      }
    }
  }
  async run(action: string) {
    if (this.busy) return
    const [a, k] = action.split(':'),
      p = this.p,
      g = p.g,
      o = p.opts,
      s = g.state,
      l = p.library,
      store = this.store
    if (a === 'pauseLine' && s.lines[+k]) {
      s.lines[+k].active = !s.lines[+k].active
      g.refresh()
      p.draw(true)
      return
    }
    if (a === 'networkTab') {
      p.network.tab = k
      p.draw()
      return
    }
    if (a === 'moveCrew') {
      if (p.network.transfer()) {
        p.draw(true)
        this.toast('Crew reassigned.')
      }
      return
    }
    if (a === 'edit' && s.lines[+k]) {
      p.selected = +k
      this.show('edit')
      return
    }
    if (a === 'saveLayout') {
      download('Sky-Relay-blueprint.json', blueprint(s))
      return
    }
    if (a === 'readLayout') {
      const body = await upload()
      if (!body) return
      const draft = structuredClone(s)
      if (!install(g.core, draft, body)) {
        this.toast('This layout needs a free site, matching permits and enough resources.')
        return
      }
      const cost = s.balances
        .slice(0, 4)
        .map((v, i) =>
          v > draft.balances[i]
            ? format(g.core.subtract(v, draft.balances[i]), o.notation) + ' ' + resources[i]
            : '',
        )
        .filter(Boolean)
        .join(' and ')
      const n = draft.works[s.route].length - (s.works[s.route]?.length || 0)
      this.ask({
        title: 'Build this layout?',
        copy:
          'Install ' +
          n +
          ' structures on ' +
          g.route.name +
          ' for ' +
          (cost || 'no charge') +
          '. Your existing machines stay in place.',
        action: 'Install',
        accept: () => {
          if (!install(g.core, s, body)) {
            this.toast('Unable to apply this design.')
            return
          }
          g.refit()
          p.workshop.tab = 'Installed'
          p.draw()
          this.toast('Blueprint installed')
        },
      })
      return
    }
    if (
      [
        'point',
        'benchTab',
        'part',
        'nudge',
        'clearOrder',
        'applyOrder',
        'savePlan',
        'undoPlan',
        'construct',
        'grade',
        'relocate',
        'remove',
        'zoom',
      ].includes(a) &&
      p.workshop.active
    ) {
      p.workshop.action(action)
      if (a === 'savePlan') {
        this.show('network')
        void store.save(s)
      } else if (a !== 'zoom') p.draw(!['benchTab', 'construct'].includes(a))
      return
    }
    if (a === 'key') {
      const name = p.settings.capture
      if (name && k !== 'Escape' && !p.settings.map(name, k))
        return this.toast('That key is reserved. Pick another one.')
      this.controls.capture = p.settings.capture = undefined
      saveOptions(o)
      p.hud.mount()
      p.draw(true)
      return
    }
    if (a === 'cancel') {
      this.show(l.confirmation?.cancel || '')
      return
    }
    if (a === 'confirm') {
      const ask = l.confirmation
      l.confirmation = undefined
      if (ask) {
        this.show(ask.cancel || '')
        await ask.accept()
      }
      return
    }
    if (a === 'travel') {
      if (g.travel(+k)) {
        this.show('')
        p.hud.mount()
        this.toast(g.route.name)
        void store.save(s)
      } else this.toast('Follow the skyway to discover this station.')
      return
    }
    if (a === 'sector') {
      p.atlas.select(+k)
      p.draw()
      return
    }
    if (a === 'destination') {
      p.atlas.destination = +k
      p.draw(true)
      return
    }
    if (a === 'restore') {
      if (openSector(s, +k)) {
        g.refresh()
        g.extend()
        this.toast('Crossing online')
        void store.save(s)
      }
      p.draw(true)
      return
    }
    if (a === 'journalTab') {
      p.atlas.filter = k
      p.draw()
      return
    }
    if (a === 'legacy') {
      p.branch = 'Prestige'
      this.show('upgrades')
      return
    }
    if (a === 'ascend' || a === 'rekindle') {
      const high = a === 'rekindle',
        cores = ascension(g.core, s)
      this.ask({
        title: high ? 'Light another sun?' : 'Ascend for ' + cores + ' Cores?',
        copy:
          'Your local wallets, standard skills, lines, structures, caches and map reset. You keep Cores, permanent skills, hidden hardware, observatory upgrades, awards and Ascension history. ' +
          (high
            ? 'Archived routes also reset. Your new sun grants permanent travel gear and 20× output.'
            : 'Active startup perks apply to the next world. You gain a permanent 3× multiplier.'),
        action: high ? 'Rekindle' : 'Ascend',
        accept: async () => {
          if (!(await store.save(s, true))) return
          if (high ? rekindle(s) : ascend(g.core, s)) {
            this.apply(s)
            g.notify('ascend', high ? 'A new sun · ×20' : 'New orbit · +' + cores + ' Cores', g.position)
            await store.save(s, true, true)
          }
        },
      })
      return
    }
    if (a === 'saves' || a === 'modes' || a === 'newslot') {
      await this.loadPage(a === 'saves' ? 'saves' : 'modes', a === 'newslot' ? +k : 0)
      return
    }
    if (a === 'mode') {
      if (k === 'Custom') this.show('challenge')
      else await this.start(k as Mode)
      return
    }
    if (a === 'startCustom') {
      await this.start('Custom')
      return
    }
    if (a === 'copyChallenge') {
      if (!parseChallenge(challengeCode(l.config))) return this.toast('Check the challenge values.')
      try {
        await navigator.clipboard.writeText(l.challengeLink())
        this.toast('Challenge link copied.')
      } catch {
        this.p.element.querySelector<HTMLInputElement>('.permalink')?.select()
        this.toast('Copy the selected link.')
      }
      return
    }
    if (a === 'slot') {
      if (!store.protected && !(await store.save(s, true))) return
      const data = await store.read(+k)
      this.apply(data.state, data.offline)
      if (!store.protected) void store.save(data.state)
      this.toast(store.warning || data.state.mode + ' · Slot ' + store.slot)
      return
    }
    if (a === 'reset') {
      this.ask({
        title: 'Reset slot ' + store.slot + '?',
        copy: 'This will replace this journey, its couriers, upgrades and Ascension history with a fresh start. Other slots stay intact.',
        action: 'Reset slot',
        accept: async () => {
          const next = startMode(s.mode, s.challenge)
          await store.replace(store.slot, next)
          this.apply(next)
        },
      })
      return
    }
    if (a === 'saveNow') {
      const wasLinked = store.linked
      if (await store.save(s, true)) {
        await l.load()
        p.draw(true)
        // A successful local write can still have paused the linked file.
        if (!wasLinked || store.linked) this.toast('Saved to slot ' + store.slot)
      }
      return
    }
    if (a === 'export') {
      download(
        'Sky-Relay-' + s.mode.replaceAll(' ', '-') + '-' + store.slot + '.json',
        encode(g.core, { ...s, saved: Date.now() }),
      )
      return
    }
    if (a === 'import' || a === 'backup') {
      let next = l.prior
      if (a === 'import') {
        const body = await upload()
        if (!body) return
        next = decode(g.core, body)
      }
      if (!next) return
      this.ask({
        title: (a === 'backup' ? 'Restore backup' : 'Import save') + '?',
        copy:
          next.mode +
          ' · ' +
          getRoute(next.route).name +
          ' · ' +
          new Date(next.saved).toLocaleString() +
          '. This replaces slot ' +
          store.slot +
          ' and disconnects its cloud mirror.',
        action: 'Replace slot ' + store.slot,
        accept: () => this.restore(next!),
      })
      return
    }
    if (a === 'mirror') {
      await store.link(s)
      p.draw(true)
      return
    }
    if (a === 'unlink') {
      store.unlink()
      p.draw(true)
      return
    }
    if (a === 'keySetup' || a === 'padSetup' || a === 'touchSetup') {
      p.settings.tab = a === 'keySetup' ? 'Keys' : a === 'touchSetup' ? 'Touch' : 'Gamepad'
      this.show('settings')
      return
    }
    if (a === 'optionTab') {
      p.settings.tab = k
      p.draw()
      return
    }
    if (a === 'toggle') {
      if (p.settings.update(k, !o[k as keyof typeof o])) {
        p.hud.mount()
        p.draw(true)
        saveOptions(o)
      }
      return
    }
    if (a === 'bind') {
      this.controls.capture = p.settings.capture = k as Action
      p.draw(true)
      return
    }
    if (a === 'resetKeys') {
      o.keys = { ...bindings }
      p.hud.mount()
      saveOptions(o)
      p.draw(true)
      return
    }
  }
}
