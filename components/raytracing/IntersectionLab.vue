<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import LabRange from './LabRange.vue'
import { castPixel, castingScene, pixelCount, probeSphere, probeTriangle, triangleVertices } from '../../packages/cg-algorithms/src/raytracing-intersections.ts'
import { buildBVH, bvhScene, compareTraversal, slabInterval, type BvhNode, type NamedSphere } from '../../packages/cg-algorithms/src/raytracing-bvh.ts'
import { pointOnRay, type Ray, type TriangleVertices } from '../../packages/cg-algorithms/src/visibility-rays.ts'
import type { Vec3 } from '../../packages/cg-algorithms/src/matrix4.ts'

defineProps<{ topic:string }>()
const fmt = (n:number|null|undefined) => n == null ? 'なし' : Number.isFinite(n) ? n.toFixed(2) : '∞'
const vector = (v:Vec3|null) => v ? '('+v.map(n=>fmt(n)).join(', ')+')' : 'なし'
const axes = ['x','y','z']
const origin = ref<Vec3>([0,.3,0])
const direction = ref<Vec3>([1,0,0])
const center = ref<Vec3>([3,0,0])
const radius = ref(1)
const sphere = computed(()=>probeSphere({origin:origin.value,direction:direction.value},{center:center.value,radius:radius.value}))
const spherePresets = ['横切る','接する','外れる','球の内部から出る','球が後方']
function spherePreset(index:number) {
  center.value=[3,0,0]; radius.value=1; direction.value=[1,0,0]
  origin.value=([[0,0,0],[0,1,0],[0,2,0],[3,0,0],[5,0,0]] as Vec3[])[index]!
}
// xy断面：z成分は0に固定し、球は円として正しく表示する。
const sx = (x:number)=>155+35*x
const sy = (y:number)=>145-35*y
const sphereEnd = computed(()=>pointOnRay(sphere.value.ray, 12/Math.max(Math.hypot(...direction.value),.01)))
const sphereBack = computed(()=>pointOnRay(sphere.value.ray,-12/Math.max(Math.hypot(...direction.value),.01)))

const vertices = ref<TriangleVertices>(triangleVertices.map(v=>[...v]) as TriangleVertices)
const triangleOrigin = ref<Vec3>([0,0,2])
const triangleDirection = ref<Vec3>([0,0,-1])
const stage = ref(2)
const triangle = computed(()=>probeTriangle({origin:triangleOrigin.value,direction:triangleDirection.value},vertices.value))
const triangleNames = ['内部','辺上','頂点','外側','平行','退化','傾いた面']
function trianglePreset(index:number) {
  vertices.value=triangleVertices.map(v=>[...v]) as TriangleVertices
  triangleOrigin.value=[0,0,2]; triangleDirection.value=[0,0,-1]
  if(index===1) triangleOrigin.value=[0,-1,2]
  if(index===2) triangleOrigin.value=[-1,-1,2]
  if(index===3) triangleOrigin.value=[1,1,2]
  if(index===4) triangleDirection.value=[1,0,0]
  if(index===5) vertices.value=[[-1,0,0],[0,0,0],[1,0,0]]
  if(index===6) vertices.value=[[-1,-1,-1],[1,-1,-1],[0,1,1]]
  stage.value=1
}
const statusLabels = {inside:'内部：交差する',boundary:'辺・頂点上：交差する',outside:'平面には当たるが三角形の外',parallel:'平面と平行：一意な交点なし',degenerate:'退化：三角形の面積が0',behind:'平面交点がレイの後方（t ≤ 0）',invalid:'方向には非零のベクトルを指定'}
// 斜投影図と正面図で、平面交差と内部判定をそれぞれ示す。
const project = (v:Vec3):[number,number]=>[260+57*v[0]+23*v[2],155-57*v[1]-25*v[2]]
const points = (vs:Vec3[])=>vs.map(v=>project(v).join(',')).join(' ')
const planeCorners = computed<Vec3[]>(()=>[[-.25,-.25],[1.25,-.25],[1.25,1.25],[-.25,1.25]].map(([u,v])=>vertices.value[0].map((value,i)=>value+u!*(vertices.value[1][i]!-value)+v!*(vertices.value[2][i]!-value)) as Vec3))
const triangleEnd = computed(()=>triangle.value.point ?? pointOnRay({origin:triangleOrigin.value,direction:triangleDirection.value},2))

const selected = ref(10)
const cameraX = ref(0)
const cameraY = ref(0)
const camera = computed<Vec3>(()=>[cameraX.value,cameraY.value,0])
const cast = computed(()=>castPixel(selected.value,camera.value))
const pixels = computed(()=>Array.from({length:pixelCount},(_,i)=>castPixel(i,camera.value)))
const colors:Record<string,string> = { A:'#58acbf', B:'#e69b5a', C:'#b394cf' }
const castX = (x:number) => 94+43*x
const castY = (y:number) => 125-43*y
const castEnd = computed(()=>pointOnRay(cast.value.ray,cast.value.nearest?.t ?? 12))

const scene = ref<NamedSphere[]>(bvhScene.map(s=>({...s,center:[...s.center]})))
const objectIndex = ref(0)
const object = computed(()=>scene.value[objectIndex.value]!)
const beamX = ref(-1)
const beamY = ref(1.4)
const beamAngle = ref(0)
const level = ref(2)
const root = computed(()=>buildBVH(scene.value))
const beam = computed<Ray>(()=>({origin:[beamX.value,beamY.value,0],direction:[Math.cos(beamAngle.value*Math.PI/180),Math.sin(beamAngle.value*Math.PI/180),0]}))
const scan = computed(()=>compareTraversal(beam.value,scene.value,root.value))
const cursor = ref(0)
const playing = ref(false)
const delay = ref(700)
let timer:ReturnType<typeof setTimeout>|undefined
function pause() { playing.value=false; if(timer) clearTimeout(timer) }
function advance() { cursor.value=Math.min(cursor.value+1,scan.value.events.length) }
function tick() {
  if(!playing.value) return
  advance()
  if(cursor.value===scan.value.events.length) pause()
  else timer=setTimeout(tick,delay.value)
}
function play() { if(playing.value) { pause(); return }; if(cursor.value===scan.value.events.length) cursor.value=0; playing.value=true; timer=setTimeout(tick,delay.value) }
watch(scan,()=>{pause();cursor.value=0})
onUnmounted(pause)
const visibleEvents = computed(()=>scan.value.events.slice(0,cursor.value))
const currentEvent = computed(()=>visibleEvents.value.at(-1))
const shownBoxes = computed(()=>visibleEvents.value.filter(e=>e.kind==='box').length)
const shownPrimitives = computed(()=>visibleEvents.value.filter(e=>e.kind==='primitive').length)
const skippedNodes = computed(()=>new Set(visibleEvents.value.flatMap(e=>e.kind==='skip'?e.skippedNodes:[])))
const found = computed(()=>visibleEvents.value.filter(e=>e.kind==='primitive').at(-1)?.nearest ?? null)
function treeLayout(node:BvhNode,depth=0,left=0,right=1): {node:BvhNode;depth:number;x:number;y:number;parent?:string}[] {
  const middle=(left+right)/2
  const here={node,depth,x:24+472*middle,y:22+38*depth}
  return [here,...node.children.flatMap((child,index)=>treeLayout(child,depth+1,index===0?left:middle,index===0?middle:right).map(item=>({...item,parent:item.parent??node.name})))]
}
const tree = computed(()=>treeLayout(root.value))
const boxes = computed(()=>tree.value.filter(item=>item.depth===level.value || item.node.name===currentEvent.value?.node))
const links = computed(()=>tree.value.filter(item=>item.parent).map(item=>({item,parent:tree.value.find(p=>p.node.name===item.parent)!})))
const boxX = (x:number)=>65+48*x
const boxY = (y:number)=>135-30*y
const nodeState = (name:string)=>{
  const event=visibleEvents.value.find(e=>e.kind==='box'&&e.node===name)
  return event?.kind==='box'?(event.passed?'通過':'外れ'):skippedNodes.value.has(name)?'省略':'未訪問'
}
const nodeColor = (name:string)=>({'通過':'#06796f','外れ':'#b35532','省略':'#9b6173','未訪問':'#a7b6c6'}[nodeState(name)])
const nodeLabel = (node:BvhNode)=>node.sphere?.id ?? (node.name==='1'?'根':node.name.slice(1))
const beamEnd = computed(()=>pointOnRay(beam.value,14))
const eventText = computed(()=>{
  const e=currentEvent.value
  if(!e) return '再生または1ステップで根の箱から探索します。'
  if(e.kind==='box') return `箱 ${e.node}：${e.passed?'通過（区間 '+e.interval!.map(fmt).join(' 〜 ')+')':'外れ。次にこの枝を省略'}`
  if(e.kind==='skip') return `枝 ${e.node} を省略：子孫 ${e.skippedNodes.length} 箱と ${e.skippedPrimitives} 物体の判定が不要`
  return `球 ${e.id} を判定：根 t = ${e.roots.map(fmt).join(', ')||'なし'}`
})
const selectedBox = computed(()=>tree.value.find(item=>item.node.name===currentEvent.value?.node)?.node.bounds ?? root.value.bounds)
const selectedInterval = computed(()=>slabInterval(beam.value,selectedBox.value))
function bvhPreset(kind:string) {
  scene.value=bvhScene.map(s=>({...s,center:[...s.center]})); beamAngle.value=0; beamX.value=-1
  if(kind==='inside') { beamX.value=4; beamY.value=0 }
  else if(kind==='boundary') beamY.value=root.value.bounds.max[1]
  else if(kind==='miss') beamY.value=3.5
  else beamY.value=1.4
}
</script>
<template>
  <section class="intersection-lab">
    <template v-if="topic==='ray-sphere'">
      <div class="preset-buttons" aria-label="球の交差プリセット"><button v-for="(name,i) in spherePresets" :key="name" type="button" @click="spherePreset(i)">{{name}}</button></div>
      <div class="lab-controls">
        <LabRange v-model="center[0]" label="球中心 C.x" :min="-1" :max="7" :step=".1"/>
        <LabRange v-model="center[1]" label="球中心 C.y" :min="-2" :max="2" :step=".1"/>
        <LabRange v-model="radius" label="半径 r" :min=".2" :max="2" :step=".1"/>
        <LabRange v-model="origin[0]" label="始点 O の x" :min="-2" :max="7" :step=".1"/>
        <LabRange v-model="origin[1]" label="レイの高さ y" :min="-2" :max="2" :step=".1"/>
        <LabRange v-model="direction[0]" label="方向 D.x" :min="-2" :max="2" :step=".1"/>
        <LabRange v-model="direction[1]" label="方向 D.y" :min="-2" :max="2" :step=".1"/>
      </div>
      <svg class="lab-figure" viewBox="0 0 520 330" role="img" aria-label="球のxy断面。実線は前方レイ、破線は背後、赤い交点は最小の正の根">
        <circle :cx="sx(center[0])" :cy="sy(center[1])" :r="35*radius" fill="#d7e6f3" stroke="#4778a1" stroke-width="2"/>
        <text :x="sx(center[0])+8" :y="sy(center[1])+18">C</text>
        <line :x1="sx(sphereBack[0])" :y1="sy(sphereBack[1])" :x2="sx(origin[0])" :y2="sy(origin[1])" stroke="#8b9bac" stroke-dasharray="5 4"/>
        <line :x1="sx(origin[0])" :y1="sy(origin[1])" :x2="sx(sphereEnd[0])" :y2="sy(sphereEnd[1])" stroke="#2684a7" stroke-width="2.5"/>
        <g v-for="(t,i) in sphere.roots" :key="i"><circle :cx="sx(pointOnRay(sphere.ray,t)[0])" :cy="sy(pointOnRay(sphere.ray,t)[1])" :r="t===sphere.nearest?7:4" :fill="t===sphere.nearest?'#ce4e2a':'#677c91'"/>
          <text :x="sx(pointOnRay(sphere.ray,t)[0])+5" :y="sy(pointOnRay(sphere.ray,t)[1])-10">t={{fmt(t)}}</text></g>
        <circle :cx="sx(origin[0])" :cy="sy(origin[1])" r="5" fill="#2479aa"/><text :x="sx(origin[0])-10" :y="sy(origin[1])+20">O → D</text>
        <rect x="0" y="304" width="520" height="26" fill="white"/><text x="12" y="323">xy断面（z = 0）　実線：t ≥ 0 ／ 破線：t &lt; 0</text>
      </svg>
      <p class="equation">P(t) = O + tD　　a t² + b t + c = 0<br>a = D·D, b = 2D·(O−C), c = |O−C|²−r²</p>
      <div class="lab-facts" data-raytracing-result aria-live="polite">
        <strong v-if="!sphere.valid">D = (0,0,0) はレイになりません。方向を変更してください。</strong>
        <template v-else><strong>a = {{fmt(sphere.a)}} / b = {{fmt(sphere.b)}} / c = {{fmt(sphere.c)}}</strong>
          <span>判別式 Δ = {{fmt(sphere.discriminant)}}（b²−4ac）</span><span>根 t = {{sphere.roots.map(fmt).join(', ')||'なし'}}</span>
          <span>最小の正の t = {{fmt(sphere.nearest)}}</span></template>
      </div>
      <p class="lab-note">操作：プリセットから始め、中心・半径・始点・方向を変更します。観察：Δ &gt; 0 でも両根が負なら前方に交点はありません。Dは正規化していないので、距離は t|D| です。赤い大きな点が採用する交点です。</p>
    </template>
    <template v-else-if="topic==='ray-triangle'">
      <div class="preset-buttons" aria-label="三角形の交差プリセット"><button v-for="(name,i) in triangleNames" :key="name" type="button" @click="trianglePreset(i)">{{name}}</button></div>
      <div class="lab-controls"><LabRange v-model="triangleOrigin[0]" label="始点 O.x" :min="-2" :max="2" :step=".05"/><LabRange v-model="triangleOrigin[1]" label="始点 O.y" :min="-2" :max="2" :step=".05"/>
        <LabRange v-model="triangleOrigin[2]" label="始点 O.z" :min="-2" :max="3" :step=".1"/>
      </div>
      <details class="edit-details"><summary>三角形の頂点とレイ方向を編集（3D）</summary>
        <div class="coordinate-grid"><fieldset v-for="(v,i) in vertices" :key="i"><legend>頂点 {{['A','B','C'][i]}}</legend><label v-for="(axis,j) in axes" :key="axis">{{axis}}<input v-model.number="v[j]" type="number" min="-3" max="3" step=".1" :aria-label="'頂点 '+['A','B','C'][i]+'.'+axis"/></label></fieldset>
          <fieldset><legend>方向 D</legend><label v-for="(axis,j) in axes" :key="axis">{{axis}}<input v-model.number="triangleDirection[j]" type="number" min="-2" max="2" step=".1" :aria-label="'方向 D.'+axis"/></label></fieldset></div>
      </details>
      <div class="preset-buttons"><button type="button" :aria-pressed="stage===1" @click="stage=1">① 平面と交差</button><button type="button" :aria-pressed="stage===2" @click="stage=2">② 内部を判定</button></div>
      <svg class="lab-figure" viewBox="0 0 520 305" role="img" aria-label="三角形とレイの斜投影。段階1は平面交差、段階2は重心座標による内部判定">
        <polygon :points="points(planeCorners)" fill="#f1f5f9" stroke="#c9d2df" stroke-dasharray="4 4"/>
        <polygon :points="points(vertices)" fill="#dcebf6" stroke="#4778a1" stroke-width="2.5"/>
        <g v-for="(v,i) in vertices" :key="i"><text :x="project(v)[0]+7" :y="project(v)[1]+16">{{['A','B','C'][i]}}</text>
          <line v-if="stage===2 && triangle.point" :x1="project(triangle.point)[0]" :y1="project(triangle.point)[1]" :x2="project(v)[0]" :y2="project(v)[1]" stroke="#8b667b" stroke-dasharray="4 3"/></g>
        <line :x1="project(triangleOrigin)[0]" :y1="project(triangleOrigin)[1]" :x2="project(triangleEnd)[0]" :y2="project(triangleEnd)[1]" stroke="#2479aa" stroke-width="3"/>
        <circle :cx="project(triangleOrigin)[0]" :cy="project(triangleOrigin)[1]" r="5" fill="#2479aa"/><text :x="project(triangleOrigin)[0]+8" :y="project(triangleOrigin)[1]-8">O</text>
        <circle v-if="triangle.point" :cx="project(triangle.point)[0]" :cy="project(triangle.point)[1]" r="6" :fill="stage===2?(triangle.hit?'#07887b':'#ce4e2a'):'#8054b0'"/>
        <text v-if="triangle.point" :x="project(triangle.point)[0]+10" :y="project(triangle.point)[1]-9">P</text>
        <text x="12" y="25">斜投影図（破線の四角は三角形を含む平面の一部）</text>
      </svg>
      <div class="lab-facts" data-raytracing-result aria-live="polite"><strong>① 平面交差：t = N·(A−O) / (N·D) = {{fmt(triangle.t)}}</strong>
        <span>N = (B−A)×(C−A) = {{vector(triangle.normal)}} ／ N·D = {{fmt(triangle.denominator)}}</span>
        <span>P = {{vector(triangle.point)}}</span>
        <template v-if="stage===2"><strong>② {{statusLabels[triangle.status]}}</strong><span>(1−u−v, u, v) = {{vector(triangle.weights)}}</span>
          <span v-if="triangle.weights">u ≥ 0：{{triangle.weights[1]>=-1e-10?'○':'×'}} ／ v ≥ 0：{{triangle.weights[2]>=-1e-10?'○':'×'}} ／ u+v ≤ 1：{{triangle.weights[1]+triangle.weights[2]<=1+1e-10?'○':'×'}}</span></template>
        <strong v-else-if="!triangle.point">{{statusLabels[triangle.status]}}</strong>
      </div>
      <p class="equation">P = (1−u−v)A + uB + vC　　u ≥ 0, v ≥ 0, u+v ≤ 1</p>
      <p class="lab-note">操作：①で平面への到達を確認してから②へ進みます。観察：平面に当たっても、重心座標のいずれかが負なら三角形の外です。平行と退化は内部判定の前に区別します。</p>
      <details class="edit-details"><summary>発展：Möller–Trumbore法との対応</summary><p>O+tD = A+u(B−A)+v(C−A) を t, u, v について同時に解く方法です。このデモの2段階と同じ重心座標になり、u ≥ 0, v ≥ 0, u+v ≤ 1 と t &gt; 0 を確認します。基本表示では平面と内部の役割を分けています。</p></details>
    </template>
    <template v-else-if="topic==='ray-casting'">
      <div class="lab-controls"><LabRange v-model="selected" label="画素番号（矢印キーでも変更可）" :min="0" :max="pixelCount-1"/><LabRange v-model="cameraX" label="カメラ O.x" :min="-1.5" :max=".5" :step=".1"/><LabRange v-model="cameraY" label="カメラ O.y" :min="-1.5" :max="1.5" :step=".1"/></div>
      <svg class="lab-figure" viewBox="0 0 520 288" role="img" aria-label="カメラから画像平面上の選択画素へ向かう一次レイ。下の画素列をクリックして選択">
        <g v-for="(p,i) in pixels" :key="i"><rect :x="castX(1)-5" :y="castY(p.pixelY)-2" width="10" height="4" :fill="selected===i?'#ce4e2a':'#98b7ce'" @click="selected=i"/></g>
        <text :x="castX(1)" y="200" text-anchor="middle">画像平面 x=1</text>
        <g v-for="s in castingScene" :key="s.id"><circle :cx="castX(s.center[0])" :cy="castY(s.center[1])" :r="43*s.radius" :fill="colors[s.id]" fill-opacity=".64" stroke="#4d657b"/><text :x="castX(s.center[0])" :y="castY(s.center[1])+5" text-anchor="middle">{{s.id}}</text></g>
        <line :x1="castX(cameraX)" :y1="castY(cameraY)" :x2="castX(pointOnRay(cast.ray,12)[0])" :y2="castY(pointOnRay(cast.ray,12)[1])" stroke="#9daeba" stroke-dasharray="4 4"/>
        <line :x1="castX(cameraX)" :y1="castY(cameraY)" :x2="castX(castEnd[0])" :y2="castY(castEnd[1])" stroke="#b2442c" stroke-width="2.5"/>
        <circle :cx="castX(cameraX)" :cy="castY(cameraY)" r="5" fill="#344d69"/><text :x="castX(cameraX)-10" :y="castY(cameraY)+23">カメラ</text>
        <circle v-if="cast.nearest" :cx="castX(castEnd[0])" :cy="castY(castEnd[1])" r="6" fill="#b2442c"/>
        <circle :cx="castX(1)" :cy="castY(cast.pixelY)" r="4" fill="#b2442c"/>
        <rect x="0" y="218" width="520" height="70" fill="#f5f9fc"/>
        <g v-for="(p,i) in pixels" :key="i" class="click-pixel" role="button" tabindex="0" :aria-label="'画素 '+i+'：'+(p.nearest?.id??'背景')" :aria-pressed="selected===i" @click="selected=i" @keydown.enter.prevent="selected=i" @keydown.space.prevent="selected=i">
          <rect :x="38+21*i" y="231" width="20" height="23" :fill="p.nearest?colors[p.nearest.id]:'#d6e0e9'" :stroke="i===selected?'#b2442c':'white'" :stroke-width="i===selected?3:1"/>
        </g><text x="38" y="277">画像平面の画素列を拡大：クリックで画素 0 → 20 を選択</text>
      </svg>
      <div class="lab-facts" data-raytracing-result aria-live="polite"><strong>画素 {{selected}} → {{cast.nearest?'球 '+cast.nearest.id:'背景色'}}</strong><span>O = {{vector(camera)}} ／ D = {{vector(cast.ray.direction)}}</span><span>候補の t：{{cast.hits.map(h=>h.id+': '+fmt(h.t)).join(' / ')||'交点なし'}}</span><span>最小の正の t = {{fmt(cast.nearest?.t)}}</span></div>
      <p class="lab-note">操作：画素をクリックし、カメラを動かします。観察：同じレイの候補交点から正の最小tを採用します。交点がなければ灰色の背景です。Z-buffer法は「面 → 画素」、Ray Castingは「画素 → 面」を調べます。ここでは画像平面の1列を断面図で表示しています。</p>
    </template>
    <template v-else>
      <div class="preset-buttons"><button type="button" @click="bvhPreset('normal')">水平レイ（方向y=0）</button><button type="button" @click="bvhPreset('inside')">根の箱の内部から</button><button type="button" @click="bvhPreset('boundary')">箱の境界に接触</button><button type="button" @click="bvhPreset('miss')">根の箱を外す</button></div>
      <div class="lab-controls"><LabRange v-model="beamX" label="始点 O.x" :min="-1" :max="8" :step=".1"/><LabRange v-model="beamY" label="始点 O.y" :min="-3.5" :max="3.5" :step=".1"/><LabRange v-model="beamAngle" label="レイの角度" :min="-90" :max="90" unit="°"/><LabRange v-model="level" label="表示する箱の階層" :min="0" :max="3"/></div>
      <details class="edit-details"><summary>物体配置を編集（変更するとBVHを再構築）</summary><div class="lab-controls"><label>編集する球 <select v-model.number="objectIndex"><option v-for="(s,i) in scene" :key="s.id" :value="i">{{s.id}}</option></select></label><LabRange v-model="object.center[0]" label="球中心 x" :min=".5" :max="8" :step=".1"/><LabRange v-model="object.center[1]" label="球中心 y" :min="-3" :max="3" :step=".1"/><LabRange v-model="object.radius" label="球の半径" :min=".2" :max=".8" :step=".05"/></div></details>
      <div class="preset-buttons playback"><button type="button" @click="play">{{playing?'一時停止':'再生'}}</button><button type="button" :disabled="cursor===0" @click="pause();cursor--">1ステップ戻る</button><button type="button" :disabled="cursor===scan.events.length" @click="pause();advance()">1ステップ進む</button><button type="button" @click="pause();cursor=0">探索の最初へ</button><button type="button" @click="pause();cursor=scan.events.length">結果まで</button><label>速さ <select v-model.number="delay"><option :value="1300">ゆっくり</option><option :value="700">標準</option><option :value="250">速い</option></select></label></div>
      <p class="event-line" aria-live="polite">{{cursor}} / {{scan.events.length}}：{{eventText}}</p>
      <svg class="lab-figure" viewBox="0 0 520 255" role="img" aria-label="球の配置とAABB。現在の探索ノードの箱を太線で強調">
        <g v-for="item in boxes" :key="item.node.name"><rect :x="boxX(item.node.bounds.min[0])" :y="boxY(item.node.bounds.max[1])" :width="48*(item.node.bounds.max[0]-item.node.bounds.min[0])" :height="30*(item.node.bounds.max[1]-item.node.bounds.min[1])" :stroke="nodeColor(item.node.name)" fill="none" :stroke-width="item.node.name===currentEvent?.node?4:2" :stroke-dasharray="nodeState(item.node.name)==='省略'?'4 3':undefined"/><text :x="boxX(item.node.bounds.min[0])" :y="boxY(item.node.bounds.max[1])-4">{{nodeLabel(item.node)}}</text></g>
        <g v-for="s in scene" :key="s.id"><ellipse :cx="boxX(s.center[0])" :cy="boxY(s.center[1])" :rx="48*s.radius" :ry="30*s.radius" :fill="found?.id===s.id?'#f4b67e':'#d7e6f3'" stroke="#57718a"/><text :x="boxX(s.center[0])" :y="boxY(s.center[1])+4" text-anchor="middle">{{s.id}}</text></g>
        <line :x1="boxX(beamX)" :y1="boxY(beamY)" :x2="boxX(beamEnd[0])" :y2="boxY(beamEnd[1])" stroke="#2479aa" stroke-width="2"/><circle :cx="boxX(beamX)" :cy="boxY(beamY)" r="5" fill="#2479aa"/><text :x="boxX(beamX)+5" :y="boxY(beamY)-10">O</text>
        <circle v-if="found" :cx="boxX(pointOnRay(beam,found.t)[0])" :cy="boxY(pointOnRay(beam,found.t)[1])" r="6" fill="#ce4e2a"/>
      </svg>
      <svg class="lab-tree" viewBox="0 0 520 164" role="img" aria-label="BVHツリー。○は通過、×は外れ、斜線は省略、点は未訪問">
        <line v-for="link in links" :key="link.item.node.name" :x1="link.parent.x" :x2="link.item.x" :y1="link.parent.y" :y2="link.item.y" :stroke="nodeColor(link.item.node.name)" :stroke-dasharray="skippedNodes.has(link.item.node.name)?'3 3':undefined"/>
        <g v-for="item in tree" :key="item.node.name"><rect :x="item.x-22" :y="item.y-12" width="44" height="24" rx="4" fill="white" :stroke="nodeColor(item.node.name)" :stroke-width="item.node.name===currentEvent?.node?4:1.5"/><text :x="item.x" :y="item.y+5" text-anchor="middle">{{nodeLabel(item.node)}} {{ {'通過':'○','外れ':'×','省略':'／','未訪問':'·'}[nodeState(item.node.name)] }}</text></g>
      </svg>
      <div class="lab-facts" data-raytracing-result><strong>現在の最近球 {{found?.id??'なし'}} ／ t = {{fmt(found?.t)}}</strong><span>O = {{vector(beam.origin)}} ／ D = {{vector(beam.direction)}}</span><span>総当たり：{{scene.length}} 物体判定</span><span>BVH探索済み：箱 {{shownBoxes}} 回 ＋ 物体 {{shownPrimitives}} 回</span><span v-if="cursor===scan.events.length">総当たりの最近球 {{scan.bruteNearest?.id??'なし'}} ／ t = {{fmt(scan.bruteNearest?.t)}}（一致）</span></div>
      <details class="edit-details"><summary>Slab法：現在の箱の各軸区間を確認</summary><p>D = {{vector(beam.direction)}} ／ 前方の共通区間 = {{selectedInterval?selectedInterval.map(fmt).join(' 〜 '):'空集合'}}</p>
        <ul><li v-for="(axis,i) in axes" :key="axis">{{axis}}軸：箱 [{{fmt(selectedBox.min[i])}}, {{fmt(selectedBox.max[i])}}]、O = {{fmt(beam.origin[i])}}、D = {{fmt(beam.direction[i])}}<span v-if="beam.direction[i]===0"> → 方向成分0なので割らず、Oが箱の範囲内かを確認</span><span v-else> → tの端点 {{fmt((selectedBox.min[i]-beam.origin[i])/beam.direction[i])}} と {{fmt((selectedBox.max[i]-beam.origin[i])/beam.direction[i])}}</span></li></ul>
      </details>
      <p class="lab-note">操作：再生して、箱を外した枝の子孫が「／ 省略」になる様子を観察します。○ 通過、× 外れ、／ 省略、· 未訪問。箱内部始点は t=0 から、境界接触も箱に当たると扱います。これは判定回数の比較であり、実測時間ではありません。深さ優先で箱による枝刈りだけを行います。</p>
    </template>
  </section>
</template>
<style scoped>
.intersection-lab{min-width:0}.preset-buttons{display:flex;flex-wrap:wrap;gap:7px;margin:10px 0}.preset-buttons button,.preset-buttons select,.edit-details select{font:inherit;border:1px solid #9aafc2;border-radius:6px;padding:7px 10px;background:#fff;color:#17384e;cursor:pointer}.preset-buttons button[aria-pressed="true"]{background:#dcebf6;border:2px solid #2479aa}.preset-buttons button:disabled{opacity:.5;cursor:default}.preset-buttons button:focus-visible,.click-pixel:focus-visible{outline:3px solid #bd5b20;outline-offset:2px}.equation{font-size:.95em;line-height:1.7;background:#f5f8fb;padding:10px;border-radius:7px}.edit-details{margin:10px 0;border:1px solid #ced9e3;border-radius:7px;padding:10px}.edit-details summary{cursor:pointer;color:#244e6c;font-weight:650}.coordinate-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(135px,1fr));gap:8px;margin-top:10px}.coordinate-grid fieldset{min-width:0;border:1px solid #c2d0de;border-radius:5px}.coordinate-grid label{display:flex;justify-content:space-between;align-items:center;gap:5px;margin:5px 0}.coordinate-grid input{width:80px;font:inherit;padding:4px;border:1px solid #9aafc2;border-radius:4px}.event-line{min-height:3em;padding:10px;border-left:4px solid #2479aa;background:#edf5fa}.lab-tree{width:100%;display:block}.click-pixel{cursor:pointer}.lab-facts{overflow-wrap:anywhere}.playback label{display:flex;align-items:center;gap:5px}.edit-details li{margin:8px 0}
@media(max-width:600px){.preset-buttons button{font-size:13px;padding:7px}.coordinate-grid{grid-template-columns:1fr 1fr}.lab-figure,.lab-tree{min-height:180px}.equation{font-size:.85em}}
</style>
