import { createGIScene, estimateGIPixel } from '../../packages/cg-algorithms/src/raytracing-gi.ts'
// 固定seedの同じ方向群を用いて、拡散間接光を1バウンスだけ追加する。
export function runExample() {
  return estimateGIPixel(createGIScene(),16,18,32,24,{samples:16,seed:20261204})
}
