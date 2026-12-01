// Keep the source of each number, including 64-bit IDs that do not fit in a JS Number.
class Decimal {
  constructor(readonly raw: string) {}
}

type JsonObject = { [key: string]: Json }
export type Json = null | boolean | string | Decimal | Json[] | JsonObject
export type Kind = 'add' | 'remove' | 'replace'
export type Change =
  | { op: 'add'; path: string; after: Json }
  | { op: 'remove'; path: string; before: Json }
  | { op: 'replace'; path: string; before: Json; after: Json }

export function parseSource(source: string): Json {
  // Validate the original grammar so transformed keys or tokens never repair invalid input.
  JSON.parse(source)
  const tagged = source.replace(/"(?:[^"\\]|\\[\s\S])*"(\s*:)?|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/g, (token, colon) => {
    if (colon) return token
    if (token.startsWith('"')) return '"s' + token.slice(1)
    return '"n' + token + '"'
  })
  return JSON.parse(tagged, (_key, value: unknown) => {
    if (typeof value !== 'string') return value
    return value.startsWith('s') ? value.slice(1) : new Decimal(value.slice(1))
  })
}

function decimalKey(raw: string) {
  const [mantissa, exponent = '0'] = raw.toLowerCase().split('e')
  const [whole, fraction = ''] = mantissa.replace('-', '').split('.')
  const digits = (whole + fraction).replace(/^0+/, '')
  if (!digits) return '0'
  const significant = digits.replace(/0+$/, '')
  const power = BigInt(exponent) + BigInt(digits.length - significant.length - fraction.length)
  return (raw.startsWith('-') ? '-' : '') + significant + 'e' + power
}

function isObject(value: Json): value is JsonObject {
  return value !== null && typeof value === 'object' && !Array.isArray(value) && !(value instanceof Decimal)
}

export function printJson(value: Json): string {
  if (value instanceof Decimal) return value.raw
  if (Array.isArray(value)) return '[' + value.map(printJson).join(', ') + ']'
  if (isObject(value)) return '{' + Object.entries(value).map(([key, item]) => JSON.stringify(key) + ': ' + printJson(item)).join(', ') + '}'
  return JSON.stringify(value)
}

function equal(a: Json, b: Json): boolean {
  if (a === b) return true
  if (a instanceof Decimal && b instanceof Decimal) return a.raw === b.raw || decimalKey(a.raw) === decimalKey(b.raw)
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((v, i) => equal(v, b[i]))
  if (isObject(a) && isObject(b)) {
    const keys = Object.keys(a)
    return keys.length === Object.keys(b).length && keys.every(k => Object.hasOwn(b, k) && equal(a[k], b[k]))
  }
  return false
}

function child(path: string, key: string) {
  return path + '/' + key.replaceAll('~', '~0').replaceAll('/', '~1')
}

export function changes(before: Json, after: Json): Change[] {
  const result: Change[] = []
  function visit(a: Json, b: Json, path: string) {
    if (Array.isArray(a) && Array.isArray(b)) {
      let start = 0
      let oldEnd = a.length
      let newEnd = b.length
      while (start < oldEnd && start < newEnd && equal(a[start], b[start])) start++
      while (oldEnd > start && newEnd > start && equal(a[oldEnd - 1], b[newEnd - 1])) {
        oldEnd--
        newEnd--
      }
      const common = Math.min(oldEnd, newEnd)
      for (let i = start; i < common; i++) visit(a[i], b[i], path + '/' + i)
      // Remove from the right, then insert from the left. Every index is valid when applied.
      for (let i = oldEnd - 1; i >= common; i--) result.push({ op: 'remove', path: path + '/' + i, before: a[i] })
      for (let i = common; i < newEnd; i++) result.push({ op: 'add', path: path + '/' + i, after: b[i] })
      return
    }
    if (isObject(a) && isObject(b)) {
      for (const key of Object.keys(a)) {
        const pointer = child(path, key)
        if (Object.hasOwn(b, key)) visit(a[key], b[key], pointer)
        else result.push({ op: 'remove', path: pointer, before: a[key] })
      }
      for (const key of Object.keys(b)) {
        if (!Object.hasOwn(a, key)) result.push({ op: 'add', path: child(path, key), after: b[key] })
      }
      return
    }
    if (!equal(a, b)) result.push({ op: 'replace', path, before: a, after: b })
  }
  visit(before, after, '')
  return result
}

export function patchText(list: Change[]): string {
  if (!list.length) return '[]'
  return '[\n' + list.map(item => {
    const value = item.op === 'remove' ? '' : ', "value": ' + printJson(item.after)
    return '  { "op": "' + item.op + '", "path": ' + JSON.stringify(item.path) + value + ' }'
  }).join(',\n') + '\n]'
}
