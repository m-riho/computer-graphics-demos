<script setup lang="ts">
import {computed,ref,useId} from 'vue'
import LabRange from './LabRange.vue'
import {triangleEdgeTest} from '../../packages/cg-algorithms/src/raytracing-intersections.ts'
import {triangleIntersectionDetails,pointOnRay,difference,type TriangleVertices} from '../../packages/cg-algorithms/src/visibility-rays.ts'
import type {Vec3} from '../../packages/cg-algorithms/src/matrix4.ts'
const props=defineProps<{topic:string}>()
const isCross=computed(()=>props.topic==='triangle-cross-product')
const vertices=ref<TriangleVertices>([[-1,-1,0],[1,-1,0],[0,1,0]])
const px=ref(0),py=ref(0),pz=ref(0),oz=ref(2),dx=ref(0),dy=ref(0),dz=ref(-1),tilt=ref(0),step=ref(0)
const arrow=useId(),dragging=ref(false)
const steps=computed(()=>isCross.value?['平面と法線','辺 AB','辺 BC','辺 CA','3辺をまとめて判定']:['辺 E₁・E₂','外積 p と det','u を求める','外積 q と v','t と交点','内外・前後の判定'])
function rotate([x,y,z]:Vec3):Vec3{const angle=tilt.value*Math.PI/180;return [x,y*Math.cos(angle)-z*Math.sin(angle),y*Math.sin(angle)+z*Math.cos(angle)]}
const worldVertices=computed(()=>vertices.value.map(rotate) as TriangleVertices)
const point=computed<Vec3>(()=>rotate([px.value,py.value,pz.value]))
const ray=computed(()=>({origin:rotate([px.value,py.value,oz.value]),direction:rotate([dx.value,dy.value,dz.value])}))
const edgeResult=computed(()=>triangleEdgeTest(point.value,worldVertices.value))
const mt=computed(()=>triangleIntersectionDetails(ray.value,worldVertices.value))
const selectedEdge=computed(()=>Math.min(2,Math.max(0,step.value-1)))
const localPoint=computed<Vec3|null>(()=>isCross.value?[px.value,py.value,pz.value]:mt.value.t===null?null:[px.value+mt.value.t*dx.value,py.value+mt.value.t*dy.value,oz.value+mt.value.t*dz.value])
const edgeForHit=computed(()=>mt.value.point?triangleEdgeTest(mt.value.point,worldVertices.value):null)
const activeLocalEdge=computed(()=>{const start=vertices.value[selectedEdge.value],end=vertices.value[(selectedEdge.value+1)%3],p:Vec3=[px.value,py.value,pz.value];return {start,end,p,corner:end.map((n,i)=>n+p[i]-start[i]) as Vec3}})
const sx=(x:number)=>260+85*x,sy=(y:number)=>165-68*y
const planar=(v:Vec3)=>`${sx(v[0])},${sy(v[1])}`
const project=(v:Vec3)=>({x:250+57*(v[0]-.5*v[2]),y:190-57*(v[1]+.35*v[2])})
const fmt=(v:number|null)=>v===null?'未計算':Math.abs(v)<1e-12?'0':v.toFixed(3)
const vector=(v:Vec3|null)=>v?`(${v.map(fmt).join(', ')})`:'—'
const names=['A','B','C'],edgeNames=['AB','BC','CA']
const statusLabels={inside:'内部',boundary:'辺・頂点上（境界を含む）',outside:'外部',behind:'レイの後方または始点（t ≤ 0）',parallel:'平行：一意な交点なし',degenerate:'退化：三角形の面積が0',invalid:'無効な入力', 'off-plane':'平面外：内外判定の対象外'}
const condition=(value:boolean)=>value?'○':'×'
function preset(name:string){
 vertices.value=[[-1,-1,0],[1,-1,0],[0,1,0]];px.value=0;py.value=0;pz.value=0;oz.value=2;dx.value=0;dy.value=0;dz.value=-1;tilt.value=0;step.value=0
 if(name==='辺上')py.value=-1
 if(name==='頂点'){px.value=-1;py.value=-1}
 if(name==='外部'){px.value=1;py.value=1}
 if(name==='平面外')pz.value=.6
 if(name==='平行') {dx.value=1;dz.value=0}
 if(name==='後方')dz.value=1
 if(name==='退化')vertices.value=[[-1,0,0],[0,0,0],[1,0,0]]
 if(name==='逆順')vertices.value=[[-1,-1,0],[0,1,0],[1,-1,0]]
 if(name==='傾いた面')tilt.value=45
}
const presets=computed(()=>isCross.value?['内部','辺上','頂点','外部','逆順','平面外','退化','傾いた面']:['内部','辺上','頂点','外部','逆順','平行','後方','退化','傾いた面'])
function move(e:PointerEvent){if(!dragging.value)return;const b=(e.currentTarget as SVGSVGElement).getBoundingClientRect();px.value=Math.round(Math.max(-2,Math.min(2,((e.clientX-b.left)*520/b.width-260)/85))*100)/100;py.value=Math.round(Math.max(-2,Math.min(2,(165-(e.clientY-b.top)*320/b.height)/68))*100)/100}
const endpoint=computed(()=>mt.value.point??pointOnRay(ray.value,1.5))
const scenePoint=computed(()=>isCross.value?point.value:mt.value.point)
const failedEarly=computed(()=>['invalid','degenerate','parallel'].includes(mt.value.status))
</script>
<template>
 <div class="triangle-method" :data-triangle-method="isCross?'cross':'mt'">
  <p class="lab-note" v-if="isCross">平面上の点Pを、各辺の同じ側にあるかで判定します。図のPをドラッグするか、スライダーで動かしてください。辺・頂点は内側に含めます。</p>
  <p class="lab-note" v-else>Möller–Trumbore法は、レイと三角形の交差判定です。内外を表す u・v と、レイ上の位置 t を同時に求めます。単なる点の内外判定に加えて、レイ前方かどうかも調べます。</p>
  <div class="triangle-presets"><button v-for="name in presets" :key="name" type="button" @click="preset(name)">{{name}}</button></div>
  <div class="lab-controls">
   <LabRange v-model="px" :label="isCross?'点 P.x':'レイ始点 O.x'" :min="-2" :max="2" :step=".05"/>
   <LabRange v-model="py" :label="isCross?'点 P.y':'レイ始点 O.y'" :min="-2" :max="2" :step=".05"/>
   <LabRange v-if="isCross" v-model="pz" label="点 P の平面からの高さ" :min="-1" :max="1" :step=".05"/>
   <LabRange v-else v-model="oz" label="レイ始点 O.z" :min="-3" :max="3" :step=".1"/>
   <LabRange v-model="tilt" label="面を傾ける" :min="-60" :max="60" unit="°"/>
  </div>
  <details class="triangle-edit"><summary>三角形の頂点{{isCross?'':'とレイ方向'}}を編集</summary><div class="lab-controls">
   <template v-for="(v,i) in vertices" :key="i"><LabRange v-model="v[0]" :label="'頂点 '+names[i]+'.x'" :min="-2" :max="2" :step=".1"/><LabRange v-model="v[1]" :label="'頂点 '+names[i]+'.y'" :min="-2" :max="2" :step=".1"/></template>
   <template v-if="!isCross"><LabRange v-model="dx" label="方向 D.x" :min="-2" :max="2" :step=".1"/><LabRange v-model="dy" label="方向 D.y" :min="-2" :max="2" :step=".1"/><LabRange v-model="dz" label="方向 D.z" :min="-2" :max="2" :step=".1"/></template>
  </div><p class="lab-note">座標スライダーは面と一緒に回るローカル座標です。下のベクトル値は回転後の3次元座標。方向は正規化しないので、|D| ≠ 1のとき t は距離そのものではありません。</p></details>
  <nav class="triangle-steps" aria-label="計算手順"><button v-for="(label,i) in steps" :key="i" :aria-current="step===i?'step':undefined" @click="step=i">{{i+1}}. {{label}}</button></nav>
  <div class="triangle-figures">
   <figure><figcaption>三角形を正面から見る</figcaption>
    <svg viewBox="0 0 520 320" role="img" aria-label="三角形を正面から見た図。点またはレイ始点をドラッグで移動" @pointerdown="e=>{dragging=true;(e.currentTarget as Element).setPointerCapture(e.pointerId);move(e)}" @pointermove="move" @pointerup="dragging=false" @pointercancel="dragging=false" class="triangle-plan">
     <defs><marker :id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="4" markerHeight="4" orient="auto"><path d="M0 0 10 5 0 10z" fill="context-stroke"/></marker></defs>
     <line x1="25" x2="495" :y1="sy(0)" :y2="sy(0)" stroke="#d3dfe9"/><line :x1="sx(0)" :x2="sx(0)" y1="20" y2="305" stroke="#d3dfe9"/>
     <polygon :points="vertices.map(planar).join(' ')" fill="#deedf8" stroke="#647e94" stroke-width="2"/>
     <polygon v-if="isCross&&step>0&&step<4" :points="[activeLocalEdge.start,activeLocalEdge.end,activeLocalEdge.corner,activeLocalEdge.p].map(planar).join(' ')" fill="#e8bf6d" fill-opacity=".28" stroke="#b78527" stroke-dasharray="5 4"/>
     <g v-for="(v,i) in vertices" :key="i"><circle :cx="sx(v[0])" :cy="sy(v[1])" r="5" fill="#294e6c"/><text :x="sx(v[0])+9" :y="sy(v[1])-9">{{names[i]}}</text>
      <line v-if="isCross&&step>0&&(step===4||selectedEdge===i)" :x1="sx(v[0])" :y1="sy(v[1])" :x2="sx(vertices[(i+1)%3][0])" :y2="sy(vertices[(i+1)%3][1])" stroke="#1a659d" stroke-width="4" :marker-end="`url(#${arrow})`"/>
      <line v-if="isCross&&step>0&&(step===4||selectedEdge===i)" :x1="sx(v[0])" :y1="sy(v[1])" :x2="sx(px)" :y2="sy(py)" stroke="#b44c20" stroke-width="2.5" :marker-end="`url(#${arrow})`"/>
     </g>
     <g v-if="localPoint"><line v-if="!isCross" v-for="(v,i) in vertices" :key="i" :x1="sx(v[0])" :y1="sy(v[1])" :x2="sx(localPoint[0])" :y2="sy(localPoint[1])" stroke="#9a779e" stroke-dasharray="4 3"/><circle :cx="sx(localPoint[0])" :cy="sy(localPoint[1])" r="7" fill="#b44c20"/><text :x="sx(localPoint[0])+10" :y="sy(localPoint[1])+20">{{isCross&&pz!==0?'Pの投影':'P'}}</text></g>
     <g v-if="!isCross"><rect :x="sx(px)-4" :y="sy(py)-4" width="8" height="8" fill="#1a659d"/><text :x="sx(px)+10" :y="sy(py)-12">Oの投影</text></g>
    </svg>
    <p v-if="isCross" class="lab-note">青矢印＝辺、橙矢印＝辺の始点→P。薄い四角形は外積の面積に対応します。Pが平面外なら投影図だけで判定しません。</p>
    <p v-else class="lab-note">Pを頂点と結ぶ破線と、重心座標 (1−u−v, u, v) を対応させます。平面への交点がなければPを表示しません。</p>
   </figure>
   <figure><figcaption>3次元の斜投影</figcaption><svg viewBox="0 0 520 320" role="img" aria-label="面の傾き、法線、点またはレイの位置関係">
    <polygon :points="worldVertices.map(v=>`${project(v).x},${project(v).y}`).join(' ')" fill="#deedf8" stroke="#647e94" stroke-width="2"/>
    <g v-for="(v,i) in worldVertices" :key="i"><circle :cx="project(v).x" :cy="project(v).y" r="4" fill="#294e6c"/><text :x="project(v).x+7" :y="project(v).y-8">{{names[i]}}</text></g>
    <g v-if="isCross"><line :x1="project(point).x" :y1="project(point).y" :x2="project(rotate([px,py,0])).x" :y2="project(rotate([px,py,0])).y" stroke="#b44c20" stroke-dasharray="4 3"/><line :x1="project(worldVertices[0]).x" :y1="project(worldVertices[0]).y" :x2="project(worldVertices[0].map((n,i)=>n+edgeResult.unitNormal[i]) as Vec3).x" :y2="project(worldVertices[0].map((n,i)=>n+edgeResult.unitNormal[i]) as Vec3).y" stroke="#8151a1" stroke-width="3" :marker-end="`url(#${arrow})`"/><text x="18" y="28">紫矢印：単位法線 N̂</text></g>
    <g v-else><line :x1="project(ray.origin).x" :y1="project(ray.origin).y" :x2="project(endpoint).x" :y2="project(endpoint).y" :stroke="mt.t!==null&&mt.t<=0?'#8999a8':'#1a659d'" :stroke-dasharray="mt.t!==null&&mt.t<=0?'5 4':undefined" stroke-width="3"/><circle :cx="project(ray.origin).x" :cy="project(ray.origin).y" r="5" fill="#1a659d"/><text :x="project(ray.origin).x+8" :y="project(ray.origin).y-10">O</text><line :x1="project(ray.origin).x" :y1="project(ray.origin).y" :x2="project(pointOnRay(ray,.6)).x" :y2="project(pointOnRay(ray,.6)).y" stroke="#1a659d" stroke-width="3" :marker-end="`url(#${arrow})`"/><text x="18" y="28">青矢印：D ／ 灰破線：後方の交点</text></g>
    <g v-if="scenePoint"><circle :cx="project(scenePoint).x" :cy="project(scenePoint).y" r="6" fill="#b44c20"/><text :x="project(scenePoint).x+9" :y="project(scenePoint).y+18">P</text></g>
   </svg></figure>
  </div>
  <section class="triangle-calculation" data-raytracing-result aria-live="polite">
   <h3>{{step+1}}. {{steps[step]}}</h3>
   <template v-if="isCross">
    <p><strong>N = (B−A) × (C−A)</strong> = {{vector(edgeResult.normal)}}<br>単位法線 N̂ = {{vector(edgeResult.unitNormal)}}</p>
    <p v-if="step===0">平面からの符号付き距離 (P−A)·N̂ = {{fmt(edgeResult.planeDistance)}}。面積0なら法線を定義できず、退化として終了します。</p>
    <template v-if="step>0"><p>各辺に対して <strong>sᵢ = (辺ベクトル × 始点からPへのベクトル) · N̂</strong> を計算します。</p>
     <div class="triangle-edge-cards"><article v-for="(e,i) in edgeResult.edges" :key="i" :class="{'edge-active':selectedEdge===i&&step<4}"><h4>辺 {{edgeNames[i]}}</h4><p>辺 = {{vector(e.edge)}}<br>{{names[i]}}→P = {{vector(e.toPoint)}}<br>外積 = {{vector(e.crossProduct)}}<br><strong>s{{i+1}} = {{fmt(e.value)}} {{e.sign>0?'＋（内側）':e.sign<0?'−（外側）':'0（辺の直線上）'}}</strong></p></article></div>
    </template>
    <strong v-if="step===4||['degenerate','off-plane'].includes(edgeResult.status)" data-method-verdict>判定：{{statusLabels[edgeResult.status]}}</strong>
    <p v-if="step===4">平面上で3つとも0以上なら内部または境界。1つでも負なら外部。頂点順を反転すると外積と法線の両方が反転するので、結論は変わりません。</p>
   </template>
   <template v-else>
    <p><strong>O + tD = A + uE₁ + vE₂</strong></p>
    <p v-if="step>=0">E₁ = B−A = {{vector(mt.ab)}}<br>E₂ = C−A = {{vector(mt.ac)}}</p>
    <p v-if="step>=1">p = D×E₂ = {{vector(mt.p)}}<br><strong>det = E₁·p = {{fmt(mt.determinant)}}</strong>。|det| ≤ 10⁻¹⁰ なら除算しません。</p>
    <p v-if="step>=2&&!failedEarly">T = O−A = {{vector(mt.offset)}}<br><strong>u = (T·p)/det = {{fmt(mt.uNumerator)}} / {{fmt(mt.determinant)}} = {{fmt(mt.u)}}</strong></p>
    <p v-if="step>=3&&!failedEarly">q = T×E₁ = {{vector(mt.q)}}<br><strong>v = (D·q)/det = {{fmt(mt.vNumerator)}} / {{fmt(mt.determinant)}} = {{fmt(mt.v)}}</strong></p>
    <p v-if="step>=4&&!failedEarly"><strong>t = (E₂·q)/det = {{fmt(mt.tNumerator)}} / {{fmt(mt.determinant)}} = {{fmt(mt.t)}}</strong><br>P = O+tD = {{vector(mt.point)}}<br>(1−u−v, u, v) = {{vector(mt.weights)}}</p>
    <template v-if="step===5&&!failedEarly&&mt.weights"><p>u ≥ 0：{{condition(mt.weights[1]>=-1e-10)}} ／ v ≥ 0：{{condition(mt.weights[2]>=-1e-10)}} ／ u+v ≤ 1：{{condition(mt.weights[1]+mt.weights[2]<=1+1e-10)}} ／ t &gt; 0：{{condition((mt.t??0)>0)}}</p><p>外積法で同じPを確認：{{edgeForHit?statusLabels[edgeForHit.status]:'—'}}。三角形内部でも、t ≤ 0なら前方のレイ交差には採用しません。</p></template>
    <strong v-if="step===5||(step>=1&&failedEarly)" data-method-verdict>判定：{{statusLabels[mt.status]}}{{mt.hit?' → レイ交差あり':''}}</strong>
   </template>
  </section>
  <div class="triangle-actions"><button :disabled="step===0" @click="step--">前の手順</button><button :disabled="step===steps.length-1" @click="step++">次の手順</button><button @click="step=steps.length-1">判定まで進む</button></div>
  <p class="lab-note" v-if="isCross">2次元では外積のz成分の符号で左右を区別できます。3次元では基準法線との内積を使います。境界付近には丸め誤差を許容する小さな幅を設けています。</p>
  <p class="lab-note" v-else>両面を判定します。detが負というだけでは外れません。表示のため外部の場合も計算可能なu・v・tを残しますが、高速な実装では途中で棄却できます。tは同値な射影形式で評価し、既存デモとの数値的な整合性を保っています。<a href="https://www.tandfonline.com/doi/abs/10.1080/10867651.1997.10487468" target="_blank" rel="noopener noreferrer">原論文：Möller &amp; Trumbore (1997)</a></p>
 </div>
</template>
<style scoped>
.triangle-presets,.triangle-steps,.triangle-actions{display:flex;flex-wrap:wrap;gap:.4rem;margin:.7rem 0}button{padding:.4rem .65rem;border:1px solid #a5bdcf;border-radius:5px;background:#fff;color:#214d70;font:inherit;cursor:pointer}button:disabled{opacity:.5}button[aria-current="step"]{background:#175c8d;color:white}.triangle-figures{display:grid;grid-template-columns:1fr 1fr;gap:.7rem}.triangle-figures figure{min-width:0;margin:0}.triangle-figures figcaption{font-weight:600;margin:.3rem 0}.triangle-figures svg{display:block;width:100%;background:#f6f9fc;border:1px solid #cadbe7;border-radius:6px}.triangle-plan{touch-action:none;cursor:crosshair}.triangle-calculation{padding:.8rem;border-left:3px solid #397da9;background:#edf5fb;overflow-wrap:anywhere}.triangle-calculation h3{margin:0}.triangle-calculation p{margin:.5rem 0}.triangle-edge-cards{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:.5rem;margin:.5rem 0}.triangle-edge-cards article{border:1px solid #b2cadd;padding:.5rem;border-radius:5px;font-size:.88rem}.triangle-edge-cards .edge-active{border:2px solid #a26c18;background:#fff9ea}.triangle-edge-cards h4{margin:0}.triangle-edit summary{cursor:pointer;margin:.5rem 0}.triangle-method a{color:#005b99;text-decoration:underline}@media(max-width:650px){.triangle-figures,.triangle-edge-cards{grid-template-columns:1fr}}
</style>
