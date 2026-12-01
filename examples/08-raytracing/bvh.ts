import { buildBVH, bvhScene, compareTraversal } from '../../packages/cg-algorithms/src/raytracing-bvh.ts'

export function runExample() {
  // 同じ木へ高さの違うレイを通し、球と箱の判定回数を別々に数える。
  const root = buildBVH(bvhScene)
  return [0,1.4,3.5].map(y => {
    const scan = compareTraversal({origin:[-1,y,0],direction:[1,0,0]},bvhScene,root)
    return { y,bruteTests:bvhScene.length,boxTests:scan.boxTests,sphereTests:scan.primitiveTests,hit:scan.nearest }
  })
}
