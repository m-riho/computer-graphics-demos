import test from 'node:test'
import assert from 'node:assert/strict'
import { createProcessScene, processPresetRay, traceRay, tracePixel, renderProcessImage, nearestSceneHit, evaluateRayPrediction, getVisibleTraceState } from '../packages/cg-algorithms/src/raytracing-process.ts'

test('default primary ray hits the finite mirror and predicts reflection before spawning it', () => {
  const scene = createProcessScene()
  const result = traceRay(scene, processPresetRay(scene, 'mirror'), {maxDepth:2})
  const index = result.events.findIndex(event => event.type === 'predict')
  const event = result.events[index]
  assert.equal(event.hit.object.material.kind, 'mirror')
  assert.deepEqual(event.children.map(child => child.kind), ['shadow','reflection'])
  assert.equal(getVisibleTraceState(result.events,index).spawnedRays.length, 1)
  assert.equal(getVisibleTraceState(result.events,index).pixelColor, null)
  assert.ok(evaluateRayPrediction(event.children,['reflection','shadow']))
  assert.ok(!evaluateRayPrediction(event.children,['reflection']))
  const spawn = result.events.slice(index+1).find(event => event.type==='spawn')
  assert.equal(spawn.parentId,event.rayId)
})

test('depth zero makes no additional rays and uses bounded ambient terminal color', () => {
  const scene = createProcessScene()
  const result = traceRay(scene,processPresetRay(scene,'mirror'),{maxDepth:0})
  assert.equal(result.events.filter(event=>event.type==='spawn').length,1)
  const prediction=result.events.find(event=>event.type==='predict')
  assert.deepEqual(prediction.children,[])
  assert.ok(evaluateRayPrediction(prediction.children,['none']))
  assert.ok(prediction.terminal)
  assert.ok(result.color.every(channel=>channel>=0 && channel<=1))
})

test('glass predicts reflection and refraction; internal grazing ray predicts reflection only', () => {
  for (const preset of ['glass','tir']) {
    const scene=createProcessScene(preset)
    const result=traceRay(scene,processPresetRay(scene,preset),{maxDepth:2})
    const event=result.events.find(event=>event.type==='predict')
    assert.equal(event.hit.object.material.kind,'glass')
    assert.equal(event.totalInternalReflection,preset==='tir')
    assert.deepEqual(event.children.map(child=>child.kind),preset==='tir'?['reflection']:['reflection','refraction'])
    assert.ok(Math.abs(event.weights.local+event.weights.reflection+event.weights.refraction-1)<1e-12)
    assert.ok(!result.events.some(event=>event.type==='spawn' && event.depth>2))
  }
})

test('shadow preset has a blocked finite shadow segment', () => {
  const scene=createProcessScene('shadow')
  const result=traceRay(scene,processPresetRay(scene,'shadow'),{maxDepth:2})
  assert.equal(result.events.find(event=>event.type==='hit').hit.object.material.kind,'diffuse')
  assert.ok(result.events.some(event=>event.type==='shadow' && event.blocked))
})

test('nearest hit ignores geometry outside the finite ray segment and rectangle extent', () => {
  const scene=createProcessScene()
  const material={kind:'diffuse',color:[1,1,1],reflectivity:0,ior:1}
  scene.objects=[{kind:'sphere',id:'beyond',center:[0,0,6],radius:1,material}]
  const ray={origin:[0,0,0],direction:[0,0,1]}
  assert.equal(nearestSceneHit(scene,ray,1e-4,4),null)
  assert.equal(nearestSceneHit(scene,ray).t,5)
  scene.objects=[{kind:'rectangle',id:'mirror',center:[0,0,3],normal:[0,0,-1],uAxis:[1,0,0],halfWidth:1,halfHeight:1,material}]
  assert.equal(nearestSceneHit(scene,{origin:[2,0,0],direction:[0,0,1]}),null)
  assert.equal(nearestSceneHit(scene,ray).t,3)
})

test('D11 full frame and D12 individual pixel have identical linear colors and display bytes', () => {
  const scene=createProcessScene('glass')
  for (const maxDepth of [0,1,2,4]) {
    const image=renderProcessImage(scene,8,6,{maxDepth})
    for (const [x,y] of [[0,0],[4,3],[7,5]]) {
      const trace=tracePixel(scene,x,y,8,6,{maxDepth})
      assert.deepEqual(trace.color,image.colors[y*8+x])
      const final=trace.events.at(-1)
      assert.equal(final.type,'pixel')
      assert.deepEqual(getVisibleTraceState(trace.events,trace.events.length-1).pixelColor,trace.color)
      assert.equal(getVisibleTraceState(trace.events,trace.events.length-2).pixelColor,null)
      trace.color.forEach((channel,c)=>assert.equal(image.pixels[4*(y*8+x)+c],Math.round(255*Math.min(1,Math.max(0,channel))**(1/2.2))))
    }
  }
})

test('returned contributions add up and every child returns before its parent', () => {
  const scene=createProcessScene('glass')
  const {events}=traceRay(scene,processPresetRay(scene,'glass'),{maxDepth:4})
  for (const event of events.filter(event=>event.type==='return')) {
    for(let c=0;c<3;c++) assert.ok(Math.abs(event.color[c]-event.contributions.local[c]-event.contributions.reflection[c]-event.contributions.refraction[c])<1e-12)
    for(const child of events.filter(child=>child.type==='spawn' && child.parentId===event.rayId && child.kind!=='shadow')) {
      assert.ok(events.findIndex(returned=>returned.type==='return' && returned.rayId===child.rayId)<events.indexOf(event))
    }
  }
})
