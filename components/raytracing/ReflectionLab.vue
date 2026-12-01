<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import LabRange from './LabRange.vue'
import { reflectionComponents } from '../../packages/cg-algorithms/src/raytracing-optics.ts'
import type { Vec3 } from '../../packages/cg-algorithms/src/matrix4.ts'
const incidence=ref(35), tilt=ref(0), marker=useId()
const vectors=computed(()=>{
 const a=incidence.value*Math.PI/180,n=tilt.value*Math.PI/180
 const direction:Vec3=[Math.sin(a),-Math.cos(a),0],normal:Vec3=[Math.sin(n),Math.cos(n),0]
 const components=reflectionComponents(direction,normal)
 return {direction,normal,normalPart:components.normal,tangent:components.tangent,reflected:components.reflected}
})
const x=(v:number)=>260+115*v, y=(v:number)=>150-115*v
const vectorText=(v:Vec3)=>v.map(n=>n.toFixed(3)).join(', ')
</script>
<template>
 <div class="lab-controls"><LabRange v-model="incidence" label="入射方向 D" :min="-80" :max="80" unit="°"/><LabRange v-model="tilt" label="平面の傾き" :min="-45" :max="45" unit="°"/></div>
 <svg class="lab-figure" viewBox="0 0 520 305" role="img" aria-label="入射方向と反射方向、および法線成分と接線成分">
  <defs><marker :id="marker" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0 10 5 0 10z" fill="context-stroke"/></marker></defs>
  <line :x1="x(-vectors.normal[1]*2)" :y1="y(vectors.normal[0]*2)" :x2="x(vectors.normal[1]*2)" :y2="y(-vectors.normal[0]*2)" stroke="#8096ac" stroke-width="3"/>
  <line :x1="x(-vectors.direction[0])" :y1="y(-vectors.direction[1])" x2="260" y2="150" stroke="#236eac" stroke-width="3" :marker-end="`url(#${marker})`"/>
  <line v-for="(v,i) in [vectors.normal,vectors.reflected,vectors.normalPart,vectors.tangent]" :key="i" x1="260" y1="150" :x2="x(v[0])" :y2="y(v[1])" :stroke="['#5e6874','#c55128','#7b55a4','#008477'][i]" :stroke-width="i<2?3:2" :stroke-dasharray="i===0?'3 3':i===2?'8 4':i===3?'2 3':undefined" :marker-end="`url(#${marker})`"/>
  <text x="15" y="25">D: 青実線 → 面へ</text><text x="15" y="265">R: 橙実線 ／ N: 灰破線</text><text x="15" y="290">Dの法線成分: 紫破線 ／ 接線成分: 緑点線</text>
 </svg>
 <div class="lab-facts" data-raytracing-result><strong>R = D − 2(D·N)N</strong><span>D = ({{vectorText(vectors.direction)}})</span><span>N = ({{vectorText(vectors.normal)}})</span><span>R = ({{vectorText(vectors.reflected)}})</span><span>|R| = {{Math.hypot(...vectors.reflected).toFixed(3)}}</span></div>
 <p class="lab-note">平面を傾けると、それに垂直な法線 N の向きも変わります。法線成分の符号が反転し、接線成分は保存されます。光源へ向かうLと入射レイDが同じ入射光を表す場合に限り、D = −Lです。</p>
</template>
