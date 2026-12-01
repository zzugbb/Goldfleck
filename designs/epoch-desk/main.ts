import {
  inferUnit,
  localTime,
  parseIso,
  parseUnix,
  unixSeconds,
  zoneFormatter,
  type Unit,
  type UnitChoice,
} from './time'

type Mode = 'unix' | 'iso'
type CopyFormat = Unit | 'iso'

const source = document.querySelector<HTMLInputElement>('#raw')!
const units = document.querySelector<HTMLElement>('.units')!
const unitButtons = [...units.querySelectorAll<HTMLButtonElement>('button')]
const modes = [...document.querySelectorAll<HTMLButtonElement>('[data-mode]')]
const copyButtons = [
  ...document.querySelectorAll<HTMLButtonElement>('[data-copy]'),
]
const inputLabel = document.querySelector<HTMLElement>('#input-label')!
const help = document.querySelector<HTMLElement>('#help')!
const utcDate = document.querySelector<HTMLElement>('#utc-date')!
const spoken = document.querySelector<HTMLElement>('#spoken')!
const clock = document.querySelector<HTMLElement>('#clock')!
const zoneId = document.querySelector<HTMLInputElement>('#zone-id')!
const zoneHelp = document.querySelector<HTMLElement>('#zone-help')!
const copyStatus = document.querySelector<HTMLElement>('#copy-status')!
const reduced = matchMedia('(prefers-reduced-motion: reduce)')

let mode: Mode = 'unix'
let unit: UnitChoice = 'auto'
let instant: number | null = Date.now()
const utc = zoneFormatter('UTC')!
const shanghai = zoneFormatter('Asia/Shanghai')!
const drafts: Record<Mode, string> = { unix: String(instant), iso: '' }
const flags = new Map<HTMLButtonElement, number>()

const glyphs = Array.from('00:00:00.000', (symbol, index) => {
  if (symbol !== '0') {
    const divider = document.createElement('i')
    divider.className = symbol === '.' ? 'divider decimal' : 'divider'
    divider.textContent = symbol
    clock.append(divider)
    return null
  }
  const position = document.createElement('span')
  position.className = 'flap' + (index > 8 ? ' minor' : '')
  const digit = document.createElement('b')
  position.append(digit)
  clock.append(position)
  return digit
})

function showClock(time: string | null) {
  glyphs.forEach((digit, index) => {
    if (!digit) return
    const value = time?.[index] ?? '–'
    if (digit.textContent === value) return
    const canFlip = digit.textContent && !reduced.matches
    digit.textContent = value
    digit.getAnimations().forEach((animation) => animation.cancel())
    if (canFlip) {
      digit.animate(
        [
          { transform: 'perspective(180px) rotateX(-36deg)', opacity: 0.68 },
          { transform: 'none', opacity: 1 },
        ],
        {
          duration: 140,
          easing: 'ease-out',
        },
      )
    }
  })
}

function displayZone(id: string, formatter: Intl.DateTimeFormat | null) {
  const row = document.getElementById(id)!
  const value =
    instant !== null && formatter ? localTime(instant, formatter) : null
  row.querySelector('.civil b')!.textContent = value?.date ?? '—'
  row.querySelector('.civil span')!.textContent = value?.time ?? '—'
  row.querySelector('.offset')!.textContent = value?.offset ?? '—'
}

function displayCustomZone() {
  const formatter = zoneFormatter(zoneId.value.trim())
  zoneId.setAttribute('aria-invalid', String(!formatter))
  zoneHelp.hidden = !!formatter
  zoneHelp.textContent = formatter
    ? ''
    : '输入有效的 IANA 时区，例如 Europe/Paris。'
  displayZone('custom', formatter)
}

function as(format: CopyFormat, value: number) {
  if (format === 'iso') return new Date(value).toISOString()
  if (format === 's') return unixSeconds(value)
  return String(value)
}

function refresh() {
  const text = source.value
  drafts[mode] = text
  const effective = unit === 'auto' ? inferUnit(text) : unit
  const parsed =
    mode === 'iso'
      ? parseIso(text)
      : effective
        ? parseUnix(text, effective)
        : { error: '11–12 位整数的单位不明确，请选择「秒」或「毫秒」。' }
  instant = 'value' in parsed ? parsed.value : null
  const invalid = instant === null && !!text.trim()
  source.setAttribute('aria-invalid', String(invalid))
  help.classList.toggle('error', invalid)
  if ('error' in parsed) help.textContent = parsed.error
  else if (mode === 'iso')
    help.textContent = '按输入的 UTC 偏移换算，精度为毫秒。'
  else if (unit === 'auto')
    help.textContent =
      '自动按' +
      (effective === 'ms' ? '毫秒' : '秒') +
      '读取。整数 10 位以内按秒，13 位及以上按毫秒。'
  else
    help.textContent =
      unit === 's' ? '输入按秒读取，可保留三位小数。' : '输入按整数毫秒读取。'
  const iso = instant === null ? null : as('iso', instant)
  const [date, time] = iso?.split('T') ?? []
  utcDate.textContent = date ?? '—'
  spoken.textContent = iso ?? '尚无有效转换结果'
  showClock(time ?? null)
  displayZone('utc', utc)
  displayZone('shanghai', shanghai)
  displayCustomZone()
  for (const button of copyButtons) {
    const format = button.dataset.copy as CopyFormat
    button.disabled = instant === null
    button.querySelector('output')!.textContent =
      instant === null ? '—' : as(format, instant)
    resetCopyLabel(button)
  }
  units.hidden = mode !== 'unix'
  inputLabel.textContent =
    mode === 'iso'
      ? '带偏移的 ISO 日期时间'
      : 'Unix 时间戳（' +
        (unit === 'auto' ? '自动识别单位' : unit === 'ms' ? '毫秒' : '秒') +
        '）'
  source.placeholder =
    mode === 'iso'
      ? '2025-11-02T01:30:00-04:00'
      : unit === 'ms'
        ? '例如 1730611800123'
        : '例如 1730611800.123'
  unitButtons.forEach((button) =>
    button.setAttribute('aria-pressed', String(button.dataset.unit === unit)),
  )
  modes.forEach((button) =>
    button.setAttribute('aria-pressed', String(button.dataset.mode === mode)),
  )
}

function inputValue(next: Mode, value: number) {
  if (next === 'iso') return as('iso', value)
  if (unit !== 'auto') return as(unit, value)
  // Choose a literal the automatic parser can read back without ambiguity.
  return as(Math.abs(value) >= 1e12 ? 'ms' : 's', value)
}

function resetCopyLabel(button: HTMLButtonElement) {
  clearTimeout(flags.get(button))
  flags.delete(button)
  const label =
    button.dataset.copy === 'iso'
      ? '复制 ISO'
      : button.dataset.copy === 'ms'
        ? '复制毫秒'
        : '复制秒'
  button.querySelector('span')!.textContent = label
  button.setAttribute('aria-label', label)
}

async function writeClipboard(value: string) {
  if (navigator.clipboard) {
    try {
      await navigator.clipboard.writeText(value)
      return true
    } catch {
      /* Try the selection API below. */
    }
  }
  const scratch = document.createElement('textarea')
  scratch.value = value
  scratch.setAttribute('readonly', '')
  scratch.style.cssText = 'position:fixed;left:-9999px;top:0'
  const previous = document.activeElement
  document.body.append(scratch)
  scratch.select()
  let copied = false
  try {
    copied = document.execCommand('copy')
  } catch {
    /* The browser disallowed copying. */
  }
  scratch.remove()
  if (previous instanceof HTMLElement) previous.focus({ preventScroll: true })
  return copied
}

copyButtons.forEach((button) =>
  button.addEventListener('click', async () => {
    if (instant === null) return
    const value = as(button.dataset.copy as CopyFormat, instant)
    const copied = await writeClipboard(value)
    const feedback = copied ? '已复制' : '复制失败'
    copyStatus.textContent = copied ? '已复制 ' + value : '浏览器未允许复制。'
    if (button.querySelector('output')!.textContent !== value) return
    button.querySelector('span')!.textContent = feedback
    clearTimeout(flags.get(button))
    flags.set(
      button,
      window.setTimeout(() => resetCopyLabel(button), 1200),
    )
  }),
)

modes.forEach((button) =>
  button.addEventListener('click', () => {
    const next = button.dataset.mode as Mode
    if (mode === next) return
    if (instant !== null) drafts[next] = inputValue(next, instant)
    else if (!source.value.trim()) drafts[next] = ''
    mode = next
    source.value = drafts[mode]
    refresh()
    source.focus()
  }),
)
unitButtons.forEach((button) =>
  button.addEventListener('click', () => {
    unit = button.dataset.unit as UnitChoice
    // Keep the pasted literal. Switching the unit must reinterpret that input.
    refresh()
  }),
)
document.querySelector('#now')!.addEventListener('click', () => {
  source.value = inputValue(mode, Date.now())
  refresh()
})
source.addEventListener('input', refresh)
zoneId.addEventListener('input', displayCustomZone)
const choices = [
  'UTC',
  'Asia/Shanghai',
  'America/New_York',
  'Europe/London',
  'Europe/Paris',
  'Asia/Tokyo',
  'Asia/Kolkata',
  'Australia/Sydney',
]
if (typeof Intl.supportedValuesOf === 'function')
  choices.push(...Intl.supportedValuesOf('timeZone'))
const list = document.querySelector<HTMLDataListElement>('#zone-list')!
for (const name of new Set(choices)) {
  const option = document.createElement('option')
  option.value = name
  list.append(option)
}
source.value = drafts.unix
refresh()
