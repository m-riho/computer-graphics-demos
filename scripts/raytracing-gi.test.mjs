import test from 'node:test'
import assert from 'node:assert/strict'
import {createGIScene,estimateGIPixel,renderGIComparison} from '../packages/cg-algorithms/src/raytracing-gi.ts'

function emptyLitFloor() {
  const scene=createGIScene()
  scene.objects=[{kind:'rectangle',id:'floor',center:[0,0,0],normal:[0,1,0],uAxis:[1,0,0],halfWidth:100,halfHeight:100,
    material:{kind:'diffuse',color:[0.5,0.25,0.75],reflectivity:0,ior:1}}]
  scene.camera={position:[0,2,0],target:[0,0,0],up:[0,0,-1],fov:40}
  scene.light={position:[0,4,0],color:[1,1,1]}
  scene.background=[0.2,0.4,0.6]
  return scene
}

test('cosine-weighted diffuse bounce gives albedo times constant background radiance',()=>{
  const result=estimateGIPixel(emptyLitFloor(),0,0,1,1,{samples:16,recordPaths:true})
  const close=(a,b)=>a.forEach((value,i)=>assert.ok(Math.abs(value-b[i])<1e-12))
  close(result.direct,[0.5,0.25,0.75])
  close(result.specular,result.direct)
  close(result.indirect,[0.1,0.1,0.45])
  close(result.global,[0.6,0.35,1.2])
  assert.ok(result.standardError<1e-12)
  assert.equal(result.paths.filter(path=>path.kind==='indirect').length,16)
  assert.ok(result.paths.filter(path=>path.kind==='indirect').every(path=>path.to[1]>path.from[1]))
})

test('sampling is reproducible, single sample has unknown error, misses have no indirect path',()=>{
  const scene=createGIScene()
  assert.deepEqual(estimateGIPixel(scene,12,18,32,24,{samples:4,seed:23,recordPaths:true}),estimateGIPixel(scene,12,18,32,24,{samples:4,seed:23,recordPaths:true}))
  assert.equal(estimateGIPixel(emptyLitFloor(),0,0,1,1,{samples:1}).standardError,null)
  scene.objects=[]
  const result=estimateGIPixel(scene,0,0,1,1,{samples:4,recordPaths:true})
  assert.deepEqual(result.global,scene.background)
  assert.deepEqual(result.indirect,[0,0,0])
  assert.equal(result.sampleCount,0)
  assert.ok(result.paths.every(path=>path.kind!=='indirect'))
})

test('recorded primary and shadow segments end at the CPU surface and light',()=>{
  const result=estimateGIPixel(emptyLitFloor(),0,0,1,1,{samples:4,recordPaths:true})
  const primary=result.paths.find(path=>path.kind==='primary')
  assert.deepEqual(primary.from,[0,2,0])
  assert.deepEqual(primary.to,[0,0,0])
  const shadow=result.paths.find(path=>path.kind==='shadow')
  assert.deepEqual(shadow.to,[0,4,0])
  assert.equal(shadow.blocked,false)
})

test('all comparison images use the same fixed display transform',()=>{
  const image=renderGIComparison(emptyLitFloor(),1,1,{samples:4})
  const encode=values=>values.map(value=>Math.round(255*Math.min(1,value)**(1/2.2)))
  assert.deepEqual([...image.direct],[...encode([.5,.25,.75]),255])
  assert.deepEqual([...image.specular],[...image.direct])
  assert.deepEqual([...image.global],[...encode([.6,.35,1.2]),255])
})
