// Raised-face centers relative to the four Vertiv XDU2300 connection markers, in metres.
export const cduFaceOffsets = {
  facility: {
    supply: [-.000085, -.002540, -.001293],
    return: [.002883, -.002536, .004853],
  },
  technology: {
    supply: [.007069, -.002495, .000303],
    return: [.004271, -.002536, .000811],
  },
} as const
