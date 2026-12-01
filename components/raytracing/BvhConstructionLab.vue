<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import LabRange from './LabRange.vue'
import { bvhScene, type NamedSphere } from '../../packages/cg-algorithms/src/raytracing-bvh.ts'
import { buildBvhConstruction, constructionFrame, type ConstructionAxisPolicy, type ConstructionNode, type ConstructionStage } from '../../packages/cg-algorithms/src/raytracing-bvh-construction.ts'

const freshScene = ():NamedSphere[] => bvhScene.map(s => ({ ...s, center:[...s.center] }))
const scene = ref(freshScene())
const axisPolicy = ref<ConstructionAxisPolicy>('auto')
const leafSize = ref(1)
const objectIndex = ref(0)
const object = computed(() => scene.value[objectIndex.value]!)
const construction = computed(() => buildBvhConstruction(scene.value, { axisPolicy:axisPolicy.value, leafSize:leafSize.value }))
const cursor = ref(0)
const frame = computed(() => constructionFrame(construction.value, cursor.value))
const playing = ref(false)
const delay = ref(1000)
const inspected = ref<string | null>(null)
const currentNode = computed(() => construction.value.nodes.find(node => node.name === frame.value.current?.node))
const selected = computed(() => frame.value.nodes.find(node => node.name === inspected.value) ?? currentNode.value)
const stageNames:Record<ConstructionStage,string> = { bounds:'① 外接箱を作る', axis:'② 分割軸を選ぶ', median:'③ 中心を並べる', partition:'④ 物体を二分する', leaf:'⑤ 葉として確定', complete:'⑥ 子の構築完了' }
const stages:ConstructionStage[] = ['bounds','axis','median','partition','leaf','complete']
const axisNames = ['x','y','z']
const fmt = (value:number) => value.toFixed(2)
const ids = (node:ConstructionNode) => node.objects.map(s => s.id).join(', ')
const nodeLabel = (node:ConstructionNode) => node.name === '1' ? '根' : node.name.slice(1)
const completed = computed(() => new Set(frame.value.completed))
const createdDepth = computed(() => Math.max(0, ...frame.value.nodes.map(node => node.depth)))
const maxDepth = computed(() => Math.max(...construction.value.nodes.map(node => node.depth)))
let timer:ReturnType<typeof setTimeout> | undefined
function pause() { playing.value = false; if (timer) clearTimeout(timer); timer = undefined }
function step(delta:number) {
  pause()
  inspected.value = null
  cursor.value = Math.max(0, Math.min(construction.value.events.length, cursor.value + delta))
}
function rewind() { pause(); cursor.value = 0; inspected.value = null }
function tick() {
  if (!playing.value) return
  inspected.value = null
  cursor.value++
  if (cursor.value >= construction.value.events.length) pause()
  else timer = setTimeout(tick, delay.value)
}
function play() {
  if (playing.value) { pause(); return }
  if (cursor.value === construction.value.events.length) cursor.value = 0
  playing.value = true
  timer = setTimeout(tick, delay.value)
}
function finish() { pause(); inspected.value = null; cursor.value = construction.value.events.length }
watch(construction, rewind, { flush:'sync' })
onUnmounted(pause)

function preset(kind:'initial'|'overlap'|'equal') {
  pause()
  scene.value = freshScene()
  axisPolicy.value = kind === 'overlap' ? 'x' : 'auto'
  leafSize.value = 1
  if (kind === 'overlap') scene.value = scene.value.map((s,i) => ({ ...s, center:[3.6 + (i%2)*.8, -2.1 + Math.floor(i/2)*1.4, 0], radius:.65 }))
  if (kind === 'equal') scene.value = scene.value.map(s => ({ ...s, center:[4,0,0] }))
  objectIndex.value = 0
  rewind()
}
const explanation = computed(() => {
  const event = frame.value.current
  const node = currentNode.value
  if (!event || !node) return '「1ステップ進む」で、全物体を包む根の箱から構築します。各ノードで同じ処理を繰り返します。'
  if (event.stage === 'bounds') return `${nodeLabel(node)}：球 ${ids(node)} の中心±半径の最小・最大から外接箱（AABB）を作ります。`
  if (event.stage === 'leaf') return `物体数 ${node.objects.length} ≤ 葉の上限 ${leafSize.value}。球 ${ids(node)} をこの葉に保存し、これ以上分割しません。`
  if (event.stage === 'complete') return `${nodeLabel(node)}：左右の子の構築が完了しました。${node.parent ? '親へ戻って、次の枝を処理します。' : '根まで戻り、BVH全体の完成です。'}`
  const split = node.split!
  const axis = axisNames[split.axis]
  if (event.stage === 'axis') return axisPolicy.value === 'auto'
    ? `各軸の中心座標の最大−最小を比較し、最も広がる ${axis} 軸を選びます。同じ広がりなら x → y → z の順に選びます。`
    : `手動指定の ${axis} 軸を使います。物体配置に合わない軸でも、個数による二分はできます。`
  if (event.stage === 'median') return `${axis} 座標順に並べ、先頭 ${split.mid} 個と残り ${split.right.length} 個に分けます。点線は両組の境界座標 ${fmt(split.value)}。同じ座標の物体は元の順序で分けます。`
  return `左 {${split.left.map(s=>s.id).join(', ')}} ／ 右 {${split.right.map(s=>s.id).join(', ')}}。各組を包む子の箱を作り、左の子から再帰します。球を切断しないので、子の箱は重なっても構いません。`
})

// xy平面を表示する。球はz=0固定だが外接箱は3次元で計算する。
const sx = (x:number) => 45 + x*52
const sy = (y:number) => 192 - y*42
const shownChildNames = computed(() => new Set(frame.value.nodes.map(node => node.name)))
const childBoxes = computed(() => selected.value?.children.filter(child => shownChildNames.value.has(child.name)) ?? [])
const showSplit = computed(() => selected.value === currentNode.value && ['median','partition'].includes(frame.value.current?.stage ?? ''))
const sortedVisible = computed(() => currentNode.value?.split && ['median','partition'].includes(frame.value.current?.stage ?? ''))
const objectColor = (sphere:NamedSphere) => {
  const node = selected.value
  if (!node) return '#d7e6f3'
  if (!node.objects.some(s=>s.id===sphere.id)) return '#edf0f3'
  if ((showSplit.value || childBoxes.value.length) && node.split) return node.split.left.some(s=>s.id===sphere.id) ? '#a9ddd6' : '#f2c397'
  return '#b8d9ee'
}
function layout(node:ConstructionNode, left=0, right=1): { node:ConstructionNode; x:number; y:number }[] {
  const mid = (left+right)/2
  return [{ node, x:24 + 512*mid, y:30 + node.depth*62 }, ...node.children.flatMap((child,i) => layout(child,i===0?left:mid,i===0?mid:right))]
}
const layoutNodes = computed(() => layout(construction.value.root).filter(item => shownChildNames.value.has(item.node.name)))
const treeLinks = computed(() => layoutNodes.value.flatMap(item => {
  const parent = layoutNodes.value.find(p=>p.node.name===item.node.parent)
  return parent ? [{ child:item, parent }] : []
}))
function inspect(name:string) { pause(); inspected.value = name }
</script>

<template>
  <section class="bvh-construction">
    <p class="intro">物体を包む箱を作り、物体の集合を二つに分ける。その処理を繰り返して、BVH（Bounding Volume Hierarchy）を組み立てます。</p>
    <div class="buttons" aria-label="物体配置のプリセット">
      <button type="button" @click="preset('initial')">標準の配置</button>
      <button type="button" @click="preset('overlap')">子の箱が重なる配置</button>
      <button type="button" @click="preset('equal')">全中心が同じ配置</button>
    </div>
    <div class="construction-controls">
      <label>分割軸の選択
        <select v-model="axisPolicy"><option value="auto">自動：中心分布の最長軸</option><option value="x">手動：x軸</option><option value="y">手動：y軸</option></select>
      </label>
      <LabRange v-model="leafSize" label="葉に入れる物体数の上限" :min="1" :max="4"/>
    </div>
    <details class="edit-details">
      <summary>球の位置・半径を編集（変更すると構築の最初へ）</summary>
      <div class="construction-controls">
        <label>編集する球 <select v-model.number="objectIndex"><option v-for="(s,i) in scene" :key="s.id" :value="i">球 {{ s.id }}</option></select></label>
        <LabRange v-model="object.center[0]" label="球中心 x" :min=".5" :max="8" :step=".1"/>
        <LabRange v-model="object.center[1]" label="球中心 y" :min="-3" :max="3" :step=".1"/>
        <LabRange v-model="object.radius" label="球の半径" :min=".2" :max=".8" :step=".05"/>
      </div>
      <p>スライダーは矢印キーでも変更できます。すべての球の中心は z = 0 です。</p>
    </details>
    <div class="buttons playback">
      <button type="button" :aria-pressed="playing" @click="play">{{ playing ? '一時停止' : '再生' }}</button>
      <button type="button" :disabled="cursor===0" @click="step(-1)">1ステップ戻る</button>
      <button type="button" :disabled="cursor===construction.events.length" @click="step(1)">1ステップ進む</button>
      <button type="button" @click="rewind">構築の最初へ</button>
      <button type="button" @click="finish">完成まで</button>
      <label>再生速度 <select v-model.number="delay"><option :value="1700">ゆっくり</option><option :value="1000">標準</option><option :value="400">速い</option></select></label>
    </div>
    <ol class="stage-list" aria-label="構築の段階"><li v-for="stage in stages" :key="stage" :aria-current="frame.current?.stage===stage?'step':undefined">{{ stageNames[stage] }}</li></ol>
    <div class="event-card" data-raytracing-result aria-live="polite">
      <strong>{{ cursor }} / {{ construction.events.length }}：{{ frame.current ? stageNames[frame.current.stage] : '構築前' }}</strong>
      <p>{{ explanation }}</p>
      <span>物体 {{ scene.length }} 個 ／ 作成済み {{ frame.nodes.length }} ノード ／ 確定 {{ frame.completed.length }} ノード ／ 現在の最大深さ {{ createdDepth }}（根 = 0）</span>
    </div>
    <div class="diagram-grid">
      <figure>
        <figcaption>物体配置と外接箱（xy投影）</figcaption>
        <svg class="scene-figure" viewBox="0 0 560 374" role="img" aria-label="球の配置。青が選択ノードの箱、緑が左の子、橙が右の子。点線は中心の順位を分ける座標。">
          <rect width="560" height="374" fill="#f8fafc" rx="8"/>
          <line :x1="sx(0)" :x2="sx(9)" :y1="sy(0)" :y2="sy(0)" stroke="#ccd6df"/>
          <line :x1="sx(0)" :x2="sx(0)" :y1="sy(-3.8)" :y2="sy(3.8)" stroke="#ccd6df"/>
          <text :x="sx(9)" :y="sy(0)+20">x</text><text :x="sx(0)-22" :y="sy(3.7)">y</text>
          <g v-if="selected">
            <rect :x="sx(selected.bounds.min[0])" :y="sy(selected.bounds.max[1])" :width="52*(selected.bounds.max[0]-selected.bounds.min[0])" :height="42*(selected.bounds.max[1]-selected.bounds.min[1])" fill="#dcecf7" fill-opacity=".22" stroke="#236397" stroke-width="3"/>
            <text :x="sx(selected.bounds.min[0])" :y="sy(selected.bounds.max[1])-7" fill="#236397">{{ nodeLabel(selected) }}</text>
          </g>
          <g v-for="(child,i) in childBoxes" :key="child.name">
            <rect :x="sx(child.bounds.min[0])" :y="sy(child.bounds.max[1])" :width="52*(child.bounds.max[0]-child.bounds.min[0])" :height="42*(child.bounds.max[1]-child.bounds.min[1])" :fill="i===0?'#137f70':'#b86326'" fill-opacity=".08" :stroke="i===0?'#137f70':'#b86326'" stroke-width="2" :stroke-dasharray="i===0?'7 3':'2 3'"/>
          </g>
          <line v-if="showSplit && selected?.split?.axis===0" :x1="sx(selected.split.value)" :x2="sx(selected.split.value)" y1="26" y2="352" stroke="#914c9e" stroke-width="2" stroke-dasharray="6 5"/>
          <line v-if="showSplit && selected?.split?.axis===1" x1="28" x2="532" :y1="sy(selected.split.value)" :y2="sy(selected.split.value)" stroke="#914c9e" stroke-width="2" stroke-dasharray="6 5"/>
          <g v-for="s in scene" :key="s.id" :opacity="selected && !selected.objects.some(o=>o.id===s.id) ? .35 : 1">
            <ellipse :cx="sx(s.center[0])" :cy="sy(s.center[1])" :rx="52*s.radius" :ry="42*s.radius" :fill="objectColor(s)" stroke="#48677d" stroke-width="1.5"/>
            <circle :cx="sx(s.center[0])" :cy="sy(s.center[1])" r="2.5" fill="#344c62"/>
            <text :x="sx(s.center[0])+6" :y="sy(s.center[1])-5" fill="#18364d">{{ s.id }}</text>
          </g>
          <text v-if="!selected" x="280" y="360" text-anchor="middle">最初のステップで根の箱を作成</text>
        </svg>
        <p class="legend">青：選択ノード ／ 緑の破線：左の子 ／ 橙の点線：右の子</p>
      </figure>
      <figure>
        <figcaption>構築中の木（ノードを選ぶと箱を強調）</figcaption>
        <svg class="tree-figure" :viewBox="`0 0 560 ${Math.max(240, 68+maxDepth*62)}`" role="group" aria-label="構築中のBVHツリー。ノードはクリックまたはEnterで選択できます。">
          <line v-for="link in treeLinks" :key="link.child.node.name" :x1="link.parent.x" :y1="link.parent.y" :x2="link.child.x" :y2="link.child.y" stroke="#9aafbd" stroke-width="2"/>
          <g v-for="item in layoutNodes" :key="item.node.name" role="button" tabindex="0" :aria-label="`${nodeLabel(item.node)}、深さ${item.node.depth}、物体${ids(item.node)}、${completed.has(item.node.name)?'確定':'構築中'}`" :aria-pressed="selected?.name===item.node.name" @click="inspect(item.node.name)" @keydown.enter.prevent="inspect(item.node.name)" @keydown.space.prevent="inspect(item.node.name)">
            <rect :x="item.x-27" :y="item.y-17" width="54" height="36" rx="6" :fill="completed.has(item.node.name)?'#d7eee8':'#fff'" :stroke="selected?.name===item.node.name?'#236397':'#8fa5b6'" :stroke-width="selected?.name===item.node.name?3:1.5"/>
            <text :x="item.x" :y="item.y-1" text-anchor="middle">{{ nodeLabel(item.node) }}</text>
            <text :x="item.x" :y="item.y+13" class="node-count" text-anchor="middle">{{ item.node.objects.length }}個{{ completed.has(item.node.name)?' ✓':'' }}</text>
          </g>
          <text v-if="!layoutNodes.length" x="280" y="110" text-anchor="middle">まだノードはありません</text>
        </svg>
        <div v-if="selected" class="selected-info">
          <strong>選択：{{ nodeLabel(selected) }} ／ 深さ {{ selected.depth }}</strong>
          <p>物体：{{ ids(selected) }}（{{ selected.objects.length }}個）</p>
          <p>箱のx範囲 [{{ fmt(selected.bounds.min[0]) }}, {{ fmt(selected.bounds.max[0]) }}]<br>箱のy範囲 [{{ fmt(selected.bounds.min[1]) }}, {{ fmt(selected.bounds.max[1]) }}]<br>箱のz範囲 [{{ fmt(selected.bounds.min[2]) }}, {{ fmt(selected.bounds.max[2]) }}]</p>
          <p>{{ completed.has(selected.name) ? '✓ このノードは確定済み' : 'このノードは構築中' }}</p>
        </div>
        <p v-else class="legend">根 → 左の子 → 右の子の順で再帰します。緑のノードと ✓ は構築の完了を表します。</p>
      </figure>
    </div>
    <div v-if="currentNode?.split && ['axis','median','partition'].includes(frame.current?.stage ?? '')" class="split-detail">
      <strong>中心分布の幅：x = {{ fmt(currentNode.split.spans[0]!) }} ／ y = {{ fmt(currentNode.split.spans[1]!) }} ／ z = {{ fmt(currentNode.split.spans[2]!) }}</strong>
      <p>分割軸：{{ axisNames[currentNode.split.axis] }}（{{ axisPolicy==='auto'?'最長軸を自動選択':'手動指定' }}）</p>
      <template v-if="sortedVisible">
        <div class="sorted-objects" aria-label="中心座標で並べた物体">
          <span v-for="(s,i) in currentNode.split.sorted" :key="s.id" :class="i<currentNode.split.mid?'left-object':'right-object'">{{ i+1 }}. {{ s.id }}<small>{{ axisNames[currentNode.split.axis] }}={{ fmt(s.center[currentNode.split.axis]) }}</small><small>{{ i<currentNode.split.mid?'左の組':'右の組' }}</small></span>
        </div>
        <p>順位 {{ currentNode.split.mid }} と {{ currentNode.split.mid+1 }} の間で分ける。境界座標 = {{ fmt(currentNode.split.value) }}。この点線は球を切る面ではありません。</p>
      </template>
    </div>
    <aside class="comparison">
      <strong>八分木（Octree）と同じ？</strong>
      <p>どちらも階層で探索範囲を絞りますが、分ける対象が違います。</p>
      <dl><div><dt>このBVH</dt><dd><b>物体の集合</b>を2組に分け、それぞれを箱で包む。各物体は一つの葉に所属し、兄弟の箱は重なってよい。</dd></div><div><dt>八分木</dt><dd><b>空間</b>を各軸の中央で区切り、8個の子セルへ分割する。子セルの内部は重ならない。境界をまたぐ物体の保存方法は別に決める。</dd></div></dl>
      <p>試す順序：標準の配置 → 子の箱が重なる配置 → 全中心が同じ配置。葉の上限も変え、木の深さと葉の物体数の変化を確かめてください。</p>
    </aside>
  </section>
</template>

<style scoped>
.bvh-construction{min-width:0;line-height:1.6}.intro{margin:0 0 12px}.buttons{display:flex;flex-wrap:wrap;gap:7px;margin:12px 0}.buttons button,.bvh-construction select{font:inherit;border:1px solid #9aafc2;border-radius:6px;padding:8px 10px;background:white;color:#17384e;cursor:pointer;max-width:100%}.buttons button[aria-pressed="true"]{background:#dcebf6;border-color:#2479aa}.buttons button:disabled{opacity:.45;cursor:default}.buttons button:focus-visible,.bvh-construction select:focus-visible,.tree-figure g:focus-visible{outline:3px solid #bd5b20;outline-offset:3px}.construction-controls{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;align-items:center}.construction-controls>label{display:grid;gap:5px;min-width:0}.edit-details{border:1px solid #cfdae4;padding:12px;border-radius:8px;margin-top:12px}.edit-details summary{font-weight:650;cursor:pointer;margin-bottom:8px}.playback label{display:flex;align-items:center;gap:5px}.stage-list{display:flex;flex-wrap:wrap;list-style:none;padding:0;gap:6px;font-size:.87em}.stage-list li{padding:5px 9px;background:#f0f4f8;border-radius:5px;border:1px solid transparent}.stage-list li[aria-current="step"]{background:#dcebf6;border-color:#236397;font-weight:700}.event-card{background:#edf5fa;border-left:4px solid #2479aa;padding:12px 15px;border-radius:4px;overflow-wrap:anywhere}.event-card p{margin:5px 0 8px}.event-card span{font-size:.9em}.diagram-grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:16px;margin-top:18px}.diagram-grid figure{min-width:0;margin:0}.diagram-grid figcaption{font-weight:650;margin-bottom:6px}.scene-figure,.tree-figure{display:block;width:100%;height:auto;font-size:16px}.tree-figure g{cursor:pointer}.node-count{font-size:12px}.legend{font-size:.86em;color:#425a6d;margin:6px 0}.selected-info{padding:10px 12px;background:#f2f7fb;border-radius:7px;overflow-wrap:anywhere}.selected-info p{margin:4px 0;font-size:.9em}.split-detail{padding:14px;background:#f5f7fb;border:1px solid #d7e0e8;border-radius:8px;margin:14px 0;overflow-wrap:anywhere}.split-detail p{margin:6px 0}.sorted-objects{display:flex;flex-wrap:wrap;gap:7px;margin:10px 0}.sorted-objects>span{min-width:60px;text-align:center;padding:7px;border-radius:6px;font-weight:700;border:1px solid}.sorted-objects small{display:block;font-weight:400;font-size:.8em}.left-object{background:#e2f2ed;border-color:#137f70!important}.right-object{background:#fff0e2;border-color:#b86326!important}.comparison{margin-top:16px;border-top:1px solid #c6d5e2;padding-top:14px}.comparison p{margin:6px 0}.comparison dl{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin:10px 0}.comparison dl>div{background:#f4f7fa;padding:12px;border-radius:6px}.comparison dt{font-weight:700;color:#234f70}.comparison dd{margin:4px 0 0}.bvh-construction p{overflow-wrap:anywhere}
@media(max-width:760px){.diagram-grid{grid-template-columns:1fr}.comparison dl{grid-template-columns:1fr}.tree-figure{max-height:250px}}
@media(max-width:480px){.construction-controls{grid-template-columns:1fr}.buttons button{font-size:13px}.event-card{padding:10px}.stage-list{font-size:12px}.sorted-objects>span{min-width:48px;padding:5px}.scene-figure{font-size:18px}}
</style>
