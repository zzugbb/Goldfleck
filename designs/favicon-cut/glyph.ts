// Five-bit rows, from the top of each seven-row printing block.
const letters: Record<string, number[]> = {
  A:[14,17,17,31,17,17,17], B:[30,17,17,30,17,17,30], C:[14,17,16,16,16,17,14],
  D:[30,17,17,17,17,17,30], E:[31,16,16,30,16,16,31], F:[31,16,16,30,16,16,16],
  G:[14,17,16,23,17,17,15], H:[17,17,17,31,17,17,17], I:[31,4,4,4,4,4,31],
  J:[7,2,2,2,2,18,12], K:[17,18,20,24,20,18,17], L:[16,16,16,16,16,16,31],
  M:[17,27,21,21,17,17,17], N:[17,25,21,19,17,17,17], O:[14,17,17,17,17,17,14],
  P:[30,17,17,30,16,16,16], Q:[14,17,17,17,21,18,13], R:[30,17,17,30,20,18,17],
  S:[15,16,16,14,1,1,30], T:[31,4,4,4,4,4,4], U:[17,17,17,17,17,17,14],
  V:[17,17,17,17,17,10,4], W:[17,17,17,21,21,21,10], X:[17,17,10,4,10,17,17],
  Y:[17,17,10,4,4,4,4], Z:[31,1,2,4,8,16,31],
  '0':[14,17,19,21,25,17,14], '1':[4,12,4,4,4,4,14], '2':[14,17,1,2,4,8,31],
  '3':[30,1,1,14,1,1,30], '4':[2,6,10,18,31,2,2], '5':[31,16,16,30,1,1,30],
  '6':[6,8,16,30,17,17,14], '7':[31,1,2,4,8,8,8], '8':[14,17,17,14,17,17,14],
  '9':[14,17,17,15,1,2,12], '+':[0,4,4,31,4,4,0], '♥':[0,10,31,31,14,4,0],
  '*':[0,21,14,31,14,21,0],
}

export type Block = { x: number; y: number; width: number; height: number }
export function glyphBlocks(text: string, characters: string[]): Block[] {
  const blocks: Block[] = []
  if (characters.every(char => Object.hasOwn(letters, char))) {
    const scale = characters.length === 1 ? 2 : 1
    const left = Math.floor((16 - (6 * characters.length - 1) * scale) / 2)
    const top = Math.floor((16 - 7 * scale) / 2)
    characters.forEach((char, index) => {
      letters[char].forEach((row, y) => {
        for (let x = 0; x < 5; x++) {
          if (row & (16 >> x)) blocks.push({ x: left + (index * 6 + x) * scale, y: top + y * scale, width: scale, height: scale })
        }
      })
    })
    return blocks
  }

  // Turn locally available glyphs into pixels once so exports have no font dependency.
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 16
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.font = 'bold 64px system-ui, sans-serif'
  const metrics = ctx.measureText(text)
  const width = metrics.actualBoundingBoxLeft + metrics.actualBoundingBoxRight
  const height = metrics.actualBoundingBoxAscent + metrics.actualBoundingBoxDescent
  if (!width || !height) return blocks
  const scale = Math.min(14 / width, 14 / height)
  ctx.setTransform(scale, 0, 0, scale, (16 - width * scale) / 2, (16 - height * scale) / 2)
  ctx.fillText(text, metrics.actualBoundingBoxLeft, metrics.actualBoundingBoxAscent)
  const pixels = ctx.getImageData(0, 0, 16, 16).data
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      if (pixels[(y * 16 + x) * 4 + 3] >= 78) blocks.push({ x, y, width: 1, height: 1 })
    }
  }
  return blocks
}
