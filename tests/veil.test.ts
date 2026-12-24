import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { newCover, nextHidden, reach, uncover } from '../src/core/veil'
import { DOUBLE, HOLD, Presses, type Act, type Binding } from '../src/core/press'

describe('hidden text', () => {
  //                 line 0     line 1        line 2
  const cells = { ayah: [5, 5, 6, 6, 6, 7, 7, 7], line: [0, 0, 0, 1, 1, 1, 2, 2] }
  it('reaches to the end of a word, a line or an ayah', () => {
    expect(reach(cells, 0, 'word')).toBe(1)
    expect(reach(cells, 0, 'line')).toBe(3)
    expect(reach(cells, 1, 'ayah')).toBe(2)
    expect(reach(cells, 2, 'ayah')).toBe(5)
    expect(reach(cells, 7, 'line')).toBe(8)
  })
  it('goes on from the last place and skips what is already shown', () => {
    const c = newCover(8)
    uncover(c, 0, 1)
    c.shown.fill(1, 1, 3) // recited meanwhile
    expect(nextHidden(c)).toBe(3)
    uncover(c, 5, 8)
    expect(nextHidden(c)).toBe(-1) // what was skipped on purpose does not come back by itself
  })
})

describe('external buttons', () => {
  let log: Act[]
  const make = (b: Binding) => new Presses((id) => (id === 'A' ? b : undefined), (a) => log.push(a))
  const tap = (p: Presses, ms = 40) => { p.down('A'); vi.advanceTimersByTime(ms); p.up('A') }
  beforeEach(() => { log = []; vi.useFakeTimers() })
  afterEach(() => vi.useRealTimers())

  it('leaves unknown buttons alone', () => { const p = make({ press: 'word' }); expect(p.down('B')).toBe(false); expect(p.up('B')).toBe(false) })
  it('acts at once when a button has a single job, and only once while held', () => {
    const p = make({ press: 'word' })
    p.down('A'); expect(log).toEqual(['word'])
    for (let i = 0; i < 20; i++) p.down('A', true)
    p.up('A'); expect(log).toEqual(['word'])
  })
  it('tells one press, two presses and a long press apart', () => {
    const p = make({ press: 'word', double: 'line', hold: 'ayah' })
    tap(p); expect(log).toEqual([]); vi.advanceTimersByTime(DOUBLE); expect(log).toEqual(['word'])
    tap(p); vi.advanceTimersByTime(90); tap(p); vi.advanceTimersByTime(DOUBLE * 2); expect(log).toEqual(['word', 'line'])
    tap(p, HOLD + 10); vi.advanceTimersByTime(DOUBLE * 2); expect(log).toEqual(['word', 'line', 'ayah'])
  })
  it('works with remotes that never report the release', () => {
    const p = make({ press: 'line' })
    p.down('A'); p.down('A'); p.down('A')
    expect(log).toEqual(['line', 'line', 'line'])
  })
})
