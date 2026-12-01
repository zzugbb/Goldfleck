import type { DigestMessage } from './digest.worker'

const element = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const picker = element<HTMLInputElement>('picker')
const drop = element<HTMLElement>('drop')
const name = element<HTMLElement>('name')
const fileInfo = element<HTMLElement>('file-info')
const operation = element<HTMLElement>('operation')
const progress = element<HTMLProgressElement>('progress')
const cancel = element<HTMLButtonElement>('cancel')
const hashGrid = element<HTMLOutputElement>('hash')
const expected = element<HTMLTextAreaElement>('expected')
const comparison = element<HTMLElement>('comparison')
const copy = element<HTMLButtonElement>('copy')
const copied = element<HTMLElement>('copied')
const manual = element<HTMLDialogElement>('manual')
const manualValue = element<HTMLTextAreaElement>('manual-value')

let version = 0
let worker: Worker | null = null
let hash = ''
let dragDepth = 0

for (let i = 0; i < 8; i++) hashGrid.append(document.createElement('span'))

function compare() {
  const value = expected.value.replace(/\s/g, '').toLowerCase()
  const valid = /^[a-f0-9]{64}$/.test(value)
  const differs = valid && hash !== '' && value !== hash
  let firstDifference = 0
  Array.from(hashGrid.children).forEach((group, index) => {
    const start = index * 8
    const text = hash.slice(start, start + 8)
    group.textContent = text || '········'
    const different = differs && value.slice(start, start + 8) !== text
    group.classList.toggle('different', different)
    if (different && !firstDifference) firstDifference = index + 1
  })
  expected.setAttribute('aria-invalid', String(Boolean(value && !valid)))
  comparison.dataset.state = 'idle'
  if (!value) {
    comparison.textContent = '等待输入预期摘要'
  } else if (!valid) {
    comparison.dataset.state = 'invalid'
    comparison.textContent = /^[a-f0-9]+$/.test(value)
      ? '需 64 位十六进制字符，已输入 ' + value.length + ' 位'
      : '仅接受 0–9、a–f 和空白字符'
  } else if (!hash) {
    comparison.textContent = '等待文件摘要'
  } else if (differs) {
    comparison.dataset.state = 'different'
    comparison.textContent = '摘要不同 · 首处差异在第 ' + firstDifference + ' 组'
  } else {
    comparison.dataset.state = 'match'
    comparison.textContent = '校验一致 · 64 位全部匹配'
  }
}

function stopWorker() {
  worker?.terminate()
  worker = null
  cancel.hidden = true
  progress.hidden = true
}

function cancelFile() {
  if (!worker) return
  version++
  stopWorker()
  operation.textContent = '已取消计算'
}

function select(file?: File, isSample = false, error = '') {
  const revision = ++version
  stopWorker()
  hash = ''
  copied.textContent = ''
  copy.disabled = true
  name.textContent = file?.name || '未选文件'
  name.title = file?.name || ''
  const size = file ? file.size.toLocaleString('zh-CN') + ' B' : '单个本地文件'
  fileInfo.textContent = isSample ? '内置样例 · ' + size : size
  compare()
  if (error || !file) {
    operation.textContent = error || '请选择文件'
    return
  }

  function fail() {
    if (revision !== version) return
    stopWorker()
    operation.textContent = '读取或计算失败，请重新选择文件。'
  }

  try {
    worker = new Worker(new URL('./digest.worker.ts', import.meta.url), { type: 'module' })
    worker.onerror = fail
    worker.onmessageerror = fail
    worker.onmessage = (event: MessageEvent<DigestMessage>) => {
      if (revision !== version) return
      const result = event.data
      if (result.type === 'progress') {
        progress.value = result.processed
        const percent = Math.floor(result.processed / file.size * 100)
        operation.textContent = '正在计算 · ' + percent + '%'
      } else if (result.type === 'done') {
        hash = result.hex
        stopWorker()
        copy.disabled = false
        operation.textContent = '已计算'
        compare()
      } else {
        fail()
      }
    }
    operation.textContent = '正在计算 · 0%'
    cancel.hidden = false
    progress.max = Math.max(file.size, 1)
    progress.value = 0
    progress.hidden = false
    worker.postMessage(file)
  } catch {
    fail()
  }
}

cancel.addEventListener('click', cancelFile)
window.addEventListener('pagehide', cancelFile)

function sample() {
  select(new File(['abc'], 'abc.txt', { type: 'text/plain' }), true)
}

element('open').addEventListener('click', () => picker.click())
element('sample').addEventListener('click', sample)
picker.addEventListener('change', () => {
  const file = picker.files?.[0]
  if (file) select(file)
  picker.value = ''
})
drop.addEventListener('dragenter', event => {
  event.preventDefault()
  dragDepth++
  drop.classList.add('dragging')
})
drop.addEventListener('dragover', event => {
  event.preventDefault()
  if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy'
})
drop.addEventListener('dragleave', () => {
  dragDepth = Math.max(0, dragDepth - 1)
  if (!dragDepth) drop.classList.remove('dragging')
})
drop.addEventListener('drop', event => {
  event.preventDefault()
  dragDepth = 0
  drop.classList.remove('dragging')
  const files = event.dataTransfer?.files
  if (!files || files.length !== 1) select(undefined, false, '请一次拖入一个文件。')
  else select(files[0])
})
expected.addEventListener('input', compare)
copy.addEventListener('click', async () => {
  if (!hash) return
  const revision = version
  const value = hash
  try {
    await navigator.clipboard.writeText(value)
    if (revision === version) copied.textContent = '已复制'
  } catch {
    if (revision !== version) return
    manualValue.value = value
    manual.showModal()
    manualValue.select()
  }
})
element('close').addEventListener('click', () => manual.close())
sample()
