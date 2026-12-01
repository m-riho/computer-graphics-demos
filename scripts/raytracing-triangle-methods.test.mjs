import test from 'node:test'
import assert from 'node:assert/strict'
import * as rays from '../packages/cg-algorithms/src/visibility-rays.ts'
import * as triangle from '../packages/cg-algorithms/src/raytracing-intersections.ts'
const vertices=[[-1,-1,0],[1,-1,0],[0,1,0]]
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,`${a} != ${b}`)
test('cross products classify each edge, vertices, outside and off-plane points',()=>{
 assert.equal(typeof triangle.triangleEdgeTest,'function')
 for(const [p,status] of [[[0,0,0],'inside'],[[0,-1,0],'boundary'],[[-1,-1,0],'boundary'],[[1,1,0],'outside'],[[0,0,.2],'off-plane']]){
  const result=triangle.triangleEdgeTest(p,vertices)
  assert.equal(result.status,status)
  assert.equal(result.inside,['inside','boundary'].includes(status))
 }
 const inside=triangle.triangleEdgeTest([0,0,0],vertices)
 assert.ok(inside.edges.every(e=>e.value>0))
 assert.ok(triangle.triangleEdgeTest([1,1,0],vertices).edges.some(e=>e.value<0))
})
test('edge classification is winding independent and works on tilted planes',()=>{
 const p=[0,0,0]
 for(const v of [vertices,[vertices[0],vertices[2],vertices[1]]])assert.equal(triangle.triangleEdgeTest(p,v).status,'inside')
 const tilt=([x,y,z])=>[x,y*.6-z*.8,y*.8+z*.6]
 assert.equal(triangle.triangleEdgeTest(tilt(p),vertices.map(tilt)).status,'inside')
 assert.equal(triangle.triangleEdgeTest([0,0,0],[[-1,0,0],[0,0,0],[1,0,0]]).status,'degenerate')
})
test('MT intermediate products yield the same intersection as the existing shared API',()=>{
 assert.equal(typeof rays.triangleIntersectionDetails,'function')
 const ray={origin:[0,0,2],direction:[0,0,-2]}
 const result=rays.triangleIntersectionDetails(ray,vertices)
 near(result.determinant,8);near(result.u,.25);near(result.v,.5);near(result.t,1)
 near(result.tNumerator/result.determinant,result.t)
 assert.deepEqual(rays.triangleIntersection(ray,vertices),{t:result.t,weights:result.weights,onBoundary:false})
})
test('MT retains diagnostic values on misses and rejects parallel/degenerate/zero direction',()=>{
 for(const [origin,direction,status] of [[[1,1,2],[0,0,-1],'outside'],[[0,-1,2],[0,0,-1],'boundary'],[[-1,-1,2],[0,0,-1],'boundary'],[[0,0,2],[0,0,1],'behind'],[[0,0,2],[1,0,0],'parallel'],[[0,0,2],[0,0,0],'invalid']]){
  assert.equal(rays.triangleIntersectionDetails({origin,direction},vertices).status,status)
 }
 assert.equal(rays.triangleIntersectionDetails({origin:[0,0,2],direction:[0,0,-1]},[[-1,0,0],[0,0,0],[1,0,0]]).status,'degenerate')
})
test('edge signs and MT barycentric decision agree across a grid and both windings',()=>{
 for(const v of [vertices,[vertices[0],vertices[2],vertices[1]]])for(let x=-1.5;x<=1.5;x+=.125)for(let y=-1.5;y<=1.5;y+=.125){
  const edge=triangle.triangleEdgeTest([x,y,0],v)
  const mt=rays.triangleIntersectionDetails({origin:[x,y,2],direction:[0,0,-1]},v)
  assert.equal(mt.hit,edge.inside)
 }
})
