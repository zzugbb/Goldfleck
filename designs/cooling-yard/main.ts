import { createScene, captions, type View, type State } from './scene'
import { lateral, road, gate, gateGaps, reverseDistance, route, parking, westGap, eastGap } from './layout'

const el = <T extends HTMLElement = HTMLElement>(q: string) => document.querySelector<T>(q)!
const buttons = (s: string) => [...document.querySelectorAll<HTMLButtonElement>(s)]
const select = (b: HTMLButtonElement, value: boolean) => b.setAttribute('aria-pressed', String(value))
const range = el<HTMLInputElement>('#travel'),
  occupied = el<HTMLInputElement>('#occupied')
const ends = buttons('.ends button'),
  back = el<HTMLButtonElement>('#back')
const state: State = { moving: false, which: 0, occupied: true, d: reverseDistance }
const bench = el('.bench')
bench.inert = true
async function start() {
  const scene = await createScene(() => show('home'))
  const { vehicle } = scene
  const fmt = (n: number) => n.toFixed(2)
  const mm = (n: number) => Math.round(n * 1000)
  let current: View = 'home',
    last: HTMLButtonElement
  function show(view: View) {
    current = view
    back.hidden = true
    for (const detail of ['anchor', 'ports']) {
      const button = el<HTMLButtonElement>('#' + detail)
      button.hidden = !['one', 'two', 'anchor', 'ports'].includes(view)
      select(button, view === detail)
    }
    for (const b of buttons('[data-view],[data-focus]'))
      select(b, (b.dataset.focus ?? b.dataset.view) === view)
    el('#caption').textContent = captions[view]
    scene.fit(view)
  }
  function stops() {
    if (!state.moving) return [0, road.z - (gate.start + gate.end) / 2, reverseDistance]
    const { limit } = route(state.which, vehicle, state.occupied)
    return [0, limit < lateral ? limit / 2 : lateral, limit]
  }
  function update(distance: number) {
    const { moving, which, occupied: taken } = state
    const steps = stops(),
      limit = steps[2]
    const reached = mm(distance) >= mm(limit)
    state.d = reached ? limit : Math.max(0, distance)
    const d = state.d
    range.max = String(mm(limit))
    range.value = String(mm(d))
    range.setAttribute('aria-valuetext', d.toFixed(3) + ' 米')
    el('output').textContent = d.toFixed(moving ? 3 : 2)
    el('.line label').textContent = moving ? '移出行程' : '倒车行程'
    const labels = moving
      ? ['机位', limit < lateral ? '中段' : '通道', taken ? '碰点' : '主路']
      : ['主路', '道口', '停妥']
    ends.forEach((b, i) => {
      b.textContent = labels[i]
      select(b, mm(steps[i]) === mm(d))
    })
    el('#readout').classList.toggle('warn', moving && taken)
    const title = el('#outcome'),
      note = el('#note')
    if (!moving) {
      const crossing =
        Math.abs(road.z - d - (gate.start + gate.end) / 2) <= (vehicle.length + gate.end - gate.start) / 2
      const { west, east } = gateGaps(vehicle.width)
      const { side, front, rear } = parking(road.z - d, vehicle)
      title.textContent =
        front >= 0
          ? '车位内 · 单侧余量 ' + mm(side) + ' mm'
          : '距完全入位 ' + (-front < 1 ? Math.ceil(-front * 1000) + ' mm' : fmt(-front) + ' m')
      note.textContent =
        front >= 0
          ? '按标线中心量，车头余 ' +
            mm(front) +
            ' mm，车尾余 ' +
            mm(rear) +
            ' mm。切换「整机移出」核对通道。'
          : crossing
            ? '含后视镜，距道口西侧 ' + mm(west) + ' mm，东侧 ' + mm(east) + ' mm。车辆沿车位中心线直退。'
            : '车长 ' +
              fmt(vehicle.length) +
              ' m，含后视镜宽 ' +
              fmt(vehicle.width) +
              ' m。沿车位中心线从主路直线倒入。'
    } else if (taken) {
      title.textContent =
        (which ? '出场段' : '横移段') +
        (reached ? ' · 已触及车身外廓' : ' · 距碰点 ' + (limit - d).toFixed(3) + ' m')
      note.textContent =
        (which
          ? '横移到通道后，再向主路移动 ' + mm(limit - lateral) + ' mm 就会遇到车尾。'
          : '还没到通道中心，基础外廓就会碰到车侧。') + '取消停车勾选可看完整路线。'
    } else {
      title.textContent = reached
        ? '已移至主路'
        : (d < lateral ? '向西横移' : '向南出场') + ' · 剩余 ' + (limit - d).toFixed(3) + ' m'
      note.textContent =
        '道口西侧余 ' +
        fmt(westGap) +
        ' m，东侧余 ' +
        fmt(eastGap) +
        ' m。投影沿固定朝向平移，全程 ' +
        fmt(limit) +
        ' m。'
    }
    scene.update(state)
  }
  function mode(moving: boolean) {
    state.moving = moving
    el('#choose').hidden = !moving
    for (const b of buttons('[data-mode]')) select(b, (b.dataset.mode === 'move') === moving)
    for (const b of buttons('[data-station]')) select(b, Number(b.dataset.station) === state.which)
    update(stops()[2])
    show(moving ? 'plan' : 'home')
  }
  for (const b of buttons('[data-mode]')) b.onclick = () => mode(b.dataset.mode === 'move')
  for (const b of buttons('[data-station]'))
    b.onclick = () => {
      state.which = b.dataset.station === '1' ? 1 : 0
      mode(true)
    }
  occupied.onchange = () => {
    state.occupied = occupied.checked
    update(state.occupied ? stops()[2] : state.d)
    show('plan')
  }
  for (const detail of ['anchor', 'ports'] as const) {
    el('#' + detail).onclick = () => {
      const restore = !back.hidden
      show(detail)
      back.hidden = !restore
    }
  }
  for (const b of buttons('[data-view]')) b.onclick = () => show(b.dataset.view as View)
  for (const b of buttons('[data-focus]'))
    b.onclick = () => {
      const view = b.dataset.focus as View
      if (view === 'one' || view === 'two') {
        state.which = view === 'one' ? 0 : 1
        if (state.moving) {
          mode(true)
          update(0)
        } else update(state.d)
      }
      show(view)
      if (matchMedia('(max-width:820px)').matches) {
        last = el('#index [data-focus="' + view + '"]')
        back.hidden = false
        el('figure').scrollIntoView({ block: 'nearest' })
        el('#caption').focus({ preventScroll: true })
      }
    }
  back.onclick = () => {
    last.focus()
    last.scrollIntoView({ block: 'center' })
  }
  // A preset locates the subject even after orbiting or panning. Dragging
  // keeps the chosen overview or gate close-up while the subject passes.
  function locate(i: number) {
    update(stops()[i])
    show(state.moving ? 'plan' : i === 0 ? 'home' : i === 1 ? 'entry' : 'bay')
  }
  ends.forEach((b, i) => (b.onclick = () => locate(i)))
  range.oninput = () => {
    const d = Number(range.value)
    if (d === Number(range.max) && (state.moving || current === 'entry')) return locate(2)
    if (d === 0 && current === 'entry') return locate(0)
    if (current !== 'home' && current !== 'plan' && (current !== 'entry' || (state.moving && state.occupied)))
      show(state.moving ? 'plan' : 'home')
    update(d / 1000)
  }
  el('#reset').onclick = () => show('home')
  el('#plus').onclick = () => scene.zoom(1.35)
  el('#minus').onclick = () => scene.zoom(1 / 1.35)
  mode(false)
  el('#stage').dataset.state = 'ready'
  el('#status').hidden = true
  bench.inert = false
}
start().catch((error) => {
  console.error(error)
  el('#stage').dataset.state = 'failed'
  el('#status').textContent = '三维视图暂不可用，仍可下载场坪模型。'
})
