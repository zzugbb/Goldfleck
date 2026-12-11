import { BoxGeometry, BufferGeometry, CylinderGeometry, ExtrudeGeometry, Group, Mesh, MeshStandardMaterial, Path, Shape } from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import type { Point } from './data.ts'
import { material } from './materials.ts'

const boxShapes = new Map<string, BufferGeometry>()
const collars = new Map<string, BufferGeometry>()
export function group(parent: Group, name: string, at: Point = [0, 0, 0]) {
  const node = new Group()
  node.name = name
  node.position.set(...at)
  parent.add(node)
  return node
}
export function mesh(parent: Group, name: string, shape: BufferGeometry, mat: MeshStandardMaterial, at: Point = [0, 0, 0]) {
  const part = new Mesh(shape, mat)
  part.name = name
  part.position.set(...at)
  part.castShadow = part.receiveShadow = true
  parent.add(part)
  return part
}
export function box(parent: Group, name: string, at: Point, size: Point, mat: MeshStandardMaterial, bevel = 0) {
  const key = `${size.join(',')}/${bevel}`
  let geometry = boxShapes.get(key)
  if (!geometry) {
    geometry = bevel ? new RoundedBoxGeometry(...size, 2, bevel) : new BoxGeometry(...size)
    boxShapes.set(key, geometry)
  }
  return mesh(parent, name, geometry, mat, at)
}
export function rect(path: Path, x: number, y: number, width: number, height: number) {
  const left = x - width / 2, bottom = y - height / 2
  path.moveTo(left, bottom).lineTo(left + width, bottom).lineTo(left + width, bottom + height)
    .lineTo(left, bottom + height).closePath()
}
export function hole(shape: Shape, x: number, y: number, radius: number) {
  const path = new Path()
  path.absarc(x, y, radius, 0, Math.PI * 2, true)
  shape.holes.push(path)
}
export function extrude(parent: Group, name: string, outline: Shape, thickness: number, at: Point, mat: MeshStandardMaterial) {
  return mesh(parent, name, new ExtrudeGeometry(outline, { depth: thickness, bevelEnabled: false, curveSegments: 22 }), mat, at)
}
export function collar(parent: Group, name: string, at: Point, outer: number, bore: number, thickness: number, mat: MeshStandardMaterial) {
  const key = `${outer}/${bore}/${thickness}`
  let geometry = collars.get(key)
  if (!geometry) {
    const outline = new Shape()
    outline.absarc(0, 0, outer, 0, Math.PI * 2)
    hole(outline, 0, 0, bore)
    geometry = new ExtrudeGeometry(outline, { depth: thickness, bevelEnabled: false, curveSegments: 18 })
    collars.set(key, geometry)
  }
  return mesh(parent, name, geometry, mat, at)
}
export function bolt(parent: Group, at: Point, radius = .012, mat = material.steel) {
  return mesh(parent, 'Hex head', new CylinderGeometry(radius, radius, .009, 6), mat, at)
}
