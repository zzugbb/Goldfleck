import { matchesDay, parseCron, upcoming, type Schedule } from './schedule'

const expression = document.querySelector<HTMLInputElement>('#expression')!
const zone = document.querySelector<HTMLSelectElement>('#zone')!
const message = document.querySelector<HTMLElement>('#problem')!
const copy = document.querySelector<HTMLButtonElement>('#copy')!
const days = document.querySelector<HTMLTableSectionElement>('#days')!
const runs = document.querySelector<HTMLOListElement>('#triggers')!
const empty = document.querySelector<HTMLElement>('#empty')!
const monthTitle = document.querySelector<HTMLElement>('#month')!
const today = document.querySelector<HTMLButtonElement>('#today')!
const calendarLeaf = document.querySelector<HTMLElement>('#leaf-day')!
const notice = document.querySelector<HTMLElement>('#notice')!
const presets = [...document.querySelectorAll<HTMLButtonElement>('[data-rule]')]
const weekdays = ['日', '一', '二', '三', '四', '五', '六']
let schedule: Schedule | null = null
let selectedDay = ''
let month: Date
let followsCurrentMonth = true
let copyTimer = 0

function offset() { return Number(zone.value) }
function wallDate(instant: number) { return new Date(instant + offset() * 60_000) }
function monthOf(date: Date) { return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1)) }
function dateKey(date: Date) { return date.toISOString().slice(0, 10) }
function twoDigits(value: number) { return String(value).padStart(2, '0') }

function renderCalendar() {
  const year = month.getUTCFullYear()
  const index = month.getUTCMonth()
  monthTitle.textContent = year + ' 年 ' + (index + 1) + ' 月'
  today.hidden = month.getTime() === monthOf(wallDate(Date.now())).getTime()
  const skip = (month.getUTCDay() + 6) % 7
  const count = new Date(Date.UTC(year, index + 1, 0)).getUTCDate()
  days.replaceChildren()
  for (let i = 0; i < Math.ceil((skip + count) / 7) * 7; i++) {
    const row = i % 7 === 0 ? days.insertRow() : days.rows[days.rows.length - 1]
    const cell = row.insertCell()
    const number = i - skip + 1
    if (number <= 0 || number > count) continue
    const date = new Date(Date.UTC(year, index, number))
    const match = schedule && matchesDay(schedule, date)
    const day = document.createElement('span')
    day.className = 'day'
    day.classList.toggle('match', Boolean(match))
    day.classList.toggle('chosen', selectedDay === dateKey(date))
    day.textContent = String(number)
    cell.setAttribute('aria-label', dateKey(date) + (match ? '，有任务触发' : ''))
    cell.append(day)
  }
}

function showMonth(date: Date, selected = '') {
  month = monthOf(date)
  selectedDay = selected
  renderCalendar()
}

function update() {
  const now = Date.now()
  if (followsCurrentMonth) month = monthOf(wallDate(now))
  const raw = expression.value.trim()
  const normalized = raw.split(/\s+/).join(' ')
  try {
    schedule = parseCron(raw)
    message.textContent = ''
  } catch (error) {
    schedule = null
    message.textContent = error instanceof Error ? error.message : '表达式无效。'
  }
  expression.setAttribute('aria-invalid', String(!schedule))
  copy.disabled = !schedule
  for (const preset of presets) preset.setAttribute('aria-pressed', String(preset.dataset.rule === normalized))
  const upcomingTimes = schedule ? upcoming(schedule, now, offset()) : []
  calendarLeaf.textContent = upcomingTimes.length ? twoDigits(wallDate(upcomingTimes[0]).getUTCDate()) : '—'
  runs.replaceChildren()
  for (const time of upcomingTimes) {
    const date = wallDate(time)
    const li = document.createElement('li')
    const button = document.createElement('button')
    button.className = 'run'
    const key = dateKey(date)
    button.title = '在月历中查看 ' + key
    const clock = document.createElement('b')
    clock.textContent = twoDigits(date.getUTCHours()) + ':' + twoDigits(date.getUTCMinutes())
    const stamp = document.createElement('span')
    stamp.textContent = key + '（周' + weekdays[date.getUTCDay()] + '）'
    button.append(clock, stamp)
    button.addEventListener('click', () => {
      followsCurrentMonth = false
      showMonth(date, key)
      notice.textContent = '月历已定位到 ' + key
    })
    li.append(button)
    runs.append(li)
  }
  empty.hidden = upcomingTimes.length > 0
  empty.textContent = schedule ? '此规则没有可以触发的日历日期。' : '修正上方表达式后即可预览。'
  renderCalendar()
}

function edit() {
  clearTimeout(copyTimer)
  copy.firstChild!.textContent = '复制表达式 '
  selectedDay = ''
  notice.textContent = ''
  update()
}
expression.addEventListener('input', edit)
zone.addEventListener('change', edit)
for (const preset of presets) preset.addEventListener('click', () => {
  expression.value = preset.dataset.rule!
  followsCurrentMonth = true
  edit()
})
function turnMonth(delta: number) {
  followsCurrentMonth = false
  showMonth(new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth() + delta, 1)))
}
document.querySelector('#prev')!.addEventListener('click', () => turnMonth(-1))
document.querySelector('#next')!.addEventListener('click', () => turnMonth(1))
today.addEventListener('click', () => {
  followsCurrentMonth = true
  showMonth(wallDate(Date.now()))
})
copy.addEventListener('click', async () => {
  const text = expression.value.trim().split(/\s+/).join(' ')
  try {
    await navigator.clipboard.writeText(text)
    if (expression.value.trim().split(/\s+/).join(' ') !== text) return
    copy.firstChild!.textContent = '已复制 '
    notice.textContent = '已复制 ' + text
    clearTimeout(copyTimer)
    copyTimer = window.setTimeout(() => { copy.firstChild!.textContent = '复制表达式 ' }, 1600)
  } catch {
    expression.focus()
    expression.select()
    notice.textContent = '表达式已选中，可手动复制。'
    copy.firstChild!.textContent = '请手动复制 '
  }
})

let minuteTimer = 0
function tick() {
  window.clearTimeout(minuteTimer)
  update()
  minuteTimer = window.setTimeout(tick, 60_025 - Date.now() % 60_000)
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) window.clearTimeout(minuteTimer)
  else tick()
})
tick()
