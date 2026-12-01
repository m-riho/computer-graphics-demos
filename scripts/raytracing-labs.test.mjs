import test from 'node:test'
import assert from 'node:assert/strict'
import { emitterVisibility, shadowSegment, makeShadowMap, compareShadow } from '../packages/cg-algorithms/src/raytracing-shadows.ts'
import { sphereProbe, triangleProbe, castPixel } from '../packages/cg-algorithms/src/raytracing-intersections.ts'
import { slabInterval, buildBVH, compareTraversal, bvhScene } from '../packages/cg-algorithms/src/raytracing-bvh.ts'
import { interfaceDirections } from '../packages/cg-algorithms/src/raytracing-optics.ts'
import { renderMirrors } from '../packages/cg-algorithms/src/raytracing-recursive.ts'

const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} ≠ ${expected}`)
const ray = (origin, direction) => ({origin, direction})
test('発光面の中央・一端・全体が隠れる受光点と点光源極限', () => {
  // 高さ4に幅2の光源、高さ2に幅2の遮蔽物。受光点 x=2 では右半分だけ見える。
  for (const [x, fraction] of [[0,0],[2,0.5],[4,1]]) {
    close(emitterVisibility(x, 0, 2, 2, 32).fraction, fraction)
  }
  close(emitterVisibility(1, 0, 0, 2, 32).fraction, 0)
  close(emitterVisibility(3, 0, 0, 2, 32).fraction, 1)
})
test('点光源の前・光源面上・光源の後ろ・始点接触を区別', () => {
  const run = y => shadowSegment([0,0,0], [0,4,0], {center:[0,y,0], radius:0.5})
  assert.equal(run(2).blocked, true)
  assert.equal(run(4.5).blocked, false)
  assert.equal(run(6).blocked, false)
  assert.equal(run(-0.5).blocked, false)
})
test('可視部分が標本点の間にある半影も、幅の比から識別できる', () => {
  const edge = emitterVisibility(0.1,0,4,2,16)
  assert.equal(edge.visible,0)
  close(edge.exactFraction,0.025)
  close(emitterVisibility(0,0,4,2,16).exactFraction,0)
  close(emitterVisibility(4,0,4,2,16).exactFraction,1)
  close(emitterVisibility(1,0,0,2,16).exactFraction,0)
  close(emitterVisibility(3,0,0,2,16).exactFraction,1)
  // 遮蔽物が発光区間の端に一点で触れる場合、見える「長さ」の割合はちょうど1。
  assert.equal(emitterVisibility(-5,-0.2,3.2,2.5,16).exactFraction,1)
  assert.equal(emitterVisibility(-1.8,1.5,0.2,1,16).exactFraction,0)
  assert.equal(emitterVisibility(-2.4,1.2,4,1,16).exactFraction,1)
  const touchingPoint = emitterVisibility(-1.6,0.8,0,1,16)
  assert.equal(touchingPoint.exactFraction,0)
  assert.equal(touchingPoint.visible,0)
})
test('深度比較とbiasの向き、同じ深度なら明', () => {
  const map = makeShadowMap(8)
  const dark = compareShadow(map, 0, 0)
  assert.ok(dark.depth > dark.stored)
  assert.equal(dark.shadow, true)
  assert.equal(compareShadow(map, 0, dark.depth - dark.stored).shadow, false)
  assert.equal(compareShadow(map, map[0].x, 0).shadow, false)
})
test('球の二根・接線・内部始点・背後・交差なし', () => {
  for (const [x,y,count,nearest] of [[0,0,2,2],[0,1,1,3],[3,0,2,1],[5,0,2,null],[0,2,0,null]]) {
    const result = sphereProbe(x,y,1)
    assert.equal(result.roots.length,count)
    assert.equal(result.nearest,nearest)
  }
})
test('三角形の辺・頂点・外部・平行・背後', () => {
  for (const [x,y,hit] of [[0,0,true],[-1,-1,true],[0,-1,true],[1,1,false]]) {
    const result = triangleProbe(x,y)
    assert.equal(result.hit,hit)
    close(result.weights.reduce((a,b)=>a+b,0),1)
  }
  assert.equal(triangleProbe(0,0,[1,0,0]).hit,false)
  assert.equal(triangleProbe(0,0,[0,0,1]).hit,false)
})
test('小数の始点と半径でも接線は重根、境界の内外は別に判定', () => {
  for (const [ox,radius] of [[-0.9,1],[-1,0.7],[3.1,1.8]]) {
    const tangent = sphereProbe(ox,radius,radius)
    assert.equal(tangent.discriminant,0)
    assert.equal(tangent.roots.length,1)
    close(tangent.roots[0],3-ox)
    assert.equal(sphereProbe(ox,radius+1e-12,radius).roots.length,0)
    assert.equal(sphereProbe(ox,radius-1e-12,radius).roots.length,2)
  }
})
test('画素を変えると最近球と背景を選択できる', () => {
  const ids = new Set(Array.from({length:21}, (_,i)=>castPixel(i).nearest?.id ?? '空'))
  assert.ok(ids.size >= 3)
  assert.ok(ids.has('空'))
})
test('Slabの平行・内部・接触・背後', () => {
  const box = {min:[-1,-1,-1],max:[1,1,1]}
  assert.deepEqual(slabInterval(ray([0,0,0],[1,0,0]),box),[0,1])
  assert.deepEqual(slabInterval(ray([-2,1,0],[1,0,0]),box),[1,3])
  assert.equal(slabInterval(ray([-2,2,0],[1,0,0]),box),null)
  assert.equal(slabInterval(ray([2,0,0],[1,0,0]),box),null)
})
test('BVH枝刈りと総当たりが同じ最近交点を返す', () => {
  const root = buildBVH(bvhScene)
  for(let y=-4;y<=4;y+=0.125){
    const result=compareTraversal(ray([-1,y,0],[1,0,0]),bvhScene,root)
    assert.deepEqual(result.nearest,result.bruteNearest)
    assert.ok(result.primitiveTests<=bvhScene.length)
  }
  const miss=compareTraversal(ray([-1,4,0],[1,0,0]),bvhScene,root)
  assert.equal(miss.primitiveTests,0)
  assert.equal(miss.boxTests,1)
})
test('Snell、法線入射の反射率、全反射', () => {
  const straight=interfaceDirections(0,1,1.5)
  close(straight.reflectance,0.04)
  close(straight.refracted[1],-1)
  const angled=interfaceDirections(30,1,1.5)
  close(angled.reflected[0],0.5)
  close(angled.refracted[0],1/3)
  const tir=interfaceDirections(50,1.5,1)
  assert.equal(tir.refracted,null)
  close(tir.reflectance,1)
})
test('臨界角ちょうどでは屈折方向が界面に沿う', () => {
  const angle = Math.asin(1/1.5)*180/Math.PI
  const atCritical = interfaceDirections(angle,1.5,1)
  close(atCritical.transmittedAngle,90)
  close(atCritical.refracted[0],1)
  close(atCritical.refracted[1],0)
  close(atCritical.reflectance,1)
  assert.equal(interfaceDirections(angle+0.001,1.5,1).refracted,null)
})
test('再帰深さ0/1/2/4で実画像と追跡回数が変化する', () => {
  const images=[0,1,2,4].map(depth=>renderMirrors(64,40,depth))
  assert.equal(images[0].rays,64*40)
  for(let i=1;i<images.length;i++){
    assert.ok(images[i].rays>images[i-1].rays)
    assert.notDeepEqual(images[i].pixels,images[i-1].pixels)
  }
})
