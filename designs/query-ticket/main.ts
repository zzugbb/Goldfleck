const find = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const source = find<HTMLTextAreaElement>('source')
const output = find<HTMLOutputElement>('output')
const table = find<HTMLDivElement>('entries')
const host = find<HTMLElement>('host')
const path = find<HTMLElement>('path')
const count = find<HTMLElement>('count')
const feedback = find<HTMLElement>('feedback')
const warning = find<HTMLElement>('warning')
const add = find<HTMLButtonElement>('add')
const copy = find<HTMLButtonElement>('copy')
const manual = find<HTMLDialogElement>('manual')
const manualValue = find<HTMLTextAreaElement>('manual-value')
const empty = find<HTMLElement>('empty')
const rowTemplate = find<HTMLTemplateElement>('row')
let url: URL | null = null
let pairs: [string, string][] = []
let revision = 0

function display() {
  revision++
  feedback.textContent = ''
  copy.disabled = !url
  add.disabled = !url
  host.textContent = url?.host || '—'
  path.textContent = url?.pathname || '—'
  host.title = host.textContent
  path.title = path.textContent
  count.textContent = String(pairs.length).padStart(2, '0')
  output.textContent = url?.href || '等待有效网址'
  empty.hidden = pairs.length > 0
  empty.textContent = url ? '网址中没有查询参数。' : '输入有效网址后可编辑参数。'
}

function applyRows() {
  if (!url) return
  const query = new URLSearchParams(pairs)
  url.search = query.toString()
  source.value = url.href
  display()
}

function renderRows() {
  table.replaceChildren()
  pairs.forEach((pair, index) => {
    const row = rowTemplate.content.firstElementChild!.cloneNode(true) as HTMLElement
    const number = String(index + 1).padStart(2, '0')
    row.querySelector('span')!.textContent = number
    const fields = row.querySelectorAll('input')
    fields.forEach((field, position) => {
      field.value = pair[position]
      field.setAttribute('aria-label', '第 ' + (index + 1) + ' 项参数' + (position ? '值' : '名'))
      field.addEventListener('input', () => {
        pair[position] = field.value
        applyRows()
      })
    })
    const remove = row.querySelector('button')!
    remove.setAttribute('aria-label', '删除第 ' + (index + 1) + ' 项参数')
    remove.addEventListener('click', () => {
      pairs.splice(index, 1)
      applyRows()
      renderRows()
      const next = table.children[Math.min(index, pairs.length - 1)]
      const destination = next?.querySelector('button') || add
      destination.focus()
    })
    table.append(row)
  })
}

function read() {
  const raw = source.value.trim()
  try {
    if (!/^https?:\/\/[^/\\\s]/i.test(raw)) throw new Error()
    url = new URL(raw)
    pairs = Array.from(url.searchParams)
    warning.textContent = ''
    source.removeAttribute('aria-invalid')
  } catch {
    url = null
    pairs = []
    warning.textContent = raw ? '请输入以 http:// 或 https:// 开头的完整网址。' : '请先输入网址。'
    source.setAttribute('aria-invalid', 'true')
  }
  display()
  renderRows()
}

source.addEventListener('input', read)
add.addEventListener('click', () => {
  if (!url) return
  pairs.push(['', ''])
  applyRows()
  renderRows()
  table.lastElementChild?.querySelector('input')?.focus()
})
copy.addEventListener('click', async () => {
  if (!url) return
  const value = url.href
  const version = revision
  try {
    await navigator.clipboard.writeText(value)
    if (version === revision) feedback.textContent = '网址已复制'
  } catch {
    if (version !== revision) return
    manualValue.value = value
    manual.showModal()
    manualValue.select()
  }
})
find('close').addEventListener('click', () => manual.close())
read()
