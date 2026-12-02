/** 每件作品在 design.ts 中登记的展示资料。 */
export type DesignMeta = {
  title: string
  scene: string
  caption?: string
  kind: 'page' | 'component'
  styles?: readonly string[]
}
