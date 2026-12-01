import { triangleIntersectionDetails, type TriangleVertices, type Ray } from '../../packages/cg-algorithms/src/visibility-rays.ts'

export function runExample() {
  const triangle: TriangleVertices = [[-1,-1,0],[1,-1,0],[0,1,0]]
  const ray: Ray = {origin:[0,0,2],direction:[0,0,-1]}
  // デモと同じ共通計算。外積p・qからu・v・tへ計算がつながる。
  const result = triangleIntersectionDetails(ray,triangle)
  return {p:result.p,q:result.q,det:result.determinant,
    u:result.u,v:result.v,t:result.t,weights:result.weights,hit:result.hit}
}
