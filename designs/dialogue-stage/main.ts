type Cue = { speaker: string; text: string }
let cues: Cue[] = [
  { speaker: '阿遥', text: '收场了，\n那盏灯怎么还亮着？' },
  { speaker: '舞监', text: '给送布景的人留的。\n夜里台阶不好走。' },
  { speaker: '阿遥', text: '那我把门再开些，\n让他看得见。' },
  { speaker: '舞监', text: '好。你听，\n轮子到门口了。' },
]
const line = document.querySelector<HTMLElement>('#line')!
const speaker = document.querySelector<HTMLElement>('#speaker')!
const counter = document.querySelector<HTMLElement>('#counter')!
const announcement = document.querySelector<HTMLElement>('#announcement')!
const advance = document.querySelector<HTMLButtonElement>('#advance')!
const advanceLabel = document.querySelector<HTMLElement>('#next-label')!
const arrow = advance.querySelector('.arrow')!
const speed = document.querySelector<HTMLInputElement>('#speed')!
const rate = document.querySelector<HTMLOutputElement>('#rate')!
const list = document.querySelector<HTMLOListElement>('#cues')!
const editor = document.querySelector<HTMLDialogElement>('#editor')!
const manual = document.querySelector<HTMLDialogElement>('#manual')!
const rows = document.querySelector<HTMLElement>('#rows')!
const copy = document.querySelector<HTMLButtonElement>('#copy')!
const notice = document.querySelector<HTMLElement>('#notice')!
const motion = matchMedia('(prefers-reduced-motion: reduce)')
const segmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter('zh', { granularity: 'grapheme' }) : null
const num = (n: number) => String(n).padStart(2, '0')

let current = 0
let letters: string[] = []
let shown = 0
let timer = 0
let buffer = document.createTextNode('')
let draftFocus: HTMLElement | null = null

function toolbar() {
  const typing = shown < letters.length
  const ended = !typing && current === cues.length - 1
  advanceLabel.textContent = typing ? '显示整句' : ended ? '重演' : '下一句'
  arrow.textContent = ended ? '↻' : '→'
  counter.textContent = (ended ? '已演完 · ' : '') + num(current + 1) + ' / ' + num(cues.length)
}

function reveal(count: number) {
  const next = Math.min(count, letters.length)
  if (next <= shown) return
  buffer.appendData(letters.slice(shown, next).join(''))
  shown = next
  if (line.scrollHeight > line.clientHeight) line.scrollTop = line.scrollHeight
  if (shown === letters.length) {
    clearTimeout(timer)
    announcement.textContent = cues[current].speaker + '，' + cues[current].text
    toolbar()
  }
}

function schedule() {
  clearTimeout(timer)
  if (shown >= letters.length || editor.open || manual.open) return
  if (motion.matches || !segmenter) { reveal(letters.length); return }
  timer = window.setTimeout(() => { reveal(shown + 1); schedule() }, 1000 / Number(speed.value))
}

function rehearse(index: number) {
  clearTimeout(timer)
  current = index
  const cue = cues[index]
  shown = 0
  letters = segmenter ? Array.from(segmenter.segment(cue.text), item => item.segment) : [cue.text]
  buffer = document.createTextNode('')
  line.replaceChildren(buffer)
  line.scrollTop = 0
  speaker.textContent = cue.speaker
  const buttons = Array.from(list.querySelectorAll('button'))
  buttons.forEach((button, i) => {
    if (i === current) button.setAttribute('aria-current', 'step')
    else button.removeAttribute('aria-current')
  })
  const selected = buttons[current]
  const strip = list.getBoundingClientRect()
  const card = selected.getBoundingClientRect()
  if (card.right > strip.right) list.scrollLeft += card.right - strip.right
  else if (card.left < strip.left) list.scrollLeft += card.left - strip.left
  announcement.textContent = ''
  toolbar()
  reveal(1)
  schedule()
}

function buildList() {
  list.replaceChildren()
  list.style.setProperty('--cue-width', 100 / Math.min(4, cues.length) + '%')
  cues.forEach((cue, i) => {
    const item = document.createElement('li')
    const button = document.createElement('button')
    button.type = 'button'
    button.innerHTML = '<span class="cue-head"><i></i><b></b></span><span class="snippet"></span>'
    button.querySelector('i')!.textContent = num(i + 1)
    button.querySelector('b')!.textContent = cue.speaker
    button.querySelector('.snippet')!.textContent = cue.text.replace(/\s*\n\s*/g, ' ')
    button.addEventListener('click', () => rehearse(i))
    item.append(button)
    list.append(item)
  })
}

function nextCue() {
  if (shown < letters.length) reveal(letters.length)
  else rehearse((current + 1) % cues.length)
}
advance.addEventListener('click', nextCue)
document.addEventListener('keydown', event => {
  if (event.key !== 'ArrowRight' || editor.open || manual.open || event.repeat || event.altKey || event.ctrlKey || event.metaKey) return
  if ((event.target as Element).closest('input,textarea,select')) return
  event.preventDefault()
  nextCue()
})
speed.addEventListener('input', () => {
  rate.value = speed.value + ' 字/秒'
  schedule()
})
motion.addEventListener('change', schedule)

function numberRows() {
  const items = Array.from(rows.querySelectorAll<HTMLElement>('.row'))
  items.forEach((row, i) => {
    row.querySelector('.num')!.textContent = num(i + 1)
    const remove = row.querySelector<HTMLButtonElement>('.remove')!
    remove.disabled = items.length === 1
    remove.setAttribute('aria-label', '删除第 ' + (i + 1) + ' 句')
  })
}

function addDraft(cue: Cue) {
  const row = document.createElement('div')
  row.className = 'row'
  row.innerHTML = '<span class="num"></span><label>角色<input required></label><button class="remove" type="button">删除</button><label class="words"><span>台词</span><textarea rows="2" required></textarea></label>'
  row.querySelector('input')!.value = cue.speaker
  row.querySelector('textarea')!.value = cue.text
  row.addEventListener('focusin', () => { draftFocus = row })
  row.addEventListener('input', event => {
    const field = event.target as HTMLInputElement | HTMLTextAreaElement
    field.setCustomValidity(field.value.trim() ? '' : '请填写内容。')
  })
  row.querySelector('button')!.addEventListener('click', () => {
    const next = (row.nextElementSibling ?? row.previousElementSibling) as HTMLElement
    row.remove()
    numberRows()
    next.querySelector('input')!.focus()
  })
  rows.append(row)
  return row
}

document.querySelector('#edit')!.addEventListener('click', () => {
  clearTimeout(timer)
  rows.replaceChildren()
  cues.forEach(addDraft)
  numberRows()
  editor.showModal()
  rows.children[current].querySelector('textarea')!.focus()
})
document.querySelector('#add')!.addEventListener('click', () => {
  const row = addDraft({ speaker: '', text: '' })
  numberRows()
  row.querySelector('input')!.focus()
})
document.querySelector('#cancel')!.addEventListener('click', () => editor.close())
editor.addEventListener('close', schedule)
document.querySelector('#script-form')!.addEventListener('submit', event => {
  event.preventDefault()
  const items = Array.from(rows.querySelectorAll<HTMLElement>('.row'))
  const next = Math.max(0, items.findIndex(item => item === draftFocus))
  cues = items.map(item => ({
    speaker: item.querySelector('input')!.value,
    text: item.querySelector('textarea')!.value,
  }))
  editor.close()
  buildList()
  rehearse(next)
})

let copyTimer = 0
copy.addEventListener('click', async () => {
  const json = JSON.stringify({ charactersPerSecond: Number(speed.value), cues }, null, 2)
  try {
    await navigator.clipboard.writeText(json)
    copy.textContent = '已复制'
    notice.textContent = '已复制完整台本和语速。'
    clearTimeout(copyTimer)
    copyTimer = window.setTimeout(() => { copy.textContent = '复制 JSON' }, 1500)
  } catch {
    clearTimeout(timer)
    const text = manual.querySelector('textarea')!
    text.value = json
    manual.showModal()
    text.focus()
    text.select()
  }
})
manual.addEventListener('close', schedule)
buildList()
rehearse(0)
