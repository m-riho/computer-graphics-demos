import { triangleEdgeTest } from '../../packages/cg-algorithms/src/raytracing-intersections.ts'
import type { TriangleVertices } from '../../packages/cg-algorithms/src/visibility-rays.ts'
import type { Vec3 } from '../../packages/cg-algorithms/src/matrix4.ts'

export function runExample() {
  const triangle: TriangleVertices = [[-1,-1,0],[1,-1,0],[0,1,0]]
  const points: Vec3[] = [[0,0,0],[0,-1,0],[1,1,0]]
  // 内部・辺上・外部で、3辺の外積を基準法線に射影した符号を比べる。
  return points.map(point => {
    const result = triangleEdgeTest(point,triangle)
    return {point,status:result.status,signs:result.edges.map(edge=>edge.value)}
  })
}
