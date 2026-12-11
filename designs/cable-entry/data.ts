export type Point = [number, number, number]
export type StationId = 'generator' | 'vault' | 'wall'
export type View = 'surface' | 'section'

export const vault = {
  clear: { width: 0.9144, depth: 0.6096, height: 0.9144 },
  wall: 0.095,
  rimY: -0.080,
}

export const site = { left: -4.50, right: 3.32, depth: 1.43, bottom: -1.17, cut: -.087 }
export const duct = { y: -0.670, outer: 0.080, inner: 0.068, bend: 0.360 }
export const cable = { radius: 0.014, lanes: [-0.0465, -0.0155, 0.0155, 0.0465] }
export const generator = { x: -2.180, floor: 0.445, terminalY: 0.820 }
export const wall = { x: 2.100, floor: 0.565, terminalY: 0.975 }
export const buildingShell = {
  x: 2.480, width: 1.61, back: -.548, front: -.221, base: .253, top: 2.046,
  sleeveX: wall.x + .15, sleeveY: wall.terminalY + .182,
}

export const rearSleeveAnchor: Point = [buildingShell.sleeveX, buildingShell.sleeveY, buildingShell.back - .063]

export const chamberHalfWidth = vault.clear.width / 2
export const chamberHalfDepth = vault.clear.depth / 2
export const vaultOuterX = chamberHalfWidth + vault.wall
export const vaultOuterZ = chamberHalfDepth + vault.wall

export const stations = [
  {
    id: 'generator', number: '01', name: '柴发出线口', code: 'GE-01', node: 'Generator_Outlet',
    surface: [generator.x, 1.030, 0.222], section: [generator.x, generator.terminalY, 0.035],
    target: [generator.x, 0.553, 0.02], offset: [0.52, 0.54, 3.12], size: 1.92,
    summary: '箱底护口与端接',
    detail: '线缆端头落到出线箱的接线排。底板的护口与地面伸出的保护管对中。',
    reading: '出线箱底板下沿标高', value: `${Math.round(generator.floor * 1000)} mm`,
  },
  {
    id: 'vault', number: '02', name: '电缆井', code: 'EP-01', node: 'Pull_Box',
    surface: [0, 0, 0.21], section: [0, duct.y - .020, .062],
    target: [0, -0.54, 0], offset: [0.025, 1.045, 1.53], size: 1.60,
    summary: '井壁两侧的管口',
    detail: '打开井盖，沿同一组线缆核对两侧管口。线缆在井内连续通过。',
    reading: '地坪至井壁管口中心', value: `${Math.round(-duct.y * 1000)} mm`,
  },
  {
    id: 'wall', number: '03', name: '外墙接线盒', code: 'JB-01', node: 'Building_Inlet',
    surface: [wall.x, 1.135, 0.221], section: [wall.x, wall.terminalY, 0.035],
    target: [wall.x, 0.669, 0.05], offset: [-0.54, 0.58, 3.12], size: 1.96,
    summary: '接线排与入楼套管',
    detail: '保护管从地坪升至箱底，线缆端头落在接线排。点「背面」可近看预留的入楼套管与法兰。',
    reading: '接线盒底板下沿标高', value: `${Math.round(wall.floor * 1000)} mm`,
  },
] as const satisfies readonly {
  id: StationId; number: string; name: string; code: string; node: string
  surface: Point; section: Point; target: Point; offset: Point; size: number
  summary: string; detail: string; reading: string; value: string
}[]

// The cable and duct share this centerline. A quarter-circle joins each riser to the horizontal run.
export function ductPaths() {
  const { y, bend } = duct
  const riseY = y + bend
  const arc = (x: number, from: number, to: number): Point[] =>
    Array.from({ length: 25 }, (_, index) => {
      const angle = from + (to - from) * index / 24
      return [x + Math.cos(angle) * bend, riseY + Math.sin(angle) * bend, 0]
    })
  return {
    inlet: [[generator.x, generator.floor, 0], ...arc(generator.x + bend, Math.PI, 1.5 * Math.PI), [-chamberHalfWidth, y, 0]] as Point[],
    outlet: [[chamberHalfWidth, y, 0], ...arc(wall.x - bend, 1.5 * Math.PI, 2 * Math.PI), [wall.x, wall.floor, 0]] as Point[],
  }
}

export function terminalPoint(station: typeof generator | typeof wall, lane: number): Point {
  return [station.x + lane * 2.5, station.terminalY, 0.035]
}

// Above the protective bushing, the cable jackets spread into a row of individually visible terminations.
function fanout(station: typeof generator | typeof wall, lane: number): Point[] {
  const [x, y, z] = terminalPoint(station, lane)
  const base = station.floor + .057
  const neck = y - .060
  const curve = Array.from({ length: 13 }, (_, index): Point => {
    const t = index / 12
    const weight = t * t * (3 - 2 * t)
    return [station.x + (x - station.x) * weight, base + (neck - base) * t, lane + (z - lane) * weight]
  })
  return [...curve, [x, y, z]]
}

export function cablePath(lane: number): Point[] {
  const { inlet, outlet } = ductPaths()
  const withLane = ([x, y]: Point): Point => [x, y, lane]
  const belly = .020 + (.0465 - lane) * .079
  const insideVault = Array.from({ length: 15 }, (_, index): Point => {
    const fraction = (index + 1) / 16
    const sag = belly * Math.sin(Math.PI * fraction) ** 2
    return [chamberHalfWidth * (2 * fraction - 1), duct.y - sag, lane]
  })
  return [...fanout(generator, lane).reverse(), ...inlet.map(withLane), ...insideVault,
    ...outlet.map(withLane), ...fanout(wall, lane)]
}
