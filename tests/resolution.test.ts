import test from 'node:test'
import assert from 'node:assert/strict'
import { AdaptiveResolution } from '../engine/rendering/resolution'

function frames(r: AdaptiveResolution, fps: number, seconds: number) {
  let changes = 0
  for (let i = 0; i < fps * seconds; i++) if (r.sample(1 / fps)) changes++
  return changes
}

test('resolution ignores one-off stutters, reduces load in stages and waits longer after a failed recovery', () => {
  const r = new AdaptiveResolution()
  r.reset(1.35)
  assert.equal(frames(r, 30, 1), 0)
  assert.equal(frames(r, 60, 2), 0)
  assert.equal(frames(r, 44, 2), 1)
  assert.equal(r.ratio, 1.35 * 0.89)
  assert.equal(frames(r, 54, 9), 0)
  assert.equal(frames(r, 60, 5), 0)
  assert.equal(frames(r, 60, 1), 1)
  assert.equal(r.scale, 1)
  assert.equal(frames(r, 39, 2), 1)
  assert.equal(frames(r, 60, 11), 0)
  assert.equal(frames(r, 60, 1), 1)
  assert.equal(r.ratio, 1.35)
})

test('resolution respects the display ceiling, a lower bound and explicit reset', () => {
  const r = new AdaptiveResolution()
  for (const base of [0.5, 0.6, 0.83, 1, 2]) {
    r.reset(base)
    assert.equal(r.scale, 1)
    assert.equal(r.sample(2), false)
    assert.equal(r.sample(0), false)
    assert.equal(r.sample(NaN), false)
    assert.ok(frames(r, 18, 25) <= 3)
    assert.equal(r.ratio, Math.min(base, Math.max(base * 0.68, 0.6)))
    assert.equal(frames(r, 18, 8), 0)
    frames(r, 120, 24)
    assert.equal(r.ratio, base)
  }
})
