import { createProcessScene, tracePixel } from '../../packages/cg-algorithms/src/raytracing-process.ts'
// D11とD12の計算コアは同じ。深さだけを変えて線形RGBを比較する。
export function runExample() {
  const scene = createProcessScene('mirror')
  return [0,1,2,4].map(maxDepth => ({ maxDepth,
    color:tracePixel(scene,16,12,32,24,{maxDepth,recordEvents:false}).color,
  }))
}
