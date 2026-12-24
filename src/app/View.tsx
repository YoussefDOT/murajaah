import { For, onCleanup, onMount, Show } from 'solid-js'
import { Icon, Segmented, Sheet, Switch } from './ui'
import { closeSheet, openSheet } from './nav'
import { ACTS, buttonName, pressedNow, setPressedNow } from './remote'
import { bindings, control, earbuds, edge, setBindings, setControl, setEarbuds, setEdge, setView, view } from '../core/store'
import type { Act, Way } from '../core/press'

/** A small open page with its lines, to show what a choice looks like. */
const Leaf = (p: { side?: 'right' | 'left' }) => <i class={`leaf ${p.side ?? ''}`}><i /><i /><i /><i /><i /></i>

export function ViewSheet() {
  const buttons = () => Object.keys(bindings())
  return (
    <Sheet title="المصحف" onClose={closeSheet}>
      <h3 class="label first">الانتقال بين الأوجه</h3>
      <div class="looks" role="group" aria-label="الانتقال بين الأوجه">
        <button type="button" class="look press" aria-pressed={view() === 'pages'} onClick={() => setView('pages')}><span class="scene across"><Leaf side="left" /><Leaf side="right" /><Leaf side="left" /></span><b>تقليب</b><small>يمينًا ويسارًا</small></button>
        <button type="button" class="look press" aria-pressed={view() === 'scroll'} onClick={() => setView('scroll')}><span class="scene down"><Leaf side="right" /><Leaf side="left" /></span><b>تمرير</b><small>لأعلى ولأسفل</small></button>
      </div>
      <div class="group spaced">
        <div class="row"><span class="grow"><span class="t">خط جهة الوجه</span><span class="s">على يمين الوجه الأيمن ويسار الأيسر</span></span><Switch label="خط جهة الوجه" on={edge()} onChange={setEdge} /></div>
      </div>
      <h3 class="label">إخفاء النص</h3>
      <div class="group">
        <div class="row stack"><span class="t">يظهر النص المخفي بـ</span><Segmented label="طريقة إظهار النص المخفي" options={[['buttons', 'أزرار'], ['bar', 'شريط تسحبه']]} value={control()} onChange={setControl} />
          <span class="s gap">{control() === 'bar' ? 'كل سحبة لليسار تُظهر سطرًا، ثم يعود الشريط إلى أوله' : 'زر للكلمة وزر للسطر وزر للآية'}</span></div>
        <button type="button" class="row" onClick={() => openSheet('remote')}><Icon name="button" /><span class="grow"><span class="t">زر خارجي</span><span class="s">{buttons().length ? buttons().map(buttonName).join('، ') : 'بلوتوث أو سماعة أو لوحة مفاتيح'}</span></span><Icon name="left" size={18} /></button>
      </div>
      <p class="note">ومع القارئ يظهر النص المخفي كلمة كلمة وهو يقرأ</p>
    </Sheet>
  )
}

const WAYS: [Way, string][] = [['press', 'ضغطة'], ['double', 'ضغطتان'], ['hold', 'ضغطة طويلة']]
export function RemoteSheet() {
  const ids = () => Object.keys(bindings())
  const set = (id: string, way: Way, act: string) => { const b = { ...bindings()[id] }; if (act) b[way] = act as Act; else delete b[way]; setBindings({ ...bindings(), [id]: b }) }
  const remove = (id: string) => { const all = { ...bindings() }; delete all[id]; setBindings(all); if (pressedNow()?.id === id) setPressedNow(null) }
  onMount(() => { setPressedNow(null); onCleanup(() => setPressedNow(null)) })
  return (
    <Sheet title="زر خارجي" onClose={closeSheet}>
      <div class="listen" role="status">
        <Show when={pressedNow()} keyed fallback={<><span class="ring"><Icon name="button" size={30} /></span><b>اضغط زرّك الآن</b><small>بعد توصيله من إعدادات البلوتوث في جهازك</small></>}>
          {(p) => <><span class="ring on pop"><Icon name="check" size={30} /></span><b>{buttonName(p.id)}</b><small>وصلت الضغطة. اختر ما يفعله من القائمة</small></>}
        </Show>
      </div>
      <For each={ids()}>{(id) => (
        <section class="group key" classList={{ lit: pressedNow()?.id === id }}>
          <div class="row"><b class="grow">{buttonName(id)}</b><button type="button" class="nudge press" aria-label={`احذف ${buttonName(id)}`} onClick={() => remove(id)}><Icon name="trash" size={18} /></button></div>
          <For each={id.startsWith('media:') ? WAYS.slice(0, 1) : WAYS}>{([way, name]) => (
            <label class="row"><span class="t">{name}</span><span class="choose"><select onChange={(e) => set(id, way, e.currentTarget.value)}>
              <option value="" selected={!bindings()[id]?.[way]}>لا شيء</option>
              <For each={ACTS}>{([act, text]) => <option value={act} selected={bindings()[id]?.[way] === act}>{text}</option>}</For>
            </select><Icon name="down" size={18} /></span></label>
          )}</For>
        </section>
      )}</For>
      <div class="group spaced">
        <div class="row"><Icon name="earbuds" /><span class="grow"><span class="t">أزرار السماعة</span><span class="s">تُظهر النص المخفي والقارئ متوقف</span></span><Switch label="أزرار السماعة" on={earbuds()} onChange={setEarbuds} /></div>
      </div>
      <p class="note">يعمل أي زر بلوتوث يتصل كلوحة مفاتيح، مثل مقلّب الصفحات، وأي زر وسائط. أما أزرار الصوت في الهاتف نفسه فلا يمرّرها النظام إلى تطبيقات المتصفح</p>
    </Sheet>
  )
}
