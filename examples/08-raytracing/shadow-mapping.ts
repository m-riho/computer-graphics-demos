import { buildDepthMap, sampleDepthMap, shadowScene } from '../../packages/cg-algorithms/src/raytracing-shadows.ts'
// 光源座標で最短深度を保存。PCFは深度そのものではなく比較結果の平均。
export function runExample() {
  const map = buildDepthMap(24,28)
  const point: [number,number,number] = [1.5,shadowScene.floorSlope*1.5,0]
  return [0,1,2].map(radius => ({radius,
    visibility:sampleDepthMap(map,point,0.04,radius).visibility,
  }))
}
