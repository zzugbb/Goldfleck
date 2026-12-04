import { Box3, Vector3, type Object3D, type OrthographicCamera } from 'three'

// Each prefix matches a single device assembly under the SimReady external layer.
// Groups are listed from cabinet top to bottom, following the NVIDIA 48U layout.
const assemblies = [
  {
    name: '管理交换机', prefix: /^tn__0000_NV_MSN2201TOR_08132024_/,
    groups: [{ id: 'management', letter: 'A', count: 2 }],
  },
  {
    name: '电源层架', prefix: /^GB300_DGX_FULL_ASM_0412(?:_|$)/,
    groups: [{ id: 'power-upper', letter: 'B', count: 4 }, { id: 'power-lower', letter: 'F', count: 4 }],
  },
  {
    name: '计算托盘', prefix: /^tn__00_1UTOPASSY_DGX_/,
    groups: [{ id: 'compute-upper', letter: 'C', count: 10 }, { id: 'compute-lower', letter: 'E', count: 8 }],
  },
  {
    name: 'NVLink 托盘', prefix: /^MA013400_081124(?:_|$)/,
    groups: [{ id: 'nvlink', letter: 'D', count: 9 }],
  },
] as const

type AssemblyGroup = typeof assemblies[number]['groups'][number]
export type RackComponent = AssemblyGroup['id']

const svgNamespace = 'http://www.w3.org/2000/svg'
const position = new Vector3()

function svg<T extends keyof SVGElementTagNameMap>(tag: T, attributes: Record<string, string> = {}) {
  const node = document.createElementNS(svgNamespace, tag)
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value)
  return node
}

function createMarker({ id, letter, count }: AssemblyGroup, name: string, bounds: Box3) {
  const group = svg('g', { 'data-component': id, 'data-count': String(count) })
  const marker = svg('path', { fill: 'none', 'stroke-linejoin': 'round' })
  const outline = svg('polygon', { fill: 'none', stroke: '#f0d49c', 'stroke-opacity': '.75' })
  const caption = svg('text', { 'text-anchor': 'end', 'dominant-baseline': 'central', 'font-size': '12' })
  const badge = svg('rect', { x: '-22', y: '-10', rx: '2', width: '21', height: '20' })
  const label = svg('text', {
    x: '-11.5', 'text-anchor': 'middle', 'dominant-baseline': 'central', 'font-size': '11', 'font-weight': '700',
  })
  label.textContent = letter
  group.append(outline, marker, caption, badge, label)
  return { component: id, bounds, group, marker, outline, caption, badge, label, name, count }
}

export function createComponentMap(host: HTMLElement, rack: Object3D) {
  const svgRoot = svg('svg', { class: 'component-map', 'aria-hidden': 'true' })
  svgRoot.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none'
  host.append(svgRoot)
  const layer = rack.getObjectByName('external')
  const locations = assemblies.flatMap(({ name, prefix, groups }) => {
    const parts = (layer?.children ?? [])
      .filter(part => prefix.test(part.name))
      .map(part => new Box3().setFromObject(part))
      .sort((a, b) => b.min.y - a.min.y)
    if (parts.length !== groups.reduce((total, group) => total + group.count, 0)) return []
    return groups.map(group => {
      const bounds = new Box3()
      for (const part of parts.splice(0, group.count)) bounds.union(part)
      return createMarker(group, name, bounds)
    })
  }).sort((a, b) => b.bounds.min.y - a.bounds.min.y)
  svgRoot.append(...locations.map(location => location.group))

  return {
    detail(component: RackComponent) {
      return locations.find(group => group.component === component)?.bounds ?? null
    },
    draw(camera: OrthographicCamera, width: number, height: number,
      show: boolean, selected: RackComponent | null, detail: Box3 | null) {
      svgRoot.style.display = show ? '' : 'none'
      if (!show) return
      for (const item of locations) {
        const { component, bounds, group, marker, outline, caption, badge, label, name, count } = item
        const active = component === selected
        const x = bounds.min.x
        const z = bounds.max.z
        position.set(x, bounds.max.y, z).project(camera)
        const anchorX = (position.x * .5 + .5) * width
        const topY = (1 - position.y) * height / 2
        position.set(x, bounds.min.y, z).project(camera)
        const bottomX = (position.x * .5 + .5) * width
        const bottomY = (1 - position.y) * height / 2
        const middle = (topY + bottomY) / 2
        const visible = (!detail || detail === bounds) && anchorX > 35 && middle > 12 && middle < height - 12
        group.style.display = visible ? '' : 'none'
        if (!visible) continue

        group.dataset.selected = String(active)
        group.setAttribute('transform', `translate(${anchorX - 20} ${middle})`)
        const topOffset = Math.max(4, topY) - middle
        const bottomOffset = Math.min(height - 4, bottomY) - middle
        marker.setAttribute('d', `M19 ${topOffset}H8V${bottomOffset}H19M1 0H8`)
        marker.setAttribute('stroke', active ? '#f0d49c' : '#b9c7ce')
        marker.setAttribute('stroke-width', active ? '2' : '1')
        outline.style.display = active ? '' : 'none'
        if (active) {
          position.set(bounds.max.x, bounds.max.y, z).project(camera)
          const topRight = `${(position.x * .5 + .5) * width - anchorX + 20},${(1 - position.y) * height / 2 - middle}`
          position.set(bounds.max.x, bounds.min.y, z).project(camera)
          const bottomRight = `${(position.x * .5 + .5) * width - anchorX + 20},${(1 - position.y) * height / 2 - middle}`
          outline.setAttribute('points', `20,${topY - middle} ${topRight} ${bottomRight} ${bottomX - anchorX + 20},${bottomY - middle}`)
        }
        caption.setAttribute('x', '-29')
        caption.setAttribute('fill', active ? '#f8e5bd' : '#edf0f1')
        caption.style.display = anchorX > 76 && !detail ? '' : 'none'
        caption.textContent = anchorX > 140 ? name + ' ' + count : String(count)
        badge.setAttribute('fill', active ? '#f0d49c' : '#242d35')
        badge.setAttribute('stroke', active ? '#f0d49c' : '#b9c7ce')
        label.setAttribute('fill', active ? '#242d35' : '#edf0f1')
      }
    },
  }
}
