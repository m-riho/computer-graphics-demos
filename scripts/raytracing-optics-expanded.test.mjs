import test from 'node:test'
import assert from 'node:assert/strict'
import * as optics from '../packages/cg-algorithms/src/raytracing-optics.ts'
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-10)
test('moving the normal preserves tangent and flips normal components',()=>{
  assert.equal(typeof optics.reflectionComponents,'function')
  for(const angle of [0,20,45,80]){
    const n=[Math.sin(angle*Math.PI/180),Math.cos(angle*Math.PI/180),0]
    const d=[.6,-.8,0]
    const r=optics.reflectionComponents(d,n)
    close(Math.hypot(...r.reflected),1)
    for(let c=0;c<3;c++)close(r.reflected[c],r.tangent[c]-r.normal[c])
  }
})
test('Schlick comparison treats equal IOR and TIR explicitly',()=>{
  assert.equal(typeof optics.compareFresnel,'function')
  close(optics.compareFresnel(0,1,1.5).schlick,.04)
  close(optics.compareFresnel(70,1,1).schlick,0)
  close(optics.compareFresnel(50,1.5,1).physical,1)
  assert.ok(optics.compareFresnel(50,1.5,1).schlick<1)
})
