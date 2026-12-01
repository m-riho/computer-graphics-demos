import { triangleProbe } from '../../packages/cg-algorithms/src/raytracing-intersections.ts'

export function runExample() {
  // 平面上の同じ高さで、交点を三角形の中から外へ動かす。
  return [0,0.5,1].map(x => {
    const { hit,weights,t } = triangleProbe(x,0)
    return { x,t,weights,hit }
  })
}
