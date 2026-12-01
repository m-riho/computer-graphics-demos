import { lightVisibility, type LightKind } from '../../packages/cg-algorithms/src/raytracing-shadows.ts'
// 同じ床の点に対して4種類の光源を比較。面光源は幅と奥行きがある。
export function runExample() {
  return (['directional','point','spot','area'] as LightKind[]).map(kind => ({kind,
    result:lightVisibility(2,{kind,lightX:0,width:2,depth:2,angle:0,halfAngle:30,blockerHeight:2,count:16}),
  }))
}
