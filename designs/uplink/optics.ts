import { TubeGeometry } from 'three'
import { makeTube } from '../hybrid-room/routes.ts'
import { bend, fiberPath, type Link } from './data.ts'

export function fiberGeometry(link: Link,radius: number) {
  const {curve,geometry} = makeTube(fiberPath(link),radius,bend)
  geometry.dispose()
  return new TubeGeometry(curve,Math.ceil(curve.getLength()/.014),radius,12,false)
}
