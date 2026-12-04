import { aisleFor, incidents, racks, routeFor, sides, type Rack, type Side } from './model'
import { drawRoom } from './room'

const canvas = document.querySelector<HTMLCanvasElement>('#map')!
const rackPicker = document.querySelector<HTMLSelectElement>('#rack-select')!
const incidentList = document.querySelector('#incident-list')!
const destinationRack = document.querySelector('#destination-rack')!
const destinationDoor = document.querySelector('#destination-door')!
const aisle = document.querySelector('#aisle')!
const distance = document.querySelector('#distance')!
const steps = document.querySelector('#route-steps')!
const announcement = document.querySelector('#announcement')!
const arrivalMarker = document.querySelector<HTMLElement>('#arrival-marker')!
const entryMarker = document.querySelector<HTMLElement>('#entry-marker')!
const cutawayKey = document.querySelector<HTMLElement>('#cutaway-key')!
const doorButtons = {
  front: document.querySelector<HTMLButtonElement>('#front')!,
  rear: document.querySelector<HTMLButtonElement>('#rear')!,
}
const viewButtons = {
  room: document.querySelector<HTMLButtonElement>('#room-view')!,
  plan: document.querySelector<HTMLButtonElement>('#plan-view')!,
}

function findRack(id: string) {
  return racks.find(rack => rack.id === id)!
}

let rack = findRack(incidents[0].id)
let side: Side = incidents[0].side
let view: keyof typeof viewButtons = 'room'
let hitAreas: ReturnType<typeof drawRoom>['racks'] = []

const incidentButtons = incidents.map(incident => {
  const button = document.createElement('button')
  button.type = 'button'
  button.dataset.incident = incident.id
  const id = document.createElement('b')
  id.textContent = incident.id
  const title = document.createElement('span')
  title.textContent = incident.title
  button.append(id, title)
  button.addEventListener('click', () => chooseRack(findRack(incident.id)))
  incidentList.append(button)
  return button
})
document.querySelector('#alert-count')!.textContent = String(incidents.length)

for (const item of racks) rackPicker.add(new Option(item.id, item.id))
rackPicker.addEventListener('change', () => chooseRack(findRack(rackPicker.value)))

for (const key of ['front', 'rear'] as const) {
  doorButtons[key].addEventListener('click', () => {
    if (side === key) return
    side = key
    render()
  })
}
for (const key of ['room', 'plan'] as const) {
  viewButtons[key].addEventListener('click', () => {
    if (view === key) return
    view = key
    renderMap()
  })
}

function chooseRack(target: Rack) {
  rack = target
  side = incidents.find(incident => incident.id === rack.id)?.side ?? 'front'
  render()
}

type Pixel = { x: number; y: number }

function contains(point: Pixel, polygon: Pixel[]) {
  let inside = false
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i]
    const b = polygon[j]
    if ((a.y > point.y) !== (b.y > point.y) &&
      point.x < (b.x - a.x) * (point.y - a.y) / (b.y - a.y) + a.x) {
      inside = !inside
    }
  }
  return inside
}

function rackAt(event: MouseEvent) {
  const rect = canvas.getBoundingClientRect()
  const point = { x: event.clientX - rect.left, y: event.clientY - rect.top }
  for (let i = hitAreas.length - 1; i >= 0; i--) {
    const area = hitAreas[i]
    if (area.faces.some(face => contains(point, face))) return area.rack
  }
}

canvas.addEventListener('click', event => {
  const target = rackAt(event)
  if (target && target !== rack) chooseRack(target)
})
canvas.addEventListener('pointermove', event => {
  canvas.style.cursor = rackAt(event) ? 'pointer' : ''
})

function positionMarker(marker: HTMLElement, point: Pixel) {
  marker.style.top = point.y + 'px'
  marker.style.left = point.x + 'px'
}

function renderMap() {
  if (!canvas.clientWidth || !canvas.clientHeight) return
  const map = drawRoom(canvas, { rack, side, view })
  hitAreas = map.racks
  cutawayKey.hidden = !map.cutaway
  positionMarker(arrivalMarker, map.pin)
  positionMarker(entryMarker, map.entrance)
  for (const key of ['room', 'plan'] as const) {
    viewButtons[key].setAttribute('aria-pressed', String(view === key))
  }
}

function render() {
  const [entry, turn, end] = routeFor(rack, side)
  const mainDistance = Math.abs(entry.z - turn.z)
  const aisleDistance = Math.abs(turn.x - end.x)
  const total = (mainDistance + aisleDistance).toFixed(1)
  const currentAisle = aisleFor(rack, side)
  const door = sides[side]
  const turnToRack = end.z > rack.z ? '左侧' : '右侧'
  const target = rack.id + ' · ' + door
  destinationRack.textContent = rack.id
  destinationDoor.textContent = '· ' + door
  arrivalMarker.textContent = target
  aisle.textContent = currentAisle
  distance.textContent = '约 ' + total + ' m'
  rackPicker.value = rack.id
  for (const button of incidentButtons) {
    button.setAttribute('aria-pressed', String(button.dataset.incident === rack.id))
  }
  for (const key of ['front', 'rear'] as const) {
    doorButtons[key].setAttribute('aria-pressed', String(side === key))
  }
  const instructions = [
    `从入口沿主通道直行约 ${mainDistance.toFixed(1)} m。`,
    `右转进入${currentAisle}，再走约 ${aisleDistance.toFixed(1)} m。`,
    `${rack.id} 的${door}在行进方向${turnToRack}。`,
  ]
  steps.replaceChildren(...instructions.map(text => {
    const item = document.createElement('li')
    item.textContent = text
    return item
  }))
  announcement.textContent = `${target}，经${currentAisle}，步行约 ${total} 米。`
  renderMap()
}

new ResizeObserver(renderMap).observe(canvas)
render()
