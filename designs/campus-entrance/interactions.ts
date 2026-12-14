// Treat a drag that returns to its starting point as a drag throughout.
export function onTap(canvas: HTMLCanvasElement, select: (event: PointerEvent) => void) {
  let x = 0,
    y = 0
  let candidate: number | undefined
  const moved = (e: PointerEvent) => Math.hypot(e.clientX - x, e.clientY - y) > 5
  canvas.addEventListener('pointerdown', (e) => {
    candidate = e.isPrimary && e.button === 0 ? e.pointerId : undefined
    x = e.clientX
    y = e.clientY
  })
  canvas.addEventListener('pointermove', (e) => {
    if (candidate === e.pointerId && moved(e)) candidate = undefined
  })
  canvas.addEventListener('pointercancel', () => {
    candidate = undefined
  })
  canvas.addEventListener('pointerup', (e) => {
    if (candidate !== e.pointerId) return
    candidate = undefined
    if (!moved(e)) select(e)
  })
}

// A click during the first fetch belongs only to the name visible at that time.
export function stoneDownload(
  monument: HTMLAnchorElement,
  note: HTMLElement,
  readStone: () => Promise<ArrayBuffer>,
) {
  const hint = note.textContent
  let current: ((stone: ArrayBuffer) => Blob) | undefined
  let pending: Promise<ArrayBuffer> | undefined
  let requested = false
  async function prepareStone() {
    const make = current
    if (!make) return
    note.textContent = '正在生成园名石。现在点击可在生成后自动下载。'
    try {
      const stone = await (pending ??= readStone())
      if (make !== current) return
      monument.href = URL.createObjectURL(make(stone))
      monument.removeAttribute('tabindex')
      monument.removeAttribute('role')
      note.textContent = hint
      if (requested) monument.click()
    } catch {
      pending = undefined
      if (make !== current) return
      requested = false
      note.textContent = '园名石生成失败，点击园名石重试。整体入口仍可下载。'
    }
  }
  monument.addEventListener('click', (event) => {
    if (!current || monument.hasAttribute('href')) return
    event.preventDefault()
    requested = true
    if (!pending) void prepareStone()
    note.textContent = '园名石生成后将自动下载。'
  })
  monument.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !monument.hasAttribute('href')) {
      event.preventDefault()
      monument.click()
    }
  })

  return {
    cancel() {
      requested = false
    },
    reset() {
      requested = false
      current = undefined
      monument.removeAttribute('tabindex')
      monument.removeAttribute('role')
      note.textContent = hint
    },
    update(make: (stone: ArrayBuffer) => Blob) {
      current = make
      requested = false
      monument.removeAttribute('href')
      monument.tabIndex = 0
      monument.setAttribute('role', 'link')
      void prepareStone()
    },
  }
}
