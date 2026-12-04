import { slabIntersectionDetails } from '../../packages/cg-algorithms/src/raytracing-bvh.ts'

export function runExample() {
  // 1軸ずつ調べた区間をXYZで重ね、最後にt≥0へ絞る。
  const result = slabIntersectionDetails(
    { origin:[-3,-2,-1], direction:[1,.5,.25] },
    { min:[-1,-1,-1], max:[1,1,1] },
  )
  return {
    axes:result.axes.map(axis=>({ axis:['X','Y','Z'][axis.axis], planeTimes:axis.planeTimes, interval:axis.interval })),
    xyz:result.lineInterval,
    forwardRay:result.rayInterval,
  }
}
