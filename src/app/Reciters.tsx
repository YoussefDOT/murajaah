import { createSignal, For, onCleanup, Show } from 'solid-js'
import { Icon, Sheet, toast } from './ui'
import { closeSheet } from './nav'
import { applyReciter, status, toggle } from '../core/player'
import { AYAH_TOTAL, RECITERS, type Reciter } from '../core/quran'
import { getUrl, hasCount, storeVersion } from '../core/audio-store'
import { reciterId, setReciterId } from '../core/store'
import { num } from '../core/format'

const SAMPLE = 1 // Al-Fatiha 2
/** A short listen before choosing. One sample at a time. */
export function useSample() {
  const [on, setOn] = createSignal<string | null>(null)
  const a = new Audio()
  a.onended = () => setOn(null)
  const play = async (r: Reciter) => {
    if (on() === r.id) { a.pause(); setOn(null); return }
    if (status() === 'playing') toggle()
    a.pause(); setOn(r.id)
    try { const url = await getUrl(r, SAMPLE); if (on() !== r.id) return; a.src = url; await a.play() } catch { if (on() === r.id) { setOn(null); toast('تحتاج العينة إلى اتصال') } }
  }
  onCleanup(() => a.pause())
  return { on, play }
}

export function ReciterList(p: { list: Reciter[]; onPick: (r: Reciter) => void }) {
  const sample = useSample()
  const saved = (r: Reciter) => { storeVersion(); return hasCount(r.id, 0, AYAH_TOTAL - 1) }
  return (
    <ul class="voices">
      <For each={p.list}>{(r) => (
        <li classList={{ on: reciterId() === r.id }}>
          <button type="button" class="pick press" aria-pressed={reciterId() === r.id} onClick={() => p.onPick(r)}>
            <i class="tick"><Show when={reciterId() === r.id}><span class="pop"><Icon name="check" size={18} /></span></Show></i>
            <span class="grow"><b>{r.name}</b><small>{r.style}<Show when={saved(r) > 10}>، {num(saved(r))} آية على جهازك</Show></small></span>
          </button>
          <button type="button" class="nudge press" aria-label={`${sample.on() === r.id ? 'أوقف' : 'اسمع'} ${r.name}`} onClick={() => sample.play(r)}><Icon name={sample.on() === r.id ? 'pause' : 'play'} size={18} solid /></button>
        </li>
      )}</For>
    </ul>
  )
}

export default function RecitersSheet() {
  return (
    <Sheet title="القارئ" onClose={closeSheet}>
      <p class="note top">كل التلاوات برواية حفص عن عاصم</p>
      <ReciterList list={RECITERS} onPick={(r) => { setReciterId(r.id); applyReciter() }} />
    </Sheet>
  )
}
