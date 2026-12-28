import { readFileSync } from 'node:fs'
import { Core } from '../engine/core'
import { Session } from '../game/session'
import { newGame } from '../game/state'

export const core = () => Core.load(readFileSync('public/relay.wasm'))
export const game = async () => new Session(await core(), newGame())
export { runOpening } from '../game/automation/demonstration'
