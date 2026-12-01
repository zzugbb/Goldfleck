import { glyphBlocks } from './glyph'
import { icoFile, paint, svgIcon, type Icon } from './export'

const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const input = el<HTMLInputElement>('glyph')
const bg = el<HTMLInputElement>('bg')
const fg = el<HTMLInputElement>('fg')
const ico = el<HTMLAnchorElement>('ico')
const svg = el<HTMLAnchorElement>('svg')
const feedback = el('feedback')
const favicon = el<HTMLLinkElement>('favicon')
const swatches = [16, 32, 48].map(size => el<HTMLCanvasElement>('px' + size))
const art = el<HTMLCanvasElement>('large')
const tab = el<HTMLCanvasElement>('tab-icon')
const print = el<HTMLCanvasElement>('print')
const segmenter = new Intl.Segmenter('zh', { granularity: 'grapheme' })
let urls: string[] = []

function refresh() {
  const text = input.value.trim()
  const characters = text.length <= 256 ? Array.from(segmenter.segment(text), part => part.segment) : []
  let warning = ''
  if (!text) warning = '输入 1–2 个字母、汉字或图符即可制作图标。'
  else if (text.length > 256 || characters.length > 2) warning = '字样最多容纳 2 个字符。'
  const blocks = warning ? [] : glyphBlocks(text, characters)
  if (!warning && !blocks.length) warning = '这个字符没有可见笔画，请换一个字样。'
  const icon: Icon | undefined = warning ? undefined : {
    background: bg.value, foreground: fg.value, blocks,
    corner: Number(document.querySelector<HTMLInputElement>('[name=corner]:checked')!.value),
  }
  input.setAttribute('aria-invalid', String(Boolean(warning)))
  el('bg-hex').textContent = bg.value.toUpperCase()
  el('fg-hex').textContent = fg.value.toUpperCase()
  for (const canvas of [...swatches, art, tab]) paint(canvas, icon)
  paint(print, icon ? { ...icon, foreground: '#171714', corner: 0 } : undefined)
  print.style.background = bg.value
  const previous = urls
  urls = []
  if (icon) {
    urls = [URL.createObjectURL(icoFile(swatches)), URL.createObjectURL(svgIcon(icon))]
    ico.href = urls[0]
    svg.href = urls[1]
    // A data URL also refreshes the real browser tab during editing.
    favicon.href = swatches[1].toDataURL('image/png')
    feedback.textContent = bg.value === fg.value ? '底色与字色相同，图案将呈单色。' : ''
  } else {
    ico.removeAttribute('href')
    svg.removeAttribute('href')
    favicon.href = 'data:,'
    feedback.textContent = warning
  }
  for (const link of [ico, svg]) link.setAttribute('aria-disabled', String(!icon))
  for (const url of previous) URL.revokeObjectURL(url)
}
for (const control of document.querySelectorAll('input')) {
  control.addEventListener('input', event => {
    if (!(event instanceof InputEvent && event.isComposing)) refresh()
  })
}
input.addEventListener('compositionend', refresh)
refresh()
