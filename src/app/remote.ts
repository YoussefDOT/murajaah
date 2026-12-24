import { createEffect, createSignal, onCleanup, onMount } from 'solid-js'
import { route, sheet } from './nav'
import { live, playShown } from './passage'
import { step, turnPage, undo, veil, veiled } from './veil'
import { toast } from './ui'
import { idOf, Presses, type Act } from '../core/press'
import { status, takeButtons, toggle } from '../core/player'
import { bindings, earbuds, setBindings } from '../core/store'

/** The last button that was pressed while the setup sheet was open. */
export const [pressedNow, setPressedNow] = createSignal<{ id: string } | null>(null)

const NAMES: Record<string, string> = {
  Enter: 'Enter', NumpadEnter: 'Enter', Space: 'المسافة', Backspace: 'مسح', ArrowLeft: 'السهم الأيسر', ArrowRight: 'السهم الأيمن', ArrowUp: 'السهم الأعلى', ArrowDown: 'السهم الأسفل',
  PageUp: 'Page Up', PageDown: 'Page Down', AudioVolumeUp: 'رفع الصوت', AudioVolumeDown: 'خفض الصوت', VolumeUp: 'رفع الصوت', VolumeDown: 'خفض الصوت',
  MediaPlayPause: 'تشغيل وإيقاف', MediaTrackNext: 'التالي', MediaTrackPrevious: 'السابق',
  'media:toggle': 'زر السماعة: تشغيل وإيقاف', 'media:next': 'زر السماعة: التالي', 'media:prev': 'زر السماعة: السابق',
}
export const buttonName = (id: string) => NAMES[id] ?? id.replace(/^(Key|Digit)/, '').replace(/^#/, 'زر ')
export const ACTS: [Act, string][] = [['word', 'أظهر الكلمة التالية'], ['line', 'أظهر السطر التالي'], ['ayah', 'أظهر الآية التالية'], ['undo', 'أخفِ آخر ما ظهر'], ['next', 'الوجه التالي'], ['prev', 'الوجه السابق'], ['play', 'شغّل القارئ أو أوقفه']]

export const MEDIA: Record<string, Act> = { 'media:toggle': 'word', 'media:next': 'ayah', 'media:prev': 'undo' }
/** Gives a new button its first job. */
export const learn = (id: string) => { if (!bindings()[id]) setBindings({ ...bindings(), [id]: { press: MEDIA[id] ?? 'word' } }) }

function act(a: Act) {
  if (a === 'word' || a === 'line' || a === 'ayah') {
    if (veiled()) return void step(a)
    veil(true)
    return toast('أُخفي النص، والضغطة التالية تُظهره')
  }
  if (a === 'undo') undo()
  else if (a === 'play') live() ? toggle() : playShown()
  else turnPage(a === 'next' ? 1 : -1)
}

const PLAIN = /^(Tab|Escape|Shift|Control|Alt|Meta|OS|CapsLock|Fn)/
export function useRemote() {
  const presses = new Presses((id) => bindings()[id], act)
  const reading = () => route().name === 'reader' && !sheet()
  /** A keyboard user walking through the sheet still needs Enter and Space. */
  const busy = (t: EventTarget | null) => { const el = t as HTMLElement | null; return !!el?.closest?.('select, input') || (!!el?.closest?.('button') && el.matches(':focus-visible')) }
  onMount(() => {
    const down = (e: KeyboardEvent) => {
      const id = idOf(e)
      if (PLAIN.test(e.key) || e.ctrlKey || e.metaKey || e.altKey) return
      if (sheet() === 'remote') { if (busy(e.target)) return; e.preventDefault(); e.stopPropagation(); if (!e.repeat) { learn(id); setPressedNow({ id }) } }
      else if (reading() && !(e.target as HTMLElement).closest?.('input, select') && presses.down(id, e.repeat)) { e.preventDefault(); e.stopPropagation() }
    }
    const up = (e: KeyboardEvent) => { if (reading() && presses.up(idOf(e))) { e.preventDefault(); e.stopPropagation() } }
    addEventListener('keydown', down, true)
    addEventListener('keyup', up, true)
    onCleanup(() => { removeEventListener('keydown', down, true); removeEventListener('keyup', up, true) })
  })
  createEffect(() => {
    const setup = sheet() === 'remote', on = earbuds() && status() === 'idle' && (setup || (route().name === 'reader' && veiled()))
    takeButtons(on ? (b) => { const id = `media:${b}`; learn(id); if (setup) setPressedNow({ id }); else { presses.down(id); presses.up(id) } } : null)
  })
}
