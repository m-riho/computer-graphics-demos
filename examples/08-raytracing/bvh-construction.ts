import { bvhScene } from '../../packages/cg-algorithms/src/raytracing-bvh.ts'
import { buildBvhConstruction, constructionFrame } from '../../packages/cg-algorithms/src/raytracing-bvh-construction.ts'

// 物体中心の分布が最も長い軸を選び、中心を並べて個数で二分する。
// 葉の上限を2にすると、1つの葉に最大2個の物体を保存する。
export function runExample() {
  const construction = buildBvhConstruction(bvhScene, { axisPolicy:'auto', leafSize:2 })
  const steps = construction.events.map((_, index) => {
    const frame = constructionFrame(construction, index + 1)
    return { step:index + 1, operation:frame.current, createdNodes:frame.nodes.length }
  })
  // 子の箱は物体を包むので重なってよい。空間を8分割する八分木とは異なる。
  return { objectCount:bvhScene.length, leafSize:construction.leafSize, nodeCount:construction.nodes.length, steps }
}
