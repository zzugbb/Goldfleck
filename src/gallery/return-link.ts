// Keep the native link usable on direct visits and when the browser omits the referrer.
function restoreGalleryLink() {
  const link = document.querySelector<HTMLAnchorElement>('a[href="../../"]')
  if (!link || !document.referrer) return

  const gallery = new URL(link.href)
  const from = new URL(document.referrer)
  if (from.origin !== gallery.origin) return
  if (from.pathname !== gallery.pathname && from.pathname !== gallery.pathname + 'index.html') return

  const workDir = new URL('.', location.href)
  if (new URL('../', workDir).href !== new URL('designs/', gallery).href) return
  const id = workDir.pathname.split('/').at(-2)!
  for (const key of ['category', 'kind', 'q', 'style', 'topic']) {
    const value = from.searchParams.get(key)
    if (value) gallery.searchParams.set(key, value)
  }
  gallery.hash = 'work-' + id
  link.href = gallery.href
}

restoreGalleryLink()
