import { createProcessScene, tracePixel } from '../../packages/cg-algorithms/src/raytracing-process.ts'
// デモと同じシーン・カメラで、画素(16,12)の呼出しと戻りを記録する。
export function runExample() {
  const result = tracePixel(createProcessScene('mirror'),16,12,32,24,{maxDepth:2})
  return { color:result.color, steps:result.events.map(event => ({
    event:event.type, ray:event.kind, id:event.rayId, parent:event.parentId,
    hit:event.hit?.objectId, color:event.color,
  })) }
}
