import { icon, escapeText } from '../../website/shared'
import { format } from '../../engine/core'
import { type Options } from '../../engine/input'
import { currency } from './hud'
export function btn(act: string, label: string, style = 'ghost', disabled = false, ic = '') {
  return `<button class="action ${style}" data-act="${act}" ${disabled ? 'disabled' : ''}>${ic ? icon(ic, 18) : ''}${label}</button>`
}
export function cost(n: number, i: number, o: Options) {
  return `<span class="token">${currency(i, 18)}${format(n, o.notation, 2)}</span>`
}
export function empty(symbol: string, title: string, note: string) {
  return `<div class="empty">${icon(symbol, 42)}<h3>${title}</h3><p>${note}</p></div>`
}
export function tabs(pairs: string[], which: string, act: string) {
  return (
    '<div class="tabrow">' +
    pairs
      .map(
        (b) =>
          '<button data-act="' +
          act +
          ':' +
          b +
          '" class="' +
          (b === which ? 'active' : '') +
          '">' +
          b +
          '</button>',
      )
      .join('') +
    '</div>'
  )
}
export function opt(val: string | number, text: string, selected: boolean) {
  return (
    '<option value="' +
    escapeText(val) +
    '" ' +
    (selected ? 'selected' : '') +
    '>' +
    escapeText(text) +
    '</option>'
  )
}
export function stats(labels: [string, string | number][]) {
  return (
    '<div class="summary">' +
    labels.map(([l, v]) => '<div><small>' + l + '</small><b>' + v + '</b></div>').join('') +
    '</div>'
  )
}
export const fact = (label: string, value: string) =>
  '<div class="spread fact"><span>' + label + '</span>' + value + '</div>'
export function notice(text: string, symbol = 'info') {
  return '<div class="row notice">' + icon(symbol, 18) + '<p>' + text + '</p></div>'
}
