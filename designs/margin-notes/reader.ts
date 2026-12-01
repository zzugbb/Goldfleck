type Note = {
  conclusion: string
  heading: string
  before: string[]
  excerpt: [string, string]
  after: string[]
}

// The pull quote and its marked source line share the same text.
const notes: Note[] = [
  {
    conclusion: '门槛先磨在右侧',
    heading: '开门前',
    before: [
      '卷门尚未拉起，砖地还带着昨夜的潮气。只有门前一小块露出来的木头，已经晒干了。',
      '我蹲下来系鞋带，鞋尖正对着木门槛的中缝。',
    ],
    excerpt: ['门槛右边的漆先落了，', '左边还留着青灰色。'],
    after: ['摊主到了，把钥匙衔在嘴里，右脚先跨了进去。第二个进门的人也踩上了那块露白的木头。'],
  },
  {
    conclusion: '伞尖留下了第二道线',
    heading: '午后阵雨',
    before: ['雨小了。门边的铁桶已经装满，后来的伞只好靠墙放。'],
    excerpt: ['檐滴沿街落成一线，', '伞尖沿墙滴出一线。'],
    after: [
      '外面那排点挨得紧，屋里这排三三两两，停在砖缝上。',
      '末一把伞被拿走以后，里面那排再没添过一个水点。',
    ],
  },
  {
    conclusion: '扶手只亮了半截',
    heading: '收摊时',
    before: [
      '灯还亮着。摊主把借书簿压在椅子上，起身去收遮雨布。',
      '木椅原来漆得通黑，左边扶手摸上去还有细小的木刺。',
      '只有右侧前半段映着灯，往后一寸，木头就暗了下去。',
    ],
    excerpt: ['磨亮的那半截扶手，', '刚好够一只手握住。'],
    after: [],
  },
]

const index = document.querySelector<HTMLOListElement>('#index')!
const lines = document.querySelector<HTMLOListElement>('#lines')!
const excerpt = document.querySelector<HTMLQuoteElement>('#excerpt')!
const citation = document.querySelector<HTMLElement>('#citation')!
const folio = document.querySelector<HTMLElement>('#folio')!
const leaf = document.querySelector<HTMLElement>('.leaf')!
const narrow = window.matchMedia('(max-width: 760px)')
let current = 0

function number(value: number) {
  return String(value).padStart(2, '0')
}

function returnToConclusion() {
  const button = buttons[current]
  button.focus({ preventScroll: true })
  if (narrow.matches) button.scrollIntoView({ block: 'center' })
}

const buttons = notes.map((note, i) => {
  const li = document.createElement('li')
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'entry'
  button.setAttribute('aria-controls', 'lines excerpt')
  const numeral = document.createElement('i')
  numeral.textContent = number(i + 1)
  const title = document.createElement('span')
  title.textContent = note.conclusion
  const arrow = document.createElement('span')
  arrow.className = 'entry-arrow'
  arrow.setAttribute('aria-hidden', 'true')
  arrow.textContent = '→'
  button.append(numeral, title, arrow)
  button.addEventListener('click', () => {
    showNote(i)
    lines.querySelector('button')!.focus({ preventScroll: true })
    if (narrow.matches) leaf.scrollIntoView({ block: 'start' })
  })
  li.append(button)
  index.append(li)
  return button
})

function showNote(i: number) {
  current = (i + notes.length) % notes.length
  const note = notes[current]
  const page = number(current + 1)
  const quote = note.excerpt.join('')
  const evidenceLine = note.before.length

  buttons.forEach((button, j) => button.setAttribute('aria-pressed', String(j === current)))
  excerpt.replaceChildren(...note.excerpt.map(part => {
    const line = document.createElement('span')
    line.textContent = part
    return line
  }))
  citation.textContent = '〔' + page + '〕' + note.heading + ' · 第 ' + number(evidenceLine + 1) + ' 行'
  folio.textContent = page + ' / ' + number(notes.length)
  lines.replaceChildren(...[...note.before, quote, ...note.after].map((text, j) => {
    const row = document.createElement('li')
    const marker = document.createElement('i')
    marker.className = 'line-number'
    marker.textContent = number(j + 1)
    if (j === evidenceLine) {
      const evidence = document.createElement('button')
      evidence.type = 'button'
      evidence.className = 'evidence'
      evidence.textContent = text
      evidence.title = '回看这句原文所支持的结论'
      evidence.setAttribute('aria-label', text + ' 回看结论：' + note.conclusion)
      evidence.addEventListener('click', returnToConclusion)
      row.append(marker, evidence)
    } else {
      row.append(marker, document.createTextNode(text))
    }
    return row
  }))
}

document.querySelector('#prev')!.addEventListener('click', () => showNote(current - 1))
document.querySelector('#next')!.addEventListener('click', () => showNote(current + 1))
document.querySelector('#return')!.addEventListener('click', returnToConclusion)
showNote(0)
