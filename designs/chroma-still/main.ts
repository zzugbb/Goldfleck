type Point = { x: number; y: number }
type Swatch = Point & { hex: string; pin: HTMLButtonElement; row: HTMLLabelElement; radio: HTMLInputElement; code: HTMLElement }

const photo = document.querySelector<HTMLCanvasElement>('#photo')!
const area = document.querySelector<HTMLElement>('#area')!
const pins = document.querySelector<HTMLElement>('#pins')!
const palette = document.querySelector<HTMLFieldSetElement>('#palette')!
const coordinates = document.querySelector<HTMLOutputElement>('#coordinates')!
const buttons = document.querySelectorAll<HTMLButtonElement>('[data-copy]')
const feedback = document.querySelector<HTMLElement>('#feedback')!
const manual = document.querySelector<HTMLDialogElement>('#manual')!
const swatches: Swatch[] = []
let pixels: ImageData
let active = 0
let zoom = 1
let left = 0
let top = 0
let drag: { id: number; offsetX: number; offsetY: number } | undefined
const clamp = (value: number, lo: number, hi: number) => Math.min(Math.max(value, lo), hi)
const number = (index: number) => String(index + 1).padStart(2, '0')

const loupe = document.createElement('div')
loupe.className = 'loupe'
loupe.hidden = true
loupe.setAttribute('aria-hidden', 'true')
loupe.innerHTML = '<div><canvas width="9" height="9"></canvas></div><span></span>'
area.append(loupe)
const magnifier = loupe.querySelector('canvas')!.getContext('2d')!
let loupeTimer = 0

function showLoupe() {
  const swatch = swatches[active]
  const sample = magnifier.createImageData(9, 9)
  for (let y = 0; y < 9; y++) {
    for (let x = 0; x < 9; x++) {
      const sx = clamp(swatch.x + x - 4, 0, pixels.width - 1)
      const sy = clamp(swatch.y + y - 4, 0, pixels.height - 1)
      const start = (sy * pixels.width + sx) * 4
      sample.data.set(pixels.data.subarray(start, start + 4), (y * 9 + x) * 4)
    }
  }
  magnifier.putImageData(sample, 0, 0)
  loupe.querySelector('span')!.textContent = swatch.hex
  loupe.hidden = false
  const screen = project(swatch)
  const x = clamp(screen.x - loupe.offsetWidth / 2, 5, area.clientWidth - loupe.offsetWidth - 5)
  const y = screen.y > loupe.offsetHeight + 24 ? screen.y - loupe.offsetHeight - 18 : screen.y + 22
  loupe.style.transform = 'translate(' + x + 'px,' + clamp(y, 4, area.clientHeight - loupe.offsetHeight - 4) + 'px)'
  clearTimeout(loupeTimer)
}

// All persisted coordinates index the source image. The same transform places
// the image and pins and maps pointer positions back to original sRGB pixels.
function project(point: Point) {
  return { x: (point.x + .5) * zoom + left, y: (point.y + .5) * zoom + top }
}

function frame(center = false) {
  if (!pixels) return
  zoom = Math.max(area.clientWidth / pixels.width, area.clientHeight / pixels.height)
  const width = pixels.width * zoom
  const height = pixels.height * zoom
  if (center) {
    left = (area.clientWidth - width) / 2
    top = (area.clientHeight - height) / 2
  }
  // Keep the selected pixel reachable even after a rotation or keyboard nudge.
  const selected = project(swatches[active])
  const safe = 22
  if (!drag) {
    left += clamp(selected.x, safe, area.clientWidth - safe) - selected.x
    top += clamp(selected.y, safe, area.clientHeight - safe) - selected.y
  }
  left = clamp(left, Math.min(0, area.clientWidth - width), 0)
  top = clamp(top, Math.min(0, area.clientHeight - height), 0)
  Object.assign(photo.style, { width: width + 'px', height: height + 'px', transform: 'translate(' + left + 'px,' + top + 'px)' })
  swatches.forEach(swatch => {
    const point = project(swatch)
    swatch.pin.style.left = point.x + 'px'
    swatch.pin.style.top = point.y + 'px'
    swatch.pin.classList.toggle('flip-label', point.x > area.clientWidth - 46)
  })
}

function sample(index: number) {
  const swatch = swatches[index]
  const start = (pixels.width * swatch.y + swatch.x) * 4
  const rgb = Array.from(pixels.data.subarray(start, start + 3))
  const linear = rgb.map(value => {
    const v = value / 255
    return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4
  })
  const luminance = .2126 * linear[0] + .7152 * linear[1] + .0722 * linear[2]
  swatch.hex = '#' + rgb.map(v => v.toString(16).padStart(2, '0')).join('').toUpperCase()
  swatch.row.style.backgroundColor = swatch.hex
  swatch.row.style.color = luminance > .179 ? '#000' : '#fff'
  swatch.code.textContent = swatch.hex
  const name = '色票 ' + number(index) + '，' + swatch.hex
  swatch.radio.setAttribute('aria-label', name)
  swatch.pin.setAttribute('aria-label', name + '，取样针')
}

function select(index: number) {
  active = index
  swatches.forEach((swatch, i) => {
    swatch.pin.tabIndex = i === active ? 0 : -1
    swatch.pin.classList.toggle('active', i === active)
    swatch.radio.checked = i === active
  })
  const point = swatches[active]
  coordinates.value = 'x: ' + point.x + '   y: ' + point.y
  frame()
}

function position(x: number, y: number) {
  const target = swatches[active]
  target.x = clamp(Math.round(x), 0, pixels.width - 1)
  target.y = clamp(Math.round(y), 0, pixels.height - 1)
  sample(active)
  select(active)
  showLoupe()
}

function imagePoint(event: PointerEvent) {
  const bounds = area.getBoundingClientRect()
  return { x: (event.clientX - bounds.left - left) / zoom - .5, y: (event.clientY - bounds.top - top) / zoom - .5 }
}

area.addEventListener('pointerdown', event => {
  const target = event.target as Element
  if (!pixels || drag || event.button !== 0 || target.closest('a')) return
  const hit = target.closest<HTMLButtonElement>('.pin')
  const before = imagePoint(event)
  if (hit) select(Number(hit.dataset.index))
  const point = swatches[active]
  const source = imagePoint(event)
  drag = { id: event.pointerId, offsetX: hit ? point.x - source.x : 0, offsetY: hit ? point.y - source.y : 0 }
  area.setPointerCapture(event.pointerId)
  area.classList.add('dragging')
  point.pin.focus({ preventScroll: true })
  if (hit) showLoupe()
  else position(before.x, before.y)
})
area.addEventListener('pointermove', event => {
  if (!drag || drag.id !== event.pointerId) return
  const p = imagePoint(event)
  position(p.x + drag.offsetX, p.y + drag.offsetY)
})
area.addEventListener('lostpointercapture', () => {
  drag = undefined
  area.classList.remove('dragging')
  loupe.hidden = true
})

function makeSwatch(x: number, y: number, index: number) {
  const pin = document.createElement('button')
  pin.type = 'button'
  pin.className = 'pin'
  pin.dataset.index = String(index)
  pin.setAttribute('aria-describedby', 'keys')
  pin.innerHTML = '<span>' + number(index) + '</span>'
  pin.addEventListener('keydown', event => {
    const delta: Record<string, number[]> = { ArrowLeft: [-1,0], ArrowRight: [1,0], ArrowUp: [0,-1], ArrowDown: [0,1] }
    const direction = delta[event.key]
    if (!direction) return
    event.preventDefault()
    select(index)
    const step = event.shiftKey ? 10 : 1
    position(swatches[index].x + direction[0] * step, swatches[index].y + direction[1] * step)
    loupeTimer = window.setTimeout(() => { loupe.hidden = true }, 850)
  })
  pins.append(pin)
  const row = document.createElement('label')
  row.className = 'swatch'
  row.innerHTML = '<input type="radio" name="sample"><span class="swatch-content"><svg viewBox="0 0 30 22" aria-hidden="true"><path d="M1 11h26M18 2l9 9-9 9" fill="none" stroke="currentColor" stroke-width="2.3"/></svg><span>' + number(index) + '</span><span class="hex"></span></span>'
  const radio = row.querySelector('input')!
  radio.addEventListener('change', () => { loupe.hidden = true; select(index) })
  palette.append(row)
  swatches.push({ x, y, hex: '', pin, row, radio, code: row.querySelector('.hex')! })
  sample(index)
}

async function init() {
  const response = await fetch(new URL('./citrus.jpg', import.meta.url))
  if (!response.ok) throw new Error('Photograph unavailable')
  const original = await createImageBitmap(await response.blob())
  photo.width = original.width
  photo.height = original.height
  const ctx = photo.getContext('2d', { colorSpace: 'srgb', willReadFrequently: true })!
  ctx.drawImage(original, 0, 0)
  original.close()
  pixels = ctx.getImageData(0, 0, photo.width, photo.height)
  const seeds = [[1015,130], [395,369], [216,244], [946,729], [893,386]]
  seeds.forEach(([x,y], i) => makeSwatch(x, y, i))
  document.querySelector('#dimensions')!.textContent = pixels.width + ' × ' + pixels.height + ' px'
  select(0)
  frame(true)
  new ResizeObserver(() => { frame(true); loupe.hidden = true }).observe(area)
  buttons.forEach(button => { button.disabled = false })
}
init().catch(() => { coordinates.value = '照片读取失败，请重新加载。' })

buttons.forEach(button => {
  const original = button.textContent
  let reset = 0
  button.addEventListener('click', async () => {
    const hexOnly = button.dataset.copy === 'hex'
    const text = hexOnly ? swatches[active].hex : ':root {\n' + swatches.map((s, i) => '  --still-' + number(i) + ': ' + s.hex + ';').join('\n') + '\n}'
    try {
      await navigator.clipboard.writeText(text)
      feedback.textContent = hexOnly ? '已复制 ' + text : '已复制五支色票的 CSS 变量。'
      button.textContent = '已复制'
      clearTimeout(reset)
      reset = window.setTimeout(() => { button.textContent = original }, 1600)
    } catch {
      const box = manual.querySelector('textarea')!
      box.value = text
      if (!manual.open) manual.showModal()
      box.focus()
      box.select()
    }
  })
})
