import { formatJson, JsonIssue, positionOf, type Indent } from './format'

const source = document.querySelector<HTMLTextAreaElement>('#source')!
const proof = document.querySelector<HTMLElement>('#proof')!
const sourceCount = document.querySelector<HTMLElement>('#source-count')!
const proofCount = document.querySelector<HTMLElement>('#proof-count')!
const status = document.querySelector<HTMLElement>('#status')!
const check = document.querySelector<HTMLElement>('.check')!
const locate = document.querySelector<HTMLButtonElement>('#locate')!
const copy = document.querySelector<HTMLButtonElement>('#copy')!
const copyStatus = document.querySelector<HTMLElement>('#copy-status')!
const formats = [
  ...document.querySelectorAll<HTMLButtonElement>('[data-indent]'),
]

let indent: Indent = 2
let formatted = ''
let offset = 0
let copyTimer = 0

const lineCount = (value: string) =>
  value ? value.split(/\r\n|\r|\n/).length : 0

function displayProof(text: string) {
  if (text.length > 32000) {
    proof.textContent = text
    return
  }
  const tokens =
    /"(?:[^"\\]|\\.)*"|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false|null/g
  const fragment = document.createDocumentFragment()
  let end = 0
  for (const token of text.matchAll(tokens)) {
    const start = token.index!
    fragment.append(text.slice(end, start))
    const literal = token[0]
    end = start + literal.length
    const span = document.createElement('span')
    span.className = literal.startsWith('"')
      ? text[end] === ':'
        ? 'key'
        : 'string'
      : 'scalar'
    span.textContent = literal
    fragment.append(span)
  }
  fragment.append(text.slice(end))
  proof.replaceChildren(fragment)
}

function update() {
  const raw = source.value
  const blank = !raw || /^[\t\r\n ]+$/.test(raw)
  clearTimeout(copyTimer)
  copy.textContent = '复制清样'
  copyStatus.textContent = ''
  sourceCount.textContent = '共 ' + lineCount(raw) + ' 行'
  formatted = ''
  locate.hidden = true
  source.setAttribute('aria-invalid', 'false')
  check.dataset.state = blank ? 'empty' : 'valid'
  if (blank) {
    status.textContent = '粘贴原稿以核对 JSON。'
  } else {
    try {
      formatted = formatJson(raw, indent)
      status.textContent = 'JSON 语法有效'
    } catch (error) {
      if (!(error instanceof JsonIssue)) throw error
      offset = error.offset
      const position = positionOf(raw, offset)
      status.textContent =
        '第 ' +
        position.line +
        ' 行，第 ' +
        position.column +
        ' 列 · ' +
        error.message
      check.dataset.state = 'error'
      source.setAttribute('aria-invalid', 'true')
      locate.hidden = false
    }
  }
  displayProof(formatted)
  proof.scrollTop = 0
  proof.scrollLeft = 0
  proofCount.textContent = '共 ' + lineCount(formatted) + ' 行'
  copy.disabled = !formatted
  for (const button of formats)
    button.setAttribute(
      'aria-pressed',
      String(Number(button.dataset.indent) === indent),
    )
}

formats.forEach((button) =>
  button.addEventListener('click', () => {
    indent = Number(button.dataset.indent) as Indent
    update()
  }),
)

locate.addEventListener('click', () => {
  source.focus()
  // Reposition the native editing caret even when the error is outside the viewport.
  source.blur()
  source.setSelectionRange(offset, Math.min(offset + 1, source.value.length))
  source.focus()
})

async function copyOutput() {
  const value = formatted
  if (!value) return
  let copied = false
  try {
    await navigator.clipboard.writeText(value)
    copied = true
  } catch {
    const range = document.createRange()
    range.selectNodeContents(proof)
    const selection = window.getSelection()
    selection?.removeAllRanges()
    selection?.addRange(range)
    try {
      copied = document.execCommand('copy')
    } catch {
      /* Keep the output selected. */
    }
    if (copied) selection?.removeAllRanges()
  }
  if (value !== formatted) return
  copy.textContent = copied ? '已复制' : '请手动复制'
  copyStatus.textContent = copied
    ? '清样已复制。'
    : '清样已选中，请使用系统复制。'
  clearTimeout(copyTimer)
  copyTimer = window.setTimeout(() => {
    copy.textContent = '复制清样'
  }, 1600)
}
copy.addEventListener('click', copyOutput)
source.addEventListener('input', update)
source.value =
  '{ "title":"括序", "edition":3,\n"ink":["ultramarine","ivory"],\n"proof":{"signed":true,\n"folio":9007199254740993} }'
update()
