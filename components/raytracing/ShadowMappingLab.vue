<script setup lang="ts">
import { computed, ref, watchEffect } from 'vue'
import LabRange from './LabRange.vue'
import { buildDepthMap, renderShadowCamera, sampleDepthMap, shadowScene } from '../../packages/cg-algorithms/src/raytracing-shadows.ts'
import type { Vec3 } from '../../packages/cg-algorithms/src/matrix4.ts'

const angle = ref(28)
const resolution = ref(24)
const bias = ref(0.04)
const pcf = ref(false)
const radius = ref(1)
const probe = ref(1.5)
const depthCanvas = ref<HTMLCanvasElement|null>(null)
const cameraCanvas = ref<HTMLCanvasElement|null>(null)
const mapResult = computed(() => {
  const start=performance.now()
  const map=buildDepthMap(resolution.value,angle.value)
  return {map,milliseconds:performance.now()-start}
})
const map = computed(() => mapResult.value.map)
const point = computed<Vec3>(()=>[probe.value,shadowScene.floorSlope*probe.value,0])
const filterRadius = computed(()=>pcf.value?radius.value:0)
const comparison = computed(()=>sampleDepthMap(map.value,point.value,bias.value,filterRadius.value))
const centerDepth = computed(()=>map.value.depths[comparison.value.y*resolution.value+comparison.value.x])
const imageResult = computed(()=>{
  const start=performance.now()
  const image=renderShadowCamera(map.value,160,120,bias.value,filterRadius.value)
  return {...image,milliseconds:performance.now()-start}
})
const lightRays = computed(()=> {
  const m=map.value
  const row=Math.floor(m.resolution/2)
  return Array.from({length:9},(_,i)=>{
    const x=Math.round(i*(m.resolution-1)/8)
    const h=((x+.5)/m.resolution-.5)*m.span
    const origin: Vec3=[m.origin[0]+h*m.right[0],m.origin[1]+h*m.right[1],0]
    const depth=m.depths[row*m.resolution+x]
    const end: Vec3=[origin[0]+depth*m.forward[0],origin[1]+depth*m.forward[1],0]
    return {origin,end}
  })
})
const projectedOrigin = computed<Vec3>(()=>{
  const h=(comparison.value.u-.5)*map.value.span
  return [map.value.origin[0]+h*map.value.right[0],map.value.origin[1]+h*map.value.right[1],0]
})
const sx=(x:number)=>150+22*x
const sy=(y:number)=>237-27*y
const displayDepth=(value:number)=>Number.isFinite(value)?value.toFixed(3):'∞'
function preset(name:'acne'|'balanced'|'detached') {
  angle.value=28
  resolution.value=24
  pcf.value=false
  bias.value=name==='acne'?0:name==='detached'?.8:.04
}
watchEffect(()=>{
  const canvas=depthCanvas.value
  if(canvas) {
    const m=map.value
    canvas.width=m.resolution; canvas.height=m.resolution
    const context=canvas.getContext('2d')
    if(context) {
      const image=context.createImageData(m.resolution,m.resolution)
      for(let i=0;i<m.depths.length;i++) {
        const value=Math.round(Math.min(1,m.depths[i]/14)*255)
        image.data.set([value,value,value,255],i*4)
      }
      context.putImageData(image,0,0)
      context.strokeStyle='#f05a30'; context.lineWidth=.55
      const r=filterRadius.value
      context.strokeRect(comparison.value.x-r,comparison.value.y-r,2*r+1,2*r+1)
    }
  }
  const camera=cameraCanvas.value
  if(camera) {
    camera.width=160; camera.height=120
    const context=camera.getContext('2d')
    if(context) {
      const image=context.createImageData(160,120)
      image.data.set(imageResult.value.pixels)
      context.putImageData(image,0,0)
    }
  }
},{flush:'post'})
</script>
<template>
  <div class="lab-controls">
    <LabRange v-model="angle" label="光源視点の傾き" :min="-50" :max="50" unit="°" />
    <LabRange v-model="resolution" label="深度マップ 一辺の画素数" :min="8" :max="64" :step="4" />
    <LabRange v-model="probe" label="床の点 P の x" :min="-4" :max="4" :step=".02" />
    <LabRange v-model="bias" label="深度バイアス b" :min="0" :max="1.6" :step=".01" />
    <label class="lab-check"><input v-model="pcf" type="checkbox" /> PCF（比較結果を平均）</label>
    <LabRange v-if="pcf" v-model="radius" label="PCF半径 r（幅 2r+1）" :min="1" :max="2" />
  </div>
  <div class="shadow-presets">
    <button class="lab-reset" @click="preset('acne')">Acne：b=0</button>
    <button class="lab-reset" @click="preset('balanced')">小さなバイアス</button>
    <button class="lab-reset" @click="preset('detached')">Peter Panning：b=0.8</button>
  </div>
  <div class="shadow-views">
    <figure>
      <figcaption>① シーン（側面投影）</figcaption>
      <svg class="lab-figure" viewBox="0 0 300 260" role="img" aria-label="共通シーンの球と傾いた床、光源方向、選択点P">
        <g v-for="(ray,i) in lightRays" :key="i">
          <line :x1="sx(ray.origin[0])" :y1="sy(ray.origin[1])" :x2="sx(ray.end[0])" :y2="sy(ray.end[1])" stroke="#b4c6ce" stroke-width="1" />
          <circle :cx="sx(ray.end[0])" :cy="sy(ray.end[1])" r="2" fill="#306977" />
        </g>
        <line :x1="sx(-5.5)" :y1="sy(-5.5*shadowScene.floorSlope)" :x2="sx(5.5)" :y2="sy(5.5*shadowScene.floorSlope)" stroke="#42637d" stroke-width="4" />
        <ellipse :cx="sx(shadowScene.sphere.center[0])" :cy="sy(shadowScene.sphere.center[1])" :rx="22*shadowScene.sphere.radius" :ry="27*shadowScene.sphere.radius" fill="#d69846" stroke="#7e5529" stroke-width="2" />
        <line :x1="sx(projectedOrigin[0])" :y1="sy(projectedOrigin[1])" :x2="sx(point[0])" :y2="sy(point[1])" stroke="#bb4731" stroke-width="1.8" stroke-dasharray="4 3" />
        <circle :cx="sx(point[0])" :cy="sy(point[1])" r="4" fill="#c54224" /><text :x="sx(point[0])+7" :y="sy(point[1])-7">P</text>
        <circle :cx="sx(map.origin[0])" :cy="sy(map.origin[1])" r="5" fill="#e3a129" />
        <text x="10" y="20">正射影の光源カメラ</text>
        <text x="10" y="41">球＋傾いた床</text>
      </svg>
    </figure>
    <figure>
      <figcaption>② 光源からの深度マップ</figcaption>
      <canvas ref="depthCanvas" class="depth-map" role="img" aria-label="CPUで各光源テクセルの最短深度を生成した画像。暗いほど近く、枠は選択したPの比較範囲" />
      <p>暗＝近い / 明＝遠い<br />枠＝Pの参照テクセル（PCF範囲）</p>
    </figure>
    <figure>
      <figcaption>③ カメラからの影付き画像</figcaption>
      <canvas ref="cameraCanvas" class="camera-map" role="img" aria-label="同じ球と床をCPUで交差判定し、光源座標の深度比較で影をつけたカメラ画像" />
      <p>160×120画素 · CPU計算<br />各可視点を②へ投影して比較</p>
    </figure>
  </div>
  <div class="lab-facts" data-raytracing-result>
    <strong>Pの可視率 {{(100*comparison.visibility).toFixed(1)}}%</strong>
    <span>光源座標 (u,v) = ({{comparison.u.toFixed(3)}}, {{comparison.v.toFixed(3)}})</span>
    <span>中心の比較：d(P) − b = {{comparison.depth.toFixed(3)}} − {{bias.toFixed(2)}} {{comparison.depth-bias>centerDepth?'&gt;':'≤'}} {{displayDepth(centerDepth)}}</span>
    <span>{{comparison.taps.filter(t=>t.visible).length}} / {{comparison.taps.length}} 比較が「見える」</span>
    <span>実測：深度生成 {{mapResult.milliseconds.toFixed(2)}} ms / カメラ画像 {{imageResult.milliseconds.toFixed(2)}} ms</span>
  </div>
  <div v-if="pcf" class="pcf-explanation">
    <div class="pcf-grid" :style="{gridTemplateColumns:`repeat(${2*radius+1}, 1.8rem)`}" role="img" :aria-label="`PCFの比較結果 ${comparison.taps.map(t=>t.visible?1:0).join(', ')}`">
      <span v-for="(tap,i) in comparison.taps" :key="i" :class="{visible:tap.visible}" :title="`保存深度 ${displayDepth(tap.stored)}`">{{tap.visible?1:0}}</span>
    </div>
    <span>各比較の 0 / 1 を平均 → {{comparison.visibility.toFixed(3)}}<br />深度値そのものの平均ではありません。</span>
  </div>
  <p class="lab-note">操作：光源視点・解像度・バイアスを変え、3画面を見比べます。b=0では床や球の表面に自己遮蔽の模様（Shadow Acne）が現れ、bを大きくすると影が物体から離れたり消えたりします（Peter Panning）。テクセル中心と実際の表面点の深度差を観察してください。</p>
  <p class="lab-note">光源視点で奥ほど深度が大きい規約です（p.29）。APIによって深度の範囲や向きが異なります。このデモはCPUレイで深度を生成し、同じ形状をカメラから計算します。PCFは深度比較結果の平均で影の境界を滑らかにする処理であり、面光源の物理的な半影そのものではありません。</p>
</template>
<style scoped>
.shadow-presets { display:flex; gap:.4rem; flex-wrap:wrap; margin-bottom:.65rem; }
.shadow-views { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:.7rem; align-items:start; }
figure { min-width:0; margin:0; }
figcaption { font-size:.88rem; font-weight:700; margin-bottom:.35rem; }
figure p { font-size:.77rem; margin:.35rem 0 0; line-height:1.5; }
.depth-map,.camera-map { display:block; width:100%; image-rendering:pixelated; border:1px solid #a5bccd; border-radius:.4rem; background:#e9f0f6; }
.depth-map { aspect-ratio:1; }
.camera-map { aspect-ratio:4 / 3; }
.pcf-explanation { display:flex; align-items:center; gap:.8rem; font-size:.84rem; margin-top:.6rem; }
.pcf-grid { display:grid; gap:2px; flex-shrink:0; }
.pcf-grid span { padding:.15rem; text-align:center; background:#314d67; color:white; }
.pcf-grid .visible { background:#d8eaf0; color:#173d53; }
@media(max-width:640px) { .shadow-views { grid-template-columns:1fr; } figure { max-width:25rem; width:100%; margin:auto; } }
</style>
