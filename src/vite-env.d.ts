/// <reference types="vite/client" />

declare module 'virtual:work-titles' {
  const titles: Record<string, string>
  export default titles
}

declare module 'virtual:model-files' {
  const files: Record<string, import('./gallery/models').ModelFile[]>
  export default files
}

declare module 'virtual:work-dates' {
  const dates: Record<string, { added?: number; updated?: number }>
  export default dates
}
