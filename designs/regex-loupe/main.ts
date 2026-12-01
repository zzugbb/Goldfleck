import type { Result, Span } from './matcher'

const get = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const pattern = get<HTMLInputElement>('pattern')
const flags = get<HTMLInputElement>('flags')
const sample = get<HTMLTextAreaElement>('sample')
const proof = get<HTMLPreElement>('proof')
const run = get<HTMLButtonElement>('run')
const copy = get<HTMLButtonElement>('copy')
const edit = get<HTMLButtonElement>('edit')
const prev = get<HTMLButtonElement>('prev')
const next = get<HTMLButtonElement>('next')
const status = get('status')
const record = get('record')
const dialog = get<HTMLDialogElement>('copy-dialog')
const manual = get<HTMLTextAreaElement>('manual')
const sampleLimit = 100_000

pattern.value = String.raw`(?<series>RX)-(?<id>\d{3})`
flags.value = 'g'
sample.value = '台账 01  /  RX-018  /  标准镜片\n台账 02  /  RX-027  /  十字分划板\n台账 03  /  RX-042  /  消色差物镜'

let active: Worker | undefined
let timer = 0
let delay = 0
let result: Result | undefined
let selected = 0
let message = ''
const two = (value: number) => String(value).padStart(2, '0')
const range = ([start, end]: Span) => '[' + start + ', ' + end + ')'

function draw() {
  const text = sample.value
  const hits = result?.hits || []
  proof.replaceChildren()
  let end = 0
  for (const [i, hit] of hits.entries()) {
    const [from, to] = hit.span
    proof.append(text.slice(end, from))
    const mark = document.createElement('mark')
    mark.dataset.index = String(i)
    mark.className = (from === to ? 'zero ' : '') + (i === selected ? 'chosen' : '')
    mark.textContent = text.slice(from, to)
    mark.title = '匹配 ' + (i + 1) + ' · ' + range(hit.span)
    proof.append(mark)
    end = to
  }
  proof.append(text.slice(end, sampleLimit))
  get('length').textContent = text.length.toLocaleString() + ' 个 UTF-16 码元'
  get('counter').textContent = hits.length ? two(selected + 1) + ' / ' + two(hits.length) + (result?.capped ? '+' : '') : '— / —'
  prev.disabled = selected <= 0
  next.disabled = selected + 1 >= hits.length
  copy.disabled = !result
  record.replaceChildren()
  const hit = hits[selected]
  if (!result || !hit) {
    record.className = 'blank'
    record.textContent = message || '没有匹配记录'
    return
  }
  record.className = ''
  const lead = document.createElement('div')
  lead.className = 'hit-lead'
  const number = document.createElement('span')
  number.textContent = '#' + two(selected + 1)
  const term = document.createElement('strong')
  const shown = (span: Span) => span[1] - span[0] > 160 ? text.slice(span[0], span[0] + 160) + '…' : text.slice(...span)
  term.textContent = shown(hit.span) || '零宽匹配'
  const bounds = document.createElement('code')
  bounds.textContent = range(hit.span)
  lead.append(number, term, bounds)
  record.append(lead)
  const allNamed = result.names.length > 0 && result.names.length === hit.groups.length
  const rows: [string, Span | undefined][] = allNamed ? [] : hit.groups.map((span, i) => ['$' + (i + 1), span])
  rows.push(...result.names.map((name, i): [string, Span | undefined] => [name, result!.named[selected][i]]))
  const list = document.createElement('dl')
  for (const [key, span] of rows.slice(0, 100)) {
    const label = document.createElement('dt')
    label.textContent = key
    const value = document.createElement('dd')
    value.textContent = span ? JSON.stringify(shown(span)) : '未参与匹配'
    const index = document.createElement('small')
    index.textContent = span ? range(span) : '—'
    list.append(label, value, index)
  }
  if (rows.length) record.append(list)
  if (!rows.length || rows.length > 100) {
    const note = document.createElement('p')
    note.textContent = rows.length ? '展示前 100 项捕获' : '表达式没有捕获组'
    record.append(note)
  }
}

function stop() {
  clearTimeout(timer)
  clearTimeout(delay)
  active?.terminate()
  active = undefined
  run.textContent = '重新匹配'
}

function clear(note: string) {
  selected = 0
  result = undefined
  message = note
  status.textContent = note
  draw()
}

function match() {
  stop()
  if (sample.value.length > sampleLimit || pattern.value.length > 12_000 || flags.value.length > 64) {
    clear('请缩短输入：样本上限 100,000 码元，表达式上限 12,000 码元，标志上限 64 个字符。')
    return
  }
  clear('正在匹配…')
  run.textContent = '停止匹配'
  const worker = new Worker(new URL('./matcher.ts', import.meta.url), { type: 'module' })
  active = worker
  const fail = (note: string) => {
    if (active !== worker) return
    stop()
    clear(note)
  }
  timer = window.setTimeout(() => fail('匹配器未能启动，请重试。'), 8000)
  worker.onerror = () => fail('匹配器未能运行，请重试。')
  worker.onmessage = ({ data }) => {
    if (active !== worker) return
    if (data.ready) {
      clearTimeout(timer)
      timer = window.setTimeout(() => fail('匹配超过 1 秒，已停止。可以修改表达式或缩短样本。'), 1000)
      worker.postMessage({ pattern: pattern.value, flags: flags.value, sample: sample.value })
      return
    }
    stop()
    if (data.error) {
      clear('表达式或标志无效 · ' + data.error)
      return
    }
    result = data.result as Result
    message = ''
    status.textContent = result.capped ? '已达显示上限，仅展示前 ' + result.hits.length + ' 条匹配。' : ''
    draw()
  }
}

for (const input of [pattern, flags, sample]) {
  input.addEventListener('input', () => {
    stop()
    clear('等待匹配…')
    delay = window.setTimeout(match, 140)
  })
}
get('pattern-form').addEventListener('submit', event => {
  event.preventDefault()
  if (!active) return match()
  stop()
  clear('已停止匹配。')
})
edit.addEventListener('click', () => {
  const editing = sample.hidden
  sample.hidden = !editing
  proof.hidden = editing
  edit.setAttribute('aria-pressed', String(editing))
  edit.textContent = editing ? '查看标记' : '编辑文本'
  if (editing) sample.focus()
})
prev.onclick = () => { selected--; draw() }
next.onclick = () => { selected++; draw() }
proof.onclick = event => {
  if (event.target instanceof HTMLElement && event.target.matches('mark')) {
    selected = Number(event.target.dataset.index)
    draw()
  }
}
copy.onclick = async () => {
  if (!result) return
  const literal = result.literal
  try {
    await navigator.clipboard.writeText(literal)
    status.textContent = '已复制正则表达式。'
  } catch {
    manual.value = literal
    dialog.showModal()
    manual.focus()
    manual.select()
  }
}
window.addEventListener('pagehide', stop)
window.addEventListener('pageshow', event => { if (event.persisted) match() })
match()
