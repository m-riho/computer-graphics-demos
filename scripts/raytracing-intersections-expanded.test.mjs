import test from 'node:test'
import assert from 'node:assert/strict'
import * as intersection from '../packages/cg-algorithms/src/raytracing-intersections.ts'
import { buildBVH, compareTraversal, bvhScene, slabInterval } from '../packages/cg-algorithms/src/raytracing-bvh.ts'
const close = (a,b) => assert.ok(Math.abs(a-b)<1e-9, `${a} != ${b}`)

test('editable sphere preserves nonunit direction coefficients and handles five geometric cases', () => {
  assert.equal(typeof intersection.probeSphere, 'function')
  const sphere = {center:[3,0,0], radius:1}
  const run = (origin, direction=[1,0,0]) => intersection.probeSphere({origin,direction}, sphere)
  assert.deepEqual(run([0,0,0],[2,0,0]).roots,[1,2])
  assert.equal(run([0,0,0],[2,0,0]).a,4)
  assert.equal(run([0,0,0],[2,0,0]).b,-12)
  assert.equal(run([0,0,0]).c,8)
  assert.ok(run([0,2,0]).discriminant<0)
  assert.deepEqual(run([0,1,0]).roots,[3])
  assert.equal(run([3,0,0]).nearest,1)
  assert.equal(run([5,0,0]).nearest,null)
  const moved = intersection.probeSphere({origin:[0,0,0],direction:[0,1,0]}, {center:[0,4,0],radius:2})
  assert.deepEqual(moved.roots,[2,6])
  assert.equal(run([0,0,0],[0,0,0]).valid,false)
  assert.deepEqual(run([0,0,0],[0,0,0]).roots,[])
})
test('camera changes produce primary rays through the selected fixed image-plane pixel', () => {
  const camera=[-1,0.6,0]
  const result=intersection.castPixel(10,camera)
  assert.deepEqual(result.ray.origin,camera)
  const t=(1-camera[0])/result.ray.direction[0]
  close(camera[1]+t*result.ray.direction[1],result.pixelY)
  assert.equal(result.nearest?.t,Math.min(...result.hits.filter(h=>h.t>0).map(h=>h.t)))
})
test('plane stage distinguishes outside, parallel and degenerate before barycentric classification', () => {
  assert.equal(typeof intersection.probeTriangle, 'function')
  const vertices=[[-1,-1,0],[1,-1,0],[0,1,0]]
  const run=(x,y,direction=[0,0,-1],points=vertices)=>intersection.probeTriangle({origin:[x,y,2],direction},points)
  assert.equal(run(0,0).status,'inside')
  assert.equal(run(0,-1).status,'boundary')
  assert.equal(run(-1,-1).status,'boundary')
  assert.equal(run(1,1).status,'outside')
  assert.equal(run(1,1).t,2)
  assert.equal(run(0,0,[1,0,0]).status,'parallel')
  assert.equal(run(0,0,[0,0,1]).status,'behind')
  assert.equal(run(0,0,[0,0,-1],[[0,0,0],[1,0,0],[2,0,0]]).status,'degenerate')
  const tilted=run(0,0,[0,0,-1],[[-1,-1,-1],[1,-1,-1],[0,1,1]])
  close(tilted.t,2)
  close(tilted.weights.reduce((a,b)=>a+b),1)
  assert.equal(tilted.hit,true)
})
test('BVH events are reproducible and a missed branch skips every descendant', () => {
  const root=buildBVH(bvhScene)
  const result=compareTraversal({origin:[-1,1.4,0],direction:[1,0,0]},bvhScene,root)
  assert.ok(Array.isArray(result.events))
  assert.equal(result.events.filter(e=>e.kind==='box').length,result.boxTests)
  assert.equal(result.events.filter(e=>e.kind==='primitive').length,result.primitiveTests)
  const missed=compareTraversal({origin:[-1,9,0],direction:[1,0,0]},bvhScene,root)
  assert.equal(missed.events[0].kind,'box')
  assert.equal(missed.events[0].passed,false)
  assert.equal(missed.events[1].kind,'skip')
  assert.equal(missed.events[1].skippedPrimitives,8)
  assert.equal(missed.events[1].skippedNodes.length,14)
  assert.deepEqual(result.events,compareTraversal({origin:[-1,1.4,0],direction:[1,0,0]},bvhScene,root).events)
})
test('edited scene and diagonal rays retain brute-force nearest intersection', () => {
  const scene=bvhScene.map((s,i)=>({...s,center:[s.center[0]+i*.04,s.center[1]-.2,0]}))
  const root=buildBVH(scene)
  for(let angle=-.5;angle<=.5;angle+=.05){
    const result=compareTraversal({origin:[0,0,0],direction:[Math.cos(angle),Math.sin(angle),0]},scene,root)
    assert.deepEqual(result.nearest,result.bruteNearest)
  }
})
test('slab includes tangency and inside starts, rejects parallel-outside and zero ray', () => {
  const box={min:[-1,-1,-1],max:[1,1,1]}
  const run=(origin,direction)=>slabInterval({origin,direction},box)
  assert.deepEqual(run([0,0,0],[1,0,0]),[0,1])
  assert.deepEqual(run([-2,1,0],[1,0,0]),[1,3])
  assert.deepEqual(run([-2,0,0],[1,1,0]),[1,1])
  assert.equal(run([-2,2,0],[1,0,0]),null)
  assert.equal(run([0,0,0],[0,0,0]),null)
})
