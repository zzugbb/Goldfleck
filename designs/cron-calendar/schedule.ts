type Slot = { label: string; low: number; high: number; names?: string[] }
const fields: Slot[] = [
  { label: '分钟', low: 0, high: 59 },
  { label: '小时', low: 0, high: 23 },
  { label: '日期', low: 1, high: 31 },
  { label: '月份', low: 1, high: 12, names: 'JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC'.split(' ') },
  { label: '星期', low: 0, high: 7, names: 'SUN MON TUE WED THU FRI SAT'.split(' ') },
]

function fieldValues(raw: string, field: Slot) {
  function fail(message: string): never { throw new Error(field.label + '字段' + message) }
  function integer(token: string) {
    const index = field.names?.indexOf(token.toUpperCase()) ?? -1
    if (index >= 0) return field.low + index
    const n = Number(token)
    if (!/^\d+$/.test(token) || n < field.low || n > field.high)
      fail('应在 ' + field.low + '–' + field.high + ' 之间。')
    return n
  }

  const values = new Set<number>()
  for (const term of raw.split(',')) {
    const match = /^(\*|[A-Za-z\d]+(?:-[A-Za-z\d]+)?)(?:\/(\d+))?$/.exec(term)
    if (!match) fail('的写法有误，支持 *、列表、范围和步长。')
    const [, interval, stepText] = match
    const step = stepText === undefined ? 1 : Number(stepText)
    if (!Number.isSafeInteger(step) || step < 1) fail('的步长应为正整数。')
    let low = field.low
    let high = field.high
    if (interval !== '*') {
      const [start, end] = interval.split('-')
      low = integer(start)
      high = end ? integer(end) : low
      if (end === undefined && stepText !== undefined) fail('的步长前请写 * 或范围。')
      if (high < low) fail('的范围应从小到大。')
    }
    for (let n = low; n <= high; n += step) values.add(n)
  }
  return Array.from(values).sort((a, b) => a - b)
}

export function parseCron(expression: string) {
  const tokens = expression.trim().split(/\s+/)
  if (tokens.length !== 5) throw new Error('需要五个字段，依次为分钟、小时、日期、月份、星期。')
  const [minutes, hours, days, months, weekdays] = tokens.map((token, i) => fieldValues(token, fields[i]))
  return {
    minutes, hours, months, days: new Set(days), weekdays: new Set(weekdays.map(day => day % 7)),
    bothDays: tokens[2].startsWith('*') || tokens[4].startsWith('*'),
  }
}

export type Schedule = ReturnType<typeof parseCron>

export function matchesDay(schedule: Schedule, date: Date) {
  if (!schedule.months.includes(date.getUTCMonth() + 1)) return false
  const dom = schedule.days.has(date.getUTCDate())
  const dow = schedule.weekdays.has(date.getUTCDay())
  // Vixie cron uses OR only when neither day field starts with an asterisk.
  return schedule.bothDays ? dom && dow : dom || dow
}

const DAY = 86_400_000
export function upcoming(schedule: Schedule, after: number, offsetMinutes: number) {
  const offset = offsetMinutes * 60_000
  const wallTime = after + offset
  const firstDay = Math.floor(wallTime / DAY) * DAY
  const times: number[] = []
  // The civil calendar repeats every 400 years. This handles rare leap-day
  // intersections and distinguishes an impossible date from a distant one.
  const bound = firstDay + 146_097 * DAY
  const date = new Date(firstDay)
  for (let day = firstDay; day <= bound; day += DAY) {
    date.setTime(day)
    if (!matchesDay(schedule, date)) continue
    for (const hour of schedule.hours) {
      for (const minute of schedule.minutes) {
        const instant = day + (hour * 60 + minute) * 60_000 - offset
        if (instant <= after) continue
        times.push(instant)
        if (times.length === 5) return times
      }
    }
  }
  return times
}
