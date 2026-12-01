import type { Block } from './glyph'

export type Icon = { background: string; foreground: string; corner: number; blocks: Block[] }

export function paint(canvas: HTMLCanvasElement, icon?: Icon) {
  const ctx = canvas.getContext('2d')!
  const size = canvas.width
  ctx.clearRect(0, 0, size, size)
  if (!icon) return
  ctx.save()
  ctx.scale(size / 16, size / 16)
  ctx.beginPath()
  ctx.roundRect(0, 0, 16, 16, icon.corner)
  ctx.clip()
  ctx.fillStyle = icon.background
  ctx.fillRect(0, 0, 16, 16)
  ctx.fillStyle = icon.foreground
  for (const block of icon.blocks) ctx.fillRect(block.x, block.y, block.width, block.height)
  ctx.restore()
}

export function svgIcon(icon: Icon): Blob {
  const rect = '<rect width="16" height="16" rx="' + icon.corner + '"'
  const path = icon.blocks.map(({ x, y, width, height }) => 'M' + x + ' ' + y + 'h' + width + 'v' + height + 'h-' + width + 'z').join('')
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16"><defs><clipPath id="tile">' + rect + '/></clipPath></defs>' +
    '<g clip-path="url(#tile)"><rect width="16" height="16" fill="' + icon.background + '"/><path d="' + path + '" fill="' + icon.foreground + '"/></g></svg>'
  return new Blob([svg], { type: 'image/svg+xml' })
}

export function icoFile(canvases: HTMLCanvasElement[]): Blob {
  const frames = canvases.map(canvas => Uint8Array.from(atob(canvas.toDataURL('image/png').split(',')[1]), char => char.charCodeAt(0)))
  const directory = new ArrayBuffer(6 + 16 * frames.length)
  const view = new DataView(directory)
  view.setUint16(2, 1, true)
  view.setUint16(4, frames.length, true)
  let offset = directory.byteLength
  frames.forEach((frame, i) => {
    const entry = 6 + i * 16
    view.setUint8(entry, canvases[i].width)
    view.setUint8(entry + 1, canvases[i].height)
    view.setUint16(entry + 4, 1, true)
    view.setUint16(entry + 6, 32, true)
    view.setUint32(entry + 8, frame.length, true)
    view.setUint32(entry + 12, offset, true)
    offset += frame.length
  })
  return new Blob([directory, ...frames], { type: 'image/x-icon' })
}
