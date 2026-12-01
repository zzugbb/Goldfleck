type Parameter = 'x' | 'y' | 'blur' | 'spread' | 'opacity'
type Layer = Record<Parameter, number> & { color: string }
type Control = {
  key: Parameter
  label: string
  min: number
  max: number
  suffix: string
}

const controls: Control[] = [
  { key: 'x', label: '水平', min: -160, max: 160, suffix: 'px' },
  { key: 'y', label: '垂直', min: -160, max: 160, suffix: 'px' },
  { key: 'blur', label: '模糊', min: 0, max: 160, suffix: 'px' },
  { key: 'spread', label: '扩散', min: -80, max: 80, suffix: 'px' },
  { key: 'opacity', label: '不透明度', min: 0, max: 100, suffix: '%' },
]
const layers: Layer[] = [
  { x: 24, y: 28, blur: 36, spread: 2, opacity: 64, color: '#8b342a' },
  { x: 3, y: 5, blur: 4, spread: 0, opacity: 37, color: '#492d38' },
]
let active = 0
let copyTimer = 0

const sample = document.querySelector<HTMLElement>('#sample')!
const css = document.querySelector<HTMLElement>('#css')!
const tabs = document.querySelector<HTMLElement>('#layers')!
const sliders = document.querySelector<HTMLElement>('#sliders')!
const add = document.querySelector<HTMLButtonElement>('#add')!
const remove = document.querySelector<HTMLButtonElement>('#remove')!
const color = document.querySelector<HTMLInputElement>('#color')!
const hex = document.querySelector<HTMLInputElement>('#hex')!
const copy = document.querySelector<HTMLButtonElement>('#copy')!
const notice = document.querySelector<HTMLElement>('#notice')!

function layerCss(layer: Layer) {
  const [red, green, blue] = [1, 3, 5].map((index) =>
    parseInt(layer.color.slice(index, index + 2), 16),
  )
  return `${layer.x}px ${layer.y}px ${layer.blur}px ${layer.spread}px rgba(${red}, ${green}, ${blue}, ${layer.opacity / 100})`
}

function draw() {
  const shadows = layers.map(layerCss)
  sample.style.boxShadow = shadows.join(', ')
  css.textContent = 'box-shadow:\n  ' + shadows.join(',\n  ') + ';'
  clearTimeout(copyTimer)
  copy.textContent = '复制 CSS'
  notice.textContent = ''
}

function paintRange(range: HTMLInputElement) {
  const fraction =
    (Number(range.value) - Number(range.min)) /
    (Number(range.max) - Number(range.min))
  range.style.setProperty('--fill', fraction * 100 + '%')
}

const rows = controls.map(({ key, label, min, max, suffix }) => {
  const row = document.createElement('div')
  row.className = 'slider-row'
  row.innerHTML = `<label for="range-${key}">${label}</label>
    <input type="range" id="range-${key}" min="${min}" max="${max}" step="1">
    <input type="number" id="num-${key}" aria-label="${label}数值（${suffix}）" min="${min}" max="${max}" step="1">
    <span class="suffix" aria-hidden="true">${suffix}</span>`
  sliders.append(row)
  const range = row.querySelector<HTMLInputElement>('input[type=range]')!
  const number = row.querySelector<HTMLInputElement>('input[type=number]')!

  function setValue(value: number, updateNumber: boolean) {
    layers[active][key] = value
    range.value = String(value)
    range.setAttribute('aria-valuetext', value + ' ' + suffix)
    if (updateNumber) number.value = String(value)
    paintRange(range)
    draw()
  }

  range.addEventListener('input', () => setValue(range.valueAsNumber, true))
  number.addEventListener('input', () => {
    if (number.value && number.validity.valid)
      setValue(number.valueAsNumber, false)
  })
  number.addEventListener('blur', () => {
    const value = number.valueAsNumber
    const wasEmpty = !Number.isFinite(value)
    const committed = wasEmpty
      ? layers[active][key]
      : Math.max(min, Math.min(max, Math.round(value)))
    setValue(committed, true)
    if (wasEmpty)
      notice.textContent = label + '已恢复为 ' + committed + suffix + '。'
    else if (committed !== value)
      notice.textContent = label + '已调整为 ' + committed + suffix + '。'
  })

  return { key, suffix, range, number }
})

function selectLayer(index: number, focus = false) {
  active = index
  const fragment = document.createDocumentFragment()
  layers.forEach((_, position) => {
    const button = document.createElement('button')
    button.type = 'button'
    button.dataset.index = String(position)
    button.textContent = String(position + 1).padStart(2, '0')
    button.setAttribute(
      'aria-label',
      '第 ' + (position + 1) + ' 层' + (position === 0 ? '（最上层）' : ''),
    )
    button.setAttribute('aria-pressed', String(position === active))
    button.tabIndex = position === active ? 0 : -1
    fragment.append(button)
  })
  tabs.replaceChildren(fragment)
  const currentTab = tabs.querySelector<HTMLButtonElement>(
    '[aria-pressed=true]',
  )!
  // Scroll just the tab strip. Switching a layer keeps the mobile preview in place.
  tabs.scrollLeft +=
    currentTab.getBoundingClientRect().left -
    tabs.getBoundingClientRect().left -
    (tabs.clientWidth - currentTab.offsetWidth) / 2
  if (focus) currentTab.focus({ preventScroll: true })
  const layer = layers[active]
  for (const { key, suffix, range, number } of rows) {
    range.value = number.value = String(layer[key])
    range.setAttribute('aria-valuetext', layer[key] + ' ' + suffix)
    paintRange(range)
  }
  hex.value = color.value = layer.color
  hex.setAttribute('aria-invalid', 'false')
  remove.disabled = layers.length === 1
  remove.title = remove.disabled ? '至少保留一层阴影' : '移除所选阴影层'
  draw()
}

tabs.addEventListener('click', (event) => {
  const button = (event.target as HTMLElement).closest<HTMLButtonElement>(
    'button',
  )
  if (button) selectLayer(Number(button.dataset.index), true)
})

tabs.addEventListener('keydown', (event) => {
  const destinations: Record<string, number> = {
    ArrowLeft: (active + layers.length - 1) % layers.length,
    ArrowRight: (active + 1) % layers.length,
    Home: 0,
    End: layers.length - 1,
  }
  if (!(event.key in destinations)) return
  event.preventDefault()
  selectLayer(destinations[event.key], true)
})

add.addEventListener('click', () => {
  layers.push({
    x: -15,
    y: 16,
    blur: 12,
    spread: 3,
    opacity: 42,
    color: '#304856',
  })
  selectLayer(layers.length - 1, true)
  notice.textContent = '已增加第 ' + layers.length + ' 层。'
})
remove.addEventListener('click', () => {
  if (layers.length === 1) return
  layers.splice(active, 1)
  selectLayer(Math.min(active, layers.length - 1), true)
  notice.textContent = '已移除，现有 ' + layers.length + ' 层。'
})

function setColor(value: string) {
  layers[active].color = value
  color.value = value
  hex.setAttribute('aria-invalid', 'false')
  draw()
}

color.addEventListener('input', () => {
  setColor(color.value)
  hex.value = color.value
})

function normalizeHex(value: string) {
  const match = /^#?([\da-f]{3}|[\da-f]{6})$/i.exec(value.trim())
  if (!match) return null
  const digits = match[1].toLowerCase()
  return (
    '#' +
    (digits.length === 3
      ? [...digits].map((char) => char + char).join('')
      : digits)
  )
}
hex.addEventListener('input', () => {
  const next = normalizeHex(hex.value)
  if (next) setColor(next)
  else hex.setAttribute('aria-invalid', 'true')
})
hex.addEventListener('blur', () => {
  if (!normalizeHex(hex.value))
    notice.textContent = '请输入三位或六位十六进制颜色，已恢复上一有效颜色。'
  hex.value = layers[active].color
  hex.setAttribute('aria-invalid', 'false')
})
copy.addEventListener('click', async () => {
  const value = css.textContent!
  let copied = false
  try {
    await navigator.clipboard.writeText(value)
    copied = true
  } catch {
    const range = document.createRange()
    range.selectNodeContents(css)
    const selection = window.getSelection()
    selection?.removeAllRanges()
    selection?.addRange(range)
    try {
      copied = document.execCommand('copy')
    } catch {
      /* Keep the declaration selected. */
    }
    if (copied) selection?.removeAllRanges()
  }
  if (value !== css.textContent) return
  copy.textContent = copied ? '已复制' : '请手动复制'
  notice.textContent = copied
    ? '当前 CSS 已复制。'
    : '请使用系统复制选中的声明。'
  clearTimeout(copyTimer)
  copyTimer = window.setTimeout(() => {
    copy.textContent = '复制 CSS'
  }, 1500)
})
selectLayer(0)
