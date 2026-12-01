import { emitterVisibility } from '../../packages/cg-algorithms/src/raytracing-shadows.ts'

export function runExample() {
  // x=0.1 は光源の端だけが見える。標本数16では見える部分を外す。
  return [0,0.1,2,4].map(x => {
    const result = emitterVisibility(x, 0, 4, 2, 16)
    return { x, exactVisibility:result.exactFraction, visible:result.visible, samples:result.samples.length }
  })
}
