import { Match, onMount, Show, Switch as Choose } from 'solid-js'
import { render } from 'solid-js/web'
import '../styles/app.css'
import '../styles/screens.css'
import { route, sheet, closeSheet, openReader } from './nav'
import { Sheet, Toasts } from './ui'
import Home from './Home'
import Reader from './Reader'
import Dock from './Dock'
import RepeatSheet from './Repeat'
import Index from './Index'
import Onboarding from './Onboarding'
import RecitersSheet from './Reciters'
import { Done, PlayerSheet } from './Player'
import { AboutSheet, DownloadsSheet, SettingsSheet } from './Settings'
import { active, finished, setPlan } from '../core/player'
import { applyTheme, onboarded, plan } from '../core/store'
import { pageOf, rangeOf, type Scope } from '../core/quran'

const pick = (ayah: number, scope: Scope) => {
  if (!active()) setPlan({ ...plan(), scope, range: rangeOf(scope as Exclude<Scope, 'custom'>, ayah) })
  openReader(pageOf(ayah), ayah)
}

function App() {
  onMount(() => document.getElementById('landing')?.remove())
  const reading = () => route().name === 'reader'
  return (
    <>
      <Show when={onboarded()} fallback={<Onboarding />}>
        <div class="under" classList={{ away: reading() }} inert={reading() || !!sheet()}><Home /></div>
        <div inert={!!sheet() || !!finished()}>
          <Show when={reading()}><Reader /></Show>
          <Show when={reading() || active()}><Dock /></Show>
        </div>
        <Choose>
          <Match when={sheet() === 'repeat'}><RepeatSheet /></Match>
          <Match when={sheet() === 'player'}><PlayerSheet /></Match>
          <Match when={sheet() === 'reciters'}><RecitersSheet /></Match>
          <Match when={sheet() === 'settings'}><SettingsSheet /></Match>
          <Match when={sheet() === 'downloads'}><DownloadsSheet /></Match>
          <Match when={sheet() === 'about'}><AboutSheet /></Match>
          <Match when={sheet() === 'index'}><Sheet title="الفهرس" onClose={closeSheet}><Index onPick={pick} /></Sheet></Match>
        </Choose>
        <Show when={finished()}><Done /></Show>
      </Show>
      <Toasts />
    </>
  )
}

export function mount() {
  applyTheme()
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme)
  render(() => <App />, document.getElementById('app')!)
}
