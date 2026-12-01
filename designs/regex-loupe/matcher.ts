export type Span = [number, number]
export type Hit = { span: Span; groups: (Span | undefined)[] }
export type Result = {
  hits: Hit[]
  names: string[]
  named: (Span | undefined)[][]
  literal: string
  capped: boolean
}
type Request = { pattern: string; flags: string; sample: string }
const scope = self as unknown as { postMessage(message: unknown): void; onmessage: ((event: MessageEvent<Request>) => void) | null }

scope.onmessage = ({ data }) => {
  try {
    const { pattern, flags, sample } = data
    const expression = new RegExp(pattern, flags)
    const indexed = flags.includes('d') ? expression : new RegExp(pattern, flags + 'd')
    const result: Result = { hits: [], names: [], named: [], literal: expression.toString(), capped: false }
    let slots = 0
    for (;;) {
      const match = indexed.exec(sample)
      if (!match) break
      const indices = match.indices!
      const named = indices.groups || {}
      if (result.hits.length === 0) result.names = Object.keys(named)
      slots += indices.length + result.names.length
      if (result.hits.length >= 500 || (result.hits.length > 0 && slots > 12_000)) {
        result.capped = true
        break
      }
      result.hits.push({ span: indices[0], groups: indices.slice(1) })
      result.named.push(result.names.map(key => named[key]))
      if (!indexed.global) break
      if (match[0] === '') {
        const point = sample.codePointAt(indexed.lastIndex)
        const pair = (flags.includes('u') || flags.includes('v')) && point !== undefined && point > 0xffff
        indexed.lastIndex += pair ? 2 : 1
      }
    }
    scope.postMessage({ result })
  } catch (error) {
    scope.postMessage({ error: error instanceof Error ? error.message : String(error) })
  }
}
scope.postMessage({ ready: true })
