<script setup lang="ts">
import { computed, ref } from 'vue'
import LabRange from './LabRange.vue'
import ShadowMappingLab from './ShadowMappingLab.vue'
import { emitterVisibility, lightVisibility, shadowSegment, sphereBeyondLight, type LightKind } from '../../packages/cg-algorithms/src/raytracing-shadows.ts'
import { pointOnRay } from '../../packages/cg-algorithms/src/visibility-rays.ts'

const props = defineProps<{ topic: string }>()
const kind = ref<LightKind>('point')
const size = ref(2)
const depth = ref(2)
const lightX = ref(0)
const angle = ref(0)
const cone = ref(25)
const height = ref(2)
const receiver = ref(2)
const count = ref(32)
const surface = ref(-2)
const lamp = ref(2)
const lampY = ref(4)
const blockerX = ref(0)
const blockerY = ref(2)
const offsetMode = ref<'t-min'|'normal-offset'>('t-min')
const epsilon = ref(0.02)
const isTypes = computed(() => props.topic==='point-area-light')
const areaMode = computed(() => ['point-area-light','umbra-penumbra'].includes(props.topic))
const options = computed(() => ({kind:kind.value,lightX:lightX.value,width:size.value,depth:depth.value,angle:angle.value,halfAngle:cone.value,blockerHeight:height.value,count:count.value}))
const selectedLight = computed(() => lightVisibility(receiver.value,options.value))
const sampling = computed(() => {
  const start = performance.now()
  const selected = emitterVisibility(receiver.value,lightX.value,size.value,height.value,count.value)
  const points = Array.from({length:121},(_,i)=>{
    const x = -6+i/10
    return {x,...emitterVisibility(x,lightX.value,size.value,height.value,count.value)}
  })
  return {selected,points,milliseconds:performance.now()-start,maxError:Math.max(...points.map(p=>Math.abs(p.fraction-p.exactFraction)))}
})
const vis = computed(() => isTypes.value?selectedLight.value:sampling.value.selected)
const typeStrip = computed(() => Array.from({length:120},(_,i)=>({x:-6+(i+0.5)/10,...lightVisibility(-6+(i+0.5)/10,options.value)})))
const color = (fraction:number) => `rgb(${42+197*fraction},${65+167*fraction},${96+106*fraction})`
const statusLabel: Record<string,string> = {'outside-cone':'照射範囲外（遮蔽ではない）',umbra:'本影：すべて遮蔽',penumbra:'半影：一部が見える',lit:'光源がすべて見える'}
const lightStatus = computed(() => isTypes.value?selectedLight.value.status:vis.value.exactFraction===0?'umbra':vis.value.exactFraction===1?'lit':'penumbra')
const graph = (exact:boolean) => sampling.value.points.map(p=>`${xx(p.x)},${102-78*(exact?p.exactFraction:p.fraction)}`).join(' ')
const shade = computed(() => shadowSegment([surface.value,0,0],[lamp.value,lampY.value,0],{
  center:[blockerX.value,blockerY.value,0], radius:0.55,
},{mode:offsetMode.value,epsilon:epsilon.value,normal:[0,1,0]}))
const extended = computed(() => pointOnRay(shade.value.ray,shade.value.distance+2))
const minPoint = computed(() => pointOnRay(shade.value.ray,shade.value.tMin))
const xx = (x:number) => 260+39*x
const yy = (y:number) => 220-42*y
const shadowY = (y:number) => 260-36*y
const coneEnd = (delta:number) => lightX.value+4*Math.tan((angle.value+delta)*Math.PI/180)
function blockerPreset(behind:boolean) {
  if (behind) {
    const sphere = sphereBeyondLight(shade.value.ray.origin,[lamp.value,lampY.value,0],0.55)
    blockerX.value=sphere.center[0]
    blockerY.value=sphere.center[1]
  } else {
    blockerX.value=(surface.value+lamp.value)/2
    blockerY.value=lampY.value/2
  }
}
</script>
<template>
  <template v-if="areaMode">
    <div class="lab-controls">
      <label v-if="isTypes" class="lab-select">光源の種類
        <select v-model="kind">
          <option value="directional">平行光源 / Directional</option><option value="point">点光源 / Point</option>
          <option value="spot">スポット / Spot</option><option value="area">面光源 / Area</option>
        </select>
      </label>
      <LabRange v-if="!isTypes || kind==='area'" v-model="size" label="光源の幅" :min="0" :max="4" :step=".1" />
      <LabRange v-if="isTypes && kind==='area'" v-model="depth" label="面光源の奥行幅" :min="0" :max="6" :step=".1" />
      <LabRange v-if="!isTypes || kind!=='directional'" v-model="lightX" label="光源の中心 x" :min="-2" :max="2" :step=".1" />
      <LabRange v-if="isTypes && (kind==='spot'||kind==='directional')" v-model="angle" label="照射方向（鉛直から）" :min="-50" :max="50" unit="°" />
      <LabRange v-if="isTypes && kind==='spot'" v-model="cone" label="照射円錐の半角" :min="5" :max="35" unit="°" />
      <LabRange v-model="height" label="遮蔽物と床の距離" :min="1" :max="3" :step=".1" />
      <LabRange v-model="receiver" label="受光点 P の x" :min="-5" :max="5" :step=".1" />
      <LabRange v-if="!isTypes" v-model="count" label="均一サンプル数 N" :min="4" :max="128" :step="4" />
    </div>
    <svg class="lab-figure" viewBox="0 0 520 266" role="img" aria-label="同じ遮蔽物と床で、受光点から光源への標本線と可視率を比較する断面図">
      <text x="16" y="24">{{ isTypes ? {point:'点光源',area:'面光源（断面）',spot:'スポット',directional:'平行光源'}[kind] : '面光源の断面：均一サンプル' }}</text>
      <template v-if="isTypes && kind==='spot'">
        <path :d="`M${xx(coneEnd(-cone))},${yy(0)} L${xx(lightX)},${yy(4)} L${xx(coneEnd(cone))},${yy(0)}`" fill="#ffe9b9" fill-opacity=".5" stroke="#b37c18" stroke-dasharray="6 4" />
        <line :x1="xx(lightX)" :y1="yy(4)" :x2="xx(coneEnd(0))" :y2="yy(0)" stroke="#b37c18" stroke-dasharray="2 4" />
      </template>
      <g v-if="isTypes && kind==='directional'">
        <line v-for="x in [-4,-2,0,2,4]" :key="x" :x1="xx(x-4*Math.tan(angle*Math.PI/180))" :y1="yy(4)" :x2="xx(x)" :y2="yy(0)" stroke="#d6a14a" stroke-dasharray="6 4" />
      </g>
      <g v-for="(sample,i) in vis.samples" :key="i">
        <line :x1="xx(receiver)" :y1="yy(0)" :x2="xx(sample.x)" :y2="yy(4)" :stroke="lightStatus==='outside-cone'?'#8869a2':sample.visible?'#158273':'#8293a5'" :stroke-dasharray="lightStatus==='outside-cone'?'2 5':sample.visible?'none':'5 4'" />
        <circle v-if="!isTypes || kind==='area'" :cx="xx(sample.x)" :cy="yy(4)" r="2" fill="#a06513" />
      </g>
      <line v-if="!isTypes || kind==='area'" :x1="xx(lightX-size/2)" :x2="xx(lightX+size/2)" :y1="yy(4)" :y2="yy(4)" stroke="#df9a27" stroke-width="7" stroke-linecap="round" />
      <circle v-else-if="kind!=='directional'" :cx="xx(lightX)" :cy="yy(4)" r="7" fill="#df9a27" />
      <line :x1="xx(-1)" :x2="xx(1)" :y1="yy(height)" :y2="yy(height)" stroke="#243c58" stroke-width="8" />
      <text x="15" :y="yy(height)+5">遮蔽物</text>
      <template v-if="isTypes">
        <rect v-for="(cell,i) in typeStrip" :key="i" :x="xx(-6+i/10)" :y="yy(0)" width="4.1" height="15" :fill="cell.status==='outside-cone'?'#a292b4':color(cell.fraction)" />
      </template>
      <template v-else>
        <rect v-for="(cell,i) in sampling.points.slice(0,120)" :key="i" :x="xx(cell.x)" :y="yy(0)" width="4.1" height="15" :fill="color(cell.fraction)" />
      </template>
      <circle :cx="xx(receiver)" :cy="yy(0)" r="5" fill="#ce4e2a" />
      <text :x="xx(receiver)" y="254" text-anchor="middle">P</text>
    </svg>
    <svg v-if="isTypes && kind==='area'" class="lab-figure emitter-grid" viewBox="0 0 520 150" role="img" aria-label="長方形の発光面の真上からの図。丸は見える標本、×は遮られる標本">
      <text x="16" y="25">発光面（x–z平面）</text>
      <text x="16" y="51">面積 {{(size*depth).toFixed(2)}}</text>
      <text x="16" y="77">○ 見える / × 遮蔽</text>
      <text x="16" y="103">{{selectedLight.samples.length}} 個の等面積標本</text>
      <rect :x="355-size*18" :y="75-depth*10" :width="Math.max(1,size*36)" :height="Math.max(1,depth*20)" fill="#ffedc9" stroke="#b68634" />
      <g v-for="(sample,i) in selectedLight.samples" :key="i">
        <circle v-if="sample.visible" :cx="355+(sample.x-lightX)*36" :cy="75+('z' in sample?Number(sample.z):0)*20" r="3" fill="#14806e" />
        <text v-else :x="355+(sample.x-lightX)*36" :y="79+('z' in sample?Number(sample.z):0)*20" text-anchor="middle" style="font-size:13px">×</text>
      </g>
    </svg>
    <svg v-if="!isTypes" class="lab-figure visibility-graph" viewBox="0 0 520 137" role="img" aria-label="床の位置xに対する可視率のグラフ。実線はサンプル推定、破線は幾何学的な可視率">
      <line x1="26" y1="102" x2="494" y2="102" class="lab-axis" /><line x1="26" y1="24" x2="26" y2="102" class="lab-axis" />
      <text x="2" y="30">1</text><text x="2" y="106">0</text><text x="30" y="18">可視率 V(x)</text><text x="410" y="127">床の位置 x</text>
      <polyline :points="graph(false)" fill="none" stroke="#126f99" stroke-width="2.5" />
      <polyline :points="graph(true)" fill="none" stroke="#c66b26" stroke-width="1.8" stroke-dasharray="5 4" />
      <line :x1="xx(receiver)" :x2="xx(receiver)" y1="22" y2="104" stroke="#a44d43" stroke-dasharray="2 3" />
      <text x="32" y="126">−6</text><text x="252" y="126">0</text><text x="482" y="126">6</text>
    </svg>
    <div class="lab-facts" data-raytracing-result>
      <strong>{{ statusLabel[lightStatus] }}</strong>
      <span>標本による可視率 {{(100*vis.fraction).toFixed(1)}}%</span>
      <template v-if="!isTypes">
        <span>見える標本 {{sampling.selected.visible}} / {{vis.samples.length}}</span>
        <span>厳密な区間比 {{(100*vis.exactFraction).toFixed(1)}}%</span>
        <span>Pの誤差 {{(100*Math.abs(vis.fraction-vis.exactFraction)).toFixed(2)}} ポイント</span>
        <span>グラフ最大誤差 {{(100*sampling.maxError).toFixed(2)}} ポイント · CPU {{sampling.milliseconds.toFixed(2)}} ms</span>
      </template>
    </div>
    <p v-if="isTypes" class="lab-note">操作：光源を切り替え、位置・照射方向・円錐半角・幅を変えます。実線＝見える、破線＝遮蔽、点線＝スポットの範囲外。平行光源には位置も距離減衰もなく、理想点光源の大きさは0です。面光源は広がりを持つため半影が生じます。</p>
    <p v-else class="lab-note">操作：幅・遮蔽物と床の距離・Nを変え、半影の幅と推定誤差を観察します。グラフの実線＝標本による可視率、破線＝発光区間の見える長さの厳密比。V=0 は本影、0&lt;V&lt;1 は半影、V=1 は完全に見える領域です。細い可視部分は標本の間に入ることがあります。時間は選択点とグラフ121点のCPU計算の実測で、描画時間を含みません。</p>
    <p class="lab-note">均一標本による可視率を示します。物理的な照度には距離・入射角・発光強度の重みが必要です。{{isTypes?'面光源は長方形を2方向に標本化します。遮蔽板も幅2×奥行2なので、断面図では重なるレイでも奥行方向へ回り込めます。発光面の○/×で確認してください。':'D02は発光面の断面（線分）を用いたモデルです。'}}</p>
  </template>
  <template v-else-if="topic==='shadow-ray'">
    <div class="lab-controls">
      <LabRange v-model="surface" label="表面点 P の x" :min="-4" :max="4" :step=".1" />
      <LabRange v-model="lamp" label="点光源 Q の x" :min="-4" :max="4" :step=".1" />
      <LabRange v-model="lampY" label="点光源 Q の高さ" :min="1" :max="5" :step=".1" />
      <LabRange v-model="blockerX" label="遮蔽球の x" :min="-5" :max="5" :step=".1" />
      <LabRange v-model="blockerY" label="遮蔽球の高さ" :min=".6" :max="6.5" :step=".1" />
      <label class="lab-select">自己交差対策<select v-model="offsetMode"><option value="t-min">小さな正の探索下限</option><option value="normal-offset">法線方向の始点オフセット</option></select></label>
      <LabRange v-model="epsilon" label="ε（説明用に拡大可）" :min="0" :max=".4" :step=".005" />
    </div>
    <div class="light-presets"><button class="lab-reset" @click="blockerPreset(false)">遮蔽物を光源の手前へ</button><button class="lab-reset" @click="blockerPreset(true)">遮蔽物を光源の奥へ</button></div>
    <svg class="lab-figure" viewBox="0 0 520 293" role="img" aria-label="表面点と点光源の間の交点、始点オフセット、光源より奥の延長">
      <line x1="20" x2="500" y1="260" y2="260" class="lab-axis" />
      <line :x1="xx(lamp)" :y1="shadowY(lampY)" :x2="xx(extended[0])" :y2="shadowY(extended[1])" stroke="#8497aa" stroke-dasharray="5 4"/>
      <line :x1="xx(minPoint[0])" :y1="shadowY(minPoint[1])" :x2="xx(lamp)" :y2="shadowY(lampY)" :stroke="shade.blocked?'#ce4e2a':'#159786'" stroke-width="3"/>
      <line :x1="xx(surface)" :y1="shadowY(0)" :x2="xx(surface)" :y2="shadowY(.9)" stroke="#426da1" stroke-dasharray="2 3"/><text :x="xx(surface)-20" :y="shadowY(.9)">N ↑</text>
      <ellipse :cx="xx(blockerX)" :cy="shadowY(blockerY)" :rx="39*.55" :ry="36*.55" fill="#b4c4d8" stroke="#344d69" stroke-width="2"/>
      <circle v-for="hit in shade.intersections" :key="hit.t" :cx="xx(hit.position[0])" :cy="shadowY(hit.position[1])" r="5" :fill="hit.blocks?'#ce4e2a':'#8798aa'" />
      <circle :cx="xx(lamp)" :cy="shadowY(lampY)" r="8" fill="#e89823"/><text :x="xx(lamp)+10" :y="shadowY(lampY)-10">Q</text>
      <circle :cx="xx(surface)" cy="260" r="5" fill="#2479aa"/><text :x="xx(surface)" y="283" text-anchor="middle">P</text>
      <circle :cx="xx(shade.ray.origin[0])" :cy="shadowY(shade.ray.origin[1])" r="3" fill="#fff" stroke="#274f7d"/><text v-if="offsetMode==='normal-offset'" :x="xx(surface)+10" :y="shadowY(epsilon)-8">P′</text>
    </svg>
    <div class="lab-facts" data-raytracing-result>
      <strong>{{shade.blocked?'遮蔽あり':'光源が見える'}}</strong>
      <span v-if="shade.startsInside">探索始点が不透明な球の内部にあるため遮蔽（区間内に表面交点がなくても遮られる）</span>
      <span>{{offsetMode==='normal-offset'?'P′ = P + εN, P′(t) = P′ + tL′':'P(t) = P + tL'}}</span>
      <span>{{offsetMode==='normal-offset'?'d′ = |Q − P′|':'d = |Q − P|' }} = {{shade.distance.toFixed(3)}}</span>
      <span>探索区間 {{shade.tMin.toFixed(3)}} &lt; t &lt; {{shade.distance.toFixed(3)}}</span>
      <span>{{offsetMode==='normal-offset'?'L′':'L'}} = ({{shade.ray.direction.map(n=>n.toFixed(3)).join(', ')}})</span>
      <span>候補 t = {{shade.intersections.map(hit=>`${hit.t.toFixed(3)} ${hit.blocks?'区間内':'区間外'}`).join(' / ')||'なし'}}</span>
    </div>
    <p class="lab-note">操作：遮蔽物を光源の奥へ移し、交点があっても影にならないことを確認します。白丸が探索始点。始点オフセットでは L′=(Q−P′)/|Q−P′| と d′ を再計算します。εを大きくしすぎると近くの遮蔽物を飛ばすため、図では比較のためだけに拡大しています。</p>
    <p class="lab-note">Any Hit は光源までの区間内で1つでも交点があれば終了でき、影の有無に使います。Closest Hit は有効な交点のうち最小の t を選び、カメラに最も近い表面の決定に使います。この図は学習用に全候補を表示しています。</p>
  </template>
  <ShadowMappingLab v-else />
</template>
<style scoped>
.visibility-graph { margin-top:.5rem; }
.emitter-grid { margin-top:.5rem; max-height:10rem; }
.light-presets { display:flex; flex-wrap:wrap; gap:.5rem; margin-bottom:.6rem; }
.lab-select { flex-wrap:wrap; }
.lab-select select { max-width:100%; }
</style>
