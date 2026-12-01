import { catalog, type Design } from '../catalog'
import './styles.css'

const app = document.querySelector<HTMLDivElement>('#app')
if (!app) {
  throw new Error('missing #app')
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

function byScene(entries: Design[]): { scene: string; items: Design[] }[] {
  const order: string[] = []
  const map = new Map<string, Design[]>()
  for (const entry of entries) {
    const list = map.get(entry.scene)
    if (list) {
      list.push(entry)
    } else {
      map.set(entry.scene, [entry])
      order.push(entry.scene)
    }
  }
  return order.map((scene) => ({ scene, items: map.get(scene)! }))
}

function renderEmpty(): string {
  return `
    <main class="shell">
      <header class="mast">
        <h1>碎金</h1>
      </header>
      <p class="empty">这里将收录风格鲜明的页面与组件。</p>
    </main>
  `
}

function renderCatalog(entries: Design[]): string {
  const sections = byScene(entries)
    .map(
      (group) => `
        <section class="scene">
          <h2>${escapeHtml(group.scene)}</h2>
          <ul>
            ${group.items
              .map(
                (item) => `
                  <li>
                    <a href="./designs/${encodeURIComponent(item.id)}/">${escapeHtml(item.title)}</a>
                  </li>
                `,
              )
              .join('')}
          </ul>
        </section>
      `,
    )
    .join('')

  return `
    <main class="shell">
      <header class="mast">
        <h1>碎金</h1>
      </header>
      ${sections}
    </main>
  `
}

app.innerHTML = catalog.length === 0 ? renderEmpty() : renderCatalog(catalog)
