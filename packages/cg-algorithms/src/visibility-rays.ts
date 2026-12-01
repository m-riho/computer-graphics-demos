import type { Vec3 } from './matrix4.ts'

export interface Ray { origin: Vec3; direction: Vec3 }
export interface Sphere { center: Vec3; radius: number }
export interface RayHit { id: string; t: number }
export type TriangleVertices = [Vec3, Vec3, Vec3]

export function difference(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
}
export function dot(a: Vec3, b: Vec3): number {
  return a[0]*b[0] + a[1]*b[1] + a[2]*b[2]
}
export function cross(a: Vec3, b: Vec3): Vec3 {
  return [a[1]*b[2] - a[2]*b[1], a[2]*b[0] - a[0]*b[2], a[0]*b[1] - a[1]*b[0]]
}
export function unit(v: Vec3): Vec3 {
  const length = Math.hypot(...v)
  if (!Number.isFinite(length) || length === 0) throw new RangeError('方向には有限の非零ベクトルが必要です')
  return [v[0]/length, v[1]/length, v[2]/length]
}

/** 視点から視平面上の標本を通る単位レイ。正の t は視点からの距離。 */
export function primaryRay(origin: Vec3, sample: Vec3): Ray {
  return { origin, direction: unit(difference(sample, origin)) }
}

export function pointOnRay(ray: Ray, t: number): Vec3 {
  const [x, y, z] = ray.origin
  const [dx, dy, dz] = ray.direction
  return [x + t*dx, y + t*dy, z + t*dz]
}

/** |O+tD−C|²=r² を a t²+b t+c=0 に展開。背後の根も幾何学的候補として返す。 */
export function sphereIntersections(ray: Ray, sphere: Sphere) {
  const offset = difference(ray.origin, sphere.center)
  const a = dot(ray.direction, ray.direction)
  const b = 2 * dot(offset, ray.direction)
  const c = dot(offset, offset) - sphere.radius ** 2
  const fourAC = 4*a*c
  let discriminant = b*b - fourAC
  // b²−4ac と c=|O−C|²−r² には桁落ちがある。境界付近だけ、同値な外積の式で再評価する。
  const radialTerm = a*sphere.radius**2
  const roundoff = 4*Number.EPSILON*(b*b + Math.abs(fourAC) + 4*radialTerm)
  if (Math.abs(discriminant) <= roundoff) {
    const perpendicular = cross(offset,ray.direction)
    const squaredArea = dot(perpendicular,perpendicular)
    const difference = radialTerm - squaredArea
    const tangentTolerance = 4*Number.EPSILON*(radialTerm + squaredArea)
    discriminant = Math.abs(difference) <= tangentTolerance ? 0 : 4*difference
  }
  const roots: number[] = []
  if (discriminant >= 0) {
    const root = Math.sqrt(discriminant)
    roots.push((-b - root) / (2*a))
    if (root > 0) roots.push((-b + root) / (2*a))
  }
  return { a, b, c, discriminant, roots }
}

export type TriangleIntersectionStatus = 'inside' | 'boundary' | 'outside' | 'behind' | 'parallel' | 'degenerate' | 'invalid'

/** Möller–Trumboreの中間値。外れた場合も計算可能な値は残し、図と照合できる。 */
export function triangleIntersectionDetails(ray: Ray, [a, b, c]: TriangleVertices, tolerance = 1e-10) {
  const ab = difference(b, a)
  const ac = difference(c, a)
  const normal = cross(ab, ac)
  const p = cross(ray.direction, ac)
  const determinant = dot(ab, p)
  const offset = difference(ray.origin, a)
  const q = cross(offset, ab)
  const uNumerator = dot(offset, p)
  const vNumerator = dot(ray.direction, q)
  const tNumerator = dot(ac, q)
  const empty = { ab, ac, normal, p, q, offset, determinant, uNumerator, vNumerator, tNumerator,
    t:null as number|null, u:null as number|null, v:null as number|null,
    weights:null as Vec3|null, point:null as Vec3|null, onBoundary:false, hit:false, status:'invalid' as TriangleIntersectionStatus }
  if (![...ray.origin,...ray.direction,...a,...b,...c].every(Number.isFinite) || dot(ray.direction,ray.direction)===0) return empty
  if (dot(normal,normal)<=Number.EPSILON**2*dot(ab,ab)*dot(ac,ac)) return {...empty,status:'degenerate' as const}
  if (Math.abs(determinant)<=tolerance) return {...empty,status:'parallel' as const}
  const u = uNumerator / determinant
  const v = vNumerator / determinant
  const weights: Vec3 = [1-u-v,u,v]
  // 既存の交差処理と同じ、行列式の尺度で境界を判定する。
  const signedEdges = weights.map(weight => weight * Math.abs(determinant))
  const outside = signedEdges.some(edge => edge < -tolerance)
  const onBoundary = signedEdges.some(edge => Math.abs(edge) <= tolerance)
  // t = (ac·q)/det と同値。定深度面でzを正確に保つ既存の射影形式を維持する。
  const t = (u*dot(ab,ray.direction) + v*dot(ac,ray.direction) - dot(offset,ray.direction)) / dot(ray.direction,ray.direction)
  const status: TriangleIntersectionStatus = outside?'outside':t<=0?'behind':onBoundary?'boundary':'inside'
  return {...empty,t,u,v,weights,point:pointOnRay(ray,t),onBoundary,hit:!outside&&t>0,status}
}

/** 既存の交差API。背後の幾何学的交点も返し、前方判定は呼出側で行う。 */
export function triangleIntersection(ray: Ray, vertices: TriangleVertices, tolerance = 1e-10) {
  const result = triangleIntersectionDetails(ray,vertices,tolerance)
  if (result.t===null || result.weights===null || result.status==='outside') return null
  return {t:result.t,weights:result.weights,onBoundary:result.onBoundary}
}

/** 背後 (t<0) と始点 (t=0) を除外し、同距離では最初の物体を保つ。 */
export function nearestPositiveHit(hits: RayHit[]): RayHit | null {
  let nearest: RayHit | null = null
  for (const hit of hits) {
    if (hit.t > 0 && Number.isFinite(hit.t) && (!nearest || hit.t < nearest.t)) nearest = hit
  }
  return nearest
}
