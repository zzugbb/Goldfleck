import { measure, door, load, maxInset, inside } from './layout'
import type { Pick, View, mount } from './scene'

const el = (id: string) => document.getElementById(id)!
const range = el('door') as HTMLInputElement
const depth = el('depth') as HTMLInputElement
const buttons = [...document.querySelectorAll('button')]
const mobile = matchMedia('(max-width:800px)')
const names = {
  front: '层门与轿门',
  section: '轿厢剖视',
  plan: '平层俯视',
  contact: '轿门与包装右侧',
  station: '呼梯面板',
  sill: '地坎与导槽',
  console: '轿内操纵盘',
  lining: '护板与顶灯',
}
const notes = {
  front: el('info').textContent!,
  contact: '俯视轿门与包装右侧。',
  section: '移去顶盖和右壁，从侧后方查看护板、轿底和门扇的相对位置。',
  plan: '移去顶盖和门楣，俯视两组门扇的行程。旋转后可点归位恢复量线。',
  station: '层站面板位于门框右侧。楼层显示与上行呼梯钮为静态外观。',
  sill: '从外向内依次为层门地坎、30 mm 平层缝和轿门地坎。两组门扇各沿两条导槽移动。',
  console: '移去左壁，从轿内看右壁的楼层按钮。横向护板在操作面板前收口。',
  lining: '移去门组，查看三道木护板、通风口和三排嵌入式顶灯。可拖动画面绕看。',
}
let scene: Awaited<ReturnType<typeof mount>>
let mode = 'inspect',
  view: View = 'front',
  previous: HTMLButtonElement | undefined
let animation = 0
let picked: Pick | undefined
function stop() {
  cancelAnimationFrame(animation)
}
function update() {
  const inset = mode === 'cargo' ? depth.valueAsNumber : null
  const r = measure(range.valueAsNumber, inset)
  if (view === 'contact' && !r.touching) {
    view = 'plan'
    setView()
    previous = el('measure') as HTMLButtonElement
  }
  el('contact').hidden = !r.touching
  range.value = String(r.opening)
  el('opening').textContent = r.opening.toLocaleString('en-US')
  range.setAttribute('aria-valuetext', r.opening + ' 毫米')
  scene.update(r.opening, inset)
  if (r.gap === null) return
  depth.setAttribute('aria-valuetext', r.gap + ' 毫米')
  el('gap').textContent = String(r.gap)
  el('gap').dataset.alert = String(r.gap < 0)
  for (const [key, value] of [
    ['side', r.lateral],
    ['top', r.headroom],
    ['rear', r.rear],
  ] as const) {
    el(key).innerHTML =
      key === 'side' && r.gap >= 0 && r.opening < load.width ? '—' : value + ' <small>mm</small>'
  }
  for (const button of buttons)
    if (button.dataset.inset)
      button.setAttribute('aria-pressed', String(Number(button.dataset.inset) === inset))
  const message =
    r.gap < 0
      ? (r.touching ? '门扇已碰到包装。' : '包装挡在门扇行程内。') +
        '再向里推 ' +
        -r.gap +
        ' mm 后，包装与轿门内侧齐平。'
      : (r.gap === 0
          ? '包装与门扇内侧齐平，余量为零。'
          : r.opening === 0
            ? '门已关上。'
            : '包装已让开门扇，可以关门。') +
        (r.rear === 0 ? '已抵住后护板。' : r.opening < load.width ? '重新开到至少 1,040 mm 才能移出。' : '')
  el('result').dataset.alert = String(r.gap <= 0 || r.rear === 0)
  if (el('result').textContent !== message) el('result').textContent = message
}
function setView() {
  el('caption').textContent = picked?.label ?? names[view]
  el('stage').dataset.view = view
  el('info').textContent = picked ? '镜头已对准点选处。选择构件或切换视角可重新取景。' : notes[view]
  const cargo = mode === 'cargo'
  el('cargo').hidden = !cargo
  el('inspect').hidden = cargo
  for (const b of buttons) {
    if (b.dataset.mode) b.setAttribute('aria-pressed', String(b.dataset.mode === mode))
    if (b.dataset.view) b.setAttribute('aria-pressed', String(!picked && b.dataset.view === view))
    if (b.dataset.part)
      b.setAttribute(
        'aria-pressed',
        String(b.dataset.part === (picked?.label.endsWith('地坎') ? 'sill' : picked ? undefined : view)),
      )
  }
  scene.show(view, picked)
}
function show(next: View, button?: HTMLButtonElement, detail?: Pick) {
  stop()
  view = next
  picked = detail
  setView()
  update()
  if (button) {
    previous = button
    if (mobile.matches) {
      el('caption').focus({ preventScroll: true })
      el('visual').scrollIntoView({ block: 'start' })
    }
  }
  el('back').hidden = !mobile.matches || !previous
}
function revealDoors() {
  if (picked || ['lining', 'console', 'station'].includes(view)) show('front')
}
function drive(target: number) {
  revealDoors()
  stop()
  const start = performance.now(),
    from = range.valueAsNumber
  const duration = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : Math.abs(target - from) * 0.56
  function frame(now: number) {
    const t = duration ? Math.min(1, (now - start) / duration) : 1
    const desired = from + (target - from) * t * t * (3 - 2 * t)
    range.value = String(desired)
    const requested = range.valueAsNumber
    update()
    if (t < 1 && range.valueAsNumber === requested) animation = requestAnimationFrame(frame)
  }
  frame(start)
}
async function start() {
  for (const b of buttons) b.disabled = true
  range.disabled = depth.disabled = true
  try {
    const module = await import('./scene')
    scene = await module.mount(el('scene'), (next, detail) => {
      const key = detail?.label.endsWith('地坎') ? 'sill' : next
      previous =
        document.querySelector<HTMLButtonElement>('[data-part="' + key + '"]') ??
        document.querySelector<HTMLButtonElement>('[data-mode="inspect"]')!
      show(next, undefined, detail)
    })
    depth.max = String(maxInset)
    for (const b of buttons) {
      b.disabled = false
      const { mode: tab, view: angle, part, inset } = b.dataset
      if (tab)
        b.onclick = () => {
          if (mode !== tab) {
            mode = tab
            range.value = String(door.width)
          }
          show(mode === 'cargo' ? 'section' : 'front', b)
        }
      if (angle || part) b.onclick = () => show((angle ?? part) as View, b)
      if (inset)
        b.onclick = () => {
          stop()
          depth.value = inset
          range.value = String(door.width)
          update()
        }
    }
    range.disabled = depth.disabled = false
    range.oninput = () => {
      stop()
      revealDoors()
      update()
    }
    depth.oninput = () => {
      stop()
      if (range.valueAsNumber < load.width && depth.valueAsNumber < -inside) depth.value = String(-inside)
      update()
    }
    el('measure').onclick = () => show('plan', el('measure') as HTMLButtonElement)
    el('close').onclick = () => drive(0)
    el('open').onclick = () => drive(door.width)
    el('contact').onclick = () => show('contact', el('contact') as HTMLButtonElement)
    el('reset').onclick = () => scene.reset()
    el('minus').onclick = () => scene.zoom(0.8)
    el('plus').onclick = () => scene.zoom(1.25)
    el('back').onclick = () => {
      previous?.focus({ preventScroll: true })
      previous?.scrollIntoView({ block: 'center' })
    }
    mobile.onchange = () => {
      el('back').hidden = !mobile.matches || !previous
    }
    show('front')
    el('stage').dataset.state = 'ready'
    el('status').hidden = true
  } catch (error) {
    el('stage').dataset.state = 'failed'
    el('scene').replaceChildren()
    el('status').textContent = '三维预览暂不可用，可下载下方模型。'
    console.error(error)
  }
}
void start()
