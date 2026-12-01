import { shadowSegment } from '../../packages/cg-algorithms/src/raytracing-shadows.ts'

export function runExample() {
  // 光源の手前と奥に球を置く。距離4より遠い交差は影を作らない。
  return [2,6].map(y => {
    const result = shadowSegment([0,0,0], [0,4,0], {center:[0,y,0],radius:0.5})
    return { y, distance:result.distance, roots:result.intersections.map(hit=>hit.t), blocked:result.blocked }
  })
}
