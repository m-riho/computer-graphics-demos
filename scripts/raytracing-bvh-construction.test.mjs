import test from 'node:test'
import assert from 'node:assert/strict'
import { bvhScene, buildBVH, compareTraversal } from '../packages/cg-algorithms/src/raytracing-bvh.ts'
import { buildBvhConstruction, constructionFrame } from '../packages/cg-algorithms/src/raytracing-bvh-construction.ts'

test('construction preserves every object once and every bound contains its descendants', () => {
  for (const leafSize of [1, 2, 4]) {
    const construction = buildBvhConstruction(bvhScene, { leafSize })
    const leaves = construction.nodes.filter(node => !node.children.length)
    assert.deepEqual(leaves.flatMap(node => node.objects.map(s => s.id)).sort(), bvhScene.map(s => s.id).sort())
    for (const node of construction.nodes) {
      if (!node.children.length) assert.ok(node.objects.length <= leafSize)
      for (const sphere of node.objects) for (let axis = 0; axis < 3; axis++) {
        assert.ok(node.bounds.min[axis] <= sphere.center[axis] - sphere.radius)
        assert.ok(node.bounds.max[axis] >= sphere.center[axis] + sphere.radius)
      }
      if (node.split) {
        assert.equal(node.split.left.length + node.split.right.length, node.objects.length)
        assert.ok(node.split.left.length && node.split.right.length)
      }
    }
  }
})

test('axis selection uses centroid extent; manual axis and equal-centroid rank ties are deterministic', () => {
  const spheres = [
    { id:'A', center:[0,0,0], radius:10 },
    { id:'B', center:[1,5,0], radius:.2 },
    { id:'C', center:[2,1,0], radius:.2 },
  ]
  assert.equal(buildBvhConstruction(spheres).root.split.axis, 1)
  assert.equal(buildBvhConstruction(spheres, { axisPolicy:'x' }).root.split.axis, 0)
  const equal = spheres.map(s => ({ ...s, center:[0,0,0] }))
  const first = buildBvhConstruction(equal)
  assert.deepEqual(first, buildBvhConstruction(equal))
  assert.equal(first.nodes.length, 5)
  assert.deepEqual(first.root.split.sorted.map(s => s.id), ['A','B','C'])
  assert.deepEqual(equal.map(s => s.id), ['A','B','C'])
})

test('construction events expose each real operation and replay is reversible with a clean reset', () => {
  const construction = buildBvhConstruction(bvhScene)
  assert.deepEqual(construction.events.slice(0, 4).map(e => e.stage), ['bounds','axis','median','partition'])
  assert.equal(construction.events.at(-1).stage, 'complete')
  const start = constructionFrame(construction, 0)
  assert.equal(start.nodes.length, 0)
  assert.equal(start.current, null)
  const partition = constructionFrame(construction, 4)
  assert.equal(partition.nodes.length, 3)
  assert.equal(partition.current.stage, 'partition')
  assert.deepEqual(constructionFrame(construction, 3), constructionFrame(construction, 3))
  assert.deepEqual(constructionFrame(construction, -2), start)
  const end = constructionFrame(construction, Infinity)
  assert.equal(end.nodes.length, construction.nodes.length)
  assert.equal(end.completed.length, construction.nodes.length)
  assert.deepEqual(constructionFrame(construction, 0), start)
})

test('default buildBVH traversal remains equivalent to brute force after split helper extraction', () => {
  const root = buildBVH(bvhScene)
  for (let y = -3; y <= 3; y += .2) {
    const result = compareTraversal({ origin:[-1,y,0], direction:[1,0,0] }, bvhScene, root)
    assert.deepEqual(result.nearest, result.bruteNearest)
  }
})

test('invalid inputs fail explicitly instead of constructing incomplete trees', () => {
  assert.throws(() => buildBvhConstruction([]), RangeError)
  assert.throws(() => buildBvhConstruction(bvhScene, { leafSize:0 }), RangeError)
  assert.throws(() => buildBvhConstruction(bvhScene, { leafSize:1.5 }), RangeError)
})
