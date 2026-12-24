import { createSignal, onCleanup, Show } from 'solid-js'
import { Fab, Icon } from './ui'
import { again, canUndo, complete, nextPage, startPull, step, undo, type Pull } from './veil'
import { control } from '../core/store'
import type { Unit } from '../core/veil'

const buzz = (ms: number) => { try { navigator.vibrate?.(ms) } catch { /* not allowed */ } }

export const UndoButton = () => <Fab icon="undo" label="أخفِ آخر ما ظهر" class={canUndo() ? '' : 'faint'} onClick={undo} />

/** Three sizes of tape: a piece, a strip, and a strip that ends with an ayah mark. */
const UNITS: [Unit, string, string][] = [['word', 'كلمة', 'أظهر الكلمة التالية'], ['line', 'سطر', 'أظهر السطر التالي'], ['ayah', 'آية', 'أظهر الآية التالية']]

/** What brings hidden text back. It takes the middle of the dock while no one is reciting. */
export default function VeilControl() {
  return (
    <Show when={!complete()} fallback={<Finished />}>
      <Show when={control() === 'bar'} fallback={
        <div class="reveal" role="group" aria-label="إظهار النص المخفي">
          {UNITS.map(([unit, name, label]) => <button type="button" class="press" aria-label={label} onClick={() => { buzz(5); void step(unit) }}><i class={`tape ${unit}`} /><span>{name}</span></button>)}
        </div>
      }><PullBar /></Show>
    </Show>
  )
}

/** The page is done. It ignores the first moment, so a fast thumb does not press it by mistake. */
function Finished() {
  const since = performance.now()
  const press = (run: () => void) => () => { if (performance.now() - since > 450) run() }
  return (
    <div class="reveal two" role="group" aria-label="اكتمل الوجه">
      <button type="button" class="press" onClick={press(again)}><Icon name="again" size={18} /><span>أعد إخفاءه</span></button>
      <button type="button" class="press" onClick={press(nextPage)}><span>الوجه التالي</span><Icon name="left" size={18} /></button>
    </div>
  )
}

/**
 * The cover of one line, laid at the thumb. Pulling it to the left uncovers the line as far as the
 * finger has gone. At the end it springs back for the next line. The finger does not have to lift:
 * moving back to the right takes hold of it again.
 */
function PullBar() {
  let bar!: HTMLDivElement
  let pull: Pull | null = null
  let from = 0, top = 0, far = 0, pointer = -1
  const [held, setHeld] = createSignal(false)
  const [used, setUsed] = createSignal(false)
  const place = (share: number) => bar.style.setProperty('--pull', String(share))
  const room = () => bar.clientWidth - 60
  const take = (x: number) => { pull = startPull(); from = x; top = 0; setHeld(!!pull) }
  const drop = (finish: boolean) => { pull?.end(finish); pull = null; setHeld(false); place(0) }
  const down = (e: PointerEvent) => { if (e.button || pointer >= 0) return; pointer = e.pointerId; bar.setPointerCapture(pointer); take(e.clientX) }
  const move = (e: PointerEvent) => {
    if (e.pointerId !== pointer) return
    if (!pull) { far = Math.min(far, e.clientX); if (e.clientX - far > 18) take(e.clientX); return }
    if (e.clientX > from) from = e.clientX
    const share = Math.min(1, (from - e.clientX) / room())
    place(share)
    if (share > top) { top = share; pull.to(share) }
    if (share >= 1) { buzz(8); drop(true); far = e.clientX; setUsed(true) }
  }
  const up = (e: PointerEvent) => { if (e.pointerId !== pointer) return; pointer = -1; if (top > 0.3) setUsed(true); if (pull) drop(false) }
  onCleanup(() => pull?.end(false))
  return (
    <div ref={bar} class="reveal pull" classList={{ held: held(), used: used() }} role="button" tabIndex={0} aria-label="اسحب لليسار ليظهر السطر، أو اضغط Enter"
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); void step('line') } }}>
      <span class="hint">اسحب ليظهر السطر</span>
      <i class="cover" />
      <span class="knob"><Icon name="pull" size={22} /></span>
    </div>
  )
}
