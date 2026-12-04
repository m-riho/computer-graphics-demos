import test from 'node:test'
import assert from 'node:assert/strict'
import {slabIntersectionDetails,slabInterval,buildBVH,bvhScene,compareTraversal} from '../packages/cg-algorithms/src/raytracing-bvh.ts'
const box={min:[-1,-1,-1],max:[1,1,1]}
test('各軸の入口出口とXYZの共通区間を求める',()=>{
 const d=slabIntersectionDetails({origin:[-3,-2,-1],direction:[1,.5,.25]},box)
 assert.deepEqual(d.axes.map(a=>a.interval),[[2,4],[2,6],[0,8]])
 assert.deepEqual(d.lineInterval,[2,4]);assert.deepEqual(d.rayInterval,[2,4])
 const reverse=slabIntersectionDetails({origin:[3,2,1],direction:[-1,-.5,-.25]},box)
 assert.deepEqual(reverse.axes[0].planeTimes,[4,2]);assert.deepEqual(reverse.rayInterval,[2,4])
})
test('平行な軸は内側なら制限なし、外側なら空集合',()=>{
 const a=slabIntersectionDetails({origin:[-3,0,0],direction:[1,0,0]},box)
 assert.equal(a.axes[1].status,'parallel-inside');assert.equal(a.axes[1].planeTimes,null)
 assert.deepEqual(a.axes[1].interval,[-Infinity,Infinity]);assert.deepEqual(a.rayInterval,[2,4])
 const b=slabIntersectionDetails({origin:[-3,2,0],direction:[1,0,0]},box)
 assert.equal(b.axes[1].status,'parallel-outside');assert.equal(b.axes[1].interval,null);assert.equal(b.rayInterval,null)
})
test('空の共通区間、始点内部、後方、1点接触を区別する',()=>{
 assert.equal(slabIntersectionDetails({origin:[-3,0,0],direction:[1,1,.25]},box).lineInterval,null)
 const inside=slabIntersectionDetails({origin:[0,0,0],direction:[1,.5,.25]},box)
 assert.deepEqual(inside.lineInterval,[-1,1]);assert.deepEqual(inside.rayInterval,[0,1])
 const behind=slabIntersectionDetails({origin:[3,0,0],direction:[1,.25,.125]},box)
 assert.deepEqual(behind.lineInterval,[-4,-2]);assert.equal(behind.rayInterval,null)
 assert.deepEqual(slabInterval({origin:[-3,1,0],direction:[1,-1,0]},box),[2,2])
 assert.deepEqual(slabInterval({origin:[1,0,0],direction:[1,0,0]},box),[0,0])
})
test('ゼロ方向・不正入力を除外し、微小な非ゼロ方向は平行扱いしない',()=>{
 assert.equal(slabIntersectionDetails({origin:[0,0,0],direction:[0,0,0]},box).valid,false)
 assert.equal(slabInterval({origin:[NaN,0,0],direction:[1,0,0]},box),null)
 assert.equal(slabInterval({origin:[0,0,0],direction:[1,0,0]},{min:[1,0,0],max:[-1,1,1]}),null)
 assert.deepEqual(slabInterval({origin:[-3,0,0],direction:[1e-12,0,0]},box),[2e12,4e12])
})
test('共通関数を使うBVHの探索結果が総当たりと一致する',()=>{
 const root=buildBVH(bvhScene)
 for(let y=-4;y<=4;y+=.25){
  const d=compareTraversal({origin:[-2,y,0],direction:[1,.1,0]},bvhScene,root)
  assert.deepEqual(d.nearest,d.bruteNearest)
 }
})
