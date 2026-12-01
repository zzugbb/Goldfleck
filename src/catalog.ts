export type Design = {
  /** designs/ 下的目录名，也决定这条设计在站点上的地址 */
  id: string
  title: string
  /** 场景。总览按场景来找，不按项目类型分套。 */
  scene: string
}

/** 总览只列出这里登记过的条目。没有做好的设计，就不要先写进来。 */
export const catalog: Design[] = []
