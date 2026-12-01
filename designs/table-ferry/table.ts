export type Format = 'TSV' | 'CSV'
export type Mode = Format | 'auto'
type Parse = { rows: string[][]; separators: number; error?: string }

function read(text: string, separator: string): Parse {
  const rows: string[][] = []
  let row: string[] = []
  let value = ''
  let state: 'start' | 'plain' | 'quoted' | 'closed' = 'start'
  let separators = 0
  let line = 1
  let quoteLine = 1
  function error(at: number, reason: string) {
    return { rows: [], separators, error: '第 ' + at + ' 行，第 ' + (row.length + 1) + ' 个字段' + reason }
  }
  function nextCell() {
    row.push(value)
    value = ''
    state = 'start'
  }
  function nextRow() {
    nextCell()
    rows.push(row)
    row = []
  }
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (state === 'quoted') {
      if (c === '"') {
        if (text[i + 1] === '"') { value += '"'; i++ }
        else state = 'closed'
      } else {
        value += c
        if (c === '\n') line++
      }
    } else if (c === separator) {
      separators++
      nextCell()
    } else if (c === '\n') {
      nextRow()
      line++
    } else if (state === 'closed') {
      return error(line, '的结束引号后应为分隔符、换行或文本末尾。')
    } else if (c === '"') {
      if (state !== 'start') return error(line, '含有未转义的引号。请用双引号包住整个字段，内部引号写成两个。')
      state = 'quoted'
      quoteLine = line
    } else {
      value += c
      state = 'plain'
    }
  }
  if (state === 'quoted') return error(quoteLine, '的引号尚未闭合。')
  if (text && !text.endsWith('\n')) nextRow()
  return { rows, separators }
}

function regularity(result: Parse) {
  if (result.error || !result.separators) return 0
  const widths = new Map<number, number>()
  for (const row of result.rows) {
    if (row.length > 1) widths.set(row.length, (widths.get(row.length) ?? 0) + 1)
  }
  let most = 0
  for (const count of widths.values()) most = Math.max(most, count)
  return most / result.rows.length
}

export function parseTable(raw: string, mode: Mode) {
  const text = raw.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
  if (mode !== 'auto') return { ...read(text, mode === 'TSV' ? '\t' : ','), format: mode }
  const tab = read(text, '\t')
  const comma = read(text, ',')
  const ts = regularity(tab)
  const cs = regularity(comma)
  let format: Format = 'TSV'
  if (cs > ts || (!ts && !cs && comma.separators > tab.separators)) format = 'CSV'
  else if (!ts && !cs && tab.error && !comma.error) format = 'CSV'
  return { ...(format === 'TSV' ? tab : comma), format }
}

const escapes: Record<string, string> = {
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '\\': '&#92;', '|': '\\|', '\t': '&#9;',
  '*': '\\*', '_': '\\_', '`': '\\`', '~': '\\~', '[': '\\[', ']': '\\]',
}

function escapeCell(value: string) {
  return value.split('\n').map(line => {
    const escaped = line.replace(/[&<>\\|\t*_`~\[\]]/g, c => escapes[c])
    // GFM trims table boundaries; retain outer and repeated spaces when rendered.
    return escaped.replace(/^ +| +$| {2,}/g, run => '&nbsp;'.repeat(run.length))
  }).join('<br>')
}

export const maxCells = 250_000

export function makeTable(rows: string[][], firstIsHeader: boolean) {
  const width = rows.reduce((max, row) => Math.max(max, row.length), 0)
  const padded = rows.some(row => row.length < width)
  const height = rows.length + (rows.length > 0 && !firstIsHeader ? 1 : 0)
  const oversize = height * width > maxCells
  if (oversize || !width) return { width, height, padded, oversize, header: [], data: [], markdown: '' }

  const header = firstIsHeader ? rows[0] : Array.from({ length: width }, (_, i) => '列 ' + (i + 1))
  const data = firstIsHeader ? rows.slice(1) : rows
  function encode(row: string[]) {
    // Emit missing separators directly, without allocating a dense rectangle of empty cells.
    return '| ' + row.map(escapeCell).join(' | ') + ' | '.repeat(width - row.length) + ' |'
  }
  const rule = '| ' + '--- | '.repeat(width).trimEnd()
  const markdown = [encode(header), rule, ...data.map(encode)].join('\n')
  return { width, height, padded, oversize, header, data, markdown }
}
