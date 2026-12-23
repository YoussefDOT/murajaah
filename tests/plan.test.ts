import { describe, expect, it } from 'vitest'
import { carry, measure, next, NO_PAUSE, pauses, prevUnit, PRESETS, startAt, unitAt, type Cursor, type Plan } from '../src/core/plan'

const plan = (x: Partial<Plan>): Plan => ({ scope: 'custom', range: { from: 7, to: 9 }, rounds: 1, each: 3, link: { before: 0, after: 0, times: 0 }, pauses: pauses(), ...x })
/** Plays the plan to the end. Ayahs are written relative to the start: 1, 2, 3. "|15|" is a silence. */
const run = (p: Plan, limit = 5000) => {
  const out: string[] = []
  let c: Cursor | null = startAt(p)
  while (c && out.length < limit) {
    out.push(String(c.at - p.range.from + 1))
    const n = next(p, c)
    if (n && n.pause.kind !== 'none') out.push(`|${n.pause.kind === 'ayah' ? 'x' : ''}${n.pause.value}|`)
    c = n && n.cursor
  }
  return out.join(' ')
}

describe('the examples from the voice message', () => {
  it('every ayah 3 times, the whole page 5 times', () => {
    expect(run(plan({ rounds: 5 }))).toBe(Array(5).fill('1 1 1 2 2 2 3 3 3').join(' '))
  })
  it('1x3, 2x3, 1+2 x3, 3x3, 2+3 x3', () => {
    expect(run(plan({ link: { before: 1, after: 0, times: 3 } }))).toBe('1 1 1 2 2 2 1 2 1 2 1 2 3 3 3 2 3 2 3 2 3')
  })
  it('1x3, 2x3, 1+2 x3, 3x3, 1+2+3 x3', () => {
    expect(run(plan({ link: { before: 'page', after: 0, times: 3 } }))).toBe('1 1 1 2 2 2 1 2 1 2 1 2 3 3 3 1 2 3 1 2 3 1 2 3')
  })
  it('silence between repeats', () => {
    expect(run(plan({ range: { from: 7, to: 8 }, each: 2, pauses: pauses({ repeat: { kind: 'sec', value: 10 } }) }))).toBe('1 |10| 1 2 |10| 2')
  })
  it('silence after an ayah is done 3 times', () => {
    expect(run(plan({ range: { from: 7, to: 8 }, pauses: pauses({ ayahDone: { kind: 'sec', value: 15 } }) }))).toBe('1 1 1 |15| 2 2 2')
  })
  it('silence before and after the joined ayahs', () => {
    const p = plan({ each: 1, link: { before: 1, after: 0, times: 1 }, pauses: pauses({ beforeLink: { kind: 'sec', value: 10 }, afterLink: { kind: 'sec', value: 15 } }) })
    expect(run(p)).toBe('1 2 |10| 1 2 |15| 3 |10| 2 3')
  })
})

describe('edges', () => {
  it('joins the ayah after as well', () => {
    expect(run(plan({ each: 1, link: { before: 1, after: 1, times: 1 } }))).toBe('1 1 2 2 1 2 3 3 2 3')
  })
  it('two silences at one spot do not add up', () => {
    const p = plan({ range: { from: 7, to: 8 }, each: 1, link: { before: 1, after: 0, times: 1 }, pauses: pauses({ ayahDone: { kind: 'sec', value: 5 }, beforeLink: { kind: 'sec', value: 10 } }) })
    expect(run(p)).toBe('1 |5| 2 |10| 1 2')
  })
  it('silence between rounds, and none after the last', () => {
    expect(run(plan({ range: { from: 7, to: 7 }, each: 1, rounds: 3, pauses: pauses({ round: { kind: 'sec', value: 3 } }) }))).toBe('1 |3| 1 |3| 1')
  })
  it('a single ayah with joining on just repeats', () => {
    expect(run(plan({ range: { from: 7, to: 7 }, link: { before: 2, after: 0, times: 3 } }))).toBe('1 1 1')
  })
  it('no single repeats still plays the first ayah', () => {
    expect(run(plan({ each: 0, link: { before: 1, after: 0, times: 1 } }))).toBe('1 1 2 2 3')
  })
  it('until stopped never ends', () => {
    expect(run(plan({ rounds: 0, each: 1 }), 100).split(' ')).toHaveLength(100)
  })
  it('joining from the top of the page starts over on a new page', () => {
    // ayah 12 is the first on page 3
    const p = plan({ range: { from: 11, to: 13 }, each: 1, link: { before: 'page', after: 0, times: 1 } })
    expect(run(p)).toBe('1 2 3 2 3')
  })
})

describe('moving around', () => {
  const p = plan({ rounds: 2, link: { before: 1, after: 0, times: 3 } })
  it('back goes to the start of the step, then to the step before', () => {
    const c: Cursor = { round: 1, ayah: 8, kind: 'link', rep: 2, at: 8 }
    const a = prevUnit(p, c)
    expect(a).toEqual({ round: 1, ayah: 8, kind: 'link', rep: 1, at: 7 })
    expect(prevUnit(p, a)).toEqual({ round: 1, ayah: 8, kind: 'each', rep: 1, at: 8 })
  })
  it('back at the very start stays there', () => expect(prevUnit(p, startAt(p))).toEqual(startAt(p)))
  it('a change while playing keeps the ayah', () => {
    const c: Cursor = { round: 2, ayah: 8, kind: 'link', rep: 3, at: 8 }
    expect(carry({ ...p, link: { ...p.link, times: 1 } }, c)).toEqual({ ...c, rep: 1 })
    expect(carry({ ...p, link: { before: 0, after: 0, times: 0 } }, c)).toEqual({ round: 2, ayah: 8, kind: 'each', rep: 1, at: 8 })
    expect(carry({ ...p, range: { from: 100, to: 110 }, rounds: 1 }, c).at).toBe(100)
  })
})

describe('time estimate equals real playback', () => {
  const times = Uint16Array.from({ length: 6236 }, (_, i) => 20 + ((i * 37) % 300))
  const sim = (p: Plan) => {
    let c: Cursor | null = startAt(p), ms = 0, plays = 0
    const marks: [Cursor, number][] = []
    while (c) {
      marks.push([c, ms])
      const len = times[c.at] * 100
      ms += len; plays++
      const n = next(p, c)
      if (n) {
        const u = unitAt(p, c); let unit = 0
        for (let a = u.first; a <= u.last; a++) unit += times[a] * 100
        ms += n.pause.kind === 'none' ? 0 : n.pause.kind === 'sec' ? n.pause.value * 1000 : Math.round(unit * n.pause.value)
      }
      c = n && n.cursor
    }
    return { ms, plays, marks }
  }
  const full = pauses({ repeat: { kind: 'sec', value: 3 }, ayahDone: { kind: 'ayah', value: 1 }, beforeLink: { kind: 'sec', value: 10 }, afterLink: { kind: 'sec', value: 4 }, round: { kind: 'sec', value: 20 } })
  const cases: [string, Partial<Plan>][] = [
    ...Object.entries(PRESETS).map(([k, v]) => [k, { ...v, range: { from: 293, to: 330 } }] as [string, Partial<Plan>]),
    ['all silences', { range: { from: 40, to: 60 }, rounds: 3, link: { before: 2, after: 1, times: 2 }, pauses: full }],
    ['no singles', { range: { from: 40, to: 60 }, rounds: 2, each: 0, link: { before: 1, after: 0, times: 2 }, pauses: full }],
  ]
  it.each(cases)('%s', (_, x) => {
    const p = plan(x), s = sim(p), m = measure(p, times)
    expect(m.all).toBeCloseTo(s.ms, 3)
    expect(m.plays * p.rounds).toBe(s.plays)
    for (const [c, at] of s.marks.filter((_, i) => i % 7 === 0)) expect(measure(p, times, 1, c).done).toBeCloseTo(at, 3)
  })
  it('a whole juz joined from the page top is quick', () => {
    const t = performance.now()
    measure(plan({ ...PRESETS.stack, range: { from: 0, to: 147 } }), times)
    expect(performance.now() - t).toBeLessThan(20)
  })
  it('NO_PAUSE is free', () => expect(NO_PAUSE.kind).toBe('none'))
})
