import { CurvePath, LineCurve3, QuadraticBezierCurve3, TubeGeometry, Vector3 } from 'three'
import type { Line, Point } from './data.ts'

// Use rounded elbows between straight segments and retain the specified endpoint faces.
function routeCurve(points:Point[], elbow=.16) {
  const targets=points.map(point=>new Vector3().fromArray(point))
    .filter((point,index,array)=>index===0 || point.distanceToSquared(array[index-1])>1e-6)
  const curve=new CurvePath<Vector3>()
  let cursor=targets[0]
  for(let index=1;index<targets.length-1;index++){
    const corner=targets[index]
    const preceding=targets[index-1].clone().sub(corner)
    const following=targets[index+1].clone().sub(corner)
    const trim=Math.min(elbow,preceding.length()*.43,following.length()*.43)
    const entry=corner.clone().add(preceding.setLength(trim))
    const exit=corner.clone().add(following.setLength(trim))
    curve.add(new LineCurve3(cursor,entry))
    curve.add(new QuadraticBezierCurve3(entry,corner,exit))
    cursor=exit
  }
  curve.add(new LineCurve3(cursor,targets[targets.length-1]))
  return curve
}


export function makeTube(points:Point[],radius:number,elbow=.16) {
  const curve=routeCurve(points,elbow)
  const count=Math.ceil(curve.getLength()/.14)+(points.length-2)*5
  return {curve,geometry:new TubeGeometry(curve,Math.max(10,count),radius,10,false)}
}

export function routeGeometry(line:Line) {
  if(line.system==='air')return makeTube(line.points,.029,.48)
  if(line.system==='liquid')return makeTube(line.points,(line.radius??.042)+.008)
  return makeTube(line.points,line.owners.length>1?.066:.031,line.owners.length>1?.135:.19)
}
