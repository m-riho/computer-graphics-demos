import type { Vec3 } from './matrix4.ts'
import { cross, difference, dot, nearestPositiveHit, pointOnRay, primaryRay, sphereIntersections, type Ray, type Sphere, type TriangleVertices } from './visibility-rays.ts'

/** 入力方向を正規化せず、a=|D|² とパラメータ t の対応を保つ。 */
export function probeSphere(ray: Ray, sphere: Sphere) {
  const valid = [...ray.origin,...ray.direction,...sphere.center,sphere.radius].every(Number.isFinite)
    && dot(ray.direction,ray.direction)>0 && sphere.radius>0
  if (!valid) return {a:0,b:0,c:0,discriminant:0,roots:[] as number[],nearest:null,ray,sphere,valid}
  const result = sphereIntersections(ray, sphere)
  const nearest = nearestPositiveHit(result.roots.map(t => ({id:'球',t})))?.t ?? null
  return { ...result, ray, sphere, nearest, valid }
}

/** 既存の水平レイ教材向けAPI。一般の入力も probeSphere と同じ計算を使う。 */
export function sphereProbe(originX: number, originY: number, radius: number) {
  return probeSphere({origin:[originX,originY,0], direction:[1,0,0]}, {center:[3,0,0],radius})
}

export const triangleVertices: TriangleVertices = [[-1,-1,0],[1,-1,0],[0,1,0]]
export type TriangleStatus = 'inside' | 'boundary' | 'outside' | 'parallel' | 'degenerate' | 'behind' | 'invalid'
export interface TriangleProbeResult {
  hit: boolean; t: number | null; weights: Vec3 | null; point: Vec3 | null
  normal: Vec3; denominator: number; status: TriangleStatus
}

/** 平面交差と内部判定を分離。外側の場合も平面上の点と重心座標を残す。 */
export function probeTriangle(ray: Ray, [a,b,c]: TriangleVertices): TriangleProbeResult {
  const ab = difference(b,a)
  const ac = difference(c,a)
  const normal = cross(ab,ac)
  const denominator = dot(normal,ray.direction)
  const empty = {hit:false,t:null,weights:null,point:null,normal,denominator}
  if (![...ray.origin,...ray.direction,...a,...b,...c].every(Number.isFinite) || dot(ray.direction,ray.direction)===0)
    return {...empty,status:'invalid'}
  const normalSquared = dot(normal,normal)
  if (normalSquared <= Number.EPSILON**2 * dot(ab,ab)*dot(ac,ac)) return {...empty,status:'degenerate'}
  if (Math.abs(denominator) <= 1e-12*Math.sqrt(normalSquared*dot(ray.direction,ray.direction)))
    return {...empty,status:'parallel'}
  const t = dot(normal,difference(a,ray.origin))/denominator
  const point = pointOnRay(ray,t)
  const ap = difference(point,a)
  // 面積比は3Dの任意の平面で使える。法線への射影が符号を保持する。
  const u = dot(cross(ap,ac),normal)/normalSquared
  const v = dot(cross(ab,ap),normal)/normalSquared
  const weights: Vec3 = [1-u-v,u,v]
  const outside = weights.some(weight=>weight < -1e-10)
  const boundary = weights.some(weight=>Math.abs(weight)<=1e-10)
  const status: TriangleStatus = t<=0?'behind':outside?'outside':boundary?'boundary':'inside'
  return {hit:t>0&&!outside,t,weights,point,normal,denominator,status}
}

export function triangleProbe(x: number, y: number, direction: Vec3 = [0,0,-1]) {
  return probeTriangle({origin:[x,y,2],direction},triangleVertices)
}

export const castingScene = [
  { id:'A', center:[4,0.45,0] as Vec3, radius:0.88 },
  { id:'B', center:[6,-0.95,0] as Vec3, radius:1.15 },
  { id:'C', center:[7,1.1,0] as Vec3, radius:1 },
]
export const pixelCount = 21

/** 一列の画素を通るカメラの断面。奥行きが +x 方向に増える。 */
export function castPixel(index: number, camera: Vec3 = [0,0,0]) {
  const pixelY = 1.5 * ((index + 0.5) / pixelCount - 0.5)
  const ray = primaryRay(camera,[1,pixelY,0])
  const hits = castingScene.flatMap(sphere =>
    sphereIntersections(ray,sphere).roots.map(t => ({id:sphere.id,t})),
  )
  return { ray, pixelY, hits, nearest:nearestPositiveHit(hits) }
}

export type TriangleEdgeStatus = 'inside' | 'boundary' | 'outside' | 'off-plane' | 'degenerate' | 'invalid'

/** 平面上のPが、3つの向き付き辺の内側にあるかを外積で調べる。境界を含む。 */
export function triangleEdgeTest(point: Vec3, vertices: TriangleVertices) {
  const [a,b,c] = vertices
  const ab = difference(b,a), ac = difference(c,a)
  const normal = cross(ab,ac)
  const normalLength = Math.hypot(...normal)
  const scale = Math.max(Math.hypot(...ab),Math.hypot(...ac),Math.hypot(...difference(c,b)))
  const valid = [...point,...a,...b,...c].every(Number.isFinite)
  const degenerate = normalLength <= Number.EPSILON*scale*scale
  const unitNormal: Vec3 = valid&&!degenerate ? normal.map(n=>n/normalLength) as Vec3 : [0,0,0]
  const planeDistance = dot(difference(point,a),unitNormal)
  const edgeTolerance = 1e-10*scale*scale
  const edges = vertices.map((start,index)=>{
    const end = vertices[(index+1)%3]
    const edge = difference(end,start), toPoint = difference(point,start)
    const crossProduct = cross(edge,toPoint)
    const value = dot(crossProduct,unitNormal)
    const sign = Math.abs(value)<=edgeTolerance ? 0 : value>0 ? 1 : -1
    return {start,end,edge,toPoint,crossProduct,value,sign}
  })
  const status: TriangleEdgeStatus = !valid?'invalid':degenerate?'degenerate':Math.abs(planeDistance)>1e-10*scale?'off-plane':edges.some(e=>e.sign<0)?'outside':edges.some(e=>e.sign===0)?'boundary':'inside'
  return {normal,unitNormal,planeDistance,edges,status,inside:status==='inside'||status==='boundary'}
}
