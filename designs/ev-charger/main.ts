import type { View } from './scene'

const el = (id: string) => document.getElementById(id)!
const slider = el('shift') as HTMLInputElement
const buttons = [...document.querySelectorAll('button')]
const mobile = matchMedia('(max-width:800px)')
const notes: Partial<Record<View, string>> = {
  home: '点击标注或清单，近看枪头、盘线和立柱。切到「接车充电」，查看同一根枪线伸向车尾的路径。',
  rear: '检修盖位于立柱背面。上方两道支座固定桩体，背壳两侧为散热筋。',
  display: '上方灯条显示样板状态。屏幕上的 02 是桩号，波纹标记指示刷卡位置。',
  plug: '枪头插入圆形挂座，手柄下方的护套连接枪线。取下枪头，可分别检查端面和空座。',
  holder: '移开枪头和枪线，露出挂座内腔。四个固定孔的横向和纵向中心距均为 60 mm。',
  face: '单独查看枪头。平边向上，上排为两个信号孔，中下两排为五个电力触点孔。',
  coil: '线缆从桩体左下方出线，沿弧形挂架绕回，另一端接到握柄尾部。线径 17 mm。',
  gland: '沿左侧枪线向上看，护套上方的两道六角压紧件连接机壳底部。',
  bracket: '上下两道支座把主机固定在立柱上。转向侧面可看机壳接缝、铰链与背部散热筋。',
  service: '检修盖四角固定，锁芯在上方。转到斜侧可看下方五道百叶和板边密封。',
  base: '底板宽 300 mm、深 246 mm。四角固定，柱脚两侧各有两块加强板。',
}
let view: View = 'home',
  previous: HTMLButtonElement | undefined
async function start() {
  for (const b of buttons) b.disabled = true
  slider.disabled = true
  try {
    const { mount, titles, charging } = await import('./scene')
    const scene = await mount((next) => select(next))
    function select(next: View, source?: HTMLButtonElement) {
      view = next
      const active = charging(next)
      const offset = slider.valueAsNumber
      const data = scene.show(next, offset)
      const selected =
        ({ face: 'plug', holder: 'plug', gland: 'coil', bracket: 'service' } as Partial<Record<View, View>>)[
          view
        ] ?? view
      el('caption').textContent = titles[next]
      el('stage').dataset.view = next
      el('info').textContent = notes[next] ?? ''
      el('inspect').hidden = active
      el('charging').hidden = !active
      el('spacing').textContent = String(data.spacing)
      for (const key of ['plug', 'coil', 'service']) el(key + '-options').hidden = selected !== key
      for (const b of buttons) {
        const { mode, part, view: angle, x } = b.dataset
        if (mode || part || angle || x)
          b.setAttribute(
            'aria-pressed',
            String(
              mode === (active ? 'charge' : 'idle') ||
                part === selected ||
                angle === view ||
                x === String(offset),
            ),
          )
        b.hidden = !!angle && b.closest('.views') !== null && charging(angle as View) !== active
      }
      const display = (offset > 0 ? '+' : '') + offset
      el('offset').textContent = display
      slider.setAttribute('aria-valuetext', display + ' 毫米')
      for (const key of ['margin', 'height', 'gap'] as const)
        el(key).innerHTML = Math.round(data[key]) + ' <small>mm</small>'
      const outside = data.margin < 0
      el('margin').dataset.alert = el('result').dataset.alert = String(outside)
      el('result').textContent =
        '两端直距 ' +
        (data.straight / 1000).toFixed(2) +
        ' m。' +
        (outside
          ? '外缘伸入通行带 ' + Math.round(-data.margin) + ' mm。'
          : '外缘距通行带还有 ' + Math.round(data.margin) + ' mm。')
      if (source) {
        previous = source
        if (mobile.matches) {
          el('caption').focus({ preventScroll: true })
          el('visual').scrollIntoView({ block: 'start' })
        }
      } else if (!active) {
        previous =
          document.querySelector<HTMLButtonElement>('button[data-part="' + selected + '"]') ??
          document.querySelector<HTMLButtonElement>('[data-mode=idle]')!
      }
      el('back').hidden = !mobile.matches || !previous
    }
    for (const b of buttons) {
      const { mode, view: angle, part, x } = b.dataset
      if (mode || angle || part)
        b.onclick = () => select((angle ?? part ?? (mode === 'charge' ? 'bay' : 'home')) as View, b)
      if (x)
        b.onclick = () => {
          slider.value = x
          select(view, b)
        }
      b.disabled = false
    }
    slider.disabled = false
    slider.oninput = () => select(view)
    el('reset').onclick = scene.reset
    el('plus').onclick = () => scene.zoom(1.25)
    el('minus').onclick = () => scene.zoom(0.8)
    el('back').onclick = () => {
      previous?.focus({ preventScroll: true })
      previous?.scrollIntoView({ block: 'center' })
    }
    mobile.onchange = () => {
      el('back').hidden = !mobile.matches || !previous
    }
    select('home')
    previous = undefined
    el('back').hidden = true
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
