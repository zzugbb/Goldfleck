import { CubicBezierCurve3, CurvePath, LineCurve3, QuadraticBezierCurve3, TubeGeometry, Vector3 } from 'three'
import type { Line, Point } from './data.ts'

// Use rounded elbows between straight segments and retain the specified endpoint faces.
function routeCurve(points:Point[], elbow=.16, liquid=false) {
  const targets=points.map(point=>new Vector3().fromArray(point))
    .filter((point,index,array)=>index===0 || point.distanceToSquared(array[index-1])>1e-6)
  const curve=new CurvePath<Vector3>()
  let cursor=targets[0]
  for(let index=1;index<targets.length-1;index++){
    const corner=targets[index]
    const preceding=targets[index-1].clone().sub(corner)
    const following=targets[index+1].clone().sub(corner)
    const before=liquid && index===1 ? .90 : .43
    const after=liquid && index===targets.length-2 ? .90 : .43
    const trim=Math.min(elbow,preceding.length()*before,following.length()*after)
    const entry=corner.clone().add(preceding.setLength(trim))
    const exit=corner.clone().add(following.setLength(trim))
    curve.add(new LineCurve3(cursor,entry))
    if (liquid) {
      const handle=.55228475*trim
      curve.add(new CubicBezierCurve3(entry,entry.clone().addScaledVector(preceding.normalize(),-handle),
        exit.clone().addScaledVector(following.normalize(),-handle),exit))
    } else curve.add(new QuadraticBezierCurve3(entry,corner,exit))
    cursor=exit
  }
  curve.add(new LineCurve3(cursor,targets[targets.length-1]))
  return curve
}

export function makeTube(points:Point[],radius:number,elbow=.16,spacing=.14,sides=10) {
  const curve=routeCurve(points,elbow)
  const count=Math.ceil(curve.getLength()/spacing)+(points.length-2)*5
  return {curve,geometry:new TubeGeometry(curve,Math.max(10,count),radius,sides,false)}
}

export function makeWaterTube(points:Point[],radius:number,elbow=.16) {
  const curve=routeCurve(points,elbow,true)
  const steps=curve.curves.length===1?1:Math.max(16,Math.ceil(curve.getLength()/.037)+(points.length-2)*8)
  return {curve,geometry:new TubeGeometry(curve,steps,radius,28,false)}
}

export function makeCoilTube(points:Point[],radius:number) {
  return makeTube(points,radius,.16,.027,20)
}

export function routeGeometry(line:Line) {
  if(line.system==='air')return makeTube(line.points,.029,.48)
  if(line.system==='liquid'){
    const radius=(line.radius??.042)+.008
    return line.owners[0]==='acu'?makeCoilTube(line.points,radius):makeWaterTube(line.points,radius)
  }
  return makeTube(line.points,line.radius??.031,line.radius ? .135 : .19)
}
