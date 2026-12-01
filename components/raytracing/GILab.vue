<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import LabRange from './LabRange.vue'
import { createGIScene, estimateGIPixel, renderGIComparison, type GIPath } from '../../packages/cg-algorithms/src/raytracing-gi.ts'
import type { SceneObject } from '../../packages/cg-algorithms/src/raytracing-process.ts'
import type { Vec3 } from '../../packages/cg-algorithms/src/matrix4.ts'
import { cross } from '../../packages/cg-algorithms/src/visibility-rays.ts'

type Mode = 'direct' | 'specular' | 'global'
const scene = createGIScene()
const width = 32, height = 24, seed = 20261204
const samples = ref(4), pixelX = ref(12), pixelY = ref(14), pathSample = ref(1)
const panels: {mode:Mode;title:string;description:string}[] = [
  {mode:'direct',title:'1. 直接光のみ',description:'表面から光源への可視判定。鏡面・ガラスの二次レイなし。'},
  {mode:'specular',title:'2. 鏡面経路を追加',description:'反射・屈折を深さ2まで追跡。拡散間接光なし。'},
  {mode:'global',title:'3. 拡散間接光を追加',description:'最初の拡散面から半球へ1回散乱。環境背景も入射光に含む。'},
]
const image = computed(()=>{
  const started = performance.now()
  const result = renderGIComparison(scene,width,height,{samples:samples.value,seed})
  return {...result,milliseconds:performance.now()-started}
})
const selected = computed(()=>estimateGIPixel(scene,pixelX.value,pixelY.value,width,height,{samples:samples.value,seed,recordPaths:true}))
const canvases: Partial<Record<Mode,HTMLCanvasElement>> = {}
function setCanvas(element: unknown, mode: Mode) { if(element instanceof HTMLCanvasElement) canvases[mode] = element }
function draw() {
  for (const panel of panels) {
    const canvas = canvases[panel.mode]
    const context = canvas?.getContext('2d')
    if (!context) continue
    context.putImageData(new ImageData(new Uint8ClampedArray(image.value[panel.mode]),width,height),0,0)
  }
}
watch(image,()=>nextTick(draw))
watch(samples,()=>{pathSample.value=Math.min(pathSample.value,samples.value)})
onMounted(draw)
function choosePixel(event: MouseEvent) {
  const bounds = (event.currentTarget as HTMLElement).getBoundingClientRect()
  pixelX.value = Math.max(0,Math.min(width-1,Math.floor((event.clientX-bounds.left)/bounds.width*width)))
  pixelY.value = Math.max(0,Math.min(height-1,Math.floor((event.clientY-bounds.top)/bounds.height*height)))
}
function reset() {samples.value=4;pixelX.value=12;pixelY.value=14;pathSample.value=1}
function project(point: Vec3) {return {x:160+22.5*(0.866*point[0]-0.5*point[2]),y:145-22.5*(-0.25*point[0]+0.866*point[1]-0.433*point[2])}}
function rectangle(object: SceneObject) {
  if (object.kind !== 'rectangle') return ''
  const v = cross(object.normal,object.uAxis)
  return [[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>{
    const point=project(object.center.map((coordinate,axis)=>coordinate+a*object.halfWidth*object.uAxis[axis]+b*object.halfHeight*v[axis]) as Vec3)
    return `${point.x},${point.y}`
  }).join(' ')
}
function color(rgb: Vec3) {return `rgb(${rgb.map(channel=>Math.round(255*channel)).join(',')})`}
const rayColors: Record<GIPath['kind'],string> = {primary:'#174ea6',shadow:'#946400',reflection:'#b33a28',refraction:'#00796b',indirect:'#813aa5'}
const rayDashes: Record<GIPath['kind'],string> = {primary:'',shadow:'3 3',reflection:'9 3',refraction:'1 3',indirect:'7 3 1 3'}
function paths(mode: Mode) {
  return selected.value.paths.filter(path=> mode==='direct' ? path.stage==='direct' : mode==='specular' ? path.stage==='specular'
    : path.stage==='specular' || (path.stage==='indirect' && path.sample===pathSample.value-1))
}
const errorText = (error: number | null) => error === null ? '推定不可（標本1個）' : error.toFixed(4)
const valueText = (rgb: Vec3) => rgb.map(channel=>channel.toFixed(3)).join(', ')
</script>

<template>
  <div class="lab-controls">
    <label class="lab-select">半球サンプル数 <select v-model.number="samples" aria-label="間接光の半球サンプル数"><option :value="1">1</option><option :value="4">4</option><option :value="16">16</option></select></label>
    <LabRange v-model="pixelX" label="観察画素 x" :min="0" :max="31"/>
    <LabRange v-model="pixelY" label="観察画素 y" :min="0" :max="23"/>
    <LabRange v-model="pathSample" label="図に示す間接光の標本" :min="1" :max="samples"/>
    <button class="lab-reset" type="button" @click="reset">初期化</button>
  </div>
  <p class="lab-note">画像をクリック、または画素スライダーで観察点を選びます。三つとも同じシーン・カメラ・露出1、32×24画素のCPU計算です。下段には選択画素の実際の計算経路をシーンに重ねて示します。</p>
  <div class="gi-comparison" data-gi-comparison>
    <section v-for="panel in panels" :key="panel.mode" class="gi-panel">
      <h3>{{panel.title}}</h3>
      <div class="gi-image" @click="choosePixel">
        <canvas :ref="element=>setCanvas(element,panel.mode)" :width="width" :height="height" :aria-label="panel.title+'のCPU計算画像。観察画素は上のスライダーでも選べます。'"/>
        <span class="gi-pixel" :style="{left:`${100*pixelX/width}%`,top:`${100*pixelY/height}%`,width:`${100/width}%`,height:`${100/height}%`}"/>
      </div>
      <p class="gi-description">{{panel.description}}</p>
      <svg viewBox="0 0 320 250" class="gi-paths" role="img" :aria-label="panel.title+'で選択画素を追跡した経路'">
        <g v-for="object in scene.objects" :key="object.id">
          <polygon v-if="object.kind==='rectangle'" :points="rectangle(object)" :fill="color(object.material.color)" fill-opacity=".25" stroke="#94a9ba"/>
          <circle v-else :cx="project(object.center).x" :cy="project(object.center).y" :r="object.radius*22.5" :fill="color(object.material.color)" fill-opacity=".35" stroke="#94a9ba"/>
        </g>
        <circle :cx="project(scene.light.position).x" :cy="project(scene.light.position).y" r="5" fill="#c88c00"/>
        <text :x="project(scene.light.position).x+7" :y="project(scene.light.position).y">光源</text>
        <rect :x="project(scene.camera.position).x-5" :y="project(scene.camera.position).y-4" width="10" height="8" fill="#174ea6"/>
        <text :x="project(scene.camera.position).x+7" :y="project(scene.camera.position).y+4">Camera</text>
        <g v-for="(path,index) in paths(panel.mode)" :key="index" :data-path-kind="path.kind">
          <line :x1="project(path.from).x" :y1="project(path.from).y" :x2="project(path.to).x" :y2="project(path.to).y" :stroke="rayColors[path.kind]" :stroke-dasharray="rayDashes[path.kind]" stroke-width="2.5"/>
          <circle :cx="project(path.to).x" :cy="project(path.to).y" r="3" :fill="path.escaped?'white':rayColors[path.kind]" :stroke="rayColors[path.kind]"/>
        </g>
      </svg>
      <p class="gi-color">選択画素の線形RGB<br>{{valueText(selected[panel.mode])}}</p>
    </section>
  </div>
  <p class="lab-note">青実線＝Primary、黄短破線＝Shadow、赤長破線＝Reflection、緑点線＝Refraction、紫一点鎖線＝拡散間接光。白抜きの終点は背景への到達で、図では線を長さ5で打ち切っています。</p>
  <div class="lab-facts" data-raytracing-result>
    <span>固定seed: {{seed}}</span><span>計算: {{image.milliseconds.toFixed(1)}} ms</span>
    <span>半球レイ: {{image.sampleCount}} 本</span><span>選択画素の標準誤差: {{errorText(selected.standardError)}}</span>
    <span>画像内の平均標準誤差: {{errorText(image.meanStandardError)}}</span>
  </div>
  <p class="lab-note">標準誤差は間接光の輝度標本から推定したばらつきです。小さい標本数では誤差を過小評価する場合があります。背景や鏡・ガラスに最初に当たる画素では拡散標本を生成せず、間接光追加は0です。</p>
  <p class="lab-note"><strong>完全なGIではありません。</strong> 最初の拡散面からの散乱を1回だけ追加する近似で、鏡やガラスの先の拡散面には散乱を追加しません。固定の環境光定数は0とし、環境背景からの入射光を半球標本に含めます。画像は事前計算の素材ではなく、操作時にCPUで再計算します。線形RGBが1を超えた部分は同じ表示条件で白く飽和します。</p>
  <p class="lab-note">次回は、この入射光の積分を<strong>レンダリング方程式（Rendering Equation）</strong>で表し、複数回の散乱を<strong>Path Tracing</strong>で追跡します。今回の余弦重み付き標本化は<strong>Importance Sampling</strong>の一例です。</p>
</template>

<style scoped>
.gi-comparison{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:.7rem}
.gi-panel{min-width:0;border:1px solid #bdd0df;border-radius:8px;padding:.6rem;background:#f7fafc}
.gi-panel h3{font-size:1rem;margin:0 0 .5rem;line-height:1.4}
.gi-image{position:relative;cursor:crosshair;background:#172b42}
.gi-image canvas{display:block;width:100%;height:auto;image-rendering:pixelated}
.gi-pixel{position:absolute;border:1.5px solid #fff;box-shadow:0 0 0 1px #152b43;pointer-events:none}
.gi-description,.gi-color{font-size:.82rem;line-height:1.5;margin:.45rem 0}
.gi-description{min-height:4.5em}
.gi-paths{width:100%;background:white;border:1px solid #dde6ed;border-radius:4px}
.gi-paths text{font-size:11px}
.gi-color{font-variant-numeric:tabular-nums}
@media(max-width:650px){.gi-comparison{grid-template-columns:1fr}.gi-panel{display:grid;grid-template-columns:1fr 1fr;gap:.4rem}.gi-panel h3,.gi-description,.gi-color{grid-column:1/-1}.gi-description{min-height:0}.gi-paths{grid-column:2;grid-row:2}.gi-image{grid-column:1;align-self:center}}
</style>
