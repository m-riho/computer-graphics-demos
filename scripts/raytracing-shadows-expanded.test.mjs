import test from 'node:test'
import assert from 'node:assert/strict'
import { emitterVisibility, shadowSegment } from '../packages/cg-algorithms/src/raytracing-shadows.ts'
import * as models from '../packages/cg-algorithms/src/raytracing-shadows.ts'

const close = (actual, expected) => assert.ok(Math.abs(actual-expected)<1e-8, `${actual} ≠ ${expected}`)

test('D02: wider lights and higher blockers enlarge the geometrical penumbra', () => {
  const fraction = (x, width, height) => emitterVisibility(x,0,width,height,128).fraction
  close(fraction(0,2,2),0)
  close(fraction(2,2,2),0.5)
  close(fraction(4,2,2),1)
  close(fraction(3,0,2),1)
  assert.ok(fraction(3,4,2)>0 && fraction(3,4,2)<1)
  close(fraction(3,2,1),1)
  assert.ok(fraction(3,2,3)>0 && fraction(3,2,3)<1)
})

test('D03: positive lower bound rejects a near-surface intersection', () => {
  const sphere = {center:[0,0.015,0],radius:0.005}
  assert.equal(shadowSegment([0,0,0],[0,4,0],sphere).blocked,true)
  assert.equal(shadowSegment([0,0,0],[0,4,0],sphere,{mode:'t-min',epsilon:0.03}).blocked,false)
})

test('D03: normal offset recomputes both unit direction and finite distance', () => {
  const result = shadowSegment([0,0,0],[3,4,0],{center:[3,6,0],radius:0.2},{mode:'normal-offset',epsilon:1,normal:[0,1,0]})
  assert.deepEqual(result.ray.origin,[0,1,0])
  close(result.distance,Math.sqrt(18))
  close(result.ray.direction[0],Math.SQRT1_2)
  close(result.ray.direction[1],Math.SQRT1_2)
  assert.equal(result.blocked,false)
  const near = shadowSegment([0,0,0],[0,4,0],{center:[0,2,0],radius:0.5},{mode:'normal-offset',epsilon:0.1,normal:[0,1,0]})
  assert.equal(near.blocked,true)
  const beyond = shadowSegment([0,0,0],[0,4,0],{center:[0,5,0],radius:0.5},{mode:'normal-offset',epsilon:0.1,normal:[0,1,0]})
  assert.equal(beyond.blocked,false)
})

test('D03: beyond-light preset keeps the entire sphere past short and oblique light segments', () => {
  assert.equal(typeof models.sphereBeyondLight,'function')
  const short=models.sphereBeyondLight([-2,0,0],[-2,1,0],0.55)
  close(short.center[1],1.65)
  const shortResult=shadowSegment([-2,0,0],[-2,1,0],short)
  close(shortResult.intersections[0].t,1.1)
  assert.equal(shortResult.blocked,false)
  for(const px of [-4,-2,4]) for(const qx of [-4,-2,4]) for(const qy of [1,5]) {
    for(const mode of ['t-min','normal-offset']) for(const epsilon of [0,0.4]) {
      const point=[px,0,0], light=[qx,qy,0]
      const origin=mode==='normal-offset'?[px,epsilon,0]:point
      const sphere=models.sphereBeyondLight(origin,light,0.55)
      const result=shadowSegment(point,light,sphere,{mode,epsilon,normal:[0,1,0]})
      assert.equal(result.blocked,false)
      assert.equal(result.intersections.length,2)
      assert.ok(result.intersections.every(hit=>hit.t>result.distance))
    }
  }
})

test('D03: a short segment wholly inside an opaque sphere is blocked without an in-range root', () => {
  const sphere={center:[-2,0.5,0],radius:0.55}
  const result=shadowSegment([-2,0,0],[-2,1,0],sphere,{mode:'t-min',epsilon:0.02})
  assert.equal(result.intersections.some(hit=>hit.blocks),false)
  assert.equal(result.startsInside,true)
  assert.equal(result.blocked,true)
})

test('D03: strict interior is checked at the actual offset origin; surface departure stays unblocked', () => {
  const sphere={center:[0,0,0],radius:1}
  const outgoing=shadowSegment([0,1,0],[0,3,0],sphere)
  assert.equal(outgoing.startsInside,false)
  assert.equal(outgoing.blocked,false)
  // The original point is strictly inside; its normal offset reaches the surface.
  const movedOut=shadowSegment([0,0.9,0],[0,3,0],sphere,{mode:'normal-offset',epsilon:0.1,normal:[0,1,0]})
  assert.equal(movedOut.startsInside,false)
  assert.equal(movedOut.blocked,false)
  // An inward offset moves the actual origin into the opaque volume.
  const movedIn=shadowSegment([0,1,0],[0,0.5,0],sphere,{mode:'normal-offset',epsilon:0.1,normal:[0,-1,0]})
  assert.equal(movedIn.startsInside,true)
  assert.equal(movedIn.blocked,true)
})

test('D01: all source types trace visibility; spot outside cone differs from occlusion', () => {
  assert.equal(typeof models.lightVisibility,'function')
  const options = {kind:'point',lightX:0,width:2,angle:0,halfAngle:15,blockerHeight:2,count:32}
  assert.equal(models.lightVisibility(0,options).status,'umbra')
  assert.equal(models.lightVisibility(3,options).status,'lit')
  assert.equal(models.lightVisibility(0,{...options,kind:'spot'}).status,'umbra')
  assert.equal(models.lightVisibility(3,{...options,kind:'spot'}).status,'outside-cone')
  close(models.lightVisibility(2,{...options,kind:'area'}).fraction,0.5)
  assert.equal(models.lightVisibility(0,{...options,kind:'directional'}).status,'umbra')
  assert.equal(models.lightVisibility(0,{...options,kind:'directional',angle:45}).status,'lit')
})

test('D01: rectangular area sources integrate visible samples in both dimensions', () => {
  const options = {kind:'area',lightX:0,width:2,depth:2,angle:0,halfAngle:15,blockerHeight:2,count:36}
  close(models.lightVisibility(0,options).fraction,0)
  const wide = models.lightVisibility(0,{...options,depth:6})
  close(wide.fraction,1/3)
  close(wide.exactFraction,1/3)
  assert.equal(wide.status,'penumbra')
})

test('D04: CPU light-view map stores front sphere depth and projects receiver behind it', () => {
  assert.equal(typeof models.buildDepthMap,'function')
  const map = models.buildDepthMap(31,0)
  const center = map.depths[15*31+15]
  // Origin (0,7,0), sphere top y=sqrt(1+0.18²)+1.
  close(center,6-Math.sqrt(1+0.18**2))
  const comparison = models.sampleDepthMap(map,[0,0,0],0,0)
  close(comparison.depth,7)
  close(comparison.visibility,0)
  close(models.sampleDepthMap(map,[0,0,0],3,0).visibility,1)
  assert.notDeepEqual(models.buildDepthMap(31,25).depths,map.depths)
})

test('D04: PCF averages comparison outcomes, never raw depth values', () => {
  assert.equal(typeof models.buildDepthMap,'function')
  const map = models.buildDepthMap(3,0)
  // Compare d=7 against six depth=8 (lit) and three depth=2 (shadow).
  map.depths.set([2,8,8,2,8,8,2,8,8])
  const result = models.sampleDepthMap(map,[0,0,0],0,1)
  close(result.visibility,2/3)
  assert.equal(result.taps.length,9)
  close(models.sampleDepthMap(map,[0,0,0],0,0).visibility,1)
})

test('D04: camera image responds to bias and light view using the actual map', () => {
  assert.equal(typeof models.renderShadowCamera,'function')
  const map = models.buildDepthMap(24,25)
  const shadow = models.renderShadowCamera(map,48,36,0.025,0)
  const light = models.renderShadowCamera(map,48,36,3,0)
  assert.equal(shadow.pixels.length,48*36*4)
  assert.notDeepEqual(shadow.pixels,light.pixels)
  assert.ok(shadow.shadowedPixels>0)
  assert.ok(light.shadowedPixels<shadow.shadowedPixels)
})
