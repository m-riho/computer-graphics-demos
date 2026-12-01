import { sphereProbe } from '../../packages/cg-algorithms/src/raytracing-intersections.ts'

export function runExample() {
  // 半径1の球に対して、高さ0は中心、1は接線、2は外を通る。
  return [0,1,2].map(y => {
    const { discriminant,roots,nearest } = sphereProbe(0,y,1)
    return { y,discriminant,roots,nearest }
  })
}
