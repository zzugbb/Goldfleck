export type Unit = 's' | 'ms'
export type UnitChoice = Unit | 'auto'

export function inferUnit(raw: string): Unit | null {
  const integer = /^[+-]?(\d+)$/.exec(raw.trim())
  if (!integer || integer[1].length <= 10) return 's'
  if (integer[1].length >= 13) return 'ms'
  return null
}

export type Parsed = { value: number } | { error: string }
const limit = 8_640_000_000_000_000
const outside = '时间超出可表示的范围。'

export function parseUnix(raw: string, unit: Unit): Parsed {
  const input = raw.trim()
  if (!input) return { error: '输入 Unix 时间戳。' }
  if (input.length > 40) return { error: outside }
  const match = /^([+-]?)(\d+)(?:\.(\d+))?$/.exec(input)
  if (!match) return { error: '使用十进制数字，可在开头加负号。' }
  const [, sign, whole, fraction = ''] = match
  if (unit === 'ms' && fraction)
    return { error: '毫秒需要整数；如为小数秒，请选择「秒」。' }
  if (fraction.length > 3) return { error: '小数秒最多支持三位，精度为毫秒。' }
  const magnitude =
    unit === 'ms'
      ? BigInt(whole)
      : BigInt(whole) * 1000n + BigInt(fraction.padEnd(3, '0'))
  if (magnitude > BigInt(limit)) return { error: outside }
  return { value: Number(sign === '-' ? -magnitude : magnitude) }
}

export function unixSeconds(milliseconds: number) {
  const absolute = Math.abs(milliseconds)
  const fraction = (absolute % 1000)
    .toString()
    .padStart(3, '0')
    .replace(/0+$/, '')
  return (
    (milliseconds < 0 ? '-' : '') +
    Math.floor(absolute / 1000) +
    (fraction ? '.' + fraction : '')
  )
}

function monthLength(year: number, month: number) {
  if (month === 2)
    return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0) ? 29 : 28
  return [4, 6, 9, 11].includes(month) ? 30 : 31
}

// Count whole civil days from 1970-01-01 using Gregorian 400-year cycles.
// This also handles astronomical year zero and offsets near Date's bounds.
function civilDays(year: number, month: number, day: number) {
  const shiftedYear = year - (month <= 2 ? 1 : 0)
  const era = Math.floor(shiftedYear / 400)
  const yearInEra = shiftedYear - era * 400
  const marchMonth = month + (month > 2 ? -3 : 9)
  const dayInYear = Math.floor((153 * marchMonth + 2) / 5) + day - 1
  return (
    era * 146097 +
    yearInEra * 365 +
    Math.floor(yearInEra / 4) -
    Math.floor(yearInEra / 100) +
    dayInYear -
    719468
  )
}

export function parseIso(raw: string): Parsed {
  const input = raw.trim()
  if (!input) return { error: '输入带 Z 或 UTC 偏移的 ISO 日期。' }
  const match =
    /^(\d{4}|[+-]\d{6})-(\d{2})-(\d{2})[Tt](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d+))?)?([Zz]|[+-]\d{2}:?\d{2})$/.exec(
      input,
    )
  if (!match)
    return { error: '使用 ISO 日期格式，并在末尾注明 Z 或 ±HH:MM 偏移。' }
  const [
    ,
    yearText,
    monthText,
    dayText,
    hourText,
    minuteText,
    secondText = '0',
    fraction = '',
    zone,
  ] = match
  if (yearText === '-000000') return { error: '年份 0000 不能带负号。' }
  const year = Number(yearText),
    month = Number(monthText),
    day = Number(dayText)
  const hour = Number(hourText),
    minute = Number(minuteText),
    second = Number(secondText)
  if (month < 1 || month > 12 || day < 1 || day > monthLength(year, month))
    return { error: '该年月中没有这一天。' }
  if (fraction.length > 3) return { error: '秒的小数部分最多支持三位。' }
  const millis = Number(fraction.padEnd(3, '0'))
  if (
    hour > 24 ||
    minute > 59 ||
    second > 59 ||
    (hour === 24 && (minute || second || millis))
  ) {
    return { error: '时分秒超出范围；24 点仅可写作 24:00。' }
  }
  let offsetMinutes = 0
  if (zone.toUpperCase() !== 'Z') {
    const offsetHour = Number(zone.slice(1, 3)),
      offsetMinute = Number(zone.slice(-2))
    if (offsetHour > 23 || offsetMinute > 59)
      return { error: '时区偏移须小于 24 小时，分钟须在 00–59。' }
    offsetMinutes =
      (zone[0] === '-' ? -1 : 1) * (offsetHour * 60 + offsetMinute)
  }
  const seconds =
    ((civilDays(year, month, day) * 24 + hour) * 60 + minute - offsetMinutes) *
      60 +
    second
  const value = seconds * 1000 + millis
  return Math.abs(value) <= limit ? { value } : { error: outside }
}

export function zoneFormatter(zone: string) {
  if (!zone || /^[+-]/.test(zone)) return null
  try {
    return new Intl.DateTimeFormat('en-GB-u-ca-gregory-nu-latn', {
      timeZone: zone,
      era: 'short',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
      timeZoneName: 'longOffset',
    })
  } catch {
    return null
  }
}

export function localTime(instant: number, formatter: Intl.DateTimeFormat) {
  const parts = Object.fromEntries(
    formatter.formatToParts(instant).map((part) => [part.type, part.value]),
  )
  const year = parts.era === 'BC' ? 1 - Number(parts.year) : Number(parts.year)
  const yearText =
    year >= 0 && year < 10000
      ? String(year).padStart(4, '0')
      : (year < 0 ? '-' : '+') + String(Math.abs(year)).padStart(6, '0')
  const offset = parts.timeZoneName.replace(/^GMT/, '')
  return {
    date: yearText + '-' + parts.month + '-' + parts.day,
    time: parts.hour + ':' + parts.minute + ':' + parts.second,
    offset: 'UTC' + (offset || '+00:00'),
  }
}
