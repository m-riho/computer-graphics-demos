import { castPixel } from '../../packages/cg-algorithms/src/raytracing-intersections.ts'

export function runExample() {
  // 画素を選ぶと、その中心を通る一次レイが決まる。
  return [0,8,10,12,20].map(pixel => {
    const result = castPixel(pixel)
    return { pixel, intersections:result.hits, visible:result.nearest?.id ?? '背景' }
  })
}
