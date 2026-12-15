// A cached file can jump directly to decoding. Keep live-region updates infrequent.
export function modelProgress(status: HTMLElement) {
  const label = status.textContent?.replace(/[…。.]+$/, '') || '正在加载模型'
  let previous = -1
  return ({ loaded, total }: ProgressEvent) => {
    if (total <= 0) return
    const percent = Math.min(100, Math.floor(loaded / total * 10) * 10)
    if (percent === previous) return
    previous = percent
    status.textContent = percent === 100 ? '正在准备三维画面…' : label + ' · ' + percent + '%'
  }
}

export function offerRetry(status: HTMLElement, retry: () => void) {
  if (status.querySelector('button')) return
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'retry-model'
  button.textContent = '重新加载'
  button.addEventListener('click', retry, { once: true })
  status.append(' ', button)
}
