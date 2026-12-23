import { createSignal, For, onCleanup, onMount, Show, type JSX } from 'solid-js'
import { Portal } from 'solid-js/web'
import { ICONS, type IconName } from './icons.gen'
import { closeAll, depth } from './nav'
import { num } from '../core/format'

export const Icon = (p: { name: IconName; size?: number; solid?: boolean }) => (
  <svg class="icon" classList={{ solid: p.solid }} viewBox="0 0 24 24" aria-hidden="true" style={p.size ? { width: `${p.size}px`, height: `${p.size}px` } : undefined} innerHTML={ICONS[p.name]} />
)

export const Fab = (p: { icon: IconName; label: string; on?: boolean; onClick: () => void; class?: string }) => (
  <button type="button" class={`fab glass press ${p.class ?? ''}`} classList={{ on: p.on }} aria-label={p.label} title={p.label} onClick={p.onClick}><Icon name={p.icon} /></button>
)

/** Round at the base and pointed at the tip, like the petals drawn around ayah numbers. */
const petalPath = (n: number, ro: number, ri: number) => {
  const h = ro - ri, w = Math.min(h * 0.9, Math.tan(Math.PI / n) * ((ro + ri) / 2) * 1.12)
  return `M0 ${-ri}C${w * 0.8} ${-ri} ${w * 1.1} ${-ro + h * 0.42} 0 ${-ro}C${-w * 1.1} ${-ro + h * 0.42} ${-w * 0.8} ${-ri} 0 ${-ri}Z`
}
/** The ornament that closes an ayah. n repeats make n petals, and each finished one fills. */
export function Rosette(p: { n: number; done: number; size: number; join?: boolean; children?: JSX.Element }) {
  const MANY = 16
  const n = () => Math.max(1, p.n)
  // Few repeats still draw a full flower: each repeat then owns two petals or more.
  const shown = () => (n() > MANY ? MANY : n() < 8 ? n() * Math.ceil(8 / n()) : n())
  const lit = () => Math.round((Math.min(p.done, n()) / n()) * shown())
  const d = () => petalPath(shown(), 50, p.size < 60 ? 27 : 29)
  return (
    <span class="rosette" classList={{ join: p.join }} style={{ width: `${p.size}px`, height: `${p.size}px` }}>
      <svg viewBox="-50 -50 100 100" aria-hidden="true">
        <For each={Array.from({ length: shown() }, (_, i) => i)}>{(i) => (
          <g transform={`rotate(${(i * 360) / shown()})`}><path class="p0" d={d()} /><path class="p1" classList={{ off: i >= lit() }} d={d()} /></g>
        )}</For>
      </svg>
      <b style={{ 'font-size': `${Math.round(p.size * 0.3)}px` }}>{p.children}</b>
    </span>
  )
}

export function Stepper(p: { value: number; min: number; max: number; label: string; format?: (n: number) => string; onChange: (n: number) => void }) {
  let hold = 0, repeat = 0
  const step = (by: number) => { const v = Math.min(p.max, Math.max(p.min, p.value + by)); if (v !== p.value) p.onChange(v) }
  const press = (by: number) => (e: PointerEvent) => { if (e.button) return; step(by); hold = window.setTimeout(() => { repeat = window.setInterval(() => step(by), 70) }, 380) }
  const release = () => { clearTimeout(hold); clearInterval(repeat) }
  onCleanup(release)
  const button = (by: number, icon: IconName, label: string) => (
    <button type="button" class="press" aria-label={`${label}: ${p.label}`} disabled={by < 0 ? p.value <= p.min : p.value >= p.max}
      onPointerDown={press(by)} onPointerUp={release} onPointerLeave={release} onPointerCancel={release}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); step(by) } }}><Icon name={icon} size={18} /></button>
  )
  return (
    <span class="stepper" role="group" aria-label={p.label}>
      {button(1, 'plus', 'زيادة')}
      <output><Show when={(p.format ?? num)(p.value)} keyed>{(t) => <span class="pop">{t}</span>}</Show></output>
      {button(-1, 'minus', 'نقص')}
    </span>
  )
}

export function Segmented<T extends string | number>(p: { options: [T, string][]; value: T | null; label: string; grid?: boolean; onChange: (v: T) => void }) {
  return (
    <div class="seg" classList={{ two: p.grid }} role="group" aria-label={p.label}>
      <For each={p.options}>{([v, t]) => <button type="button" class="press" aria-pressed={p.value === v} onClick={() => p.onChange(v)}>{t}</button>}</For>
    </div>
  )
}

export const Switch = (p: { on: boolean; label: string; onChange: (v: boolean) => void }) => (
  <button type="button" class="switch" role="switch" aria-checked={p.on} aria-label={p.label} onClick={() => p.onChange(!p.on)}><i /></button>
)

/** A panel from the bottom on phones and at the side on wide screens. Drag down to dismiss. */
export function Sheet(p: { title: string; onClose: () => void; children: JSX.Element; foot?: JSX.Element; short?: boolean }) {
  let panel!: HTMLDivElement
  const [out, setOut] = createSignal(false)
  const nested = depth() > 1
  const close = (done = p.onClose) => { if (out()) return; setOut(true); panel.style.transform = ''; setTimeout(done, 220) }
  let y0 = 0, dy = 0, t0 = 0, dragging = false
  const down = (e: PointerEvent) => { dragging = true; y0 = e.clientY; dy = 0; t0 = performance.now(); (e.currentTarget as Element).setPointerCapture(e.pointerId); panel.style.transition = 'none'; panel.style.animation = 'none' }
  const move = (e: PointerEvent) => { if (!dragging) return; dy = Math.max(0, e.clientY - y0); panel.style.transform = `translateY(${dy}px)` }
  const up = () => {
    if (!dragging) return
    dragging = false
    if (dy > 140 || dy / (performance.now() - t0) > 0.6) { panel.style.transition = ''; requestAnimationFrame(() => close(closeAll)) }
    else { panel.style.transition = 'transform .5s var(--soft)'; panel.style.transform = '' }
  }
  const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); close() } }
  onMount(() => { const back = document.activeElement as HTMLElement | null; panel.focus({ preventScroll: true }); addEventListener('keydown', key); onCleanup(() => { removeEventListener('keydown', key); back?.focus?.({ preventScroll: true }) }) })
  return (
    <Portal>
      <div class="shade" classList={{ out: out() }} onClick={() => close(closeAll)} />
      <div ref={panel} class="sheet" classList={{ out: out(), 'has-foot': !!p.foot, short: p.short, nested }} role="dialog" aria-modal="true" aria-label={p.title} tabIndex={-1} style={{ outline: 'none' }}>
        <div class="body">{p.children}</div>
        <div class="fade-top" />
        <div class="grab" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} />
        <h2 class="title">{p.title}</h2>
        <Fab icon={nested ? 'right' : 'close'} label={nested ? 'رجوع' : 'إغلاق'} onClick={() => close()} />
        <Show when={p.foot}><div class="foot">{p.foot}</div></Show>
      </div>
    </Portal>
  )
}

const [message, setMessage] = createSignal('')
let hide = 0
export const toast = (t: string) => { setMessage(''); clearTimeout(hide); requestAnimationFrame(() => setMessage(t)); hide = window.setTimeout(() => setMessage(''), 3200) }
export const Toasts = () => <Show when={message()}><div class="toast" role="status">{message()}</div></Show>

/** Runs once when the element first comes near the screen. */
export function whenNear(el: () => HTMLElement, run: () => void) {
  onMount(() => { const io = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) { io.disconnect(); run() } }, { rootMargin: '600px' }); io.observe(el()); onCleanup(() => io.disconnect()) })
}
