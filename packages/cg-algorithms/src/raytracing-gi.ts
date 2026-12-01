import type { Vec3 } from './matrix4.ts'
import { seededRandom } from './natural-modeling.ts'
import { cross, dot, pointOnRay, unit, type Ray } from './visibility-rays.ts'
import { createProcessScene, generateProcessRay, nearestSceneHit, traceRay, type ProcessScene, type TraceEvent } from './raytracing-process.ts'

export interface GIOptions { samples?: number; seed?: number; recordPaths?: boolean }
export interface GIPath {
  kind: 'primary' | 'shadow' | 'reflection' | 'refraction' | 'indirect'
  stage: 'direct' | 'specular' | 'indirect'
  from: Vec3
  to: Vec3
  blocked?: boolean
  escaped?: boolean
  sample?: number
}
export interface GIPixel {
  direct: Vec3
  specular: Vec3
  indirect: Vec3
  global: Vec3
  standardError: number | null
  sampleCount: number
  paths: GIPath[]
}

/** 三つの比較で共通のシーン。間接光と環境光定数を二重計上しないよう ambient=0。 */
export function createGIScene(): ProcessScene {
  const scene = createProcessScene()
  scene.ambient = 0
  scene.camera.position = [0,2.7,6]
  scene.camera.target = [0,0.85,0]
  return scene
}

function pathEvents(scene: ProcessScene, events: TraceEvent[], stage: GIPath['stage'], sample?: number): GIPath[] {
  return events.filter(event=>event.type==='spawn').map(event=>{
    const arrival = events.find(other=>other.rayId===event.rayId && (other.type==='hit' || other.type==='shadow'))
    const escaped = event.kind !== 'shadow' && !arrival?.hit
    return {
      kind:stage==='indirect' && event.kind==='primary' ? 'indirect' : event.kind,
      stage,from:event.ray.origin,
      // 背景到達には有限の交点がない。図の外向き線分として長さ5で打ち切る。
      to:arrival?.hit?.point ?? (event.kind==='shadow' ? scene.light.position : pointOnRay(event.ray,5)),
      blocked:arrival?.blocked,escaped,sample,
    }
  })
}

/** 余弦重み付き半球標本。PDF=cos(theta)/pi なので Lambert 項の重みは反射率になる。 */
function cosineHemisphere(normal: Vec3, random: () => number): Vec3 {
  const radius = Math.sqrt(random())
  const azimuth = 2*Math.PI*random()
  const helper: Vec3 = Math.abs(normal[1]) < 0.9 ? [0,1,0] : [1,0,0]
  const tangent = unit(cross(helper,normal))
  const bitangent = cross(normal,tangent)
  const x = radius*Math.cos(azimuth)
  const y = radius*Math.sin(azimuth)
  const z = Math.sqrt(Math.max(0,1-radius*radius))
  return unit([0,1,2].map(axis=>x*tangent[axis]+y*bitangent[axis]+z*normal[axis]) as Vec3)
}

/** 主レイが最初に当たる拡散面から1回だけ半球を標本化する近似。完全なGIではない。 */
export function estimateGIPixel(scene: ProcessScene, x: number, y: number, width: number, height: number, options: GIOptions = {}): GIPixel {
  const ray = generateProcessRay(scene,x,y,width,height)
  const recording = options.recordPaths === true
  const direct = traceRay(scene,ray,{maxDepth:2,reflection:false,refraction:false,recordEvents:recording})
  const specular = traceRay(scene,ray,{maxDepth:2,recordEvents:recording})
  const paths = recording ? [...pathEvents(scene,direct.events,'direct'),...pathEvents(scene,specular.events,'specular')] : []
  const hit = nearestSceneHit(scene,ray)
  const indirect: Vec3 = [0,0,0]
  let standardError: number | null = 0
  let sampleCount = 0
  if (hit?.object.material.kind === 'diffuse') {
    sampleCount = Math.max(1,Math.min(64,Math.floor(options.samples ?? 4)))
    // 画素ごとに独立した、標本数を変えても先頭が変わらない乱数列を用意する。
    const random = seededRandom(((options.seed ?? 20261204) ^ Math.imul(y*width+x+1,2654435761)) >>> 0)
    const luminances: number[] = []
    for (let sample=0;sample<sampleCount;sample++) {
      const direction = cosineHemisphere(hit.normal,random)
      const origin = hit.point.map((coordinate,axis)=>coordinate+1e-4*hit.normal[axis]) as Vec3
      const secondary: Ray = {origin,direction}
      const incoming = traceRay(scene,secondary,{maxDepth:2,recordEvents:recording})
      const contribution = incoming.color.map((channel,axis)=>channel*hit.object.material.color[axis]) as Vec3
      for (let channel=0;channel<3;channel++) indirect[channel] += contribution[channel]/sampleCount
      luminances.push(dot(contribution,[0.2126,0.7152,0.0722]))
      if (recording) paths.push(...pathEvents(scene,incoming.events,'indirect',sample))
    }
    if (sampleCount === 1) standardError = null
    else {
      const mean = luminances.reduce((sum,value)=>sum+value,0)/sampleCount
      const squaredDeviations = luminances.reduce((sum,value)=>sum+(value-mean)**2,0)
      standardError = Math.sqrt(squaredDeviations/(sampleCount*(sampleCount-1)))
    }
  }
  return {direct:direct.color,specular:specular.color,indirect,
    global:specular.color.map((channel,axis)=>channel+indirect[axis]) as Vec3,
    standardError,sampleCount,paths}
}

/** 露出1・同じガンマ変換で比較する。画素ごとの自動露出や正規化は行わない。 */
export function renderGIComparison(scene: ProcessScene, width: number, height: number, options: GIOptions = {}) {
  const direct = new Uint8ClampedArray(width*height*4)
  const specular = new Uint8ClampedArray(width*height*4)
  const global = new Uint8ClampedArray(width*height*4)
  let errorSum = 0
  let errorPixels = 0
  let sampleCount = 0
  for (let y=0;y<height;y++) for (let x=0;x<width;x++) {
    const result = estimateGIPixel(scene,x,y,width,height,{...options,recordPaths:false})
    sampleCount += result.sampleCount
    if (result.sampleCount > 0 && result.standardError !== null) {errorSum += result.standardError;errorPixels++}
    const index = 4*(y*width+x)
    for (const [pixels,color] of [[direct,result.direct],[specular,result.specular],[global,result.global]] as const) {
      for (let channel=0;channel<3;channel++) pixels[index+channel] = Math.round(255*Math.max(0,Math.min(1,color[channel]))**(1/2.2))
      pixels[index+3] = 255
    }
  }
  return {width,height,direct,specular,global,samples:options.samples ?? 4,sampleCount,
    meanStandardError:errorPixels>0 ? errorSum/errorPixels : null}
}
