type Status = '待跟进' | '已恢复'
type ShiftEvent = { time: string; title: string; status: Status; detail: string; checked: boolean }

const shift: ShiftEvent[] = [
  { time: '16:05', title: '导出队列仍有积压', status: '待跟进', detail: '还有 12 项等待导出。下一班先核对最早任务的等待时长。', checked: true },
  { time: '17:40', title: '报表重试后成功', status: '已恢复', detail: '日报已生成，任务日志与导出文件均已核对。', checked: true },
  { time: '19:10', title: '控制台重连恢复', status: '已恢复', detail: '重启会话代理后，两个测试会话均已重新接入。', checked: true },
  { time: '21:30', title: '备用链路待复测', status: '待跟进', detail: '22:30 切换到备用链路，再连续观察三次心跳。', checked: false },
]
const statuses: Status[] = ['待跟进', '已恢复']
const notes = document.querySelector<HTMLTextAreaElement>('#notes')!
const ledger = document.querySelector<HTMLElement>('#events')!
const entries = document.querySelector<HTMLElement>('#entries')!
const noteSection = document.querySelector<HTMLElement>('#note-section')!
const printedNote = document.querySelector<HTMLElement>('#printed-note')!
const empty = document.querySelector<HTMLElement>('#empty')!
const copy = document.querySelector<HTMLButtonElement>('#copy')!
const copyLabel = copy.querySelector('span')!
const count = document.querySelector<HTMLElement>('#count')!
const feedback = document.querySelector<HTMLElement>('#feedback')!
const dialog = document.querySelector<HTMLDialogElement>('#fallback')!
const markdownField = document.querySelector<HTMLTextAreaElement>('#markdown')!
let markdown = ''
let copyReset = 0

function textElement(tag: string, text: string) {
  const el = document.createElement(tag)
  el.textContent = text
  return el
}

const picks = shift.map((event) => {
  const label = document.createElement('label')
  label.className = 'event'
  const pick = document.createElement('input')
  pick.type = 'checkbox'
  pick.checked = event.checked
  const time = textElement('time', event.time)
  time.setAttribute('datetime', event.time)
  const title = textElement('strong', event.title)
  const status = textElement('small', event.status)
  status.className = event.status === '待跟进' ? 'open' : 'done'
  label.append(pick, time, title, status)
  ledger.append(label)
  return pick
})

function render() {
  const selected = shift.filter((_, i) => picks[i].checked)
  const note = notes.value.trim()
  const output = ['# 晚班交接记录', '', '演示班次 16:00 — 22:00']
  const sections = []
  for (const status of statuses) {
    const group = selected.filter(event => event.status === status)
    if (!group.length) continue
    const section = document.createElement('section')
    section.className = 'printed-section'
    const list = document.createElement('ul')
    output.push('', '## ' + status)
    for (const event of group) {
      const item = document.createElement('li')
      const time = textElement('time', event.time)
      time.setAttribute('datetime', event.time)
      const content = document.createElement('div')
      content.append(textElement('strong', event.title), document.createTextNode('。' + event.detail))
      item.append(time, content)
      list.append(item)
      output.push('- ' + event.time + ' **' + event.title + '**。' + event.detail)
    }
    section.append(textElement('h3', status), list)
    sections.push(section)
  }
  entries.replaceChildren(...sections)
  noteSection.hidden = !note
  printedNote.textContent = note
  if (note) output.push('', '## 交班备注', ...note.split('\n').map(line => '> ' + line))
  count.textContent = '已选 ' + selected.length + ' / ' + shift.length
  empty.hidden = Boolean(selected.length || note)
  copy.disabled = !empty.hidden
  markdown = copy.disabled ? '' : output.join('\n')
  clearTimeout(copyReset)
  copyLabel.textContent = '复制 Markdown'
  feedback.textContent = ''
}
ledger.addEventListener('change', render)
notes.addEventListener('input', render)

copy.addEventListener('click', async () => {
  const snapshot = markdown
  if (!snapshot) return
  try {
    await navigator.clipboard.writeText(snapshot)
    if (markdown !== snapshot) return
    copyLabel.textContent = '已复制'
    feedback.textContent = 'Markdown 交班摘要已复制。'
    clearTimeout(copyReset)
    copyReset = window.setTimeout(() => { copyLabel.textContent = '复制 Markdown' }, 2200)
  } catch {
    if (markdown !== snapshot || dialog.open) return
    markdownField.value = snapshot
    dialog.showModal()
    markdownField.focus()
    markdownField.select()
  }
})

const desk = document.querySelector<HTMLElement>('.desk')!
const views = [...document.querySelectorAll<HTMLButtonElement>('[data-show]')]
function show(view: string) {
  desk.dataset.view = view
  for (const button of views) button.setAttribute('aria-pressed', String(button.dataset.show === view))
}
for (const button of views) button.addEventListener('click', () => show(button.dataset.show!))
document.querySelector('.view-paper')!.addEventListener('click', () => {
  show('preview')
  views[0].focus()
})
render()
