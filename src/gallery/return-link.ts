import { filterKeys } from './directory-params'

const gallery = new URL('../../', location.href)
const here = new URL(location.href)

// Only carry a work id and known filters. Never navigate to a user-provided return URL.
function restoreGalleryLink() {
  const link = document.querySelector<HTMLAnchorElement>('a.gallery-return[href="../../"]')
  if (!link) return
  const from = document.referrer ? new URL(document.referrer) : null
  const direct = from && from.origin === gallery.origin &&
    (from.pathname === gallery.pathname || from.pathname === gallery.pathname + 'index.html')
  const id = direct ? new URL('.', here).pathname.split('/').at(-2) : here.searchParams.get('from')
  if (!id || !/^[a-z0-9-]+$/.test(id)) return
  const source = direct ? from : here
  for (const key of [...filterKeys, 'scenes']) {
    for (const value of source.searchParams.getAll(key)) {
      if (value) gallery.searchParams.append(key, value)
    }
  }
  gallery.hash = 'work-' + id
  link.href = gallery.href
  return id
}

const originWork = restoreGalleryLink()

export function relatedUrl(id: string) {
  const target = new URL('../' + encodeURIComponent(id) + '/', here)
  if (originWork) {
    target.search = gallery.search
    target.searchParams.set('from', originWork)
  }
  return target
}

// A few works also link directly to their source models in the page body.
if (originWork) {
  for (const anchor of document.querySelectorAll<HTMLAnchorElement>('a[href^="../"]')) {
    const id = anchor.getAttribute('href')?.match(/^\.\.\/([a-z0-9-]+)\/$/)?.[1]
    if (id) anchor.href = relatedUrl(id).href
  }
}
