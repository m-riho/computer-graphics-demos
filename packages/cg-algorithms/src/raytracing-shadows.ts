import type { Vec3 } from './matrix4.ts'
import { cross, difference, dot, pointOnRay, primaryRay, sphereIntersections, unit, type Ray, type Sphere } from './visibility-rays.ts'

/** 断面の発光区間と遮られる区間の重なりから、見える長さの割合を求める。 */
export function emitterVisibleFraction(receiver: number, lightX: number, width: number, blockerHeight: number) {
  const heightRatio = blockerHeight / 4
  const offset = (1-heightRatio)*receiver
  // 発光区間を遮蔽物の高さに写す。長さの比はこの線形写像で変わらない。
  const center = offset + heightRatio*lightX
  const span = heightRatio*width
  const tolerance = 4*Number.EPSILON*(1+Math.abs(offset)+Math.abs(heightRatio*lightX)+span)
  if (span === 0) return Math.abs(center) > 1+tolerance ? 1 : 0
  const left = center-span/2
  const right = center+span/2
  if (left >= -1-tolerance && right <= 1+tolerance) return 0
  if (right <= -1+tolerance || left >= 1-tolerance) return 1
  const overlap = Math.min(right,1)-Math.max(left,-1)
  return 1-overlap/span
}

/** 水平な発光面の断面を等間隔に標本化する。床 y=0、発光面 y=4、遮蔽物は |x|≤1。 */
export function emitterVisibility(receiver: number, lightX: number, width: number, blockerHeight: number, count = 32) {
  const size = width === 0 ? 1 : count
  const samples = Array.from({ length: size }, (_, index) => {
    const x = lightX + width * ((index + 0.5) / size - 0.5)
    return { x, visible: emitterVisibleFraction(receiver,x,0,blockerHeight) === 1 }
  })
  const visible = samples.filter(sample => sample.visible).length
  return { samples, visible, fraction: visible / size, exactFraction:emitterVisibleFraction(receiver,lightX,width,blockerHeight) }
}

/** 単位方向なので t は距離。端点の接触は区間に含めない。 */
export interface ShadowSegmentOptions {
  mode: 't-min' | 'normal-offset'
  epsilon: number
  normal?: Vec3
}

export function shadowSegment(point: Vec3, light: Vec3, sphere: Sphere, options?: ShadowSegmentOptions) {
  const normal = unit(options?.normal ?? [0,1,0])
  const offset = options?.mode === 'normal-offset' ? options.epsilon : 0
  const origin: Vec3 = [point[0]+offset*normal[0],point[1]+offset*normal[1],point[2]+offset*normal[2]]
  // 始点を移したら、光源への方向と上限距離もこの始点から計算し直す。
  const ray = primaryRay(origin, light)
  const distance = Math.hypot(light[0] - origin[0], light[1] - origin[1], light[2] - origin[2])
  const tMin = options?.mode === 't-min' ? options.epsilon : 0
  const intersections = sphereIntersections(ray, sphere).roots.map(t => ({
    t, position: pointOnRay(ray, t), blocks: t > tMin && t < distance,
  }))
  // 区間全体が不透明な球の内部にあるときは、区間内の表面交点がなくても遮蔽。
  // 境界の丸め誤差を除き、表面上の始点はこの条件だけで影にしない。
  const centerOffset = difference(origin,sphere.center)
  const distanceSquared = dot(centerOffset,centerOffset)
  const radiusSquared = sphere.radius**2
  const boundaryTolerance = 4*Number.EPSILON*(distanceSquared+radiusSquared)
  const startsInside = distanceSquared < radiusSquared-boundaryTolerance
  return { ray, tMin, distance, intersections, startsInside, blocked: startsInside || intersections.some(hit => hit.blocks) }
}

/** 球の手前側も光源の奥に置く。originはオフセット後の実際の探索始点。 */
export function sphereBeyondLight(origin: Vec3, light: Vec3, radius: number, clearance = 0.1): Sphere {
  const ray = primaryRay(origin,light)
  const distance = Math.hypot(...difference(light,origin))
  return {center:pointOnRay(ray,distance+radius+clearance),radius}
}

/** 真上からの正射影。深度は光源面から下向きに測り、範囲 −4≤x≤4 を分割する。 */
export const floorDepth = (x: number) => 3.4 + 0.18 * x
export const blockerDepth = 2.2
export const blockerHalfWidth = 1.15

export function makeShadowMap(resolution: number) {
  return Array.from({ length: resolution }, (_, i) => {
    const x = -4 + (i + 0.5) * 8 / resolution
    const depth = Math.abs(x) <= blockerHalfWidth ? blockerDepth : floorDepth(x)
    return { x, depth }
  })
}

export function compareShadow(map: ReturnType<typeof makeShadowMap>, x: number, bias: number) {
  const index = Math.max(0, Math.min(map.length - 1, Math.floor((x + 4) * map.length / 8)))
  const stored = map[index].depth
  const depth = floorDepth(x)
  return { index, depth, stored, shadow: depth - bias > stored }
}

export type LightKind = 'directional' | 'point' | 'spot' | 'area'
export interface LightOptions {
  kind: LightKind
  lightX: number
  width: number
  /** 面光源のz方向の幅。遮蔽板はx,zともに[-1,1]。 */
  depth?: number
  /** 下向きを0度とする、光が進む方向。 */
  angle: number
  halfAngle: number
  blockerHeight: number
  count: number
}

/** D01: 同じ断面で方向光、点、スポット、面の可視性を計算する。 */
export function lightVisibility(receiver: number, options: LightOptions) {
  const radians = options.angle*Math.PI/180
  const emittedDirection: Vec3 = [Math.sin(radians),-Math.cos(radians),0]
  if (options.kind === 'directional') {
    const x = receiver-4*Math.tan(radians)
    const visible = Math.abs(receiver-options.blockerHeight*Math.tan(radians))>1
    return {samples:[{x,visible}],fraction:visible?1:0,exactFraction:visible?1:0,
      status:visible?'lit':'umbra',emittedDirection}
  }
  if (options.kind === 'area') {
    const depth = options.depth ?? 2
    const grid = Math.max(1,Math.ceil(Math.sqrt(options.count)))
    const samples: {x:number;z:number;visible:boolean}[] = []
    // x,z の双方で遮蔽板内を通るときだけ遮られる。面上の等面積標本。
    for(let iz=0;iz<grid;iz++) for(let ix=0;ix<grid;ix++) {
      const x=options.lightX+options.width*((ix+.5)/grid-.5)
      const z=depth*((iz+.5)/grid-.5)
      const blockedX=emitterVisibleFraction(receiver,x,0,options.blockerHeight)===0
      const blockedZ=emitterVisibleFraction(0,z,0,options.blockerHeight)===0
      samples.push({x,z,visible:!blockedX||!blockedZ})
    }
    const visible=samples.filter(sample=>sample.visible).length
    const visibleX=emitterVisibleFraction(receiver,options.lightX,options.width,options.blockerHeight)
    const visibleZ=emitterVisibleFraction(0,0,depth,options.blockerHeight)
    const exactFraction=1-(1-visibleX)*(1-visibleZ)
    return {samples,visible,fraction:visible/samples.length,exactFraction,
      status:exactFraction===0?'umbra':exactFraction===1?'lit':'penumbra',emittedDirection}
  }
  const toPoint = unit([receiver-options.lightX,-4,0])
  const outsideCone = options.kind === 'spot' && dot(toPoint,emittedDirection)<Math.cos(options.halfAngle*Math.PI/180)
  const result = emitterVisibility(receiver,options.lightX,0,options.blockerHeight,options.count)
  return {...result, fraction:outsideCone?0:result.fraction,
    status:outsideCone?'outside-cone':result.exactFraction===0?'umbra':result.exactFraction===1?'lit':'penumbra',emittedDirection}
}

/** D04の表示と計算が共有するシーン。球は傾いた床に接している。 */
export const shadowScene = {
  floorSlope: 0.18,
  sphere: {center:[0,Math.sqrt(1+0.18**2),0] as Vec3,radius:1},
}

interface SceneHit { point: Vec3; normal: Vec3; t: number; object: 'sphere' | 'floor' }

/** 球と平面の最近交点。深度生成とカメラ画像の両方がこの形状を使う。 */
function intersectShadowScene(ray: Ray): SceneHit | null {
  let nearest: SceneHit | null = null
  const sphereT = sphereIntersections(ray,shadowScene.sphere).roots.find(t=>t>1e-7)
  if (sphereT !== undefined) {
    const point = pointOnRay(ray,sphereT)
    nearest = {point,normal:unit(difference(point,shadowScene.sphere.center)),t:sphereT,object:'sphere'}
  }
  const normal = unit([-shadowScene.floorSlope,1,0])
  const denominator = dot(normal,ray.direction)
  if (Math.abs(denominator)>1e-10) {
    const t = -dot(normal,ray.origin)/denominator
    if(t>1e-7 && (!nearest || t<nearest.t)) nearest = {point:pointOnRay(ray,t),normal,t,object:'floor'}
  }
  return nearest
}

export interface DepthMap {
  resolution: number
  depths: Float64Array
  origin: Vec3
  right: Vec3
  up: Vec3
  forward: Vec3
  span: number
}

/** 正射影の光源カメラ。各テクセル中心からCPUレイで最近深度を生成する。 */
export function buildDepthMap(resolution: number, angleDegrees: number): DepthMap {
  const angle = angleDegrees*Math.PI/180
  const forward: Vec3 = [Math.sin(angle),-Math.cos(angle),0]
  const origin: Vec3 = [-7*forward[0],-7*forward[1],0]
  const right: Vec3 = [Math.cos(angle),Math.sin(angle),0]
  const up: Vec3 = [0,0,1]
  const span = 10
  const depths = new Float64Array(resolution*resolution)
  for(let y=0;y<resolution;y++) for(let x=0;x<resolution;x++) {
    const horizontal = ((x+0.5)/resolution-0.5)*span
    const vertical = (0.5-(y+0.5)/resolution)*span
    const ray: Ray = {origin:[origin[0]+horizontal*right[0],origin[1]+horizontal*right[1],vertical],direction:forward}
    depths[y*resolution+x] = intersectShadowScene(ray)?.t ?? Infinity
  }
  return {resolution,depths,origin,right,up,forward,span}
}

/** ワールド座標を光源の正射影座標へ。奥ほど深度が大きい規約。 */
export function projectToLight(map: DepthMap, point: Vec3) {
  const relative = difference(point,map.origin)
  return {u:0.5+dot(relative,map.right)/map.span,v:0.5-dot(relative,map.up)/map.span,depth:dot(relative,map.forward)}
}

/** PCF: 各テクセルで0/1を比較してから平均する。範囲外は照明ありとする。 */
export function sampleDepthMap(map: DepthMap, point: Vec3, bias: number, radius: number) {
  const projected = projectToLight(map,point)
  const x = Math.floor(projected.u*map.resolution)
  const y = Math.floor(projected.v*map.resolution)
  const taps: {x:number;y:number;stored:number;visible:boolean}[] = []
  for(let dy=-radius;dy<=radius;dy++) for(let dx=-radius;dx<=radius;dx++) {
    const tx=x+dx, ty=y+dy
    const inside = tx>=0 && tx<map.resolution && ty>=0 && ty<map.resolution
    const stored = inside ? map.depths[ty*map.resolution+tx] : Infinity
    taps.push({x:tx,y:ty,stored,visible:projected.depth-bias<=stored})
  }
  return {...projected,x,y,taps,visibility:taps.filter(tap=>tap.visible).length/taps.length}
}

/** 固定カメラから球と床をCPUで描画し、各可視点を光源座標へ再投影する。 */
export function renderShadowCamera(map: DepthMap, width: number, height: number, bias: number, radius: number) {
  const pixels = new Uint8ClampedArray(width*height*4)
  const origin: Vec3 = [5,4.5,7]
  const forward = unit(difference([0,0.6,0],origin))
  const right = unit(cross(forward,[0,1,0]))
  const up = cross(right,forward)
  let shadowedPixels = 0
  for(let y=0;y<height;y++) for(let x=0;x<width;x++) {
    const u = (2*(x+0.5)/width-1)*width/height*0.55
    const v = (1-2*(y+0.5)/height)*0.55
    const direction = unit([forward[0]+u*right[0]+v*up[0],forward[1]+u*right[1]+v*up[1],forward[2]+u*right[2]+v*up[2]])
    const hit = intersectShadowScene({origin,direction})
    let color = [225,236,245]
    if(hit) {
      const visibility = sampleDepthMap(map,hit.point,bias,radius).visibility
      const cosine = Math.max(0,-dot(hit.normal,map.forward))
      const intensity = 0.2+0.8*cosine*visibility
      if(visibility<1 && cosine>0) shadowedPixels++
      // 床の模様のエイリアシングをShadow Acneと取り違えないよう、単色の床を使う。
      const base = hit.object==='sphere'?[214,136,54]:[176,199,216]
      color = base.map(channel=>channel*intensity)
    }
    pixels.set([...color,255],4*(y*width+x))
  }
  return {pixels,shadowedPixels}
}
