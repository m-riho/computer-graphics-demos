import test from 'node:test'
import assert from 'node:assert/strict'
import { raytracingCatalog } from '../components/raytracing/catalog.ts'
test('87ページ対応の16項目と重点6項目を固定IDで登録する',()=>{
 assert.deepEqual(raytracingCatalog.map(d=>d.number),Array.from({length:16},(_,i)=>`D${String(i+1).padStart(2,'0')}`))
 assert.deepEqual(raytracingCatalog.filter(d=>d.priority).map(d=>d.number),['D02','D03','D04','D06','D10','D12'])
 assert.ok(raytracingCatalog.every(d=>d.part>0&&d.minutes>0))
 assert.equal(new Set(raytracingCatalog.map(d=>d.id)).size,16)
})
