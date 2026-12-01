import { interfaceDirections } from '../../packages/cg-algorithms/src/raytracing-optics.ts'

export function runExample() {
  // 屈折率1.5のガラスから空気へ。臨界角は約41.8度。
  return [0,30,50].map(angle => {
    const { reflected,refracted,reflectance } = interfaceDirections(angle,1.5,1)
    return { angle,reflected,refracted,reflectance }
  })
}
