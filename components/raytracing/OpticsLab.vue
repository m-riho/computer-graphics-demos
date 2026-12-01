<script setup lang="ts">
import { computed, ref, watch, watchPostEffect } from 'vue'
import LabRange from './LabRange.vue'
import { compareFresnel, interfaceDirections } from '../../packages/cg-algorithms/src/raytracing-optics.ts'
import { renderMirrors } from '../../packages/cg-algorithms/src/raytracing-recursive.ts'

const props = defineProps<{topic:string; markerId?:string}>()
const angle = ref(35)
const ior = ref(1.5)
const inside = ref(false)
const otherIor = ref(1)
const prediction=ref('')
const revealed=ref(false)
const from = computed(()=>inside.value?ior.value:otherIor.value)
const to = computed(()=>inside.value?otherIor.value:ior.value)
const optics = computed(()=>interfaceDirections(angle.value,from.value,to.value))
const fresnel = computed(()=>compareFresnel(angle.value,from.value,to.value))
const expectedPrediction=computed(()=>optics.value.totalInternalReflection?'tir':angle.value===0||from.value===to.value?'straight':from.value<to.value?'normal':'surface')
watch([angle,ior,otherIor,inside],()=>{revealed.value=false})
const critical = computed(()=>Math.asin(to.value/from.value)*180/Math.PI)
const xx = (x:number) => 260+115*x
const yy = (y:number) => 147-115*y
const marker = computed(()=>props.markerId ?? 'ray-optics')
const depth = ref(1)
const canvas = ref<HTMLCanvasElement>()
const rays = ref(0)
const width = 256
const height = 144
watchPostEffect(()=>{
  if (props.topic!=='recursive-tracing' || !canvas.value) return
  const context = canvas.value.getContext('2d')
  if (!context) return
  const image = renderMirrors(width,height,depth.value)
  const frame = context.createImageData(width,height)
  frame.data.set(image.pixels)
  context.putImageData(frame,0,0)
  rays.value = image.rays
})
</script>
<template>
  <template v-if="topic==='reflection-refraction'">
    <p class="lab-note">空気とガラスなど、異なる物質が接する面を「境界面（界面）」と呼びます。この境界面で、光が反射・屈折する方向を調べましょう。</p>
    <div class="lab-controls">
      <LabRange v-model="angle" label="入射角 θ₁" :min="0" :max="89" unit="°"/>
      <LabRange v-model="ior" label="透明体の屈折率" :min="1" :max="2" :step=".05"/>
      <LabRange v-model="otherIor" label="もう一方の媒質の屈折率" :min="1" :max="2" :step=".05"/>
      <label class="lab-check"><input type="checkbox" v-model="inside"/> 入射側と出射側を入れ替える</label>
    </div>
    <div class="lab-controls"><label class="lab-select">予測：屈折光はどちらへ？<select v-model="prediction" @change="revealed=false"><option value="">選んでください</option><option value="normal">法線寄り</option><option value="surface">面寄り</option><option value="straight">直進</option><option value="tir">屈折レイなし（全反射）</option></select></label><button class="lab-reset" @click="revealed=true">予測を確かめる</button></div>
    <p v-if="revealed" class="lab-note">{{prediction === expectedPrediction?'正解です。':'計算と比較してみましょう。'}} η₁sinθ₁ = η₂sinθ₂より {{optics.totalInternalReflection?'実数の屈折方向が存在せず、全反射':angle===0?'法線入射なので直進':from===to?'同じ屈折率なので直進':from<to?'法線寄りに曲がる':'面寄りに曲がる'}}。</p>
    <svg class="lab-figure" viewBox="0 0 520 292" role="img" aria-label="物質の境界面に向かう入射光と法線、反射光、透過光の方向">
      <defs>
        <marker v-for="(color,i) in ['#356a97','#bc552f','#108779']" :key="i" :id="marker+'-'+i" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse"><path d="M0 0 10 5 0 10z" :fill="color"/></marker>
      </defs>
      <rect x="0" y="0" width="520" height="147" :fill="inside?'#d9eaf1':'#f5f9fc'"/>
      <rect x="0" y="147" width="520" height="145" :fill="inside?'#f5f9fc':'#d9eaf1'"/>
      <line x1="0" x2="520" y1="147" y2="147" stroke="#7a92a5" stroke-width="2"/>
      <line x1="260" x2="260" y1="15" y2="277" stroke="#8b9dad" stroke-dasharray="4 5"/><text x="270" y="22">法線</text>
      <line :x1="xx(-optics.incident[0])" :y1="yy(-optics.incident[1])" x2="260" y2="147" stroke="#356a97" stroke-width="3" :marker-end="'url(#'+marker+'-0)'"/>
      <line v-if="optics.reflectance>0" x1="260" y1="147" :x2="xx(optics.reflected[0])" :y2="yy(optics.reflected[1])" stroke="#bc552f" stroke-width="3" :marker-end="'url(#'+marker+'-1)'"/>
      <line v-if="optics.refracted" x1="260" y1="147" :x2="xx(optics.refracted[0])" :y2="yy(optics.refracted[1])" stroke="#108779" stroke-width="3" :marker-end="'url(#'+marker+'-2)'"/>
      <text x="16" y="29">{{inside?'透明体':'もう一方の媒質'}}　η₁ = {{from}}</text>
      <text x="16" y="277">{{inside?'もう一方の媒質':'透明体'}}　η₂ = {{to}}</text>
      <text x="26" y="84" fill="#356a97">入射 D ↘</text><text v-if="optics.reflectance>0" x="399" y="84" fill="#bc552f">反射 R ↗</text>
      <text v-if="optics.refracted" x="398" y="213" fill="#108779">屈折 T ↘</text>
    </svg>
    <div class="lab-facts" data-raytracing-result>
      <strong>{{optics.totalInternalReflection?'全反射':'屈折角 θ₂ = '+optics.transmittedAngle?.toFixed(1)+'°'}}</strong>
      <span>入射角 {{angle}}° ／ {{optics.reflectance>0?'反射角 '+angle+'°':'反射光なし'}}</span>
      <span>厳密Fresnel 反射率 {{(100*optics.reflectance).toFixed(1)}}%</span>
      <span>Schlick近似 {{(100*fresnel.schlick).toFixed(1)}}%</span>
      <span v-if="from>to">臨界角 {{critical.toFixed(1)}}°</span>
    </div>
    <p class="lab-note">非吸収誘電体の厳密式とSchlick近似を比較しています。Schlick単独では全反射を判定できず、臨界角付近で差が大きくなります。全反射では屈折レイを生成しません。η₁ sin θ₁ = η₂ sin θ₂。透明体から空気へ向けて入射角を増やすと、臨界角を超えたところで透過光が消えます。</p>
  </template>
  <template v-else>
    <div class="lab-controls"><label class="lab-select">最大再帰深さ
      <select v-model.number="depth"><option v-for="n in [0,1,2,4]" :key="n" :value="n">{{n}}</option></select>
    </label></div>
    <canvas ref="canvas" class="lab-render" :width="width" :height="height" role="img" :aria-label="'再帰深さ'+depth+'で計算した鏡球と格子床'"/>
    <div class="lab-facts" data-raytracing-result>
      <strong>深さ {{depth}}</strong><span>一次レイ {{(width*height).toLocaleString()}} 本</span>
      <span>反射レイ {{(rays-width*height).toLocaleString()}} 本</span>
    </div>
    <p class="lab-note">深さ0では局所照明と影まで計算します。1で左の鏡球に床と隣の球が映り、2以上では映り込みの中に二度目の反射が現れます。</p>
  </template>
</template>
