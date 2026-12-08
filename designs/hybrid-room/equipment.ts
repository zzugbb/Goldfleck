// Room equipment coordinates use the same metre-space origins as the GLBs in 《供回》.
export const gb300Envelope = { width:.657, depth:1.622, height:2.446, nodes:18 } as const
export const xduEnvelope = { width:1.204, depth:1.258, height:3.219 } as const

export const gb300Coolant = [
  [-.08541598,2.31123686,-.41304320],
  [.13721234,2.31123686,-.41304320],
] as const

export const xduCoolant = {
  cabinet: [[-.4494899,3.2202451,-.3821038],[-.4569781,3.2202451,-.0461211]],
  facility: [[.4477619,3.2202451,-.0835570],[.3569416,3.2202451,-.4039543]],
} as const

// Vertiv's original rear roof blank over the main supply opening.
export const xduPower = {
  cover:'tn__10149910_15_1_', entry:[.49980224,2.29967760,.06691628], radius:.015,
} as const
