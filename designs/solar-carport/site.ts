import {
  BoxGeometry,
  CylinderGeometry,
  CanvasTexture,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  RepeatWrapping,
  SRGBColorSpace,
  type Object3D,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { vehicle as carBody } from '../ev-charger/layout.ts'
import { parking } from '../ev-charger/parking.ts'
import { parkingAt } from '../wheel-stop/layout.ts'
import profile from '../wheel-stop/profile.json' with { type: 'json' }
import { charger, pitch, setback, inset, posts } from './layout.ts'

function paint(color: string) {
  return new MeshStandardMaterial({ color, roughness: 0.86 })
}

function ground(color: string, w: number, d: number) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 256
  const ctx = canvas.getContext('2d')!
  const pixels = ctx.createImageData(256, 256)
  let seed = 22
  for (let i = 0; i < pixels.data.length; i += 4) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    const c = 168 + 86 * (seed / 4294967296)
    pixels.data.set([c, c, c, 255], i)
  }
  ctx.putImageData(pixels, 0, 0)
  const mat = paint(color)
  const map = (mat.map = new CanvasTexture(canvas))
  map.colorSpace = SRGBColorSpace
  map.wrapS = map.wrapT = RepeatWrapping
  map.repeat.set(w / 0.65, d / 0.65)
  return mat
}

function decal(text: string) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 256
  const ctx = canvas.getContext('2d')!
  ctx.font = 'bold 150px Arial'
  ctx.fillStyle = '#fffbea'
  ctx.textAlign = 'center'
  ctx.fillText(text, 128, 180)
  const map = new CanvasTexture(canvas)
  map.colorSpace = SRGBColorSpace
  const mark = new Mesh(new PlaneGeometry(0.66, 0.78), new MeshStandardMaterial({ map, transparent: true }))
  mark.rotation.x = -Math.PI / 2
  return mark
}
function shade() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const ctx = canvas.getContext('2d')!
  const fade = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  fade.addColorStop(0, '#000b')
  fade.addColorStop(0.63, '#0007')
  fade.addColorStop(1, '#0000')
  ctx.fillStyle = fade
  ctx.fillRect(0, 0, 128, 128)
  const m = new Mesh(
    new PlaneGeometry(2.55, 5.6),
    new MeshBasicMaterial({ map: new CanvasTexture(canvas), transparent: true, depthWrite: false }),
  )
  m.rotation.x = -Math.PI / 2
  return m
}
export function site(stop: Object3D, ev: Object3D) {
  const g = new Group()
  g.position.z = inset
  function box(
    m: MeshStandardMaterial,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    r = 0,
  ) {
    const mesh = new Mesh(r ? new RoundedBoxGeometry(w, h, d, 1, r) : new BoxGeometry(w, h, d), m)
    mesh.position.set(x, y, z)
    g.add(mesh)
  }
  const white = paint('#fffbe9'),
    yellow = paint('#ffc043'),
    black = paint('#303539')
  box(ground('#696d71', 9.6, 7.4), 0, -0.103, 2.65, 9.6, 0.206, 7.4, 0.018)
  const stone = ground('#dfdacf', 0.79, 0.22)
  for (let i = 0; i < 12; i++) {
    box(stone, -4.4 + 0.8 * i, 0.073, -0.937, 0.796, 0.146, 0.22, 0.009)
    if (i < 9)
      for (const s of [-1, 1]) box(stone, s * 4.68, 0.073, -0.43 + 0.8 * i, 0.224, 0.146, 0.796, 0.009)
  }

  for (const x of [-4.2, -1.4, 1.4, 4.2]) {
    box(white, x, 0.001, 2.635, 0.076, 0.002, 4.93)
    box(white, x, 0.001, 5.14, 0.39, 0.002, 0.08)
  }
  for (let i = -6; i <= 6; i++) box(yellow, i * 0.71, 0.0008, 6.06, 0.48, 0.0016, 0.065)
  ev.position.set(charger.x, 0, charger.z)
  g.add(ev)
  const shadow = shade()
  for (const x of posts) {
    const pad = shadow.clone()
    pad.scale.set(0.36, 0.18, 1)
    pad.position.set(x, 0.001, -inset)
    g.add(pad)
  }
  const { car, inlet } = parking()
  // Parked, with the charge flap closed.
  inlet.children.at(-1)!.rotation.z = 0
  car.scale.setScalar(0.001)
  const plug = paint('#292d31')
  for (let i = -1; i <= 1; i++) {
    const x = i * pitch
    const bumper = stop.clone()
    bumper.position.set(x, 0, setback)
    g.add(bumper)
    for (const dx of profile.fixingXMm) {
      const cap = new Mesh(new CylinderGeometry(0.015, 0.015, 0.003, 24), plug)
      cap.position.set(x + dx / 1000, 0.099, setback)
      g.add(cap)
    }
    const mark = decal('0' + (i + 2))
    mark.position.set(x, 0.002, 5.29)
    g.add(mark)
    if (!i) continue
    const vehicle = car.clone()
    vehicle.position.set(x, 0, parkingAt(setback).bumperZ - carBody.front / 1000)
    if (i > 0)
      vehicle.traverse((n) => {
        if (n instanceof Mesh && n.material.color.getHexString() === '829da6') {
          n.material = n.material.clone()
          n.material.color.set('#eeeae1')
        }
      })
    const contact = shadow.clone()
    contact.position.set(x, 0.001, vehicle.position.z + 2.86)
    g.add(vehicle, contact)
  }
  for (let i = 0; i < 6; i++) box(i % 2 ? black : yellow, -3.8 + i * 0.4, 0.001, -0.74, 0.398, 0.002, 0.075)
  return g
}
