import { sha256 } from '@noble/hashes/sha2.js'

export type DigestMessage =
  | { type: 'progress', processed: number }
  | { type: 'done', hex: string }
  | { type: 'error' }

const chunkSize = 2 * 1024 * 1024

function report(message: DigestMessage) {
  self.postMessage(message)
}

self.addEventListener('message', async (event: MessageEvent<File>) => {
  const file = event.data
  const hash = sha256.create()
  let processed = 0
  let lastUpdate = -Infinity
  try {
    while (processed < file.size) {
      const end = Math.min(processed + chunkSize, file.size)
      const data = await file.slice(processed, end).arrayBuffer()
      if (data.byteLength !== end - processed) throw new Error('Incomplete file read')
      hash.update(new Uint8Array(data))
      processed = end
      const now = performance.now()
      if (now - lastUpdate >= 80 || processed === file.size) {
        report({ type: 'progress', processed })
        lastUpdate = now
      }
    }
    const hex = Array.from(hash.digest(), x => x.toString(16).padStart(2, '0')).join('')
    report({ type: 'done', hex })
  } catch {
    report({ type: 'error' })
  } finally {
    hash.destroy()
  }
})
