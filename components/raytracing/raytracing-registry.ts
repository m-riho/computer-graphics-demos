import { defineAsyncComponent } from 'vue'
import { raytracingCatalog } from './catalog.ts'
const component = defineAsyncComponent(() => import('./RayLab.vue'))
export const raytracingDemos = raytracingCatalog.map(info => ({ ...info, component }))
export type { RaytracingDemoId } from './catalog.ts'
