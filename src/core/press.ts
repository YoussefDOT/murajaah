export type Act = 'word' | 'line' | 'ayah' | 'next' | 'prev' | 'undo' | 'play'
export type Way = 'press' | 'double' | 'hold'
export type Binding = Partial<Record<Way, Act>>

export const HOLD = 450, DOUBLE = 300
/**
 * Turns key presses into actions. Many remotes have a single button, so one button can do three
 * things. A plain press acts at once unless the button also has a double press or a long one.
 */
export class Presses {
  private held: string | null = null
  private used = false
  private waiting: string | null = null
  private holdTimer: ReturnType<typeof setTimeout> | undefined
  private waitTimer: ReturnType<typeof setTimeout> | undefined
  constructor(private find: (id: string) => Binding | undefined, private run: (act: Act) => void) {}

  /** Returns false when the button means nothing here. */
  down(id: string, repeat = false): boolean {
    const b = this.find(id)
    if (!b) return false
    if (this.held === id) { if (repeat) return true; this.up(id) } // some remotes never report the release
    if (repeat) return true
    this.held = id; this.used = false
    if (this.waiting && this.waiting !== id) this.settle()
    if (!b.double && !b.hold) { this.used = true; this.act(b.press) }
    else if (b.hold) this.holdTimer = setTimeout(() => { this.used = true; this.settle(); this.act(b.hold) }, HOLD)
    return true
  }
  up(id: string): boolean {
    const b = this.find(id)
    if (!b) return false
    if (this.held !== id) return true
    this.held = null
    clearTimeout(this.holdTimer)
    if (this.used) return true
    if (!b.double) this.act(b.press)
    else if (this.waiting === id) { clearTimeout(this.waitTimer); this.waiting = null; this.act(b.double) }
    else { this.waiting = id; this.waitTimer = setTimeout(() => this.settle(), DOUBLE) }
    return true
  }
  /** A press that waited for a second one which did not come. */
  private settle() {
    clearTimeout(this.waitTimer)
    const id = this.waiting
    this.waiting = null
    if (id) this.act(this.find(id)?.press)
  }
  private act(a?: Act) { if (a) this.run(a) }
}

/** The name of a button, whatever little the remote says about it. */
export const idOf = (e: KeyboardEvent) => (e.code && e.code !== 'Unidentified' ? e.code : e.key && e.key !== 'Unidentified' ? e.key : `#${e.keyCode}`)
