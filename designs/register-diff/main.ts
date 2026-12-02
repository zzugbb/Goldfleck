import { changes, parseSource, patchText, printJson, type Change, type Json, type Kind } from './diff'

const names = { all: '全部', add: '新增', remove: '移除', replace: '变更' }
const fieldNames = new Map([['/timeoutSec', '请求超时'], ['/trace', '请求追踪'], ['/format', '输出格式']])
type Filter = keyof typeof names
const filters = document.querySelector<HTMLElement>('.filters')!
const entries = document.querySelector<HTMLUListElement>('#changes')!
const device = document.querySelector<HTMLElement>('#device')!
const total = document.querySelector<HTMLElement>('#total')!
const state = document.querySelector<HTMLElement>('#state')!
const copy = document.querySelector<HTMLButtonElement>('#copy')!
const feedback = document.querySelector<HTMLElement>('#feedback')!
const dialog = document.querySelector<HTMLDialogElement>('dialog')!
const manual = document.querySelector<HTMLTextAreaElement>('#manual')!
let filter: Filter = 'all'
let list: Change[] = []
let errors: string[] = []
let patch = ''
let reset = 0

function editor(id: 'before' | 'after') {
  const area = document.querySelector<HTMLTextAreaElement>('#' + id)!
  const gutter = area.parentElement!.querySelector('pre')!
  const issue = document.querySelector<HTMLElement>('#' + id + '-error')!
  let lineCount = 0
  function sync() { gutter.style.transform = 'translateY(' + -area.scrollTop + 'px)' }
  area.addEventListener('scroll', sync)
  return {
    read(): Json | undefined {
      const lines = area.value.split('\n').length
      if (lines !== lineCount) {
        gutter.textContent = Array.from({ length: lines }, (_, i) => i + 1).join('\n')
        lineCount = lines
      }
      sync()
      area.removeAttribute('aria-invalid')
      issue.hidden = true
      issue.removeAttribute('title')
      try {
        return parseSource(area.value)
      } catch (error) {
        const name = id === 'before' ? '前版' : '后版'
        let detail = '请输入有效的 JSON。'
        if (!area.value.trim()) detail = '原文为空，请输入 JSON。'
        else if (error instanceof SyntaxError) {
          const at = /position (\d+)/i.exec(error.message)
          if (at || /end of JSON/i.test(error.message)) {
            const offset = at ? Number(at[1]) : area.value.length
            const rows = area.value.slice(0, offset).split('\n')
            const token = area.value[offset]
            detail = '第 ' + rows.length + ' 行、第 ' + (rows[rows.length - 1].length + 1) + ' 列，'
              + (token ? '无法解析 ' + JSON.stringify(token) + '。' : '文本尚未完整。')
          } else detail = error.message
          issue.title = error.message
        }
        else if (error instanceof RangeError) detail = '层级过深，超出浏览器处理范围。'
        issue.textContent = name + ' JSON 有误 · ' + detail
        errors.push(name)
        area.setAttribute('aria-invalid', 'true')
        issue.hidden = false
        return undefined
      }
    },
    area,
  }
}

const before = editor('before')
const after = editor('after')
const buttons = (Object.keys(names) as Filter[]).map(key => {
  const button = document.createElement('button')
  button.type = 'button'
  button.dataset.kind = key
  button.addEventListener('click', () => { filter = key; render() })
  filters.append(button)
  return { key, button }
})

function markedValue(tag: 'del' | 'ins', path: string, value: Json) {
  const mark = document.createElement(tag)
  let text = printJson(value)
  if (path === '/timeoutSec' && /^-?\d/.test(text)) text += ' 秒'
  if (path === '/trace' && typeof value === 'boolean') text = value ? '已启用' : '已停用'
  mark.textContent = text
  if (text.length > 60) mark.classList.add('long')
  return mark
}

function changeLine(change: Change) {
  const item = document.createElement('li')
  const kind = document.createElement('span')
  kind.className = 'kind'
  kind.textContent = names[change.op]
  const note = document.createElement('div')
  const sentence = document.createElement('p')
  const field = document.createElement('strong')
  field.textContent = fieldNames.get(change.path) ?? (change.path || '根文档')
  sentence.append(field)
  if (change.op === 'replace') {
    sentence.append('从 ', markedValue('del', change.path, change.before), ' 调整为 ', markedValue('ins', change.path, change.after))
  } else if (change.op === 'add') {
    sentence.append('新增，设为 ', markedValue('ins', change.path, change.after))
  } else {
    sentence.append('已移除，原值为 ', markedValue('del', change.path, change.before))
  }
  note.append(sentence)
  if (fieldNames.has(change.path)) {
    const pointer = document.createElement('code')
    pointer.textContent = change.path
    note.append(pointer)
  }
  item.append(kind, note)
  return item
}

function render() {
  const counts: Record<Kind, number> = { add: 0, remove: 0, replace: 0 }
  for (const change of list) counts[change.op]++
  for (const { key, button } of buttons) {
    button.textContent = names[key] + ' ' + (key === 'all' ? list.length : counts[key])
    button.setAttribute('aria-pressed', String(key === filter))
    button.disabled = Boolean(errors.length)
  }
  const selected = filter === 'all' ? list : list.filter(change => change.op === filter)
  const lines = document.createDocumentFragment()
  for (const change of selected) lines.append(changeLine(change))
  entries.replaceChildren(lines)
  entries.hidden = selected.length === 0
  state.hidden = !entries.hidden
  if (entries.hidden) {
    state.textContent = errors.length ? '请先修正' + errors.join('和') + ' JSON。'
      : list.length ? '当前筛选没有差异。' : '两版配置一致，补丁为 []。'
  }
}

function compare() {
  errors = []
  const a = before.read()
  const b = after.read()
  list = a === undefined || b === undefined ? [] : changes(a, b)
  const beforeDevice = a && typeof a === 'object' && 'device' in a ? a.device : undefined
  const afterDevice = b && typeof b === 'object' && 'device' in b ? b.device : undefined
  device.textContent = typeof beforeDevice === 'string' && beforeDevice && beforeDevice === afterDevice ? '设备 ' + beforeDevice : ''
  total.textContent = errors.length ? '等待有效的 JSON' : '共 ' + list.length + ' 处改动'
  patch = errors.length ? '' : patchText(list)
  copy.disabled = !patch
  copy.firstChild!.textContent = '复制完整补丁 '
  clearTimeout(reset)
  feedback.textContent = ''
  render()
}
before.area.addEventListener('input', compare)
after.area.addEventListener('input', compare)

const sources = document.querySelector<HTMLElement>('.sources')!
const sides = [...document.querySelectorAll<HTMLButtonElement>('[data-side]')]
for (const button of sides) {
  button.addEventListener('click', () => {
    sources.dataset.active = button.dataset.side
    for (const side of sides) side.setAttribute('aria-pressed', String(button === side))
  })
}

copy.addEventListener('click', async () => {
  const text = patch
  if (!text) return
  try {
    await navigator.clipboard.writeText(text)
    if (text !== patch) return
    copy.firstChild!.textContent = '已复制 '
    feedback.textContent = '已复制全部 ' + list.length + ' 条补丁操作。'
    clearTimeout(reset)
    reset = window.setTimeout(() => { copy.firstChild!.textContent = '复制完整补丁 ' }, 2200)
  } catch {
    if (text !== patch || dialog.open) return
    manual.value = text
    dialog.showModal()
    manual.focus()
    manual.select()
  }
})
compare()
