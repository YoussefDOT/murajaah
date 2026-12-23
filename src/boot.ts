import { loadUiFont } from './core/fonts'

// The first thing that runs. It shows either the install page or the app, and starts the
// service worker that makes every later visit open from the device.
const root = document.documentElement
const $ = (id: string) => document.getElementById(id)!
void loadUiFont().catch(() => {})
const app = () => import('./app/main')

let opened = false
async function openApp() {
  if (opened) return
  opened = true
  let mount: () => void
  try { ({ mount } = await app()) }
  catch (e) {
    // The connection dropped while the app was loading. Start over, a few times at most.
    const n = +(sessionStorage.getItem('mj.again') ?? 0)
    if (n >= 5) { opened = false; hint('تعذّر فتح التطبيق. تأكد من الاتصال ثم حاول مرة أخرى'); throw e }
    sessionStorage.setItem('mj.again', String(n + 1))
    await wait(400 * (n + 1))
    location.reload()
    return
  }
  try { sessionStorage.removeItem('mj.again') } catch { /* blocked */ }
  root.dataset.mode = root.dataset.mode === 'app' ? 'app' : 'web'
  mount()
}

type State = 'install' | 'loading' | 'open'
const TEXT: Record<State, string> = { install: 'ثبّت التطبيق', loading: 'جارٍ التثبيت', open: 'افتح التطبيق' }
let state: State = 'install'
function show(next: State) {
  if (state === next) return
  state = next
  const go = $('go') as HTMLAnchorElement
  go.dataset.state = next
  go.setAttribute('aria-disabled', String(next === 'loading'))
  const span = document.createElement('span')
  span.textContent = TEXT[next]
  go.querySelector('span')!.replaceWith(span)
  if (next === 'open') { go.href = './?open=1'; go.target = '_blank'; go.rel = 'noopener'; go.removeAttribute('role') }
  else { go.removeAttribute('href'); go.setAttribute('role', 'button') }
}
const hint = (t: string) => { $('hint').textContent = t }
const store = (k: string, v?: string) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v) } catch { /* blocked */ } return null }

const ua = navigator.userAgent
const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)
const android = /Android/.test(ua)
const inApp = /FBAN|FBAV|Instagram|Line\/|Twitter|Snapchat|TikTok|musical_ly|; wv\)/.test(ua)
const macSafari = !ios && /Macintosh/.test(ua) && /Version\/\d+/.test(ua) && /Safari/.test(ua) && !/Chrome|Chromium|Edg/.test(ua)

const ICON = {
  share: '<path d="M12 2v13"/><path d="m16 6-4-4-4 4"/><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/>',
  add: '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M8 12h8M12 8v8"/>',
  menu: '<circle cx="12" cy="5" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="12" cy="19" r="1"/>',
  tap: '<path d="M20 6 9 17l-5-5"/>',
  globe: '<circle cx="12" cy="12" r="10"/><path d="M12 2a15 15 0 0 0 0 20 15 15 0 0 0 0-20M2 12h20"/>',
}
/** Browsers that cannot show an install prompt get the exact steps instead. */
function steps(): [string, [keyof typeof ICON, string][]] {
  if (inApp) return ['افتح الصفحة في متصفحك أولًا', [['menu', 'المس قائمة الخيارات في أعلى الشاشة'], ['globe', 'اختر «فتح في المتصفح»'], ['tap', 'ثم المس «ثبّت التطبيق» من هناك']]]
  if (ios) return ['أضفه إلى شاشتك الرئيسية', [['share', 'المس زر المشاركة في شريط المتصفح'], ['add', 'اختر «إضافة إلى الشاشة الرئيسية»'], ['tap', 'المس «إضافة»، ثم افتحه من شاشتك']]]
  if (macSafari) return ['أضفه إلى شريط التطبيقات', [['share', 'المس زر المشاركة في أعلى Safari'], ['add', 'اختر «إضافة إلى Dock»'], ['tap', 'ثم افتحه من الشريط']]]
  if (android) return ['ثبّته من قائمة المتصفح', [['menu', 'المس قائمة الخيارات'], ['add', 'اختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية»'], ['tap', 'أكّد، ثم افتحه من شاشتك']]]
  return ['متصفحك لا يثبّت التطبيقات', [['globe', 'افتح هذه الصفحة في Chrome أو Edge'], ['tap', 'أو تابع هنا، فكل شيء يعمل في المتصفح أيضًا']]]
}
function explain() {
  const [title, list] = steps()
  const box = $('how')
  box.setAttribute('aria-label', title)
  box.innerHTML = `<h2>${title}</h2><ol>${list.map(([i, t]) => `<li><svg viewBox="0 0 24 24" aria-hidden="true">${ICON[i]}</svg><span>${t}</span></li>`).join('')}</ol><button type="button">حسنًا</button>`
  box.hidden = false
  const button = box.querySelector('button')!
  button.onclick = () => { box.hidden = true; $('go').focus({ preventScroll: true }) }
  button.focus({ preventScroll: true })
}

const installed = async () => { try { return ((await navigator.getInstalledRelatedApps?.()) ?? []).length > 0 } catch { return false } }
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
let done = false
function ready() { done = true; store('mj.installed', '1'); show('open') }

async function install() {
  if (state === 'loading') return
  if (!window.__prompt && !ios && !inApp && !macSafari && 'onbeforeinstallprompt' in window) {
    // The browser may still be deciding whether to offer it.
    show('loading')
    await Promise.race([new Promise((r) => addEventListener('promptready', r, { once: true })), wait(2500)])
    show('install')
    if (!window.__prompt && (await installed())) return ready()
  }
  const e = window.__prompt
  if (!e) return explain()
  window.__prompt = undefined
  let outcome = 'dismissed'
  try { await e.prompt(); outcome = (await e.userChoice).outcome } catch { return explain() }
  if (outcome !== 'accepted') { hint('لم يُثبّت. يمكنك المحاولة مرة أخرى أو المتابعة هنا'); return }
  hint('')
  show('loading')
  // Android builds the app on a server first, so ask the device until it is really there.
  const canAsk = !!navigator.getInstalledRelatedApps
  for (let t = 0; t < 40 && !done; t++) {
    await wait(1000)
    if (await installed()) return ready()
    if (gotEvent && (!canAsk || t - eventAt > 12)) return ready()
    eventAt = gotEvent ? eventAt : t
  }
  if (!done) ready()
}
let gotEvent = false, eventAt = 0
addEventListener('appinstalled', () => { gotEvent = true; if (state === 'install') { hint(''); show('loading'); void wait(1500).then(ready) } })

function landing() {
  const petals = $('go').querySelector('svg')!
  petals.innerHTML = Array.from({ length: 8 }, (_, i) => `<g transform="rotate(${i * 45})"><path style="animation-delay:${i * 0.1}s" d="M0-20C15-28 15-40 0-50-15-40-15-28 0-20Z"/></g>`).join('')
  const go = $('go') as HTMLAnchorElement
  const press = (e: Event) => {
    if (state !== 'open') { e.preventDefault(); void install(); return }
    // If the app takes over, this page goes to the background. If not, say where to find it.
    setTimeout(() => { if (!document.hidden) hint('لم يفتح؟ افتحه من شاشتك الرئيسية أو من قائمة تطبيقاتك') }, 1600)
  }
  go.addEventListener('click', press)
  go.addEventListener('keydown', (e) => { if (state !== 'open' && (e.key === 'Enter' || e.key === ' ')) press(e) })
  $('web').addEventListener('click', () => { try { sessionStorage.setItem('mj.web', '1') } catch { /* blocked */ } void openApp() })
  if (new URLSearchParams(location.search).has('open')) { show('open'); hint('افتح التطبيق من شاشتك الرئيسية أو من قائمة تطبيقاتك') }
  else if (store('mj.installed') === '1' && !window.__prompt) show('open')
  void installed().then((yes) => { if (yes) ready() })
  // A new prompt means the app is not on the device any more.
  addEventListener('promptready', () => { if (state === 'open' && !done) { store('mj.installed', '0'); hint(''); show('install') } })
  // Have the app ready before "continue in browser" is pressed.
  const idle = window.requestIdleCallback ?? ((f: () => void) => setTimeout(f, 600))
  addEventListener('load', () => idle(() => void app().catch(() => {})))
}

if (root.dataset.mode === 'landing') landing()
else void openApp()

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  const warm = () => void navigator.serviceWorker.ready.then((r) => r.active?.postMessage('warm'))
  const start = async () => {
    let reg: ServiceWorkerRegistration | undefined
    for (let tries = 0; !reg && tries < 6; tries++) {
      reg = await navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).catch(() => undefined)
      if (!reg) await wait(500 * 2 ** tries)
    }
    if (!reg) return
    // The later calls only pick up files that a weak network dropped the first time.
    for (const ms of [1200, 15_000, 60_000]) setTimeout(warm, ms)
    document.addEventListener('visibilitychange', () => { if (!document.hidden) { void reg.update().catch(() => {}); warm() } })
    addEventListener('online', warm)
  }
  if (document.readyState === 'complete') void start(); else addEventListener('load', () => void start())
}
