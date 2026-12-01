const formats = [[16, 9], [1, 1], [9, 16]] as const
const names = formats.map(pair => pair.join(':'))
const file = document.querySelector<HTMLInputElement>('#file')!
const importButton = document.querySelector<HTMLButtonElement>('#open')!
const exportButton = document.querySelector<HTMLButtonElement>('#save')!
const source = document.querySelector<HTMLElement>('#source')!
const original = document.querySelector<HTMLCanvasElement>('#original')!
const negative = document.querySelector<HTMLElement>('.negative')!
const mount = document.querySelector<HTMLElement>('.mount')!
const mask = document.querySelector<HTMLElement>('.mask')!
const cross = document.querySelector<HTMLElement>('.cross')!
const name = document.querySelector('#name')!
const size = document.querySelector('#size')!
const message = document.querySelector('#message')!
const radios = Array.from(document.querySelectorAll<HTMLInputElement>('[name="ratio"]'))
const proofs = Array.from(document.querySelectorAll<HTMLButtonElement>('.proof')).map(button => ({
  button,
  canvas: button.querySelector('canvas')!,
  label: button.querySelector('span')!,
  format: 0,
}))

let image: ImageBitmap | undefined
let title = '港池'
let active = 0
let focusX = .79
let focusY = .55
let loadVersion = 0
let timer = 0
let pointer: number | null = null
let drawFrame = 0
const clamp = (n: number, low: number, high: number) => Math.max(low, Math.min(n, high))

function notify(text: string) {
  clearTimeout(timer)
  message.textContent = text
  timer = window.setTimeout(() => { message.textContent = '' }, 4000)
}

// All three proofs, the negative mask and JPEG use this source-space rectangle.
// Prefer native resolution and cap the long edge for dependable mobile encoding.
function crop(bitmap: ImageBitmap, format: number) {
  const [a, b] = formats[format]
  const units = Math.min(bitmap.width / a, bitmap.height / b)
  const w = a * units
  const h = b * units
  const x = clamp(focusX * bitmap.width - w / 2, 0, bitmap.width - w)
  const y = clamp(focusY * bitmap.height - h / 2, 0, bitmap.height - h)
  const outputUnits = Math.max(1, Math.floor(Math.min(units, 4096 / Math.max(a, b))))
  return { x, y, w, h, outW: a * outputUnits, outH: b * outputUnits }
}

function drawTo(canvas: HTMLCanvasElement, bitmap: ImageBitmap, region: ReturnType<typeof crop>, w: number, h: number) {
  if (canvas.width !== w) canvas.width = w
  if (canvas.height !== h) canvas.height = h
  const ctx = canvas.getContext('2d', { alpha: false })!
  ctx.fillStyle = '#211c20'
  ctx.fillRect(0, 0, w, h)
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(bitmap, region.x, region.y, region.w, region.h, 0, 0, w, h)
}

function render() {
  if (!image) return
  const bitmap = image
  const box = crop(bitmap, active)
  const scale = Math.min(negative.clientWidth / bitmap.width, negative.clientHeight / bitmap.height)
  mount.style.width = bitmap.width * scale + 'px'
  mount.style.height = bitmap.height * scale + 'px'
  Object.assign(mask.style, {
    left: box.x / bitmap.width * 100 + '%', top: box.y / bitmap.height * 100 + '%',
    width: box.w / bitmap.width * 100 + '%', height: box.h / bitmap.height * 100 + '%',
  })
  cross.style.left = focusX * 100 + '%'
  cross.style.top = focusY * 100 + '%'
  source.setAttribute('aria-label', '原片焦点，横向 ' + Math.round(focusX * 100) + '%，纵向 ' + Math.round(focusY * 100) + '%')
  size.textContent = box.outW + ' × ' + box.outH + ' px'
  const others = formats.map((_, i) => i).filter(index => index !== active)
  proofs.forEach((proof, i) => {
    proof.format = others[i]
    const region = crop(bitmap, proof.format)
    const aspect = region.w / region.h
    const small = matchMedia('(max-width:720px)').matches
    const maxW = proof.button.clientWidth * (small ? .62 : .82) - 6
    const maxH = small ? Math.min(100, innerHeight * .12) : Math.min(innerHeight * .43, negative.clientHeight * .68)
    const cssW = Math.max(1, Math.min(maxW, maxH * aspect))
    const cssH = cssW / aspect
    // Leave the border outside the aspect-accurate drawing surface.
    proof.canvas.style.boxSizing = 'content-box'
    proof.canvas.style.width = cssW + 'px'
    proof.canvas.style.height = cssH + 'px'
    proof.canvas.style.maxWidth = 'none'
    proof.canvas.style.maxHeight = 'none'
    const dpr = Math.min(2, devicePixelRatio || 1)
    drawTo(proof.canvas, bitmap, region, Math.max(1, Math.round(cssW * dpr)), Math.max(1, Math.round(cssH * dpr)))
    proof.label.textContent = names[proof.format]
    proof.button.setAttribute('aria-label', '切换到 ' + names[proof.format] + ' 画幅')
    proof.button.disabled = false
  })
}

function scheduleRender() {
  if (drawFrame) return
  drawFrame = requestAnimationFrame(() => { drawFrame = 0; render() })
}

function setFormat(index: number) {
  active = index
  radios[index].checked = true
  render()
}
proofs.forEach(proof => proof.button.addEventListener('click', () => setFormat(proof.format)))
radios.forEach((radio, index) => radio.addEventListener('change', () => setFormat(index)))
new ResizeObserver(scheduleRender).observe(negative)

function setFocus(x: number, y: number) {
  focusX = clamp(x, 0, 1)
  focusY = clamp(y, 0, 1)
  scheduleRender()
}
function locate(event: PointerEvent) {
  const bounds = source.getBoundingClientRect()
  setFocus((event.clientX - bounds.left) / bounds.width, (event.clientY - bounds.top) / bounds.height)
}
source.addEventListener('pointerdown', event => {
  if (!image || event.button !== 0 || pointer !== null) return
  pointer = event.pointerId
  source.setPointerCapture(pointer)
  source.focus({ preventScroll: true })
  locate(event)
})
source.addEventListener('pointermove', event => { if (pointer === event.pointerId) locate(event) })
source.addEventListener('lostpointercapture', () => { pointer = null })
source.addEventListener('keydown', event => {
  const directions: Record<string, [number, number]> = { ArrowRight: [1,0], ArrowLeft: [-1,0], ArrowDown: [0,1], ArrowUp: [0,-1] }
  if (!image || !directions[event.key]) return
  event.preventDefault()
  const step = event.shiftKey ? 10 : 1
  const [dx,dy] = directions[event.key]
  setFocus(focusX + dx * step / image.width, focusY + dy * step / image.height)
})

async function loadPicture(data: Promise<Blob> | Blob, nextTitle: string, bundled: boolean) {
  const version = ++loadVersion
  try {
    const incoming = await createImageBitmap(await data)
    if (version !== loadVersion) { incoming.close(); return }
    const previewScale = Math.min(1, 2048 / Math.max(incoming.width, incoming.height))
    const w = Math.max(1, Math.round(incoming.width * previewScale))
    const h = Math.max(1, Math.round(incoming.height * previewScale))
    drawTo(original, incoming, { x: 0, y: 0, w: incoming.width, h: incoming.height, outW: w, outH: h }, w, h)
    image?.close()
    image = incoming
    title = nextTitle
    name.textContent = title
    name.setAttribute('title', title)
    original.setAttribute('aria-label', bundled ? '雨后的靛蓝港池，一艘朱红渡船系在港墙右侧。' : nextTitle)
    focusX = bundled ? .79 : .5
    focusY = bundled ? .55 : .5
    render()
    exportButton.disabled = false
  } catch {
    if (version === loadVersion) notify('照片读取失败，请选择浏览器支持的 JPEG、PNG 或 WebP 文件。')
  }
}

importButton.addEventListener('click', () => file.click())
file.addEventListener('change', () => {
  const chosen = file.files?.[0]
  if (chosen) void loadPicture(chosen, chosen.name.replace(/\.[^./]+$/, '') || '照片', false)
  file.value = ''
})
void loadPicture(fetch(new URL('./harbor.jpg', import.meta.url)).then(response => {
  if (!response.ok) throw new Error('Missing photograph')
  return response.blob()
}), title, true)

exportButton.addEventListener('click', async () => {
  if (!image) return
  exportButton.disabled = true
  const region = crop(image, active)
  const canvas = document.createElement('canvas')
  const filename = title + '-' + formats[active].join('x') + '.jpg'
  try {
    drawTo(canvas, image, region, region.outW, region.outH)
    const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(result => {
      if (result) resolve(result)
      else reject(new Error('JPEG encoding failed'))
    }, 'image/jpeg', .96))
    const address = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = address
    link.download = filename
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(address), 60_000)
    notify('已导出 ' + region.outW + ' × ' + region.outH + ' JPEG')
  } catch {
    notify('这次未能导出，请重试。')
  } finally {
    exportButton.disabled = false
  }
})
