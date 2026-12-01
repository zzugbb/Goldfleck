export type Indent = 0 | 2 | 4
type Frame = {
  close: ']' | '}'
  count: number
  state: 'item' | 'colon' | 'value' | 'separator'
}

export class JsonIssue extends Error {
  constructor(
    message: string,
    public readonly offset: number,
  ) {
    super(message)
  }
}

const documentLimit = 4_000_000

// Retain each original lexeme. In particular numbers and object keys never become JS values.
export function formatJson(source: string, indent: Indent) {
  const output: string[] = []
  const frames: Frame[] = []
  const number = /-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/y
  const spaces = /[\x20\t\r\n]+/y
  let index = 0
  let written = 0
  let rootRead = false

  function fail(message: string, offset = index): never {
    throw new JsonIssue(message, offset)
  }

  function write(text: string) {
    written += text.length
    if (written > documentLimit)
      fail('清样超过 400 万个字符。请选择紧凑格式，或分段处理原稿。')
    output.push(text)
  }

  function line(depth: number) {
    if (indent) write('\n' + ' '.repeat(depth * indent))
  }

  function readString() {
    const start = index++
    while (index < source.length) {
      const character = source[index++]
      if (character === '"') return source.slice(start, index)
      if (character.charCodeAt(0) < 32)
        fail('字符串内的控制字符需要转义。', index - 1)
      if (character !== '\\') continue
      const escape = source[index++]
      if (escape === 'u') {
        for (let i = 0; i < 4; i++) {
          if (index >= source.length || !/[0-9a-f]/i.test(source[index]))
            fail('Unicode 转义需要四位十六进制数字。')
          index++
        }
      } else if (!escape || !'"\\/bfnrt'.includes(escape)) {
        fail('此处需要有效的 JSON 转义字符。', index - 1)
      }
    }
    return fail('字符串缺少结束引号。')
  }

  function readValue() {
    const character = source[index]
    if (character === '{' || character === '[') {
      index++
      write(character)
      frames.push({
        close: character === '{' ? '}' : ']',
        count: 0,
        state: 'item',
      })
    } else if (character === '"') {
      write(readString())
    } else if (character === '-' || /[0-9]/.test(character ?? '')) {
      number.lastIndex = index
      const match = number.exec(source)
      if (!match) fail('此处需要有效的十进制数字。')
      write(match[0])
      index = number.lastIndex
    } else {
      const word =
        character === 't'
          ? 'true'
          : character === 'f'
            ? 'false'
            : character === 'n'
              ? 'null'
              : null
      if (!word) fail('此处需要一个 JSON 值。')
      for (const letter of word) {
        if (source[index] !== letter) fail('此处应为 ' + word + '。')
        index++
      }
      write(word)
    }
  }

  function closeFrame(frame: Frame) {
    frames.pop()
    if (frame.count) line(frames.length)
    write(frame.close)
    index++
  }

  while (true) {
    spaces.lastIndex = index
    const whitespace = spaces.exec(source)
    if (whitespace) index = spaces.lastIndex
    const frame = frames.at(-1)
    const character = source[index]
    if (!frame) {
      if (rootRead) {
        if (index !== source.length) fail('根值已结束，后面含有多余内容。')
        return output.join('')
      }
      rootRead = true
      readValue()
      continue
    }
    if (frame.state === 'separator') {
      if (character === frame.close) closeFrame(frame)
      else if (character === ',') {
        write(',')
        index++
        frame.state = 'item'
      } else fail('此处需要逗号或 ' + frame.close + '。')
      continue
    }
    if (frame.state === 'colon') {
      if (character !== ':') fail('键名后需要冒号。')
      write(indent ? ': ' : ':')
      index++
      frame.state = 'value'
      continue
    }
    if (frame.state === 'item') {
      if (character === frame.close && !frame.count) {
        closeFrame(frame)
        continue
      }
      if (character === frame.close) fail('结尾不能保留逗号。')
      line(frames.length)
      frame.count++
      if (frame.close === '}') {
        if (character !== '"') fail('对象的键名需要双引号。')
        write(readString())
        frame.state = 'colon'
        continue
      }
    }
    frame.state = 'separator'
    readValue()
  }
}

export function positionOf(source: string, offset: number) {
  const lines = source.slice(0, offset).split(/\r\n|\r|\n/)
  return { line: lines.length, column: [...lines[lines.length - 1]].length + 1 }
}
