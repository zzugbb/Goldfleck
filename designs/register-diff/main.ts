import { changes, parseSource, patchText, printJson, type Change, type Json, type Kind } from './diff'

const names = { all: '全部', add: '新增', remove: '移除', replace: '变更' }
const signs = { add: '+', remove: '−', replace: '~' }
type Filter = keyof typeof names
const filters = document.querySelector<HTMLElement>('.filters')!
const fields = document.querySelector<HTMLElement>('#fields')!
const proof = document.querySelector<HTMLElement>('#proof')!
const pathLabel = document.querySelector<HTMLElement>('#path')!
const operation = document.querySelector<HTMLElement>('#operation')!
const oldValue = proof.querySelector<HTMLElement>('.old code')!
const newValue = proof.querySelector<HTMLElement>('.new code')!
let activePath: string | undefined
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

function setInk(element: HTMLElement, value: string | undefined) {
  const text = value ?? '无此字段'
  element.textContent = text
  element.parentElement!.classList.toggle('absent', value === undefined)
  element.dataset.size = text.length > 16 ? 'text' : text.length > 5 ? 'medium' : 'large'
}

function select(change: Change, animate = false) {
  activePath = change.path
  pathLabel.textContent = change.path || '根文档'
  operation.textContent = names[change.op]
  setInk(oldValue, change.op === 'add' ? undefined : printJson(change.before))
  setInk(newValue, change.op === 'remove' ? undefined : printJson(change.after))
  for (const field of fields.querySelectorAll('button')) {
    field.setAttribute('aria-pressed', String(field.dataset.path === activePath))
  }
  if (animate && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    for (const [index, plate] of proof.querySelectorAll('.plate').entries()) {
      plate.getAnimations().forEach(animation => animation.cancel())
      plate.animate([{ translate: index ? '9px 4px' : '-9px -4px', opacity: 0.76 }, { translate: '0 0', opacity: 1 }], { duration: 210, easing: 'ease-out' })
    }
  }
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
  const items = document.createDocumentFragment()
  for (const change of selected) {
    const field = document.createElement('button')
    field.type = 'button'
    field.dataset.path = change.path
    field.setAttribute('aria-controls', 'proof')
    const mark = document.createElement('span')
    mark.className = 'sign'
    mark.textContent = signs[change.op]
    mark.setAttribute('aria-hidden', 'true')
    const label = change.path || '根文档'
    field.append(mark, label)
    field.setAttribute('aria-label', names[change.op] + ' ' + label)
    field.addEventListener('click', () => select(change, true))
    items.append(field)
  }
  fields.replaceChildren(items)
  proof.hidden = selected.length === 0
  state.hidden = !proof.hidden
  if (selected.length) {
    select(selected.find(change => change.path === activePath) ?? selected[0])
  } else {
    state.textContent = errors.length ? '请先修正' + errors.join('和') + ' JSON。'
      : list.length ? '当前筛选没有差异。' : '两版配置一致，补丁为 []。'
  }
}

function compare() {
  errors = []
  const a = before.read()
  const b = after.read()
  list = a === undefined || b === undefined ? [] : changes(a, b)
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
