import { Box3, Vector3, type Object3D, type OrthographicCamera } from 'three'

// Fractions of each CAD part's bounding box, measured in GLB world axes.
// The rear face is min Z. Keep the targets on parts still visible in each state.
const parts = [
  { id: 'bezel', name: '后护罩', node: 'tn__CASTREARSUPPORTV6_3_aS9H', x: .27, y: .5, covered: true, left: false },
  { id: 'cable-guide', name: '理线架', node: 'tn__SMASSYDGXCBLROUTEMIDV2_nW0AEKO', x: .55, y: .5, covered: true, left: true },
  { id: 'cartridges', name: 'NVLink 线缆盒', node: 'tn__GB200DGX72_ASSYCC_20241125_AS_3_oj0G', x: .5, y: .6, covered: false, left: false },
  { id: 'manifold', name: '液冷歧管', node: 'tn__LC0600301GP2S1_386_pQ8B', x: .5, y: .88, covered: false, left: true },
  { id: 'busbar', name: '供电母排', node: 'PWR_BUSBAR_ASM_2476673', x: .5, y: .19, covered: false, left: false },
] as const

const ns = 'http://www.w3.org/2000/svg'
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))

export function createRearMap(host: HTMLElement, rack: Object3D) {
  const layer = document.createElementNS(ns, 'svg')
  layer.classList.add('rear-map')
  layer.setAttribute('aria-hidden', 'true')
  host.append(layer)

  const labels = parts.flatMap(part => {
    const node = rack.getObjectByName(part.node)
    if (!node) return []
    const bounds = new Box3().setFromObject(node)
    if (bounds.isEmpty()) return []
    const anchor = bounds.min.clone().lerp(bounds.max, part.x)
    anchor.y = bounds.min.y + (bounds.max.y - bounds.min.y) * part.y
    anchor.z = bounds.min.z

    const group = document.createElementNS(ns, 'g')
    group.dataset.rearPart = part.id
    const line = document.createElementNS(ns, 'path')
    const pin = document.createElementNS(ns, 'circle')
    pin.setAttribute('r', '2.5')
    const tag = document.createElementNS(ns, 'g')
    const box = document.createElementNS(ns, 'rect')
    box.setAttribute('height', '21')
    box.setAttribute('rx', '2')
    const text = document.createElementNS(ns, 'text')
    text.setAttribute('x', '7')
    text.setAttribute('y', '14.5')
    text.textContent = part.name
    tag.append(box, text)
    group.append(line, pin, tag)
    layer.append(group)
    const tagWidth = Math.ceil(text.getComputedTextLength()) + 14
    box.setAttribute('width', String(tagWidth))
    return [{ ...part, anchor, group, line, pin, tag, tagWidth, screenX: 0, screenY: 0, tagY: 0 }]
  })
  const projected = new Vector3()

  return {
    draw(camera: OrthographicCamera, width: number, height: number, visible: boolean, covered: boolean) {
      layer.style.display = visible ? '' : 'none'
      if (!visible) return
      const gap = clamp(width * .065, 18, 68)
      const shown = labels.filter(label => {
        projected.copy(label.anchor).project(camera)
        const onScreen = Math.abs(projected.x) < .97 && Math.abs(projected.y) < .97
        label.group.style.display = label.covered === covered && onScreen ? '' : 'none'
        label.screenX = (projected.x + 1) * width / 2
        label.screenY = (1 - projected.y) * height / 2
        return label.group.style.display !== 'none'
      })
      // At steep camera angles the projected heights converge. Keep room
      // for the remaining captions on each side without moving their pins.
      for (const left of [true, false]) {
        const side = shown.filter(label => label.left === left).sort((a, b) => a.screenY - b.screenY)
        let top = 4
        side.forEach((label, index) => {
          label.tagY = clamp(label.screenY - 20, top, height - 25 * (side.length - index))
          top = label.tagY + 25
        })
      }
      for (const label of shown) {
        const { screenX: x, screenY: y, tagY } = label
        const tagX = label.left
          ? clamp(x - gap - label.tagWidth, 5, width / 2 - label.tagWidth - 5)
          : clamp(x + gap, width / 2 + 5, width - label.tagWidth - 5)
        const endX = label.left ? tagX + label.tagWidth : tagX
        const endY = tagY + 10.5
        const bendX = x + (endX - x) * .5
        label.pin.setAttribute('cx', String(x))
        label.pin.setAttribute('cy', String(y))
        label.line.setAttribute('d', `M${x} ${y} L${bendX} ${endY} H${endX}`)
        label.tag.setAttribute('transform', `translate(${tagX} ${tagY})`)
      }
    },
  }
}
