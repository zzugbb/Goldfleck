import {
  equipmentIds, edgeIds, type Edge, type Focus, type Mark, type evaluate,
} from './data.ts'

const nodes = {
  utility: { label: '上游电源', x: 12.5, y: 17 },
  lv: { label: '低压柜', x: 12.5, y: 48, mark: 'lv' },
  battery: { label: '电池柜', x: 37, y: 13, mark: 'battery' },
  ups: { label: 'UPS', x: 37, y: 38, mark: 'ups' },
  bypass: { label: '检修旁路', x: 37, y: 68, mark: 'bypass' },
  output: { label: '负载配电', x: 62, y: 48, mark: 'output' },
  it: { label: 'IT 负载', x: 87, y: 48 },
  mechanical: { label: '制冷负载', x: 87, y: 86 },
} as const satisfies Record<string, { label: string; x: number; y: number; mark?: Mark }>

type Node = keyof typeof nodes
const lines: Record<Edge, string> = {
  supply: 'M125 54 V154',
  normal: 'M125 145 H243 V122 H370',
  inverter: 'M370 122 H510 V144 H620',
  bypassIn: 'M125 158 H245 V218 H370',
  bypassOut: 'M370 218 H510 V165 H620',
  battery: 'M370 42 V122',
  it: 'M620 154 H870',
  mechanical: 'M125 170 H185 V275 H870',
}

const svgNS = 'http://www.w3.org/2000/svg'

export function createDiagram(host: HTMLElement, select: (id: Mark, event: MouseEvent) => void) {
  const svg = document.createElementNS(svgNS,'svg')
  svg.setAttribute('viewBox','0 0 1000 320')
  svg.setAttribute('preserveAspectRatio','none')
  svg.setAttribute('aria-hidden','true')
  const paths = new Map<Edge,SVGPathElement>()
  for (const edge of edgeIds) {
    const line = document.createElementNS(svgNS,'path')
    line.setAttribute('d',lines[edge])
    line.setAttribute('vector-effect','non-scaling-stroke')
    line.classList.add('wire')
    svg.append(line)
    paths.set(edge,line)
  }
  host.append(svg)

  const buttons = new Map<Node, { node: HTMLElement; description: HTMLElement }>()
  for (const id of Object.keys(nodes) as Node[]) {
    const item = nodes[id]
    const mark = 'mark' in item ? item.mark : undefined
    const node = mark ? document.createElement('button') : document.createElement('div')
    if (node instanceof HTMLButtonElement && mark) {
      node.type = 'button'
      node.addEventListener('click',event => select(mark,event))
    }
    node.className = 'graph-node'
    node.dataset.node = id
    node.style.left = item.x+'%'
    node.style.top = item.y+'%'
    const title = document.createElement('strong')
    const description = document.createElement('span')
    title.textContent = item.label
    node.append(title,description)
    host.append(node)
    buttons.set(id,{node,description})
  }

  function update(state: ReturnType<typeof evaluate>, focus: Focus) {
    for (const [edge,path] of paths) path.dataset.signal = state.edges[edge]
    const signals = {
      utility: state.edges.supply, lv: state.edges.supply, battery: state.edges.battery, ups: state.edges.inverter,
      bypass: state.edges.bypassOut, output: state.edges.it, it: state.edges.it, mechanical: state.edges.mechanical,
    }
    for (const [id, { node, description }] of buttons) {
      description.textContent = state.nodeStatus[id]
      node.dataset.signal = signals[id]
      const active = id === 'it' ? focus === 'compute' || focus === 'network'
        : id === 'mechanical' ? focus === 'cdu' || focus === 'cooling'
        : equipmentIds.some(equipment => equipment === id && equipment === focus)
      node.dataset.selected = String(active)
      if (node instanceof HTMLButtonElement) node.setAttribute('aria-pressed',String(active))
    }
  }
  return { update }
}
