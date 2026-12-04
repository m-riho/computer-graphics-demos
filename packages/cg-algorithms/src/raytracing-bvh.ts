import type { Vec3 } from './matrix4.ts'
import { nearestPositiveHit, sphereIntersections, type Ray, type RayHit, type Sphere } from './visibility-rays.ts'

export interface NamedSphere extends Sphere { id: string }
export interface Bounds { min: Vec3; max: Vec3 }
export interface BvhNode { name: string; bounds: Bounds; children: BvhNode[]; sphere?: NamedSphere }

export const bvhScene: NamedSphere[] = [
  {id:'A',center:[1.4,1.6,0],radius:.48}, {id:'B',center:[2.8,2.2,0],radius:.47},
  {id:'C',center:[1.7,-.9,0],radius:.56}, {id:'D',center:[3.3,-1.8,0],radius:.52},
  {id:'E',center:[5.6,1.1,0],radius:.66}, {id:'F',center:[7.1,2.1,0],radius:.5},
  {id:'G',center:[5.4,-1.8,0],radius:.51}, {id:'H',center:[6.8,-.7,0],radius:.58},
]

export type SlabRange = [number, number]
export interface SlabAxisDetails {
  axis: number
  origin: number
  direction: number
  min: number
  max: number
  planeTimes: SlabRange | null
  interval: SlabRange | null
  status: 'bounded' | 'parallel-inside' | 'parallel-outside'
}
export interface SlabDetails {
  valid: boolean
  axes: SlabAxisDetails[]
  lineInterval: SlabRange | null
  rayInterval: SlabRange | null
}

/** 1軸ずつ境界面とのtを求め、XYZと前方区間の共通部分を返す。
 * 境界に触れる場合（入口=出口）も交差に含める。
 * D_i=0を除算せず、slab内なら全実数、外なら空集合とする。
 */
export function slabIntersectionDetails(ray: Ray, bounds: Bounds): SlabDetails {
  const invalid: SlabDetails = { valid:false, axes:[], lineInterval:null, rayInterval:null }
  if (![...ray.origin,...ray.direction,...bounds.min,...bounds.max].every(Number.isFinite)) return invalid
  if (bounds.min.some((value,axis)=>value>bounds.max[axis])) return invalid
  const axes: SlabAxisDetails[] = [0,1,2].map(axis=>{
    const origin=ray.origin[axis], direction=ray.direction[axis]
    const min=bounds.min[axis], max=bounds.max[axis]
    if (direction===0) {
      const inside=origin>=min && origin<=max
      return { axis,origin,direction,min,max,planeTimes:null,
        interval:inside?[-Infinity,Infinity]:null,
        status:inside?'parallel-inside':'parallel-outside' }
    }
    const a=(min-origin)/direction, b=(max-origin)/direction
    return { axis,origin,direction,min,max,planeTimes:[a,b],interval:[Math.min(a,b),Math.max(a,b)],status:'bounded' }
  })
  if (ray.direction.every(value=>value===0)) return {...invalid,axes}
  let enter=-Infinity, exit=Infinity
  for (const axis of axes) {
    if (!axis.interval) return { valid:true,axes,lineInterval:null,rayInterval:null }
    enter=Math.max(enter,axis.interval[0])
    exit=Math.min(exit,axis.interval[1])
  }
  const lineInterval: SlabRange | null=enter<=exit?[enter,exit]:null
  const forwardEnter=Math.max(0,enter)
  const rayInterval: SlabRange | null=lineInterval && forwardEnter<=exit?[forwardEnter,exit]:null
  return { valid:true,axes,lineInterval,rayInterval }
}

/** 既存のBVH探索用API。t ≥ 0との共通区間だけを返す。 */
export function slabInterval(ray: Ray, bounds: Bounds): SlabRange | null {
  return slabIntersectionDetails(ray,bounds).rayInterval
}

/** 球の半径も含めた軸平行外接箱（AABB）。 */
export function sphereBounds(spheres: NamedSphere[]): Bounds {
  if (!spheres.length) throw new RangeError('BVHには球が1個以上必要です')
  const bounds: Bounds = { min:[Infinity,Infinity,Infinity], max:[-Infinity,-Infinity,-Infinity] }
  for (const sphere of spheres) {
    for (let axis=0;axis<3;axis++) {
      bounds.min[axis] = Math.min(bounds.min[axis],sphere.center[axis]-sphere.radius)
      bounds.max[axis] = Math.max(bounds.max[axis],sphere.center[axis]+sphere.radius)
    }
  }
  return bounds
}

export type BvhAxisPolicy = 'auto' | 'x' | 'y' | 'z' | 'bounds'

/** 中心を軸に沿って安定ソートし、個数の中央値で二分する共通処理。
 * auto: 重心分布の最長軸。bounds: 従来の探索教材の外接箱の最長軸。
 * 中心座標が等しい場合も入力順で分けるので、空の子や無限再帰を生じない。
 */
export function partitionBvhSpheres(spheres: NamedSphere[], policy: BvhAxisPolicy = 'auto') {
  if (spheres.length < 2) throw new RangeError('分割には球が2個以上必要です')
  const bounds = sphereBounds(spheres)
  const spans = [0,1,2].map(axis => policy === 'bounds'
    ? bounds.max[axis]! - bounds.min[axis]!
    : Math.max(...spheres.map(s=>s.center[axis]!)) - Math.min(...spheres.map(s=>s.center[axis]!)))
  const axis = (policy === 'auto' || policy === 'bounds' ? spans.indexOf(Math.max(...spans)) : ['x','y','z'].indexOf(policy)) as 0 | 1 | 2
  const sorted = [...spheres].sort((a,b)=>a.center[axis]-b.center[axis])
  const mid = Math.floor(sorted.length/2)
  const left = sorted.slice(0,mid)
  const right = sorted.slice(mid)
  const value = (left.at(-1)!.center[axis] + right[0]!.center[axis]) / 2
  return { axis, spans, sorted, mid, left, right, value }
}

/** 外接箱が最も長い軸で中心を並べ、中央値で二分する。葉は球ひとつ。 */
export function buildBVH(spheres: NamedSphere[], name = '1'): BvhNode {
  const bounds = sphereBounds(spheres)
  if (spheres.length===1) return { name,bounds,children:[],sphere:spheres[0] }
  const split = partitionBvhSpheres(spheres, 'bounds')
  const children = [buildBVH(split.left,name+'L'),buildBVH(split.right,name+'R')]
  return {name,bounds,children}
}

function hitSphere(ray: Ray, sphere: NamedSphere) {
  return sphereIntersections(ray,sphere).roots.map(t => ({id:sphere.id,t}))
}

export type BvhEvent =
  | {kind:'box'; node:string; passed:boolean; interval:[number,number]|null}
  | {kind:'primitive'; node:string; id:string; roots:number[]; nearest:RayHit|null}
  | {kind:'skip'; node:string; skippedNodes:string[]; skippedPrimitives:number}

/** 箱で枝刈りを行う深さ優先探索。イベントは実際に実行した判定から記録する。 */
export function compareTraversal(ray: Ray, scene: NamedSphere[], root: BvhNode) {
  const visited: string[] = []
  const passed: string[] = []
  const candidates: RayHit[] = []
  const events: BvhEvent[] = []
  let primitiveTests = 0
  function descendants(node:BvhNode): BvhNode[] {
    return node.children.flatMap(child=>[child,...descendants(child)])
  }
  function visit(node: BvhNode) {
    visited.push(node.name)
    const interval = slabInterval(ray,node.bounds)
    events.push({kind:'box',node:node.name,passed:interval!==null,interval})
    if (!interval) {
      const skipped = descendants(node)
      events.push({kind:'skip',node:node.name,skippedNodes:skipped.map(child=>child.name),
        skippedPrimitives:node.sphere?1:skipped.filter(child=>child.sphere).length})
      return
    }
    passed.push(node.name)
    if (node.sphere) {
      primitiveTests++
      const hits = hitSphere(ray,node.sphere)
      candidates.push(...hits)
      events.push({kind:'primitive',node:node.name,id:node.sphere.id,roots:hits.map(hit=>hit.t),nearest:nearestPositiveHit(candidates)})
    }
    for (const child of node.children) visit(child)
  }
  visit(root)
  const bruteNearest = nearestPositiveHit(scene.flatMap(sphere => hitSphere(ray,sphere)))
  return { nearest:nearestPositiveHit(candidates),bruteNearest,primitiveTests,boxTests:visited.length,visited,passed,events }
}
