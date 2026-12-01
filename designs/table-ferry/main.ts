import { makeTable, maxCells, parseTable, type Mode } from './table'

const input = document.querySelector<HTMLTextAreaElement>('#input')!
const heading = document.querySelector<HTMLInputElement>('#header')!
const numbers = document.querySelector<HTMLElement>('.numbers pre')!
const info = document.querySelector<HTMLElement>('#info')!
const preview = document.querySelector<HTMLElement>('#preview')!
const head = document.querySelector<HTMLTableSectionElement>('thead')!
const body = document.querySelector<HTMLTableSectionElement>('tbody')!
const source = document.querySelector<HTMLElement>('#source')!
const state = document.querySelector<HTMLElement>('#state')!
const feedback = document.querySelector<HTMLElement>('#feedback')!
const copy = document.querySelector<HTMLButtonElement>('#copy')!
const manual = document.querySelector<HTMLTextAreaElement>('#manual')!
const dialog = document.querySelector<HTMLDialogElement>('dialog')!
const modes = [...document.querySelectorAll<HTMLButtonElement>('[data-mode]')]
const views = [...document.querySelectorAll<HTMLButtonElement>('[data-view]')]
let mode: Mode = 'auto'
let view = 'preview'
let markdown = ''
let reset = 0
let lineCount = 0

const previewRows = 100
const previewColumns = 24

function row(cells: string[], tag: 'th' | 'td', width: number) {
  const tr = document.createElement('tr')
  for (let i = 0; i < width; i++) {
    const cell = document.createElement(tag)
    if (tag === 'th') cell.scope = 'col'
    cell.textContent = cells[i] ?? ''
    tr.append(cell)
  }
  return tr
}

function showView() {
  preview.hidden = !markdown || view !== 'preview'
  source.hidden = !markdown || view !== 'source'
  state.hidden = Boolean(markdown)
  for (const button of views) button.setAttribute('aria-pressed', String(button.dataset.view === view))
}
function update() {
  const n = input.value.split('\n').length
  if (n !== lineCount) {
    numbers.textContent = Array.from({ length: n }, (_, i) => i + 1).join('\n')
    lineCount = n
  }
  numbers.style.transform = 'translateY(' + -input.scrollTop + 'px)'
  const parsed = parseTable(input.value, mode)
  const result = makeTable(parsed.rows, heading.checked)
  markdown = result.markdown
  head.replaceChildren()
  body.replaceChildren()
  if (markdown) {
    const visibleWidth = Math.min(previewColumns, result.width)
    head.append(row(result.header, 'th', visibleWidth))
    const fragment = document.createDocumentFragment()
    for (const values of result.data.slice(0, previewRows)) fragment.append(row(values, 'td', visibleWidth))
    body.append(fragment)
  }
  source.textContent = markdown
  copy.disabled = !markdown
  clearTimeout(reset)
  copy.firstChild!.textContent = '复制 Markdown '
  feedback.textContent = ''
  input.setAttribute('aria-invalid', String(Boolean(parsed.error)))
  if (parsed.error) {
    info.textContent = parsed.error
    state.textContent = '修正输入后即可预览。'
  } else if (result.oversize) {
    info.textContent = '补齐后的表格为 ' + result.height + ' 行 × ' + result.width + ' 列。'
    state.textContent = '超过单次 ' + maxCells.toLocaleString('zh-CN') + ' 格的处理范围，请拆分后粘贴。'
  } else if (!markdown) {
    info.textContent = '可直接粘贴 Excel、WPS 或 Sheets 的单元格。'
    state.textContent = '粘贴数据后，表格将出现在这里。'
  } else {
    const format = mode === 'auto' ? (parsed.separators ? '已识别 ' + parsed.format : '单列数据') : parsed.format
    const messages = [format, parsed.rows.length + ' 行 × ' + result.width + ' 列']
    if (result.padded) messages.push('短行已用空单元格补齐')
    if (!heading.checked) messages.push('已生成列名')
    if (result.data.length > previewRows || result.width > previewColumns) {
      messages.push('预览前 ' + Math.min(previewRows, result.data.length) + ' 个数据行、'
        + Math.min(previewColumns, result.width) + ' 列，Markdown 含完整表格')
    }
    info.textContent = messages.join(' · ')
  }
  showView()
}
input.addEventListener('input', update)
input.addEventListener('scroll', () => { numbers.style.transform = 'translateY(' + -input.scrollTop + 'px)' })
heading.addEventListener('change', update)
for (const button of modes) button.addEventListener('click', () => {
  mode = button.dataset.mode as Mode
  for (const option of modes) option.setAttribute('aria-pressed', String(option === button))
  update()
})
for (const button of views) button.addEventListener('click', () => {
  view = button.dataset.view!
  showView()
})
copy.addEventListener('click', async () => {
  const snapshot = markdown
  if (!snapshot) return
  try {
    await navigator.clipboard.writeText(snapshot)
    if (markdown !== snapshot) return
    copy.firstChild!.textContent = '已复制 '
    feedback.textContent = '已将 Markdown 表格复制到剪贴板。'
    clearTimeout(reset)
    reset = window.setTimeout(() => { copy.firstChild!.textContent = '复制 Markdown ' }, 2200)
  } catch {
    if (markdown !== snapshot || dialog.open) return
    manual.value = snapshot
    dialog.showModal()
    manual.focus()
    manual.select()
  }
})
update()
