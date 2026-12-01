type Format = 'image/jpeg' | 'image/webp'
type Source = { pixels: HTMLCanvasElement; width: number; height: number; size: number; name: string }
type Result = { blob: Blob; url: string; filename: string }

const board = document.querySelector<HTMLElement>('.comparison')!
const original = document.querySelector<HTMLCanvasElement>('#original')!
const processed = document.querySelector<HTMLElement>('#processed')!
const filename = document.querySelector<HTMLElement>('#filename')!
const dimensions = document.querySelector<HTMLElement>('#dimensions')!
const delta = document.querySelector<HTMLOutputElement>('#delta')!
const bytes = document.querySelector<HTMLElement>('#bytes')!
const outputTag = document.querySelector<HTMLElement>('#output-tag')!
const edge = document.querySelector<HTMLInputElement>('#edge')!
const quality = document.querySelector<HTMLInputElement>('#quality')!
const qualityText = document.querySelector<HTMLOutputElement>('#quality-text')!
const file = document.querySelector<HTMLInputElement>('#file')!
const save = document.querySelector<HTMLButtonElement>('#save')!
const zoom = document.querySelector<HTMLButtonElement>('#zoom')!
const status = document.querySelector<HTMLElement>('#status')!
const formats = Array.from(document.querySelectorAll<HTMLInputElement>('[name="format"]'))
let source: Source | null = null
let result: Result | null = null
let loading = false
let pending: AbortController | null = null
const sampleUrl = new URL('./trail-kit.jpg', import.meta.url)
let selected: { input: Blob | URL; name: string } = { input: sampleUrl, name: '山径装备.jpg' }
let generation = 0
let delay = 0

function sizeText(n: number) {
  if (n < 1000) return n + ' B'
  if (n < 1_000_000) return Number((n / 1000).toFixed(1)) + ' KB'
  return Number((n / 1_000_000).toFixed(2)) + ' MB'
}
function invalidate() {
  generation++
  clearTimeout(delay)
  save.disabled = true
  board.classList.remove('ready')
  processed.replaceChildren()
  if (result) URL.revokeObjectURL(result.url)
  result = null
  delta.value = '—'
  delta.removeAttribute('aria-label')
  bytes.removeAttribute('title')
  bytes.textContent = source ? sizeText(source.size) + ' → …' : '正在读取样张…'
  outputTag.textContent = '处理中'
  dimensions.textContent = source ? source.width + ' × ' + source.height + ' px' : ''
}

async function verifyEncoding(blob: Blob, type: Format) {
  // Some browsers return PNG when the requested encoder is unavailable.
  if (blob.type !== type) return false
  const data = new Uint8Array(await blob.slice(0, 12).arrayBuffer())
  if (type === 'image/jpeg') return data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff
  return String.fromCharCode(...data.slice(0, 4)) === 'RIFF' && String.fromCharCode(...data.slice(8, 12)) === 'WEBP'
}

async function checkWebpSupport() {
  const option = document.querySelector<HTMLInputElement>('[value="image/webp"]')!
  const note = document.querySelector<HTMLElement>('#webp-note')!
  const probe = document.createElement('canvas')
  probe.width = probe.height = 2
  try {
    const blob = await new Promise<Blob | null>(resolve => probe.toBlob(resolve, 'image/webp'))
    if (blob && await verifyEncoding(blob, 'image/webp')) {
      option.disabled = false
      return
    }
  } catch {
    // A rejected probe leaves the existing JPEG workflow available.
  }
  note.hidden = false
  option.setAttribute('aria-describedby', note.id)
}

async function encode(version: number, input: Source, longest: number, q: number, type: Format) {
  let url = ''
  try {
    const scale = Math.min(1, longest / Math.max(input.width, input.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(input.width * scale))
    canvas.height = Math.max(1, Math.round(input.height * scale))
    const ctx = canvas.getContext('2d', { alpha: type === 'image/webp' })!
    if (type === 'image/jpeg') {
      ctx.fillStyle = '#fff'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
    }
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(input.pixels, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(value => {
      if (value) resolve(value)
      else reject(new Error('此尺寸无法编码。请调小最长边重试。'))
    }, type, q))
    if (version !== generation) return
    if (!await verifyEncoding(blob, type)) throw new Error('浏览器未生成所选格式，请换一种格式重试。')
    if (version !== generation) return
    url = URL.createObjectURL(blob)
    const preview = new Image()
    preview.alt = '编码后的输出图'
    preview.draggable = false
    preview.src = url
    await preview.decode()
    if (version !== generation) return
    if (preview.naturalWidth !== canvas.width || preview.naturalHeight !== canvas.height) throw new Error('输出尺寸校验失败，请重试。')
    const extension = type === 'image/jpeg' ? 'jpg' : 'webp'
    const stem = input.name.replace(/\.[^./]+$/, '') || '图片'
    result = { blob, url, filename: stem + '-' + canvas.width + 'x' + canvas.height + '.' + extension }
    url = '' // The committed result owns this object URL until the next edit.
    processed.replaceChildren(preview)
    const change = (blob.size - input.size) / input.size * 100
    const magnitude = Math.abs(change)
    const percent = magnitude > 0 && magnitude < .1 ? '<0.1' : String(Number(magnitude.toFixed(magnitude < 1 ? 1 : 0)))
    const rounded = change < 0 && percent === '100' ? '>99.9' : percent
    const label = (change < 0 ? '−' : change > 0 ? '+' : '') + rounded + '%'
    delta.value = label
    delta.classList.toggle('compact', label.length > 5)
    delta.setAttribute('aria-label', '体积变化 ' + label)
    bytes.textContent = sizeText(input.size) + ' → ' + sizeText(blob.size)
    bytes.title = input.size + ' B → ' + blob.size + ' B'
    dimensions.textContent = input.width + ' × ' + input.height + ' → ' + canvas.width + ' × ' + canvas.height + ' px'
    outputTag.textContent = '输出'
    board.classList.add('ready')
    save.disabled = false
  } catch (error) {
    if (version !== generation) return
    outputTag.textContent = '未生成'
    bytes.textContent = sizeText(input.size) + ' → —'
    status.textContent = error instanceof Error ? error.message : '图片编码失败，请换一种设置重试。'
  } finally {
    if (url) URL.revokeObjectURL(url)
  }
}

function schedule(clearStatus = true) {
  invalidate()
  if (clearStatus) status.textContent = ''
  qualityText.value = quality.value + '%'
  const current = source
  if (!current || loading) return
  const longest = edge.valueAsNumber
  if (!Number.isInteger(longest) || !edge.validity.valid) {
    outputTag.textContent = '待设置'
    bytes.textContent = sizeText(current.size) + ' → —'
    status.textContent = '最长边请输入 1 至 8192 之间的整数。'
    return
  }
  const version = generation
  const type = formats.find(radio => radio.checked)!.value as Format
  const q = Number(quality.value) / 100
  delay = window.setTimeout(() => { void encode(version, current, longest, q, type) }, 90)
}

function readDataUrl(file: Blob, signal: AbortSignal): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    const stop = () => reader.abort()
    reader.onloadend = () => {
      signal.removeEventListener('abort', stop)
      if (typeof reader.result === 'string') resolve(reader.result)
      else reject(reader.error ?? new Error('File read cancelled'))
    }
    signal.addEventListener('abort', stop, { once: true })
    reader.readAsDataURL(file)
  })
}

function loadImage(url: string, signal: AbortSignal): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    const stop = () => {
      image.onload = image.onerror = null
      image.removeAttribute('src')
      reject(new Error('Image load cancelled'))
    }
    image.onload = () => { signal.removeEventListener('abort', stop); resolve(image) }
    image.onerror = () => { signal.removeEventListener('abort', stop); reject(new Error('Image unavailable')) }
    signal.addEventListener('abort', stop, { once: true })
    image.src = url
  })
}

async function load(input: Blob | URL, name: string) {
  pending?.abort()
  const controller = new AbortController()
  pending = controller
  selected = { input, name }
  const signal = controller.signal
  loading = true
  invalidate()
  status.textContent = ''
  try {
    let url: string
    let size: number
    if (input instanceof URL) {
      // Keep the bundled image in the HTTP document origin during fast navigation.
      const response = await fetch(input, { signal })
      if (!response.ok) throw new Error('Missing image')
      size = (await response.blob()).size
      url = input.href
    } else {
      size = input.size
      url = await readDataUrl(input, signal)
    }
    if (signal.aborted) return
    const image = await loadImage(url, signal)
    if (signal.aborted) return
    const width = image.naturalWidth
    const height = image.naturalHeight
    // Freeze one raster, including animated inputs. No requested output exceeds 8192px.
    const workingScale = Math.min(1, 8192 / Math.max(width, height))
    const pixels = document.createElement('canvas')
    pixels.width = Math.max(1, Math.round(width * workingScale))
    pixels.height = Math.max(1, Math.round(height * workingScale))
    pixels.getContext('2d')!.drawImage(image, 0, 0, pixels.width, pixels.height)
    const previewScale = Math.min(1, 2560 / Math.max(width, height))
    original.width = Math.max(1, Math.round(width * previewScale))
    original.height = Math.max(1, Math.round(height * previewScale))
    original.getContext('2d')!.drawImage(pixels, 0, 0, original.width, original.height)
    source = { pixels, width, height, size, name }
    filename.textContent = name
    filename.title = name
    board.classList.remove('zoomed')
    zoom.setAttribute('aria-pressed', 'false')
  } catch {
    if (signal.aborted) return
    status.textContent = source ? '新图片未能读取，当前保留上一张图片。' : '图片未能读取，请选择本地照片或截图。'
  } finally {
    if (!signal.aborted) {
      pending = null
      loading = false
      schedule(false)
      if (!source) {
        bytes.textContent = '尚未载入'
        outputTag.textContent = '未生成'
      }
    }
  }
}

window.addEventListener('pagehide', () => {
  pending?.abort()
  clearTimeout(delay)
  generation++
})
window.addEventListener('pageshow', event => {
  if (!event.persisted) return
  if (pending) void load(selected.input, selected.name)
  else if (!result) schedule(false)
})

edge.addEventListener('input', () => schedule())
quality.addEventListener('input', () => schedule())
formats.forEach(radio => radio.addEventListener('change', () => schedule()))
document.querySelector('#open')!.addEventListener('click', () => file.click())
file.addEventListener('change', () => {
  const selected = file.files?.[0]
  if (selected) void load(selected, selected.name)
  file.value = ''
})
zoom.addEventListener('click', () => zoom.setAttribute('aria-pressed', String(board.classList.toggle('zoomed'))))
save.addEventListener('click', () => {
  if (!result) return
  const link = document.createElement('a')
  const url = URL.createObjectURL(result.blob)
  link.href = url
  link.download = result.filename
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
})

let split = 50
let pointer: number | null = null
function setSplit(value: number) {
  split = Math.max(0, Math.min(100, value))
  board.style.setProperty('--split', split + '%')
  board.setAttribute('aria-valuenow', String(Math.round(split)))
  board.setAttribute('aria-valuetext', '原图显示 ' + Math.round(split) + '%')
}
function locate(event: PointerEvent) {
  const bounds = board.getBoundingClientRect()
  setSplit((event.clientX - bounds.left) * 100 / bounds.width)
}
board.addEventListener('pointerdown', event => {
  if (pointer !== null || event.button !== 0) return
  pointer = event.pointerId
  board.setPointerCapture(pointer)
  board.focus({ preventScroll: true })
  locate(event)
})
board.addEventListener('pointermove', event => { if (pointer === event.pointerId) locate(event) })
board.addEventListener('lostpointercapture', () => { pointer = null })
board.addEventListener('keydown', event => {
  const step = event.shiftKey ? 10 : 1
  const positions: Record<string, number> = { ArrowLeft: split - step, ArrowRight: split + step, Home: 0, End: 100 }
  if (!(event.key in positions)) return
  event.preventDefault()
  setSplit(positions[event.key])
})

let dragDepth = 0
function hasFile(event: DragEvent) {
  return event.dataTransfer?.types.includes('Files')
}
window.addEventListener('dragenter', event => {
  if (!hasFile(event)) return
  event.preventDefault()
  dragDepth++
  board.classList.add('dragover')
})
window.addEventListener('dragover', event => {
  if (!hasFile(event)) return
  event.preventDefault()
  event.dataTransfer!.dropEffect = 'copy'
})
window.addEventListener('dragleave', () => {
  dragDepth = Math.max(0, dragDepth - 1)
  if (!dragDepth) board.classList.remove('dragover')
})
window.addEventListener('drop', event => {
  if (!hasFile(event)) return
  event.preventDefault()
  dragDepth = 0
  board.classList.remove('dragover')
  const dropped = event.dataTransfer?.files[0]
  if (dropped) void load(dropped, dropped.name)
})
void checkWebpSupport()
void load(sampleUrl, selected.name)
