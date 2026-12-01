import type { Vec3 } from './matrix4.ts'
import { cross, difference, dot, pointOnRay, primaryRay, sphereIntersections, unit, type Ray } from './visibility-rays.ts'
import { reflect } from './raytracing-optics.ts'
import { fresnelDielectric } from './shading-advanced.ts'

export type ProcessPreset = 'mirror' | 'shadow' | 'glass' | 'tir'
export type ProcessRayKind = 'primary' | 'shadow' | 'reflection' | 'refraction'
export interface ProcessMaterial {
  kind: 'diffuse' | 'mirror' | 'glass'
  color: Vec3
  reflectivity: number
  ior: number
}
interface ObjectBase { id: string; material: ProcessMaterial }
export type SceneObject = ObjectBase & (
  { kind: 'sphere'; center: Vec3; radius: number }
  | { kind: 'rectangle'; center: Vec3; normal: Vec3; uAxis: Vec3; halfWidth: number; halfHeight: number }
)
export interface ProcessScene {
  objects: SceneObject[]
  camera: { position: Vec3; target: Vec3; up: Vec3; fov: number }
  light: { position: Vec3; color: Vec3 }
  background: Vec3
  ambient: number
}
export interface ProcessHit {
  objectId: string
  object: SceneObject
  point: Vec3
  normal: Vec3
  outwardNormal: Vec3
  t: number
  frontFace: boolean
}
export interface PlannedRay {
  kind: Exclude<ProcessRayKind, 'primary'>
  ray: Ray
  weight: number
  maxDistance?: number
}
export interface ProcessWeights { local: number; reflection: number; refraction: number }
export interface ProcessContributions { local: Vec3; reflection: Vec3; refraction: Vec3 }
export interface TraceOptions {
  maxDepth?: number
  localLighting?: boolean
  reflection?: boolean
  refraction?: boolean
  epsilon?: number
  recordEvents?: boolean
}
export interface TraceEvent {
  type: 'spawn' | 'hit' | 'predict' | 'shadow' | 'miss' | 'return' | 'pixel'
  rayId: number
  parentId: number | null
  depth: number
  kind: ProcessRayKind
  ray: Ray
  hit?: ProcessHit
  children?: PlannedRay[]
  weights?: ProcessWeights
  color?: Vec3
  contributions?: ProcessContributions
  blocked?: boolean
  terminal?: boolean
  totalInternalReflection?: boolean
  maxDistance?: number
}
export interface ProcessTrace { color: Vec3; events: TraceEvent[] }

function scaled(vector: Vec3, factor: number): Vec3 {
  return [vector[0]*factor, vector[1]*factor, vector[2]*factor]
}
function added(a: Vec3, b: Vec3): Vec3 { return [a[0]+b[0], a[1]+b[1], a[2]+b[2]] }
function bounded(value: number): number { return Math.max(0, Math.min(1, value)) }

/** 可視化側もこの形状定義を使う。床と鏡は有限の長方形である。 */
export function createProcessScene(preset: ProcessPreset = 'mirror'): ProcessScene {
  const diffuse: ProcessMaterial = { kind:'diffuse', color:[0.88,0.22,0.09], reflectivity:0, ior:1 }
  const glass: ProcessMaterial = { kind:'glass', color:[0.7,0.88,1], reflectivity:0, ior:1.5 }
  const scene: ProcessScene = {
    objects:[
      { kind:'rectangle', id:'floor', center:[0,0,0], normal:[0,1,0], uAxis:[1,0,0], halfWidth:5, halfHeight:5,
        material:{kind:'diffuse',color:[0.55,0.63,0.68],reflectivity:0,ior:1} },
      // 球より奥に幅広の鏡を置き、直接見える球と鏡像を比較できるようにする。
      { kind:'rectangle', id:'mirror', center:[0,1.25,-1.8], normal:[0,0,1], uAxis:[1,0,0], halfWidth:3, halfHeight:1.1,
        material:{kind:'mirror',color:[0.72,0.79,0.85],reflectivity:0.85,ior:1} },
      { kind:'sphere', id:'diffuse', center:[-1.65,0.85,0], radius:0.85, material:diffuse },
      { kind:'sphere', id:'glass', center:[1.65,0.95,0.15], radius:0.95, material:glass },
    ],
    camera:{position:[0,1.8,6],target:[0,1.25,0],up:[0,1,0],fov:46},
    light:{position:[-3,5,3],color:[1,1,1]}, background:[0.27,0.43,0.66], ambient:0.12,
  }
  if (preset === 'shadow') {
    scene.camera.target = [-1.65,0.85,0]
    // 主レイの交点と光源の中点に遮蔽物を置く。主レイの進路は遮らない。
    const hit = nearestSceneHit(scene, primaryRay(scene.camera.position,scene.camera.target))!
    scene.objects.push({kind:'sphere',id:'occluder',center:scaled(added(hit.point,scene.light.position),0.5),radius:0.45,
      material:{kind:'diffuse',color:[0.3,0.45,0.65],reflectivity:0,ior:1}})
  }
  if (preset === 'glass') scene.camera.target = [1.65,0.95,0.15]
  if (preset === 'tir') {
    // ガラス球内部から出る入射角 asin(0.8)≒53° は臨界角≒41.8°を超える。
    scene.camera.position = [1.65,0.95,0.91]
    scene.camera.target = [2.65,0.95,0.91]
  }
  return scene
}

export function processPresetRay(scene: ProcessScene, _preset: ProcessPreset = 'mirror'): Ray {
  return primaryRay(scene.camera.position,scene.camera.target)
}

/** tMin < t < tMax の最短交点。光源より遠い遮蔽物は候補から除く。 */
export function nearestSceneHit(scene: ProcessScene, ray: Ray, tMin = 1e-4, tMax = Infinity): ProcessHit | null {
  let nearest: ProcessHit | null = null
  for (const object of scene.objects) {
    let roots: number[] = []
    if (object.kind === 'sphere') roots = sphereIntersections(ray,object).roots
    else {
      const denominator = dot(ray.direction,object.normal)
      if (Math.abs(denominator) < 1e-12) continue
      const t = dot(difference(object.center,ray.origin),object.normal)/denominator
      const offset = difference(pointOnRay(ray,t),object.center)
      const vAxis = unit(cross(object.normal,object.uAxis))
      if (Math.abs(dot(offset,unit(object.uAxis))) <= object.halfWidth && Math.abs(dot(offset,vAxis)) <= object.halfHeight) roots = [t]
    }
    for (const t of roots) {
      if (!(t > tMin && t < tMax && (!nearest || t < nearest.t))) continue
      const point = pointOnRay(ray,t)
      const outwardNormal = object.kind === 'sphere' ? unit(difference(point,object.center)) : unit(object.normal)
      const frontFace = dot(ray.direction,outwardNormal) < 0
      nearest = {objectId:object.id,object,point,outwardNormal,normal:scaled(outwardNormal,frontFace?1:-1),t,frontFace}
    }
  }
  return nearest
}

/** 画像平面の各画素中心に向かうレイ。同じカメラから全画像・1画素を計算する。 */
export function generateProcessRay(scene: ProcessScene, x: number, y: number, width: number, height: number): Ray {
  const forward = unit(difference(scene.camera.target,scene.camera.position))
  const right = unit(cross(forward,scene.camera.up))
  const up = unit(cross(right,forward))
  const halfHeight = Math.tan(scene.camera.fov*Math.PI/360)
  const u = (2*(x+0.5)/width-1)*halfHeight*width/height
  const v = (1-2*(y+0.5)/height)*halfHeight
  return {origin:scene.camera.position,direction:unit(added(forward,added(scaled(right,u),scaled(up,v))))}
}

/** 面の出射側へ始点をずらす。透過は反対側、反射は入射側から始める。 */
function offsetRay(hit: ProcessHit, direction: Vec3, epsilon: number): Ray {
  const side = dot(direction,hit.outwardNormal) >= 0 ? 1 : -1
  return {origin:added(hit.point,scaled(hit.outwardNormal,epsilon*side)),direction:unit(direction)}
}

/** 非吸収ガラスの厳密Fresnel。閉じた非入れ子の物体と周囲の空気を扱う。 */
function glassDirections(ray: Ray, hit: ProcessHit) {
  const fromIOR = hit.frontFace ? 1 : hit.object.material.ior
  const toIOR = hit.frontFace ? hit.object.material.ior : 1
  const cosine = bounded(-dot(ray.direction,hit.normal))
  const angle = Math.acos(cosine)*180/Math.PI
  const optics = fresnelDielectric(angle,fromIOR,toIOR)
  const ratio = fromIOR/toIOR
  const discriminant = 1-ratio*ratio*(1-cosine*cosine)
  const refracted = discriminant < 0 ? null : unit(added(scaled(ray.direction,ratio),scaled(hit.normal,ratio*cosine-Math.sqrt(discriminant))))
  return {reflectance:optics.reflectance, refracted,totalInternalReflection:discriminant < 0}
}

/** 再帰関数の計算と表示イベントを同じ場所で生成し、表示と数値の食い違いを防ぐ。 */
export function traceRay(scene: ProcessScene, initialRay: Ray, options: TraceOptions = {}): ProcessTrace {
  const maxDepth = Math.max(0,Math.min(4,Math.floor(options.maxDepth ?? 2)))
  const epsilon = Math.max(1e-8,options.epsilon ?? 1e-4)
  const events: TraceEvent[] = []
  let nextId = 0
  const emit = (event: TraceEvent): void => { if (options.recordEvents !== false) events.push(event) }
  function trace(ray: Ray, depth: number, kind: ProcessRayKind, parentId: number | null): Vec3 {
    const rayId = nextId++
    const context = {rayId,parentId,depth,kind,ray}
    emit({type:'spawn',...context})
    const hit = nearestSceneHit(scene,ray,epsilon*0.1)
    if (!hit) {
      const color: Vec3 = [...scene.background]
      emit({type:'miss',...context,color})
      emit({type:'return',...context,color,contributions:{local:color,reflection:[0,0,0],refraction:[0,0,0]}})
      return color
    }
    const material = hit.object.material
    const terminal = depth >= maxDepth
    const weights: ProcessWeights = {local:1,reflection:0,refraction:0}
    let totalInternalReflection = false
    let refracted: Vec3 | null = null
    if (!terminal && material.kind === 'mirror') {
      weights.local = 1-bounded(material.reflectivity)
      weights.reflection = options.reflection === false ? 0 : bounded(material.reflectivity)
    }
    if (!terminal && material.kind === 'glass') {
      const optics = glassDirections(ray,hit)
      totalInternalReflection = optics.totalInternalReflection
      refracted = optics.refracted
      weights.local = 0
      weights.reflection = options.reflection === false ? 0 : optics.reflectance
      weights.refraction = options.refraction === false ? 0 : 1-optics.reflectance
    }
    const children: PlannedRay[] = []
    // 上限ではShadow Rayも出さない。終端の局所項は環境光のみとする。
    if (!terminal && options.localLighting !== false && weights.local > 0) {
      const shadow = offsetRay(hit,difference(scene.light.position,hit.point),epsilon)
      // オフセット後の始点から光源までの方向と距離を再計算する。
      const rayToLight = primaryRay(shadow.origin,scene.light.position)
      children.push({kind:'shadow',ray:rayToLight,weight:weights.local,maxDistance:Math.hypot(...difference(scene.light.position,shadow.origin))})
    }
    if (weights.reflection > 0) children.push({kind:'reflection',ray:offsetRay(hit,reflect(ray.direction,hit.normal),epsilon),weight:weights.reflection})
    if (weights.refraction > 0 && refracted) children.push({kind:'refraction',ray:offsetRay(hit,refracted,epsilon),weight:weights.refraction})
    const details = {hit,children,weights,terminal,totalInternalReflection}
    emit({type:'hit',...context,...details})
    emit({type:'predict',...context,...details})
    let direct = 0
    const contributions: ProcessContributions = {local:[0,0,0],reflection:[0,0,0],refraction:[0,0,0]}
    for (const child of children) {
      if (child.kind === 'shadow') {
        const shadowId = nextId++
        const shadowContext = {rayId:shadowId,parentId:rayId,depth:depth+1,kind:child.kind,ray:child.ray,maxDistance:child.maxDistance}
        emit({type:'spawn',...shadowContext})
        const blocker = nearestSceneHit(scene,child.ray,epsilon*0.1,child.maxDistance)
        emit({type:'shadow',...shadowContext,blocked:blocker !== null,hit:blocker ?? undefined})
        direct = blocker ? 0 : Math.max(0,dot(hit.normal,child.ray.direction))
      } else {
        const returned = trace(child.ray,depth+1,child.kind,rayId)
        contributions[child.kind] = scaled(returned,child.weight)
      }
    }
    if (options.localLighting !== false) {
      const ambient = bounded(scene.ambient)
      for (let channel=0;channel<3;channel++) {
        contributions.local[channel] = weights.local*material.color[channel]*(ambient+(1-ambient)*direct*scene.light.color[channel])
      }
    }
    const color = added(contributions.local,added(contributions.reflection,contributions.refraction))
    emit({type:'return',...context,...details,color,contributions})
    return color
  }
  const ray = {origin:initialRay.origin,direction:unit(initialRay.direction)}
  const color = trace(ray,0,'primary',null)
  return {color,events}
}

export function tracePixel(scene: ProcessScene, x: number, y: number, width: number, height: number, options: TraceOptions = {}): ProcessTrace {
  const ray = generateProcessRay(scene,x,y,width,height)
  const result = traceRay(scene,ray,options)
  if (options.recordEvents !== false) result.events.push({type:'pixel',rayId:0,parentId:null,depth:0,kind:'primary',ray,color:result.color})
  return result
}

/** 露出は固定。ガンマ変換は最後の表示段階でだけ適用する。 */
export function renderProcessImage(scene: ProcessScene, width: number, height: number, options: TraceOptions = {}) {
  const pixels = new Uint8ClampedArray(width*height*4)
  const colors: Vec3[] = []
  for (let y=0;y<height;y++) for (let x=0;x<width;x++) {
    const {color} = tracePixel(scene,x,y,width,height,{...options,recordEvents:false})
    colors.push(color)
    const index = 4*(y*width+x)
    for (let channel=0;channel<3;channel++) pixels[index+channel] = Math.round(255*bounded(color[channel])**(1/2.2))
    pixels[index+3] = 255
  }
  return {width,height,pixels,colors}
}

/** 発射順ではなく必要なレイ集合を採点する。「追加なし」は単独で選ぶ。 */
export function evaluateRayPrediction(expected: PlannedRay[], selected: (Exclude<ProcessRayKind,'primary'> | 'none')[]): boolean {
  const actual = new Set(selected)
  const required = new Set<string>(expected.map(child=>child.kind))
  if (required.size === 0) required.add('none')
  return actual.size === required.size && [...required].every(kind=>actual.has(kind as typeof selected[number]))
}

/** 履歴の先頭から状態を再構成。ステップを戻しても未来のレイと画素を残さない。 */
export function getVisibleTraceState(events: TraceEvent[], eventIndex: number) {
  const visible = events.slice(0,Math.max(0,eventIndex+1))
  return {
    events:visible,
    spawnedRays:visible.filter(event=>event.type==='spawn'),
    returnedRays:visible.filter(event=>event.type==='return'),
    pixelColor:visible.find(event=>event.type==='pixel')?.color ?? null,
  }
}
